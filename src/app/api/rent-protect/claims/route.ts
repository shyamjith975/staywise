import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { getAuthenticatedUser } from '../../../../lib/security/authorization';
import { rentProtectRepo } from '../../../../lib/rent-protect/repository';
import { NotificationDispatcher } from '../../../../lib/notifications/notificationDispatcher';

const CLAIM_FILING_WINDOW_DAYS = 90;

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Authentication required.' }, { status: 401 });
    }

    const reqOwnerId = req.nextUrl.searchParams.get('ownerId') || undefined;
    const reqTenantId = req.nextUrl.searchParams.get('tenantId') || undefined;

    if (auth.user.role === 'owner') {
      if (reqOwnerId && reqOwnerId !== auth.user.id) {
        return NextResponse.json({ success: false, error: 'FORBIDDEN: Cannot view another owner claims.', code: 'CROSS_TENANT_ACCESS_DENIED' }, { status: 403 });
      }
      return NextResponse.json({ success: true, data: rentProtectRepo.listClaims({ ownerId: auth.user.id }) });
    }
    if (auth.user.role === 'tenant') {
      if (reqTenantId && reqTenantId !== auth.user.id) {
        return NextResponse.json({ success: false, error: 'FORBIDDEN: Cannot view another tenant claims.', code: 'CROSS_TENANT_ACCESS_DENIED' }, { status: 403 });
      }
      return NextResponse.json({ success: true, data: rentProtectRepo.listClaims({ tenantId: auth.user.id }) });
    }
    if (auth.user.role === 'admin') {
      return NextResponse.json({ success: true, data: rentProtectRepo.listClaims({ ownerId: reqOwnerId, tenantId: reqTenantId }) });
    }

    return NextResponse.json({ success: false, error: 'FORBIDDEN: Insufficient permissions.' }, { status: 403 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Authentication required.' }, { status: 401 });
    }

    const body = await req.json();
    const {
      action = 'SUBMIT_CLAIM', // 'DETECT_DEFAULTS' | 'SUBMIT_CLAIM' | 'SUBMIT_ADDITIONAL_DOCS' | 'CHECK_SLA'
      guaranteeId,
      invoiceId,
      defaultId,
      claimId,
      claimedAmount,
      description,
      evidenceUrls,
      defaultDate,
      referenceDate
    } = body;

    // 1. Detect overdue rent default for an active guarantee (RP-068, RP-087)
    if (action === 'DETECT_DEFAULTS') {
      if (!guaranteeId) {
        return NextResponse.json({ success: false, error: 'guaranteeId is required.' }, { status: 400 });
      }
      const g = rentProtectRepo.getGuaranteeById(guaranteeId);
      if (!g) {
        return NextResponse.json({ success: false, error: 'Guarantee not found.' }, { status: 404 });
      }
      if (auth.user.role !== 'admin' && g.ownerId !== auth.user.id) {
        return NextResponse.json({ success: false, error: 'FORBIDDEN: Access denied.' }, { status: 403 });
      }

      const invoices = await db.invoices.findMany({ propertyId: g.propertyId });
      const overdue = invoices.filter(
        inv =>
          (!invoiceId || inv.id === invoiceId) &&
          inv.unitNumber === g.unitNumber &&
          inv.status !== 'Paid' &&
          (inv.status === 'Overdue' || inv.dueDate < (referenceDate || new Date().toISOString().split('T')[0]))
      );

      const recorded: any[] = [];
      for (const inv of overdue) {
        const def = rentProtectRepo.recordDefault({
          guaranteeId: g.id,
          invoiceId: inv.id,
          ownerId: g.ownerId,
          tenantId: g.tenantId,
          amountDue: inv.totalAmount,
          amountPaid: inv.paidAmount || 0,
          dueDate: inv.dueDate
        });
        recorded.push(def);

        NotificationDispatcher.getInstance().enqueue({
          recipientId: g.ownerId,
          recipientName: 'Property Owner',
          title: 'Rent Default Detected',
          body: `Overdue rent ₹${def.outstanding_amount} detected on guarantee ${g.guaranteeNumber}.`,
          priority: 'IMPORTANT',
          category: 'RENT_INVOICE',
          idempotencyKey: `rp_default_owner:${def.id}`
        });
        NotificationDispatcher.getInstance().enqueue({
          recipientId: g.tenantId,
          recipientName: 'Tenant',
          title: 'Overdue Rent Default Recorded',
          body: `Unpaid rent ₹${def.outstanding_amount} due ${inv.dueDate} recorded under Rent Protect.`,
          priority: 'IMPORTANT',
          category: 'LEGAL_NOTICE',
          idempotencyKey: `rp_default_tenant:${def.id}`
        });
      }

      return NextResponse.json({ success: true, data: { defaults: recorded } });
    }

    // 2. Submit additional documents requested by partner (RP-079)
    if (action === 'SUBMIT_ADDITIONAL_DOCS' && claimId) {
      const claim = rentProtectRepo.getClaimById(claimId);
      if (!claim) {
        return NextResponse.json({ success: false, error: 'Claim not found.' }, { status: 404 });
      }
      if (auth.user.role !== 'admin' && claim.ownerId !== auth.user.id) {
        return NextResponse.json({ success: false, error: 'FORBIDDEN: Access denied.' }, { status: 403 });
      }
      if (!Array.isArray(evidenceUrls) || evidenceUrls.length === 0) {
        return NextResponse.json({ success: false, error: 'Additional evidence document URLs are required.' }, { status: 400 });
      }
      const updated = rentProtectRepo.updateClaim(claimId, {
        evidenceUrls: [...claim.evidenceUrls, ...evidenceUrls],
        additionalDocsRequested: null,
        status: 'UNDER_PARTNER_REVIEW'
      });
      return NextResponse.json({ success: true, data: updated });
    }

    // 3. Check SLA delay and record escalation (RP-081)
    if (action === 'CHECK_SLA') {
      const refIso = referenceDate ? new Date(referenceDate).toISOString() : new Date().toISOString();
      const claims = rentProtectRepo.listClaims(
        auth.user.role === 'owner' ? { ownerId: auth.user.id } : auth.user.role === 'admin' ? {} : { tenantId: auth.user.id }
      );
      const escalated: any[] = [];
      for (const c of claims) {
        if (['SUBMITTED', 'UNDER_PARTNER_REVIEW', 'APPROVED', 'PARTIALLY_APPROVED'].includes(c.status) && c.slaDeadlineAt && c.slaDeadlineAt < refIso) {
          const updated = rentProtectRepo.updateClaim(c.id, {
            status: 'PENDING_SETTLEMENT_ESCALATED',
            escalatedAt: refIso
          });
          escalated.push(updated);
          rentProtectRepo.logAudit(auth.user.id, auth.user.role, 'CLAIM_SETTLEMENT_SLA_ESCALATED', 'CLAIM', c.id, {
            slaDeadlineAt: c.slaDeadlineAt
          });
        }
      }
      return NextResponse.json({ success: true, data: { escalated } });
    }

    // 4. Submit new claim (RP-069..RP-075, FIN-06)
    if (!guaranteeId || claimedAmount === undefined || claimedAmount === null) {
      return NextResponse.json({ success: false, error: 'guaranteeId and claimedAmount are required.' }, { status: 400 });
    }

    const g = rentProtectRepo.getGuaranteeById(guaranteeId);
    if (!g) {
      return NextResponse.json({ success: false, error: 'Guarantee not found.' }, { status: 404 });
    }
    if (auth.user.role !== 'admin' && g.ownerId !== auth.user.id) {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: Cannot submit claim for another owner guarantee.', code: 'CROSS_TENANT_ACCESS_DENIED' },
        { status: 403 }
      );
    }

    // Evidence validation (RP-070)
    if (!Array.isArray(evidenceUrls) || evidenceUrls.length === 0) {
      return NextResponse.json(
        { success: false, error: 'EVIDENCE_REQUIRED: Please upload required supporting documents (rent ledger, notice, or proof).', code: 'EVIDENCE_REQUIRED' },
        { status: 400 }
      );
    }

    // Expired guarantee check (RP-073)
    const todayStr = new Date().toISOString().split('T')[0];
    if (g.status === 'EXPIRED' || g.status === 'TERMINATED' || g.status === 'TERMINATED_TENANT_CHANGED' || g.expiryDate < todayStr) {
      return NextResponse.json(
        { success: false, code: 'GUARANTEE_EXPIRED', error: 'Cannot file claim on an expired or terminated guarantee.' },
        { status: 422 }
      );
    }

    // Claim submission deadline check (RP-072)
    if (defaultDate) {
      const diffDays = Math.floor((Date.now() - new Date(defaultDate).getTime()) / 86400000);
      if (diffDays > CLAIM_FILING_WINDOW_DAYS) {
        return NextResponse.json(
          {
            success: false,
            code: 'CLAIM_DEADLINE_EXCEEDED',
            error: `Claim submitted ${diffDays} days after default exceeds ${CLAIM_FILING_WINDOW_DAYS}-day partner claim policy deadline.`
          },
          { status: 422 }
        );
      }
    }

    const reqAmt = Number(claimedAmount);
    if (!Number.isFinite(reqAmt) || reqAmt <= 0) {
      return NextResponse.json({ success: false, error: 'claimedAmount must be greater than ₹0.' }, { status: 400 });
    }

    // Duplicate claim check (RP-075)
    const dupClaim = rentProtectRepo.findOpenClaim(g.id, defaultId);
    if (dupClaim) {
      return NextResponse.json(
        {
          success: false,
          code: 'DUPLICATE_CLAIM',
          error: `DUPLICATE_CLAIM: An open claim (${dupClaim.id}) already exists for this guarantee.`,
          existingClaimId: dupClaim.id
        },
        { status: 409 }
      );
    }

    // Coverage cap & excess identification (RP-074, FIN-06)
    const eligibleAmount = Math.min(reqAmt, g.coverageLimit);
    const excessAmount = Math.max(0, reqAmt - g.coverageLimit);
    const slaDeadlineAt = new Date(Date.now() + 14 * 86400 * 1000).toISOString();

    const claim = rentProtectRepo.createClaim({
      guaranteeId: g.id,
      defaultId,
      ownerId: g.ownerId,
      tenantId: g.tenantId,
      propertyId: g.propertyId,
      claimedAmount: reqAmt,
      eligibleAmount,
      excessAmount,
      evidenceUrls,
      description: description || 'Rent default claim submitted to guarantee partner.',
      slaDeadlineAt
    });

    rentProtectRepo.logAudit(auth.user.id, auth.user.role, 'CLAIM_SUBMITTED', 'CLAIM', claim.id, {
      claimedAmount: reqAmt,
      eligibleAmount,
      excessAmount
    });

    NotificationDispatcher.getInstance().enqueue({
      recipientId: g.ownerId,
      recipientName: 'Property Owner',
      title: 'Rent Protect Claim Submitted',
      body: `Claim ${claim.id} submitted to ${g.partnerProvider}. Eligible cap: ₹${eligibleAmount.toLocaleString('en-IN')}.`,
      priority: 'IMPORTANT',
      category: 'LEGAL_NOTICE',
      idempotencyKey: `rp_claim_sub:${claim.id}`
    });

    return NextResponse.json({
      success: true,
      excessIdentified: excessAmount > 0,
      warning: excessAmount > 0
        ? `Claimed ₹${reqAmt.toLocaleString('en-IN')} exceeds policy limit ₹${g.coverageLimit.toLocaleString('en-IN')}; maximum eligible amount subject to policy is ₹${eligibleAmount.toLocaleString('en-IN')} (excess ₹${excessAmount.toLocaleString('en-IN')}).`
        : undefined,
      data: claim
    }, { status: 201 });
  } catch (err: any) {
    console.error('[API /api/rent-protect/claims POST] Error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
