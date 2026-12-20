import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { requireRole } from '../../../../lib/security/authorization';
import { rentProtectRepo } from '../../../../lib/rent-protect/repository';

export async function GET(req: NextRequest) {
  try {
    const { auth, errorResponse } = await requireRole(req, ['admin']);
    if (errorResponse || !auth) return errorResponse!;

    const searchId = req.nextUrl.searchParams.get('searchId') || undefined;
    const status = req.nextUrl.searchParams.get('status') || undefined;
    const format = req.nextUrl.searchParams.get('format') || 'json';

    const applications = rentProtectRepo.listApplications({ searchId, status });
    const guarantees = rentProtectRepo.listGuarantees();
    const claims = rentProtectRepo.listClaims();
    const defaults = rentProtectRepo.listDefaults();
    const auditLogs = rentProtectRepo.listAuditLogs(200);

    if (format === 'csv') {
      const header = 'ApplicationId,OwnerId,TenantId,PropertyId,UnitNumber,MonthlyRent,MaxCover,Status,PartnerDecision,CreatedAt';
      const rows = applications.map(a =>
        [a.id, a.ownerId, a.tenantId, a.propertyId, a.unitNumber, a.monthlyRent, a.maxCoverAmount, a.status, a.partnerDecision || '', a.createdAt]
          .map(v => `"${String(v).replace(/"/g, '""')}"`)
          .join(',')
      );
      const csv = [header, ...rows].join('\n');
      return new NextResponse(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="rent-protect-report.csv"'
        }
      });
    }

    return NextResponse.json({
      success: true,
      data: {
        applications,
        guarantees,
        claims,
        defaults,
        auditLogs
      }
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { auth, errorResponse } = await requireRole(req, ['admin']);
    if (errorResponse || !auth) return errorResponse!;

    const body = await req.json();
    const { action, userId, applicationId } = body;

    // Governance protection (RP-096)
    if (action === 'OVERRIDE_PARTNER_DECISION' || action === 'FORCE_APPROVE') {
      rentProtectRepo.logAudit(auth.user.id, auth.user.role, 'ADMIN_PARTNER_OVERRIDE_BLOCKED', 'APPLICATION', applicationId || 'unknown', body);
      return NextResponse.json(
        {
          success: false,
          code: 'PARTNER_DECISION_IMMUTABLE',
          error: 'FORBIDDEN: Administrators cannot falsify or override third-party guarantee partner decisions.'
        },
        { status: 403 }
      );
    }

    // Account suspension / reactivation (RP-097)
    if ((action === 'SUSPEND_USER' || action === 'ACTIVATE_USER') && userId) {
      const nextStatus = action === 'SUSPEND_USER' ? 'SUSPENDED' : 'ACTIVE';
      const updated = await db.users.setStatus(userId, nextStatus);
      if (!updated) {
        return NextResponse.json({ success: false, error: 'User not found.' }, { status: 404 });
      }
      rentProtectRepo.logAudit(auth.user.id, auth.user.role, `USER_${nextStatus}`, 'USER', userId, {});
      return NextResponse.json({
        success: true,
        message: `User ${userId} status updated to ${nextStatus}.`,
        status: nextStatus
      });
    }

    return NextResponse.json({ success: false, error: 'Unsupported admin action.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
