import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { getAuthenticatedUser } from '../../../../lib/security/authorization';
import { invalidateBootstrapCache } from '../../../../lib/cache/apiCache';

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Sign in required.' }, { status: 401 });
    }
    if (auth.user.role === 'admin' || auth.user.role === 'manager') {
      const data = await db.commercial.getVisitors();
      return NextResponse.json({ success: true, data }, { headers: { 'Cache-Control': 'no-store' } });
    }
    const ownerProps = await db.properties.findMany({ ownerId: auth.user.id });
    const data = await db.commercial.getVisitors({
      ownerId: auth.user.id,
      propertyIds: ownerProps.map(p => p.id)
    });
    return NextResponse.json({ success: true, data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[API /api/commercial/visitors] GET Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to load visitors' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Sign in required.' }, { status: 401 });
    }
    if (!['owner', 'manager', 'admin'].includes(auth.user.role)) {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: Unauthorized to issue visitor passes.' }, { status: 403 });
    }

    const body = await req.json();
    const visitor = await db.commercial.createVisitor({
      ...body,
      ownerId: body.ownerId || auth.user.id
    });
    invalidateBootstrapCache();
    return NextResponse.json({ success: true, data: visitor }, { status: 201 });
  } catch (error) {
    console.error('[API /api/commercial/visitors] POST Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to record visitor' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Sign in required.' }, { status: 401 });
    }
    const body = await req.json();
    const id = String(body.id || '').trim();
    if (!id) {
      return NextResponse.json({ success: false, error: 'Visitor pass id is required.' }, { status: 400 });
    }
    const existing = await db.commercial.getVisitorById(id);
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Visitor pass not found.' }, { status: 404 });
    }
    if (auth.user.role === 'owner' && existing.ownerId && existing.ownerId !== auth.user.id) {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: You do not own this visitor pass.' }, { status: 403 });
    }
    const updated = await db.commercial.checkoutVisitor(id);
    invalidateBootstrapCache();
    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error('[API /api/commercial/visitors] PATCH Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to update visitor pass' }, { status: 500 });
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
      return NextResponse.json({ success: false, error: 'Visitor pass id is required.' }, { status: 400 });
    }
    const existing = await db.commercial.getVisitorById(id);
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Visitor pass not found.' }, { status: 404 });
    }
    if (auth.user.role === 'owner' && existing.ownerId && existing.ownerId !== auth.user.id) {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: You do not own this visitor pass.' }, { status: 403 });
    }
    await db.commercial.deleteVisitor(id);
    invalidateBootstrapCache();
    return NextResponse.json({ success: true, message: 'Visitor pass deleted.' });
  } catch (error) {
    console.error('[API /api/commercial/visitors] DELETE Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to delete visitor pass' }, { status: 500 });
  }
}
