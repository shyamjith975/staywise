import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../lib/db';
import { getAuthenticatedUser } from '../../../lib/security/authorization';
import { invalidateBootstrapCache } from '../../../lib/cache/apiCache';

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Sign in required to view maintenance requests.' },
        { status: 401 }
      );
    }

    const allTickets = await db.tickets.findMany();

    if (auth.user.role === 'admin' || auth.user.role === 'manager') {
      return NextResponse.json({ success: true, count: allTickets.length, data: allTickets }, { headers: { 'Cache-Control': 'no-store' } });
    }

    if (auth.user.role === 'tenant') {
      const allTenants = await db.tenants.findMany();
      const myTenancies = allTenants.filter(
        t => t.userId === auth.user.id || (auth.user.email && t.email.toLowerCase() === auth.user.email.toLowerCase())
      );
      const data = allTickets.filter(t =>
        myTenancies.some(ut =>
          ut.propertyId === t.propertyId &&
          (ut.unitNumber || '').trim().toLowerCase() === (t.unitNumber || '').trim().toLowerCase()
        ) ||
        (auth.user.name && t.tenantName?.toLowerCase().includes(auth.user.name.toLowerCase()))
      );
      return NextResponse.json({ success: true, count: data.length, data }, { headers: { 'Cache-Control': 'no-store' } });
    }

    // Owner: strictly tickets for properties owned by this user
    const ownerProps = await db.properties.findMany({ ownerId: auth.user.id });
    const ownerPropIds = ownerProps.map(p => p.id);
    const ownerPropNames = ownerProps.map(p => p.name.toLowerCase());
    const data = allTickets.filter(
      t => ownerPropIds.includes(t.propertyId) || (t.propertyName && ownerPropNames.includes(t.propertyName.toLowerCase()))
    );
    return NextResponse.json({ success: true, count: data.length, data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[API /api/tickets] GET Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to fetch tickets' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Sign in required to raise a maintenance request.' },
        { status: 401 }
      );
    }

    // Only tenants can raise maintenance issues!
    if (auth.user.role !== 'tenant') {
      return NextResponse.json(
        {
          success: false,
          code: 'TENANTS_ONLY_RAISE_ISSUE',
          error: 'Only tenants can raise maintenance requests. Owners & managers review and mark requests completed.'
        },
        { status: 403 }
      );
    }

    const body = await req.json();
    const title = String(body.title || '').trim();
    const description = String(body.description || '').trim();
    if (title.length < 2) {
      return NextResponse.json({ success: false, error: 'Please provide an issue title.' }, { status: 400 });
    }
    if (description.length < 2) {
      return NextResponse.json({ success: false, error: 'Please describe the issue.' }, { status: 400 });
    }

    // Cross-check tenant's real tenancy in SQLite
    const allTenants = await db.tenants.findMany();
    const myTenancy = allTenants.find(
      t =>
        t.status !== 'Moved Out' &&
        (t.userId === auth.user.id || (auth.user.email && t.email.toLowerCase() === auth.user.email.toLowerCase()))
    );
    const property = myTenancy?.propertyId ? await db.properties.findById(myTenancy.propertyId) : null;

    const propertyId = myTenancy?.propertyId || String(body.propertyId || '').trim();
    const propertyName = property?.name || myTenancy?.propertyName || String(body.propertyName || '').trim();
    const unitNumber = myTenancy?.unitNumber || String(body.unitNumber || 'General').trim();
    const tenantName = myTenancy?.name || auth.user.name || 'Tenant';

    if (!propertyId) {
      return NextResponse.json(
        { success: false, error: 'You must be connected to a property before raising a maintenance request.' },
        { status: 400 }
      );
    }

    const newTicket = await db.tickets.create({
      id: body.id || `tkt-${Date.now()}`,
      ticketNumber: body.ticketNumber || `TKT-${Math.floor(1000 + Math.random() * 9000)}`,
      propertyId,
      propertyName,
      unitNumber,
      tenantName,
      category: body.category || 'Other',
      title,
      description,
      priority: body.priority || 'Medium',
      status: 'Triaged',
      estimatedCost: Number(body.estimatedCost) || 0,
      requiresOwnerApproval: (Number(body.estimatedCost) || 0) > 2000,
      ownerApproved: (Number(body.estimatedCost) || 0) <= 2000,
      createdAt: new Date().toISOString()
    });

    invalidateBootstrapCache();

    return NextResponse.json({ success: true, data: newTicket }, { status: 201 });
  } catch (error) {
    console.error('[API /api/tickets] POST Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to create maintenance ticket' }, { status: 500 });
  }
}
