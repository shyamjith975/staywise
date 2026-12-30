import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { getAuthenticatedUser } from '../../../../lib/security/authorization';
import { invalidateBootstrapCache } from '../../../../lib/cache/apiCache';

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth || auth.user.role !== 'admin') {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: Only Staywise Admin can trigger Auto-SLA move-out settlement.' },
        { status: 403 }
      );
    }

    const nowMs = Date.now();
    const allReqs = await db.tenantConnections.findMany();
    const overdue = allReqs.filter(r => {
      if (r.status !== 'MOVE_OUT_PENDING') return false;
      if (r.moveOutDeadlineAt) {
        const deadlineMs = Date.parse(r.moveOutDeadlineAt);
        if (Number.isFinite(deadlineMs) && deadlineMs <= nowMs) return true;
      }
      if (r.moveOutRequestedAt) {
        const reqMs = Date.parse(r.moveOutRequestedAt);
        if (Number.isFinite(reqMs) && nowMs - reqMs >= 7 * 24 * 60 * 60 * 1000) return true;
      }
      return false;
    });

    const receipts: any[] = [];
    for (const r of overdue) {
      const outcome = await db.tenantConnections.completeMoveOut(r.id, {
        moveOutDate: r.moveOutDate || new Date().toISOString().split('T')[0],
        settledBy: 'AUTO_SLA_EXPIRY',
        refundDestination: r.refundDestination
      });
      if (outcome.settled && outcome.receipt) {
        receipts.push(outcome.receipt);
      }
    }

    invalidateBootstrapCache();

    return NextResponse.json({
      success: true,
      settledCount: receipts.length,
      receipts,
      message:
        receipts.length > 0
          ? `Auto-SLA settled ${receipts.length} overdue move-out request(s) and released escrow refunds.`
          : 'No overdue move-out requests have passed the 7-day owner response SLA.'
    });
  } catch (error) {
    console.error('[API /api/tenant-connections/moveout-auto-settle] POST Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to auto-settle overdue move-out requests.' }, { status: 500 });
  }
}
