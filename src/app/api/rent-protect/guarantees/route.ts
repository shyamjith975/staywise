import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { getAuthenticatedUser } from '../../../../lib/security/authorization';
import { rentProtectRepo } from '../../../../lib/rent-protect/repository';
import { NotificationDispatcher } from '../../../../lib/notifications/notificationDispatcher';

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
        return NextResponse.json({ success: false, error: 'FORBIDDEN: Cross-owner access denied.' }, { status: 403 });
      }
      return NextResponse.json({ success: true, data: rentProtectRepo.listGuarantees({ ownerId: auth.user.id }) });
    }
    if (auth.user.role === 'tenant') {
      if (reqTenantId && reqTenantId !== auth.user.id) {
        return NextResponse.json({ success: false, error: 'FORBIDDEN: Cross-tenant access denied.' }, { status: 403 });
      }
      return NextResponse.json({ success: true, data: rentProtectRepo.listGuarantees({ tenantId: auth.user.id }) });
    }
    if (auth.user.role === 'admin') {
      return NextResponse.json({ success: true, data: rentProtectRepo.listGuarantees({ ownerId: reqOwnerId, tenantId: reqTenantId }) });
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
    const { action, guaranteeId, newExpiryDate, newMonthlyRent, newTenantId, referenceDate } = body;

    // Expiry scan across guarantees (RP-065, RP-086)
    if (action === 'CHECK_EXPIRY') {
      const today = referenceDate ? String(referenceDate) : new Date().toISOString().split('T')[0];
      const all = rentProtectRepo.listGuarantees(
        auth.user.role === 'owner' ? { ownerId: auth.user.id } : auth.user.role === 'tenant' ? { tenantId: auth.user.id } : undefined
      );
      const expired: any[] = [];
      const approaching: any[] = [];
      const todayMs = new Date(today).getTime();

      for (const g of all) {
        if (g.status !== 'ACTIVE') continue;
        const expMs = new Date(g.expiryDate).getTime();
        const daysLeft = Math.ceil((expMs - todayMs) / 86400000);
        if (daysLeft <= 0) {
          const updated = rentProtectRepo.updateGuarantee(g.id, { status: 'EXPIRED' });
          expired.push(updated);
          NotificationDispatcher.getInstance().enqueue({
            recipientId: g.ownerId,
            recipientName: 'Property Owner',
            title: 'Rent Protect Guarantee Expired',
            body: `Guarantee ${g.guaranteeNumber} reached expiry on ${g.expiryDate}.`,
            priority: 'IMPORTANT',
            category: 'LEGAL_NOTICE',
            idempotencyKey: `rp_expired:${g.id}`
          });
        } else if (daysLeft <= 30) {
          approaching.push({ ...g, daysLeft });
          NotificationDispatcher.getInstance().enqueue({
            recipientId: g.ownerId,
            recipientName: 'Property Owner',
            title: 'Rent Protect Guarantee Approaching Expiry',
            body: `Guarantee ${g.guaranteeNumber} expires in ${daysLeft} days (${g.expiryDate}).`,
            priority: 'IMPORTANT',
            category: 'RENT_INVOICE',
            idempotencyKey: `rp_exp_remind:${g.id}:${daysLeft <= 7 ? '7d' : '30d'}`
          });
        }
      }

      return NextResponse.json({
        success: true,
        data: { expired, approaching }
      });
    }

    if (!guaranteeId) {
      return NextResponse.json({ success: false, error: 'guaranteeId is required.' }, { status: 400 });
    }
    const g = rentProtectRepo.getGuaranteeById(guaranteeId);
    if (!g) {
      return NextResponse.json({ success: false, error: 'Guarantee not found.' }, { status: 404 });
    }
    if (auth.user.role !== 'admin' && g.ownerId !== auth.user.id) {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: Only property owner or admin can manage lease lifecycle.' }, { status: 403 });
    }

    // Lease renewed -> check guarantee renewal requirement (RP-063)
    if (action === 'RENEW_LEASE') {
      const updated = rentProtectRepo.updateGuarantee(g.id, {
        renewalStatus: 'RENEWAL_REASSESSMENT_REQUIRED',
        expiryDate: newExpiryDate ? String(newExpiryDate) : g.expiryDate
      });
      rentProtectRepo.logAudit(auth.user.id, auth.user.role, 'LEASE_RENEWAL_CHECK', 'GUARANTEE', g.id, { newExpiryDate });
      return NextResponse.json({
        success: true,
        renewalCheckRequired: true,
        message: 'Lease renewal recorded; partner guarantee renewal reassessment triggered.',
        data: updated
      });
    }

    // Lease terminated -> update guarantee status per partner rules (RP-064)
    if (action === 'TERMINATE_LEASE') {
      const updated = rentProtectRepo.updateGuarantee(g.id, {
        status: 'TERMINATED',
        terminatedAt: new Date().toISOString()
      });
      rentProtectRepo.logAudit(auth.user.id, auth.user.role, 'LEASE_TERMINATED_GUARANTEE_CLOSED', 'GUARANTEE', g.id, {});
      return NextResponse.json({
        success: true,
        message: 'Lease terminated and guarantee updated to TERMINATED per partner rules.',
        data: updated
      });
    }

    // Owner changes rent amount -> partner reassessment rules applied (RP-066)
    if (action === 'CHANGE_RENT') {
      const nextRent = Number(newMonthlyRent);
      if (!Number.isFinite(nextRent) || nextRent <= 0) {
        return NextResponse.json({ success: false, error: 'Valid positive newMonthlyRent is required.' }, { status: 400 });
      }
      const updated = rentProtectRepo.updateGuarantee(g.id, {
        monthlyRent: nextRent,
        reassessmentRequired: true,
        status: 'REASSESSMENT_REQUIRED'
      });
      rentProtectRepo.logAudit(auth.user.id, auth.user.role, 'RENT_CHANGED_REASSESSMENT_TRIGGERED', 'GUARANTEE', g.id, {
        previousRent: g.monthlyRent,
        newRent: nextRent
      });
      return NextResponse.json({
        success: true,
        reassessmentRequired: true,
        message: 'Rent changed; guarantee marked REASSESSMENT_REQUIRED per partner rules.',
        data: updated
      });
    }

    // Owner changes tenant -> existing guarantee MUST NOT automatically transfer (RP-067)
    if (action === 'CHANGE_TENANT') {
      if (!newTenantId || newTenantId === g.tenantId) {
        return NextResponse.json({ success: false, error: 'A different newTenantId is required.' }, { status: 400 });
      }
      const updated = rentProtectRepo.updateGuarantee(g.id, {
        status: 'TERMINATED_TENANT_CHANGED',
        terminatedAt: new Date().toISOString()
      });
      rentProtectRepo.logAudit(auth.user.id, auth.user.role, 'TENANT_CHANGED_GUARANTEE_DETACHED', 'GUARANTEE', g.id, {
        previousTenantId: g.tenantId,
        attemptedNewTenantId: newTenantId
      });
      return NextResponse.json({
        success: true,
        transferred: false,
        message: 'Existing guarantee terminated and NOT transferred to new tenant; new application required.',
        data: updated
      });
    }

    return NextResponse.json({ success: false, error: 'Unsupported guarantee lifecycle action.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE() {
  return NextResponse.json(
    { success: false, code: 'AUDIT_TRAIL_IMMUTABLE', error: 'FORBIDDEN: Guarantees cannot be deleted.' },
    { status: 403 }
  );
}
