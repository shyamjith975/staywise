import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../lib/db';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const token = String(searchParams.get('token') || '').trim();
    if (!token) {
      return NextResponse.json({ success: false, error: 'Invite token is required.' }, { status: 400 });
    }
    const invite = await db.delegates.findByToken(token);
    if (!invite) {
      return NextResponse.json({ success: false, error: 'Invalid or expired invite link.' }, { status: 404 });
    }
    return NextResponse.json({
      success: true,
      data: {
        name: invite.name,
        email: invite.email,
        phone: invite.phone,
        role: invite.role,
        ownerName: invite.ownerName,
        permissions: invite.permissions,
        status: invite.status
      }
    });
  } catch (error) {
    console.error('[API GET /api/delegates/accept] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to verify invite.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const token = String(body.token || '').trim();
    const password = String(body.password || '');
    const confirmPassword = String(body.confirmPassword || '');

    if (!token) {
      return NextResponse.json({ success: false, error: 'Invite token is required.' }, { status: 400 });
    }
    if (password.length < 6) {
      return NextResponse.json({ success: false, error: 'Password must be at least 6 characters.' }, { status: 400 });
    }
    if (confirmPassword && password !== confirmPassword) {
      return NextResponse.json({ success: false, error: 'Passwords do not match.' }, { status: 400 });
    }

    const invite = await db.delegates.findByToken(token);
    if (!invite) {
      return NextResponse.json({ success: false, error: 'Invalid or expired invite link.' }, { status: 404 });
    }
    if (invite.status === 'Active' && invite.acceptedUserId) {
      return NextResponse.json(
        { success: false, error: 'This invite has already been used. Please sign in with your email and password.' },
        { status: 409 }
      );
    }

    const existingUser = await db.users.findByEmail(invite.email);
    let userId: string;
    if (existingUser) {
      userId = existingUser.id;
    } else {
      const createdUser = await db.users.create({
        email: invite.email,
        password,
        name: invite.name,
        role: 'manager',
        roleLabel: invite.role || 'Property Manager',
        avatar: '🧑‍💼',
        title: `${invite.role} (${invite.ownerName || 'Owner Delegate'})`,
        description: `Authorized permissions: ${(invite.permissions || []).join(', ') || 'Standard Operations'}`,
        phone: invite.phone || undefined
      });
      userId = createdUser.id;
    }

    await db.delegates.markAccepted(invite.id, userId);

    return NextResponse.json({
      success: true,
      message: 'Account created! You can now sign in with your email and password.',
      email: invite.email,
      role: 'manager'
    }, { status: 201 });
  } catch (error) {
    console.error('[API POST /api/delegates/accept] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to accept delegate invite.' }, { status: 500 });
  }
}
