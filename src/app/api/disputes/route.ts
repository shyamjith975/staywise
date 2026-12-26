import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../lib/db';
import { getAuthenticatedUser } from '../../../lib/security/authorization';
import { invalidateBootstrapCache } from '../../../lib/cache/apiCache';

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Sign in required.' }, { status: 401 });
    }

    const disputes = await db.disputes.findMany();
    if (auth.user.role === 'admin' || auth.user.role === 'manager') {
      return NextResponse.json({ success: true, count: disputes.length, data: disputes }, { headers: { 'Cache-Control': 'no-store' } });
    }

    if (auth.user.role === 'tenant') {
      const allTenants = await db.tenants.findMany();
      const myTenants = allTenants.filter(
        t => t.userId === auth.user.id || (auth.user.email && t.email.toLowerCase() === auth.user.email.toLowerCase())
      );
      const data = disputes.filter(d =>
        myTenants.some(ut => ut.name && d.tenantName && ut.name.toLowerCase() === d.tenantName.toLowerCase()) ||
        (auth.user.name && d.tenantName?.toLowerCase().includes(auth.user.name.toLowerCase()))
      );
      return NextResponse.json({ success: true, count: data.length, data }, { headers: { 'Cache-Control': 'no-store' } });
    }

    const ownerProps = await db.properties.findMany({ ownerId: auth.user.id });
    const ownerPropIds = ownerProps.map(p => p.id);
    const data = disputes.filter(d => d.propertyId && ownerPropIds.includes(d.propertyId));
    return NextResponse.json({ success: true, count: data.length, data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[API /api/disputes] GET Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to fetch deposit settlements' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Sign in required.' }, { status: 401 });
    }

    const body = await req.json();

    // Mode 1: Update existing dispute/settlement
    if (body.id && body.updates && body.action !== 'CREATE') {
      const all = await db.disputes.findMany();
      const existing = all.find(d => d.id === body.id);
      if (!existing) {
        return NextResponse.json({ success: false, error: 'Settlement record not found.' }, { status: 404 });
      }
      if (auth.user.role === 'owner' && existing.propertyId) {
        const prop = await db.properties.findById(existing.propertyId);
        if (prop && prop.ownerId !== auth.user.id) {
          return NextResponse.json({ success: false, error: 'FORBIDDEN: Unauthorized property settlement.' }, { status: 403 });
        }
      }
      const updated = await db.disputes.update(body.id, body.updates);
      invalidateBootstrapCache();
      return NextResponse.json({ success: true, data: updated, message: 'Deposit settlement updated.' });
    }

    // Mode 2: Create a NEW Deposit Settlement with itemized deductions (Painting / Cleaning / Maintenance / Dues / Other)
    if (!['owner', 'manager', 'admin'].includes(auth.user.role)) {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: Only owners, managers, or admins can record deposit settlements.' },
        { status: 403 }
      );
    }

    const propertyId = String(body.propertyId || '').trim();
    const tenantName = String(body.tenantName || '').trim();
    const unitOrBed = String(body.unitOrBed || '').trim();
    const depositPaid = Math.max(0, Number(body.depositPaid) || 0);
    const rawDeductions = Array.isArray(body.deductions) ? body.deductions : [];
    const deductions = rawDeductions
      .filter((d: any) => Number(d?.amount) > 0)
      .map((d: any, idx: number) => ({
        id: d.id || `ded-${Date.now()}-${idx}`,
        category: String(d.category || 'Maintenance / Repairs').trim(),
        item: String(d.item || d.reason || d.category || 'Deduction').trim(),
        reason: String(d.reason || d.item || d.category || 'Deduction').trim(),
        amount: Math.max(0, Number(d.amount) || 0),
        timestamp: new Date().toISOString()
      }));

    if (!propertyId) {
      return NextResponse.json({ success: false, error: 'Please select a property.' }, { status: 400 });
    }
    if (!tenantName) {
      return NextResponse.json({ success: false, error: 'Tenant name is required.' }, { status: 400 });
    }

    const prop = await db.properties.findById(propertyId);
    if (!prop) {
      return NextResponse.json({ success: false, error: 'Selected property not found.' }, { status: 404 });
    }
    if (auth.user.role === 'owner' && prop.ownerId !== auth.user.id) {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: You do not own this property.' }, { status: 403 });
    }

    const totalDeductions = deductions.reduce((sum: number, d: any) => sum + d.amount, 0);
    const proposedRefund = Math.max(0, depositPaid - totalDeductions);
    const status = body.status || (proposedRefund === depositPaid && totalDeductions === 0 ? 'Agreed' : 'Pending Review');

    const created = await db.disputes.create({
      propertyId: prop.id,
      propertyName: prop.name,
      unitOrBed: unitOrBed || 'Unit',
      tenantName,
      depositPaid,
      deductions,
      proposedRefund,
      disputedAmount: Number(body.disputedAmount) || 0,
      tenantNotes: String(body.tenantNotes || '').trim(),
      status
    });

    invalidateBootstrapCache();
    return NextResponse.json({
      success: true,
      data: created,
      message: `Deposit settlement saved: ₹${totalDeductions.toLocaleString('en-IN')} deducted, ₹${proposedRefund.toLocaleString('en-IN')} net refund.`
    }, { status: 201 });
  } catch (error) {
    console.error('[API /api/disputes] POST Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to save deposit settlement' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Sign in required.' }, { status: 401 });
    }
    if (!['owner', 'admin'].includes(auth.user.role)) {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: Unauthorized to delete settlement.' }, { status: 403 });
    }
    const { searchParams } = new URL(req.url);
    const id = String(searchParams.get('id') || '').trim();
    if (!id) {
      return NextResponse.json({ success: false, error: 'Settlement id is required.' }, { status: 400 });
    }
    const all = await db.disputes.findMany();
    const existing = all.find(d => d.id === id);
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Settlement not found.' }, { status: 404 });
    }
    if (auth.user.role === 'owner' && existing.propertyId) {
      const prop = await db.properties.findById(existing.propertyId);
      if (prop && prop.ownerId !== auth.user.id) {
        return NextResponse.json({ success: false, error: 'FORBIDDEN: Unauthorized property settlement.' }, { status: 403 });
      }
    }
    await db.disputes.delete(id);
    invalidateBootstrapCache();
    return NextResponse.json({ success: true, message: 'Settlement deleted.' });
  } catch (error) {
    console.error('[API /api/disputes] DELETE Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to delete settlement' }, { status: 500 });
  }
}
