import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { getAuthenticatedUser } from '../../../../lib/security/authorization';
import { rentProtectRepo } from '../../../../lib/rent-protect/repository';
import {
  checkPartnerPropertyEligibility,
  getPartnerEnvironmentConfig,
  requestPartnerAssessment
} from '../../../../lib/rent-protect/partnerAdapter';
import type { PartnerSimulationDirective } from '../../../../lib/rent-protect/partnerAdapter';
import { NotificationDispatcher } from '../../../../lib/notifications/notificationDispatcher';

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Authentication required.' }, { status: 401 });
    }

    const reqOwnerId = req.nextUrl.searchParams.get('ownerId') || undefined;
    const reqTenantId = req.nextUrl.searchParams.get('tenantId') || undefined;
    const status = req.nextUrl.searchParams.get('status') || undefined;
    const searchId = req.nextUrl.searchParams.get('searchId') || undefined;

    if (auth.user.role === 'tenant') {
      if (reqTenantId && reqTenantId !== auth.user.id) {
        return NextResponse.json({ success: false, error: 'FORBIDDEN: Cannot access another tenant applications.', code: 'CROSS_TENANT_ACCESS_DENIED' }, { status: 403 });
      }
      const apps = rentProtectRepo.listApplications({ tenantId: auth.user.id, status, searchId });
      return NextResponse.json({ success: true, data: apps });
    }

    if (auth.user.role === 'owner') {
      if (reqOwnerId && reqOwnerId !== auth.user.id) {
        return NextResponse.json({ success: false, error: 'FORBIDDEN: Cannot access another owner applications.', code: 'CROSS_TENANT_ACCESS_DENIED' }, { status: 403 });
      }
      const apps = rentProtectRepo.listApplications({ ownerId: auth.user.id, status, searchId });
      return NextResponse.json({ success: true, data: apps });
    }

    if (auth.user.role === 'admin') {
      const apps = rentProtectRepo.listApplications({ ownerId: reqOwnerId, tenantId: reqTenantId, status, searchId });
      return NextResponse.json({ success: true, data: apps });
    }

    return NextResponse.json({ success: false, error: 'FORBIDDEN: Insufficient permissions.' }, { status: 403 });
  } catch (err: any) {
    console.error('[API /api/rent-protect/applications GET] Error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Authentication required.' }, { status: 401 });
    }

    const idempotencyKey = req.headers.get('idempotency-key') || undefined;
    if (idempotencyKey) {
      const existingIdem = rentProtectRepo.getApplicationByIdempotencyKey(`${auth.user.id}:${idempotencyKey}`);
      if (existingIdem) {
        return NextResponse.json({
          success: true,
          idempotentReplay: true,
          data: { application: existingIdem }
        });
      }
    }

    const body = await req.json();
    const {
      propertyId,
      unitNumber,
      monthlyRent,
      securityDeposit = 0,
      leaseStart,
      leaseEnd,
      leaseDurationMonths = 12,
      proposedGuaranteeMonths = 3,
      consentGiven,
      ownerId,
      tenantId,
      allowOccupiedOverride = false,
      simulation,
      quoteTtlSeconds
    } = body;

    if (!propertyId || !unitNumber || monthlyRent === undefined || monthlyRent === null || !leaseStart || !leaseEnd) {
      return NextResponse.json(
        { success: false, error: 'Missing required lease details: propertyId, unitNumber, monthlyRent, leaseStart, leaseEnd.' },
        { status: 400 }
      );
    }

    const rentNum = Number(monthlyRent);
    if (!Number.isFinite(rentNum) || rentNum <= 0) {
      return NextResponse.json({ success: false, error: 'INVALID_RENT: Monthly rent must be greater than ₹0.' }, { status: 400 });
    }

    const todayStr = new Date().toISOString().split('T')[0];
    if (String(leaseEnd) < todayStr || String(leaseEnd) <= String(leaseStart)) {
      return NextResponse.json(
        { success: false, error: 'EXPIRED_LEASE: Lease end date must be in the future and after lease start date.', code: 'EXPIRED_LEASE' },
        { status: 422 }
      );
    }

    // Property & ownership validation (RP-008, RP-030)
    const prop = await db.properties.findById(propertyId);
    if (!prop) {
      return NextResponse.json({ success: false, error: 'Property not found.' }, { status: 404 });
    }

    const resolvedOwnerId = ownerId || prop.ownerId;
    if (!resolvedOwnerId) {
      return NextResponse.json({ success: false, error: 'INVALID_OWNER: Valid property owner ID is required.' }, { status: 400 });
    }
    const ownerUser = await db.users.findById(resolvedOwnerId);
    if (!ownerUser || (prop.ownerId && prop.ownerId !== resolvedOwnerId)) {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: Invalid or unauthorized owner ID for property.', code: 'INVALID_OWNER' }, { status: 403 });
    }

    if (auth.user.role === 'owner' && prop.ownerId !== auth.user.id) {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: Property belongs to another owner.', code: 'CROSS_TENANT_ACCESS_DENIED' },
        { status: 403 }
      );
    }

    const resolvedTenantId = auth.user.role === 'tenant' ? auth.user.id : (tenantId || '');
    if (!resolvedTenantId) {
      return NextResponse.json({ success: false, error: 'tenantId is required when owner initiates application.' }, { status: 400 });
    }
    const tenantUser = await db.users.findById(resolvedTenantId);
    if (!tenantUser) {
      return NextResponse.json({ success: false, error: 'Tenant user not found.' }, { status: 404 });
    }

    // Consent check (RP-017)
    if (consentGiven !== true) {
      return NextResponse.json(
        {
          success: false,
          code: 'CONSENT_REQUIRED',
          error: 'CONSENT_REQUIRED: Tenant data-sharing consent is mandatory before credit/risk assessment can proceed.'
        },
        { status: 422 }
      );
    }

    // Partner Property & Unit Eligibility Rules (RP-004..RP-007, RP-025, RP-026)
    const unit = (prop.units || []).find(u => u.unitNumber === unitNumber);
    const isOccupied = Boolean(unit && unit.status === 'OCCUPIED' && unit.currentTenantId !== resolvedTenantId);
    const eligibility = checkPartnerPropertyEligibility(prop.type, rentNum, isOccupied, Boolean(allowOccupiedOverride));
    if (!eligibility.eligible) {
      return NextResponse.json(
        {
          success: false,
          code: eligibility.code,
          error: eligibility.reason
        },
        { status: 422 }
      );
    }

    // Duplicate application prevention (RP-028)
    const dupApp = rentProtectRepo.findActiveApplicationForUnit(resolvedTenantId, propertyId, unitNumber);
    if (dupApp) {
      return NextResponse.json(
        {
          success: false,
          code: 'DUPLICATE_APPLICATION',
          error: `DUPLICATE_APPLICATION: An active/pending Rent Protect application (${dupApp.id}) already exists for this tenant and unit.`,
          existingApplicationId: dupApp.id
        },
        { status: 409 }
      );
    }

    const partnerCfg = getPartnerEnvironmentConfig();
    const coverMonths = Math.min(3, Math.max(1, Number(proposedGuaranteeMonths) || 3));
    const maxCoverAmount = rentNum * coverMonths;

    // Persist initial NEW application atomically, then invoke Partner Assessment
    const app = rentProtectRepo.createApplication({
      ownerId: resolvedOwnerId,
      tenantId: resolvedTenantId,
      propertyId,
      propertyType: prop.type,
      unitNumber,
      monthlyRent: rentNum,
      securityDeposit: Math.max(0, Number(securityDeposit) || 0),
      leaseStart: String(leaseStart),
      leaseEnd: String(leaseEnd),
      leaseDurationMonths: Number(leaseDurationMonths) || 12,
      proposedGuaranteeMonths: coverMonths,
      maxCoverAmount,
      consentGiven: true,
      kycVerified: Boolean(tenantUser.ekycVerified),
      partnerProvider: partnerCfg.partnerName,
      partnerEnvironment: partnerCfg.mode,
      partnerDecisionLocked: false,
      status: 'NEW',
      idempotencyKey: idempotencyKey ? `${auth.user.id}:${idempotencyKey}` : undefined
    });

    const assessment = await requestPartnerAssessment({
      applicationId: app.id,
      monthlyRent: rentNum,
      coverMonths,
      simulation: simulation as PartnerSimulationDirective | undefined,
      quoteTtlSeconds: quoteTtlSeconds !== undefined ? Number(quoteTtlSeconds) : undefined
    });

    let updatedApp = app;
    let quote: any = null;

    if (!assessment.ok) {
      updatedApp = rentProtectRepo.updateApplication(app.id, {
        status: assessment.retryable ? 'PENDING_PARTNER_RETRY' : 'PARTNER_RESPONSE_ERROR',
        rejectionReason: assessment.error || 'Partner integration error.'
      })!;
      rentProtectRepo.logAudit(auth.user.id, auth.user.role, 'PARTNER_ASSESSMENT_ERROR', 'APPLICATION', app.id, {
        error: assessment.error,
        retryable: assessment.retryable
      });
      return NextResponse.json(
        {
          success: false,
          retryable: assessment.retryable,
          code: assessment.retryable ? 'PARTNER_UNAVAILABLE' : 'MALFORMED_PARTNER_RESPONSE',
          error: assessment.error,
          data: { application: updatedApp }
        },
        { status: assessment.retryable ? 503 : 502 }
      );
    }

    updatedApp = rentProtectRepo.updateApplication(app.id, {
      partnerRef: assessment.partnerRef,
      partnerDecision: assessment.status,
      partnerDecisionLocked: assessment.status === 'APPROVED' || assessment.status === 'REJECTED',
      approvalExpiresAt: assessment.approvalExpiresAt || null,
      additionalDocsRequested: assessment.additionalDocsRequested || null,
      rejectionReason: assessment.rejectionReason || assessment.error || null,
      status: assessment.status
    })!;

    if (assessment.status === 'APPROVED') {
      quote = rentProtectRepo.createQuote({
        applicationId: app.id,
        partnerProvider: partnerCfg.partnerName,
        feeAmount: assessment.quoteFee || Math.round(rentNum * 0.035),
        coverageLimit: assessment.coverageLimit || maxCoverAmount,
        coverMonths: assessment.coverMonths || coverMonths,
        expiresAt: assessment.quoteExpiresAt || new Date(Date.now() + 86400 * 1000).toISOString(),
        partnerQuoteRef: assessment.partnerRef
      });
    }

    // Dispatch Notifications (RP-082, RP-083, RP-084)
    const dispatcher = NotificationDispatcher.getInstance();
    dispatcher.enqueue({
      recipientId: resolvedOwnerId,
      recipientName: ownerUser.name,
      recipientEmail: ownerUser.email,
      title: `Rent Protect Application: ${updatedApp.status}`,
      body: `Application ${app.id} for ${prop.name} (${unitNumber}) status: ${updatedApp.status}.`,
      priority: 'IMPORTANT',
      category: 'ANNOUNCEMENT',
      idempotencyKey: `rp_app_owner:${app.id}:${updatedApp.status}`
    });
    dispatcher.enqueue({
      recipientId: resolvedTenantId,
      recipientName: tenantUser.name,
      recipientEmail: tenantUser.email,
      title: `Rent Protect Application: ${updatedApp.status}`,
      body: `Application ${app.id} status: ${updatedApp.status}.`,
      priority: 'IMPORTANT',
      category: 'ANNOUNCEMENT',
      idempotencyKey: `rp_app_tenant:${app.id}:${updatedApp.status}`
    });

    rentProtectRepo.logAudit(auth.user.id, auth.user.role, 'APPLICATION_ASSESSED', 'APPLICATION', app.id, {
      status: updatedApp.status,
      partnerRef: updatedApp.partnerRef,
      quoteId: quote?.id
    });

    return NextResponse.json({
      success: true,
      data: {
        application: updatedApp,
        quote
      }
    }, { status: 201 });
  } catch (err: any) {
    console.error('[API /api/rent-protect/applications POST] Error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
