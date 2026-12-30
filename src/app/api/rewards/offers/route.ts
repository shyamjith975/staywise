import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { getAuthenticatedUser } from '../../../../lib/security/authorization';
import { invalidateBootstrapCache } from '../../../../lib/cache/apiCache';

export async function GET() {
  try {
    const offers = await db.rewards.getOffers();
    return NextResponse.json({ success: true, data: offers }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[API GET /api/rewards/offers] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to load voucher offers.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Sign in required.' }, { status: 401 });
    }
    if (auth.user.role !== 'admin') {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: Only Admin can add partner vouchers.' },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const partnerName = String(body.partnerName || '').trim();
    const offerTitle = String(body.offerTitle || '').trim();
    const voucherCode = String(body.voucherCode || '').trim().toUpperCase();
    const pointsRequired = Number(body.pointsRequired);

    if (partnerName.length < 2 || offerTitle.length < 2 || voucherCode.length < 3) {
      return NextResponse.json(
        { success: false, error: 'Partner name, offer title, and voucher code (min 3 chars) are required.' },
        { status: 400 }
      );
    }
    if (!Number.isFinite(pointsRequired) || pointsRequired <= 0) {
      return NextResponse.json({ success: false, error: 'Points required must be greater than 0.' }, { status: 400 });
    }

    // Cross-check duplicate voucher code in SQLite
    const existing = await db.rewards.getOffers();
    if (existing.some(o => o.voucherCode.toUpperCase() === voucherCode)) {
      return NextResponse.json(
        { success: false, code: 'DUPLICATE_VOUCHER_CODE', error: `Voucher code "${voucherCode}" already exists in database.` },
        { status: 409 }
      );
    }

    const created = await db.rewards.createOffer({
      partnerName,
      category: String(body.category || 'Partner Voucher').trim(),
      offerTitle,
      discountDescription: String(body.discountDescription || offerTitle).trim(),
      pointsRequired,
      voucherCode,
      terms: body.terms ? String(body.terms).trim() : undefined,
      expiryDate: body.expiryDate ? String(body.expiryDate).trim() : undefined
    });

    invalidateBootstrapCache();
    return NextResponse.json({ success: true, message: `Voucher "${voucherCode}" added.`, data: created }, { status: 201 });
  } catch (error) {
    console.error('[API POST /api/rewards/offers] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to add partner voucher.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Sign in required.' }, { status: 401 });
    }
    if (auth.user.role !== 'admin') {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: Only Admin can remove partner vouchers.' }, { status: 403 });
    }
    const { searchParams } = new URL(req.url);
    const id = String(searchParams.get('id') || '').trim();
    if (!id) return NextResponse.json({ success: false, error: 'Offer id is required.' }, { status: 400 });
    const deleted = await db.rewards.deleteOffer(id);
    if (!deleted) return NextResponse.json({ success: false, error: 'Voucher not found.' }, { status: 404 });
    invalidateBootstrapCache();
    return NextResponse.json({ success: true, message: 'Voucher removed from database.' });
  } catch (error) {
    console.error('[API DELETE /api/rewards/offers] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to delete voucher.' }, { status: 500 });
  }
}
