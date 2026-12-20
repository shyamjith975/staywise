import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '../../../../../lib/security/authorization';
import { rentProtectRepo } from '../../../../../lib/rent-protect/repository';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Authentication required.' }, { status: 401 });
    }

    const { id } = await params;
    const app = rentProtectRepo.getApplicationById(id);
    if (!app) {
      return NextResponse.json({ success: false, error: 'Application not found.' }, { status: 404 });
    }

    if (auth.user.role !== 'admin' && app.ownerId !== auth.user.id && app.tenantId !== auth.user.id) {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: Access denied.' }, { status: 403 });
    }

    return NextResponse.json({ success: true, data: app });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Authentication required.' }, { status: 401 });
    }

    const { id } = await params;
    const existing = rentProtectRepo.getApplicationById(id);
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Application not found.' }, { status: 404 });
    }

    if (auth.user.role !== 'admin' && existing.ownerId !== auth.user.id && existing.tenantId !== auth.user.id) {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: Access denied.' }, { status: 403 });
    }

    const body = await req.json();

    // Governance Guard (RP-096): Nobody (not even Admin) can falsify/override partner approval decisions
    if (body.partnerDecision !== undefined || body.status === 'APPROVED' || body.status === 'REJECTED') {
      rentProtectRepo.logAudit(auth.user.id, auth.user.role, 'PARTNER_DECISION_OVERRIDE_BLOCKED', 'APPLICATION', id, {
        attemptedDecision: body.partnerDecision || body.status
      });
      return NextResponse.json(
        {
          success: false,
          code: 'PARTNER_DECISION_IMMUTABLE',
          error: 'FORBIDDEN: Partner underwriting decisions cannot be manually overridden or falsified.'
        },
        { status: 403 }
      );
    }

    // Post-approval modification triggers mandatory reassessment (RP-039)
    const rentChanged = body.monthlyRent !== undefined && Number(body.monthlyRent) !== existing.monthlyRent;
    const leaseChanged = body.leaseEnd !== undefined && String(body.leaseEnd) !== existing.leaseEnd;

    if (existing.status === 'APPROVED' && (rentChanged || leaseChanged)) {
      const nextRent = rentChanged ? Number(body.monthlyRent) : existing.monthlyRent;
      if (!Number.isFinite(nextRent) || nextRent <= 0) {
        return NextResponse.json({ success: false, error: 'Monthly rent must be positive.' }, { status: 400 });
      }
      const updated = rentProtectRepo.updateApplication(id, {
        monthlyRent: nextRent,
        maxCoverAmount: nextRent * existing.proposedGuaranteeMonths,
        leaseEnd: leaseChanged ? String(body.leaseEnd) : existing.leaseEnd,
        partnerDecisionLocked: false,
        status: 'REASSESSMENT_REQUIRED'
      });

      rentProtectRepo.logAudit(auth.user.id, auth.user.role, 'POST_APPROVAL_MODIFICATION_REASSESSMENT', 'APPLICATION', id, {
        previousRent: existing.monthlyRent,
        nextRent
      });

      return NextResponse.json({
        success: true,
        reassessmentRequired: true,
        message: 'Application modified after approval. Partner reassessment is required before issuance.',
        data: updated
      });
    }

    return NextResponse.json({ success: true, data: existing });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE() {
  return NextResponse.json(
    {
      success: false,
      code: 'AUDIT_TRAIL_IMMUTABLE',
      error: 'FORBIDDEN: Financial guarantee applications cannot be deleted; audit history is immutable.'
    },
    { status: 403 }
  );
}
