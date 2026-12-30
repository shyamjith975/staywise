import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../lib/db';
import { getAuthenticatedUser } from '../../../lib/security/authorization';

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Sign in required.' }, { status: 401 });
    }
    if (!['owner', 'manager', 'admin'].includes(auth.user.role)) {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: Unauthorized.' }, { status: 403 });
    }

    const origin = req.headers.get('origin') || req.nextUrl.origin || '';
    const invites = auth.user.role === 'admin'
      ? await db.delegates.findMany()
      : await db.delegates.findMany({ ownerId: auth.user.id });

    const data = invites.map(d => ({
      ...d,
      inviteUrl: `${origin}/invite/delegate?token=${d.token}`
    }));
    return NextResponse.json({ success: true, data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[API GET /api/delegates] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to load delegates.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Sign in required.' }, { status: 401 });
    }
    if (!['owner', 'admin'].includes(auth.user.role)) {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: Only owners can invite delegates.' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const phone = String(body.phone || '').trim();
    const role = String(body.role || 'Property Manager').trim();
    const permissions = Array.isArray(body.permissions) ? body.permissions.map(String) : [];

    if (name.length < 2) {
      return NextResponse.json({ success: false, error: 'Full name is required.' }, { status: 400 });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ success: false, error: 'Please provide a valid email address.' }, { status: 400 });
    }

    const created = await db.delegates.create({
      ownerId: auth.user.id,
      ownerName: auth.user.name,
      name,
      email,
      phone,
      role,
      permissions
    });

    const origin = req.headers.get('origin') || req.nextUrl.origin || '';
    const inviteUrl = `${origin}/invite/delegate?token=${created!.token}`;

    return NextResponse.json({
      success: true,
      message: `Delegate invite created for ${name}. Share the link so they can set their password & sign in.`,
      data: { ...created, inviteUrl }
    }, { status: 201 });
  } catch (error) {
    console.error('[API POST /api/delegates] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to create delegate invite.' }, { status: 500 });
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
    if (!id) return NextResponse.json({ success: false, error: 'Invite id is required.' }, { status: 400 });
    const existing = await db.delegates.findById(id);
    if (!existing) return NextResponse.json({ success: false, error: 'Invite not found.' }, { status: 404 });
    if (auth.user.role !== 'admin' && existing.ownerId !== auth.user.id) {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: Unauthorized.' }, { status: 403 });
    }
    await db.delegates.delete(id);
    return NextResponse.json({ success: true, message: 'Delegate invite removed.' });
  } catch (error) {
    console.error('[API DELETE /api/delegates] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to remove delegate.' }, { status: 500 });
  }
}
