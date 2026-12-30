import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { getAuthenticatedUser } from '../../../../lib/security/authorization';
import { invalidateBootstrapCache } from '../../../../lib/cache/apiCache';

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Please sign in to escalate a move-out dispute.' },
        { status: 401 }
      );
    }

    const body = await req.json();
    const requestId = String(body.id || body.requestId || '').trim();
    const note = String(body.reason || body.note || '').trim();

    if (!requestId) {
      return NextResponse.json(
        { success: false, error: 'Move-out connection request ID is required.' },
        { status: 400 }
      );
    }

    const allReqs = await db.tenantConnections.findMany();
    const target = allReqs.find(r => r.id === requestId);
    if (!target) {
      return NextResponse.json(
        { success: false, error: 'Move-out request not found.' },
        { status: 404 }
      );
    }

    const isTenant =
      target.tenantUserId === auth.user.id ||
      (target.tenantEmail && target.tenantEmail.toLowerCase() === auth.user.email.toLowerCase());
    if (!isTenant && auth.user.role !== 'admin') {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: Only the resident or Staywise Admin may escalate this move-out request.' },
        { status: 403 }
      );
    }

    if (target.status !== 'MOVE_OUT_PENDING') {
      return NextResponse.json(
        { success: false, error: 'Only pending move-out requests can be escalated for escrow arbitration.' },
        { status: 400 }
      );
    }

    const result = await db.tenantConnections.escalateMoveOut(requestId, note);
    invalidateBootstrapCache();

    return NextResponse.json({
      success: true,
      alreadyEscalated: Boolean(result?.alreadyEscalated),
      disputeId: result?.disputeId,
      message: result?.alreadyEscalated
        ? 'This move-out request is already escalated to Staywise Admin escrow review.'
        : 'Escalated to Staywise Admin. Your deposit refund is protected in escrow and you may connect to a new Staywise owner right away.'
    });
  } catch (error) {
    console.error('[API /api/tenant-connections/escalate-moveout] POST Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to escalate move-out dispute.' }, { status: 500 });
  }
}
