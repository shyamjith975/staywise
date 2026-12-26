import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../lib/db';
import { getAuthenticatedUser } from '../../../lib/security/authorization';
import { invalidateBootstrapCache } from '../../../lib/cache/apiCache';
import { ParkingVehicleType } from '../../../types';

const VALID_VEHICLE_TYPES = new Set<ParkingVehicleType>([
  'Bike / 2-Wheeler',
  'Car / 4-Wheeler',
  'Heavy Vehicle / Truck',
  'EV Charging'
]);

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Sign in required to view parking slots.' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const propertyId = String(searchParams.get('propertyId') || '').trim();

    if (auth.user.role === 'admin' || auth.user.role === 'manager') {
      const data = await db.parking.findMany(propertyId ? { propertyId } : undefined);
      return NextResponse.json({ success: true, data }, { headers: { 'Cache-Control': 'no-store' } });
    }

    if (auth.user.role === 'tenant') {
      const allTenants = await db.tenants.findMany();
      const myTenancies = allTenants.filter(
        t => t.userId === auth.user.id || (auth.user.email && t.email.toLowerCase() === auth.user.email.toLowerCase())
      );
      const myTenantIds = Array.from(
        new Set(myTenancies.flatMap(t => [t.id, t.userId].filter(Boolean) as string[]))
      );
      const myPropIds = Array.from(new Set(myTenancies.map(t => t.propertyId).filter(Boolean)));
      const all = await db.parking.findMany();
      const data = all.filter(s =>
        (s.allocatedTenantId && myTenantIds.includes(s.allocatedTenantId)) ||
        (myPropIds.includes(s.propertyId) && s.status === 'Vacant')
      );
      return NextResponse.json({ success: true, data }, { headers: { 'Cache-Control': 'no-store' } });
    }

    // Owner: strictly scoped to owned properties
    const ownerProps = await db.properties.findMany({ ownerId: auth.user.id });
    const ownerPropIds = ownerProps.map(p => p.id);
    if (propertyId && !ownerPropIds.includes(propertyId)) {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: You do not own this property.' },
        { status: 403 }
      );
    }
    const data = await db.parking.findMany(
      propertyId ? { propertyId } : { ownerId: auth.user.id, propertyIds: ownerPropIds }
    );
    return NextResponse.json({ success: true, data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[API GET /api/parking] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to load parking slots.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Sign in required.' }, { status: 401 });
    }
    if (!['owner', 'manager', 'admin'].includes(auth.user.role)) {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: Only owners, managers, or admins can configure parking slots.' },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const propertyId = String(body.propertyId || '').trim();
    if (!propertyId) {
      return NextResponse.json({ success: false, error: 'Please select a property.' }, { status: 400 });
    }

    const prop = await db.properties.findById(propertyId);
    if (!prop) {
      return NextResponse.json({ success: false, error: 'Selected property not found in database.' }, { status: 404 });
    }
    if (auth.user.role === 'owner' && prop.ownerId !== auth.user.id) {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: You do not own this property.' }, { status: 403 });
    }

    // Bulk generation mode (e.g. from Add Property or batch button)
    if (body.action === 'BULK_GENERATE') {
      const created = await db.parking.bulkGenerateForProperty({
        ownerId: prop.ownerId || auth.user.id,
        propertyId: prop.id,
        propertyName: prop.name,
        bikeSlots: Number(body.bikeSlots) || 0,
        carSlots: Number(body.carSlots) || 0,
        heavyVehicleSlots: Number(body.heavyVehicleSlots) || 0,
        monthlyFee: Number(body.monthlyFee) || 0,
        allocationMode: body.allocationMode ? String(body.allocationMode) : undefined
      });
      invalidateBootstrapCache();
      return NextResponse.json({
        success: true,
        message: `Created ${created.length} parking slot${created.length === 1 ? '' : 's'} for ${prop.name}.`,
        data: created
      }, { status: 201 });
    }

    // Single slot create (with optional immediate DB-verified tenant allocation)
    const slotNumber = String(body.slotNumber || '').trim();
    const vehicleType = String(body.vehicleType || 'Car / 4-Wheeler').trim() as ParkingVehicleType;
    const monthlyFee = Math.max(0, Number(body.monthlyFee) || 0);
    const notes = body.notes ? String(body.notes).trim() : undefined;

    if (!slotNumber) {
      return NextResponse.json({ success: false, error: 'Slot identifier / bay number is required.' }, { status: 400 });
    }
    if (!VALID_VEHICLE_TYPES.has(vehicleType)) {
      return NextResponse.json({ success: false, error: 'Invalid vehicle type.' }, { status: 400 });
    }

    let allocatedTenantId: string | undefined;
    let allocatedTenantName: string | undefined;
    let allocatedUnitNumber: string | undefined;
    if (body.allocatedTenantId) {
      const tenant = await db.tenants.findById(String(body.allocatedTenantId));
      if (!tenant || tenant.propertyId !== prop.id) {
        return NextResponse.json(
          { success: false, error: 'Selected tenant does not belong to this property.' },
          { status: 400 }
        );
      }
      allocatedTenantId = tenant.id;
      allocatedTenantName = tenant.name;
      allocatedUnitNumber = tenant.unitNumber;
    }

    const created = await db.parking.create({
      ownerId: prop.ownerId || auth.user.id,
      propertyId: prop.id,
      propertyName: prop.name,
      slotNumber,
      vehicleType,
      monthlyFee,
      notes,
      allocatedTenantId,
      allocatedTenantName,
      allocatedUnitNumber
    });

    if (allocatedTenantId) {
      try {
        await db.chats.create({
          id: `chat-park-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          ownerId: prop.ownerId || auth.user.id,
          tenantId: allocatedTenantId,
          propertyId: prop.id,
          senderId: auth.user.id,
          senderRole: auth.user.role,
          senderName: auth.user.name || 'Property Owner',
          message: `Parking slot ${slotNumber} (${vehicleType}) at ${prop.name} has been allocated to you${monthlyFee > 0 ? ` (₹${monthlyFee.toLocaleString('en-IN')}/mo)` : ' (Included)'}.`,
          createdAt: new Date().toISOString()
        });
      } catch {}
    }

    invalidateBootstrapCache();
    return NextResponse.json({
      success: true,
      message: `Parking slot ${slotNumber} saved to database.`,
      data: created
    }, { status: 201 });
  } catch (error) {
    console.error('[API POST /api/parking] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to create parking slot.' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Sign in required.' }, { status: 401 });
    }
    if (!['owner', 'manager', 'admin'].includes(auth.user.role)) {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: Only owners, managers, or admins can allocate parking slots.' },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const id = String(body.id || '').trim();
    const action = String(body.action || 'ALLOCATE').toUpperCase();
    if (!id) {
      return NextResponse.json({ success: false, error: 'Parking slot id is required.' }, { status: 400 });
    }

    const existing = await db.parking.findById(id);
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Parking slot not found.' }, { status: 404 });
    }
    if (auth.user.role === 'owner' && existing.ownerId && existing.ownerId !== auth.user.id) {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: You do not own this parking slot.' }, { status: 403 });
    }

    if (action === 'RELEASE') {
      const updated = await db.parking.release(id);
      invalidateBootstrapCache();
      return NextResponse.json({
        success: true,
        message: `Slot ${existing.slotNumber} released and marked Vacant.`,
        data: updated
      });
    }

    // ALLOCATE — strictly cross-check tenant ID against SQLite & same property!
    const tenantId = String(body.tenantId || '').trim();
    if (!tenantId) {
      return NextResponse.json({ success: false, error: 'Please select a tenant to allocate this slot.' }, { status: 400 });
    }
    const tenant = await db.tenants.findById(tenantId);
    if (!tenant) {
      return NextResponse.json({ success: false, error: 'Tenant not found in database.' }, { status: 404 });
    }
    if (tenant.status === 'Moved Out') {
      return NextResponse.json({ success: false, error: 'Cannot allocate parking to a moved-out tenant.' }, { status: 400 });
    }
    if (tenant.propertyId !== existing.propertyId) {
      return NextResponse.json(
        { success: false, error: 'Selected tenant belongs to a different property. Cross-check failed.' },
        { status: 400 }
      );
    }

    const updated = await db.parking.allocate(id, {
      tenantId: tenant.id,
      tenantName: tenant.name,
      unitNumber: tenant.unitNumber,
      monthlyFee: body.monthlyFee !== undefined ? Number(body.monthlyFee) : existing.monthlyFee,
      notes: body.notes !== undefined ? String(body.notes) : existing.notes
    });

    try {
      await db.chats.create({
        id: `chat-park-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ownerId: existing.ownerId || auth.user.id,
        tenantId: tenant.id,
        propertyId: existing.propertyId,
        senderId: auth.user.id,
        senderRole: auth.user.role,
        senderName: auth.user.name || 'Property Owner',
        message: `Parking slot ${existing.slotNumber} (${existing.vehicleType}) at ${existing.propertyName || 'your property'} has been allocated to you${updated && updated.monthlyFee > 0 ? ` (₹${updated.monthlyFee.toLocaleString('en-IN')}/mo)` : ' (Included)'}.`,
        createdAt: new Date().toISOString()
      });
    } catch {}

    invalidateBootstrapCache();
    return NextResponse.json({
      success: true,
      message: `Slot ${existing.slotNumber} allocated to ${tenant.name} (Unit ${tenant.unitNumber}).`,
      data: updated
    });
  } catch (error) {
    console.error('[API PATCH /api/parking] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to update parking allocation.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Sign in required.' }, { status: 401 });
    }
    if (!['owner', 'manager', 'admin'].includes(auth.user.role)) {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: Unauthorized to delete parking slots.' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const id = String(searchParams.get('id') || '').trim();
    if (!id) {
      return NextResponse.json({ success: false, error: 'Parking slot id is required.' }, { status: 400 });
    }
    const existing = await db.parking.findById(id);
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Parking slot not found.' }, { status: 404 });
    }
    if (auth.user.role === 'owner' && existing.ownerId && existing.ownerId !== auth.user.id) {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: You do not own this parking slot.' }, { status: 403 });
    }
    await db.parking.delete(id);
    invalidateBootstrapCache();
    return NextResponse.json({ success: true, message: 'Parking slot deleted from database.' });
  } catch (error) {
    console.error('[API DELETE /api/parking] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to delete parking slot.' }, { status: 500 });
  }
}
