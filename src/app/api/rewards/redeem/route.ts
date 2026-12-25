import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { getAuthenticatedUser } from '../../../../lib/security/authorization';
import { invalidateBootstrapCache } from '../../../../lib/cache/apiCache';

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Sign in required to redeem vouchers.' },
        { status: 401 }
      );
    }

    const body = await req.json();
    const userId = auth.user.id;
    const { actionType, referenceId, referenceType, description } = body;
    let points = Number(body.points);
    let voucherCode = `WISE-REDEEM-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    let matchedOfferId: string | undefined;

    if (!actionType) {
      return NextResponse.json({ success: false, error: 'actionType is required.' }, { status: 400 });
    }

    // Cross-check the exact single voucher ID against SQLite merchant_offers
    if (actionType === 'REDEMPTION_MERCHANT_VOUCHER') {
      if (!referenceId) {
        return NextResponse.json({ success: false, error: 'Specific voucher ID (referenceId) is required.' }, { status: 400 });
      }
      const offers = await db.rewards.getOffers();
      const offer = offers.find(o => o.id === referenceId);
      if (!offer) {
        return NextResponse.json({ success: false, error: 'Voucher not found or no longer active in database.' }, { status: 404 });
      }
      // Prevent redeeming the exact same voucher ID twice for the same user
      const ledger = await db.rewards.getLedger(userId);
      const alreadyRedeemed = ledger.some(
        l => l.referenceId === offer.id && l.points < 0
      );
      if (alreadyRedeemed) {
        return NextResponse.json(
          { success: false, error: `You have already redeemed "${offer.offerTitle}" (Voucher ID: ${offer.id}).` },
          { status: 409 }
        );
      }
      points = offer.pointsRequired;
      voucherCode = offer.voucherCode;
      matchedOfferId = offer.id;
    }

    if (!Number.isFinite(points) || points <= 0) {
      return NextResponse.json({ success: false, error: 'Points must be greater than 0.' }, { status: 400 });
    }

    const result = await db.rewards.redeemPoints({
      userId,
      actionType,
      points,
      referenceId: matchedOfferId || referenceId,
      referenceType: referenceType || 'VOUCHER',
      description: description || `Redemption of ${points} WisePoints`
    });

    if (!result.success) {
      return NextResponse.json({ success: false, error: result.error }, { status: 422 });
    }

    invalidateBootstrapCache();
    return NextResponse.json({
      success: true,
      message: `Successfully redeemed ${points} WisePoints for voucher ${voucherCode}!`,
      data: {
        newBalance: result.newBalance,
        ledgerEntry: result.entry,
        voucherCode,
        voucherId: matchedOfferId || referenceId
      }
    });
  } catch (err: any) {
    console.error('[API /api/rewards/redeem POST] Error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
