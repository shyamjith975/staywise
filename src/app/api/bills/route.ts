import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../lib/db';
import { getAuthenticatedUser } from '../../../lib/security/authorization';
import { invalidateBootstrapCache } from '../../../lib/cache/apiCache';
import { isPgPropertyType } from '../../../lib/occupancy/calculator';

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Sign in required to view electricity bills.' },
        { status: 401 }
      );
    }

    const allBills = await db.bills.findMany();
    if (auth.user.role === 'admin' || auth.user.role === 'manager') {
      return NextResponse.json({ success: true, count: allBills.length, data: allBills }, { headers: { 'Cache-Control': 'no-store' } });
    }

    if (auth.user.role === 'tenant') {
      const allTenants = await db.tenants.findMany();
      const ownTenants = allTenants.filter(
        t => t.userId === auth.user.id || (auth.user.email && t.email.toLowerCase() === auth.user.email.toLowerCase())
      );
      const data = allBills.filter(b =>
        ownTenants.some(ut =>
          (b.propertyId === ut.propertyId &&
            (b.unitNumber || '').trim().toLowerCase() === (ut.unitNumber || '').trim().toLowerCase()) ||
          (b.roommateGroupId && ut.roommateGroupId && b.roommateGroupId === ut.roommateGroupId) ||
          (b.tenantId && (b.tenantId === ut.id || b.tenantId === ut.userId))
        )
      );
      return NextResponse.json({ success: true, count: data.length, data }, { headers: { 'Cache-Control': 'no-store' } });
    }

    const ownerProps = await db.properties.findMany({ ownerId: auth.user.id });
    const ownerPropIds = ownerProps.map(p => p.id);
    const data = allBills.filter(b => ownerPropIds.includes(b.propertyId));
    return NextResponse.json({ success: true, count: data.length, data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[API /api/bills] GET Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to fetch bills' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Sign in required to upload electricity bills.' },
        { status: 401 }
      );
    }

    if (!['owner', 'manager', 'admin'].includes(auth.user.role)) {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: Only owners, managers, or admins can upload electricity bills.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const propertyId = String(body.propertyId || '').trim();
    const unitNumber = String(body.unitNumber || '').trim();
    const requestedTenantId = String(body.tenantId || '').trim();

    if (!propertyId) {
      return NextResponse.json({ success: false, error: 'Please select a property.' }, { status: 400 });
    }
    if (!unitNumber) {
      return NextResponse.json({ success: false, error: 'Please select a unit/room.' }, { status: 400 });
    }

    const prop = await db.properties.findById(propertyId);
    if (!prop) {
      return NextResponse.json({ success: false, error: 'Selected property not found in database.' }, { status: 404 });
    }

    if (auth.user.role === 'owner' && prop.ownerId !== auth.user.id) {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: You can only upload electricity bills for your own properties.' },
        { status: 403 }
      );
    }

    if (isPgPropertyType(prop.type)) {
      return NextResponse.json(
        {
          success: false,
          code: 'PG_ELECTRICITY_IS_EXPENSE',
          error: 'Electricity bills for PG properties are recorded as property expenses (via /api/expenses), not billed to individual bed tenants.'
        },
        { status: 400 }
      );
    }

    // Cross-check tenant & ALL active roommates in the same room/unit directly from SQLite
    const allTenants = await db.tenants.findMany();
    const normUnit = unitNumber.toLowerCase();
    const primaryTenant = requestedTenantId
      ? allTenants.find(t => (t.id === requestedTenantId || t.userId === requestedTenantId) && t.propertyId === propertyId)
      : allTenants.find(t => t.propertyId === propertyId && (t.unitNumber || '').trim().toLowerCase() === normUnit && t.status !== 'Moved Out');

    const roommateGroupId = primaryTenant?.roommateGroupId || undefined;
    const roomTenants = allTenants.filter(t => {
      if (t.status === 'Moved Out') return false;
      const sameUnit = t.propertyId === propertyId && (t.unitNumber || '').trim().toLowerCase() === normUnit;
      const sameGroup = Boolean(roommateGroupId && t.roommateGroupId === roommateGroupId);
      const explicitLink = Boolean(
        primaryTenant && (
          (primaryTenant.coTenantId && t.id === primaryTenant.coTenantId) ||
          (t.coTenantId && t.coTenantId === primaryTenant.id)
        )
      );
      return sameUnit || sameGroup || explicitLink;
    });

    const sharedTenantNames = Array.from(new Set(roomTenants.map(t => t.name).filter(Boolean)));
    const sharedTenantIds = Array.from(
      new Set(roomTenants.flatMap(t => [t.id, t.userId].filter(Boolean) as string[]))
    );

    // Auto-fetch previous reading from the latest prior bill for this room if missing
    let previousReading = Number(body.previousReading);
    const existingRoomBills = (await db.bills.findMany()).filter(
      b => b.propertyId === propertyId && (b.unitNumber || '').trim().toLowerCase() === normUnit
    );
    if ((!Number.isFinite(previousReading) || previousReading === 0) && existingRoomBills.length > 0 && !body.overrideZeroPrevious) {
      previousReading = Number(existingRoomBills[0].currentReading) || 0;
    }

    const currentReading = Number(body.currentReading);
    if (!Number.isFinite(currentReading) || currentReading < previousReading) {
      return NextResponse.json(
        { success: false, error: `Current reading (${currentReading}) must be greater than or equal to previous reading (${previousReading}).` },
        { status: 400 }
      );
    }

    const unitsConsumed = Math.max(0, currentReading - previousReading);
    const ratePerUnit = Number(body.ratePerUnit) >= 0 ? Number(body.ratePerUnit) : 0;
    const fixedCharges = Number(body.fixedCharges) >= 0 ? Number(body.fixedCharges) : 0;
    const totalAmount = Math.round(unitsConsumed * ratePerUnit + fixedCharges);

    const billingMonthKey = String(body.billingMonthKey || '').trim() || undefined;
    const displayTenantName = sharedTenantNames.length > 0
      ? sharedTenantNames.join(', ')
      : String(body.tenantName || 'Unit Tenant').trim();

    const newBill = await db.bills.create({
      id: body.id || `ebill-${Date.now()}`,
      propertyId: prop.id,
      propertyName: prop.name,
      unitNumber,
      tenantId: primaryTenant?.id || requestedTenantId || undefined,
      roommateGroupId,
      sharedWithTenants: sharedTenantIds,
      billingMonthKey,
      tenantName: displayTenantName,
      meterNumber: String(body.meterNumber || `MTR-${unitNumber}`).trim(),
      billingMonth: String(body.billingMonth || '').trim(),
      previousReading,
      currentReading,
      unitsConsumed,
      ratePerUnit,
      fixedCharges,
      totalAmount,
      dueDate: String(body.dueDate || '').trim(),
      status: 'Due',
      discom: String(body.discom || 'BESCOM Bangalore').trim(),
      attachmentName: body.attachmentName ? String(body.attachmentName).trim() : undefined,
      fileSize: body.fileSize ? String(body.fileSize).trim() : undefined,
      billDocumentUrl: body.billDocumentUrl ? String(body.billDocumentUrl) : undefined,
      uploadedAt: new Date().toISOString(),
      notes: body.notes ? String(body.notes).trim() : undefined
    });

    // Notify EVERY tenant/roommate in that room via persistent SQLite chat message
    const ownerId = prop.ownerId || auth.user.id;
    const notifiedTenantIds: string[] = [];
    for (const rt of roomTenants) {
      try {
        await db.chats.create({
          id: `chat-ebill-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          ownerId,
          tenantId: rt.id,
          propertyId: prop.id,
          senderId: auth.user.id,
          senderRole: auth.user.role,
          senderName: auth.user.name || 'Property Owner',
          message: `Electricity bill uploaded for ${prop.name} (Unit ${unitNumber}) — ${newBill.billingMonth}. Consumption: ${unitsConsumed} kWh (${previousReading} → ${currentReading} kWh). Total bill: ₹${totalAmount.toLocaleString('en-IN')}. Due: ${newBill.dueDate}.${roomTenants.length > 1 ? ` Shared with ${roomTenants.length} room occupants (${sharedTenantNames.join(', ')}).` : ''}`,
          attachmentName: newBill.attachmentName,
          createdAt: new Date().toISOString()
        });
        notifiedTenantIds.push(rt.id);
      } catch (chatErr) {
        console.warn('[API /api/bills] Chat notify skipped for tenant', rt.id, chatErr);
      }
    }

    invalidateBootstrapCache();

    return NextResponse.json({
      success: true,
      message: roomTenants.length > 1
        ? `Bill saved and shared with all ${roomTenants.length} tenants in Unit ${unitNumber} (${sharedTenantNames.join(', ')}).`
        : `Bill saved for Unit ${unitNumber} (${displayTenantName}).`,
      sharedCount: roomTenants.length,
      sharedTenantNames,
      notifiedTenantIds,
      data: newBill
    }, { status: 201 });
  } catch (error) {
    console.error('[API /api/bills] POST Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to record electricity bill' }, { status: 500 });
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
      return NextResponse.json({ success: false, error: 'Bill id is required.' }, { status: 400 });
    }
    const existing = await db.bills.findById(id);
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Electricity bill not found.' }, { status: 404 });
    }

    if (auth.user.role === 'owner') {
      const prop = await db.properties.findById(existing.propertyId);
      if (prop && prop.ownerId !== auth.user.id) {
        return NextResponse.json({ success: false, error: 'FORBIDDEN: Unauthorized bill access.' }, { status: 403 });
      }
    }

    const updates: Record<string, any> = {};
    if (body.status) updates.status = body.status;
    if (body.paidDate !== undefined) updates.paidDate = body.paidDate;
    if (body.notes !== undefined) updates.notes = body.notes;

    const updated = await db.bills.update(id, updates);
    invalidateBootstrapCache();
    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error('[API /api/bills] PATCH Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to update electricity bill' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Sign in required.' }, { status: 401 });
    }
    if (!['owner', 'manager', 'admin'].includes(auth.user.role)) {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: Unauthorized to delete bills.' }, { status: 403 });
    }
    const { searchParams } = new URL(req.url);
    const id = String(searchParams.get('id') || '').trim();
    if (!id) {
      return NextResponse.json({ success: false, error: 'Bill id is required.' }, { status: 400 });
    }
    const existing = await db.bills.findById(id);
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Bill not found.' }, { status: 404 });
    }
    if (auth.user.role === 'owner') {
      const prop = await db.properties.findById(existing.propertyId);
      if (prop && prop.ownerId !== auth.user.id) {
        return NextResponse.json({ success: false, error: 'FORBIDDEN: You do not own this property.' }, { status: 403 });
      }
    }
    await db.bills.delete(id);
    invalidateBootstrapCache();
    return NextResponse.json({ success: true, message: 'Electricity bill deleted.' });
  } catch (error) {
    console.error('[API /api/bills] DELETE Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to delete electricity bill' }, { status: 500 });
  }
}
