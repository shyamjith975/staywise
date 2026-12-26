import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../lib/db';
import { getAuthenticatedUser } from '../../../lib/security/authorization';
import { invalidateBootstrapCache } from '../../../lib/cache/apiCache';
import { validateReferralPayload } from '../../../lib/validation';

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Sign in required to view referrals.' },
        { status: 401 }
      );
    }

    if (auth.user.role === 'admin' || auth.user.role === 'manager') {
      const referrals = await db.referrals.findMany();
      return NextResponse.json({ success: true, data: referrals, count: referrals.length }, { headers: { 'Cache-Control': 'no-store' } });
    }

    const all = await db.referrals.findMany();
    const isDemoUser = auth.user.id === 'user-owner-vikram' || auth.user.id === 'user-tenant-shyam';
    const data = all.filter(r =>
      r.referrerUserId === auth.user.id ||
      (isDemoUser && !r.referrerUserId)
    );
    return NextResponse.json({ success: true, data, count: data.length }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[API /api/referrals GET] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to retrieve referral records' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Sign in required to submit referrals.' },
        { status: 401 }
      );
    }

    const rawBody = await req.json();
    const validation = validateReferralPayload(rawBody);
    if (!validation.isValid) {
      return NextResponse.json(
        {
          success: false,
          error: validation.errors[0]?.message || 'Invalid referral payload',
          validationErrors: validation.errors
        },
        { status: 400 }
      );
    }

    const created = await db.referrals.create({
      ...validation.sanitizedData!,
      referrerUserId: auth.user.id,
      referrerName: auth.user.name,
      referrerRole: auth.user.role,
      referredEmail: rawBody.referredEmail ? String(rawBody.referredEmail).trim() : undefined,
      referredPhone: rawBody.referredPhone ? String(rawBody.referredPhone).trim() : undefined,
      status: 'Pending'
    });

    invalidateBootstrapCache();
    return NextResponse.json({
      success: true,
      data: created,
      message: `Referral submitted for ${created.referredName} and synced with Admin.`
    }, { status: 201 });
  } catch (error) {
    console.error('[API /api/referrals POST] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to create referral record' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Sign in required.' }, { status: 401 });
    }
    if (auth.user.role !== 'admin') {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: Only Admin can approve or mark referral payouts.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const id = String(body.id || '').trim();
    const status = String(body.status || '').trim() as any;
    if (!id || !status) {
      return NextResponse.json({ success: false, error: 'Referral id and status are required.' }, { status: 400 });
    }

    const updated = await db.referrals.updateStatus(id, status);
    if (!updated) {
      return NextResponse.json({ success: false, error: 'Referral record not found.' }, { status: 404 });
    }
    invalidateBootstrapCache();
    return NextResponse.json({ success: true, data: updated, message: `Referral marked ${status}.` });
  } catch (error) {
    console.error('[API /api/referrals PATCH] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to update referral status' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Sign in required.' }, { status: 401 });
    }
    const { searchParams } = new URL(req.url);
    const id = String(searchParams.get('id') || '').trim();
    if (!id) {
      return NextResponse.json({ success: false, error: 'Referral id is required.' }, { status: 400 });
    }
    const existing = await db.referrals.findById(id);
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Referral not found.' }, { status: 404 });
    }
    if (auth.user.role !== 'admin' && existing.referrerUserId !== auth.user.id) {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: You can only remove your own referral.' }, { status: 403 });
    }
    await db.referrals.delete(id);
    invalidateBootstrapCache();
    return NextResponse.json({ success: true, message: 'Referral deleted.' });
  } catch (error) {
    console.error('[API /api/referrals DELETE] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to delete referral' }, { status: 500 });
  }
}
