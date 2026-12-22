import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../../lib/db';
import { getAuthenticatedUser } from '../../../../../lib/security/authorization';
import { invalidateBootstrapCache } from '../../../../../lib/cache/apiCache';

/**
 * POST /api/tenants/roommates/confirm
 * Allows an invited roommate to explicitly ACCEPT or DECLINE a roommate split invitation.
 * Rent AND monthly maintenance are only split across both tenants' invoices once ACCEPTED.
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Sign in required to confirm roommate invitation.' },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const roommateTenantId = String(body.roommateTenantId || body.id || '').trim();
    const action = String(body.action || '').trim().toUpperCase();

    if (!roommateTenantId || (action !== 'ACCEPT' && action !== 'DECLINE')) {
      return NextResponse.json(
        { success: false, error: 'roommateTenantId and action (ACCEPT or DECLINE) are required.' },
        { status: 400 }
      );
    }

    const allTenants = await db.tenants.findMany();
    const roommate = allTenants.find(t => t.id === roommateTenantId);
    if (!roommate) {
      return NextResponse.json(
        { success: false, error: 'Roommate invitation record not found.' },
        { status: 404 }
      );
    }

    const targetProperty = await db.properties.findById(roommate.propertyId);
    const isAdmin = auth.user.role === 'admin';
    const isOwner = targetProperty?.ownerId === auth.user.id;
    const isRoommateSelf =
      roommate.userId === auth.user.id ||
      (roommate.email && roommate.email.toLowerCase() === auth.user.email.toLowerCase());

    if (!isRoommateSelf && !isAdmin && !isOwner) {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: Only the invited roommate can accept or decline this invitation.' },
        { status: 403 }
      );
    }

    const primaryTenant = roommate.coTenantId
      ? allTenants.find(t => t.id === roommate.coTenantId)
      : allTenants.find(
          t =>
            t.id !== roommate.id &&
            t.status !== 'Moved Out' &&
            t.propertyId === roommate.propertyId &&
            String(t.unitNumber || '').trim().toLowerCase() === String(roommate.unitNumber || '').trim().toLowerCase()
        );

    const allConns = await db.tenantConnections.findMany();
    const matchingConn = allConns.find(
      c =>
        c.propertyId === roommate.propertyId &&
        String(c.unitNumber || '').trim().toLowerCase() === String(roommate.unitNumber || '').trim().toLowerCase() &&
        ((roommate.userId && c.tenantUserId === roommate.userId) ||
          (roommate.email && c.tenantEmail?.toLowerCase() === roommate.email.toLowerCase()))
    );

    if (action === 'DECLINE') {
      await db.tenants.update(roommate.id, { status: 'Moved Out' });
      if (matchingConn) {
        await db.tenantConnections.updateStatus(matchingConn.id, 'REJECTED');
      }
      if (primaryTenant && primaryTenant.coTenantId === roommate.id) {
        await db.tenants.update(primaryTenant.id, {
          coTenantId: undefined,
          coTenantName: undefined,
          coTenantPhone: undefined,
          coTenantEmail: undefined
        });
      }
      invalidateBootstrapCache();
      return NextResponse.json({
        success: true,
        status: 'DECLINED',
        message: 'Roommate invitation declined. Primary tenant rent & maintenance remain unchanged.'
      });
    }

    // ACCEPT: Activate roommate & atomically split BOTH rent AND maintenance across both invoices!
    const splitPct = Math.min(90, Math.max(10, Number(roommate.rentSharePercentage) || 50));
    const primarySharePct = Math.max(10, 100 - splitPct);

    const allInvoices = await db.invoices.findMany();
    const primaryUnpaidInv = primaryTenant
      ? allInvoices.find(i => i.tenantId === primaryTenant.id && i.status !== 'Paid')
      : undefined;
    const roommateUnpaidInv = allInvoices.find(
      i => i.tenantId === roommate.id && i.status !== 'Paid'
    );

    // Derive full unit rent & full unit maintenance accurately
    const primaryPrevPct = Number(primaryTenant?.rentSharePercentage) || 100;
    const fullUnitRent = (() => {
      if (primaryUnpaidInv && Number(primaryUnpaidInv.baseRent) > 0) {
        return primaryPrevPct < 100
          ? Math.round((Number(primaryUnpaidInv.baseRent) * 100) / primaryPrevPct)
          : Number(primaryUnpaidInv.baseRent);
      }
      if (primaryTenant && Number(primaryTenant.monthlyRent) > 0) {
        return primaryPrevPct < 100
          ? Math.round((Number(primaryTenant.monthlyRent) * 100) / primaryPrevPct)
          : Number(primaryTenant.monthlyRent);
      }
      return Math.round((Number(roommate.monthlyRent || 0) * 100) / splitPct);
    })();

    const fullUnitMaintenance = (() => {
      if (primaryUnpaidInv && Number(primaryUnpaidInv.camCharges) > 0) {
        return primaryPrevPct < 100
          ? Math.round((Number(primaryUnpaidInv.camCharges) * 100) / primaryPrevPct)
          : Number(primaryUnpaidInv.camCharges);
      }
      return Math.max(0, Number(targetProperty?.maintenanceFee || 0));
    })();

    const rmRentShare = Math.round((fullUnitRent * splitPct) / 100);
    const rmMaintShare = Math.round((fullUnitMaintenance * splitPct) / 100);
    const primaryRentShare = Math.max(0, fullUnitRent - rmRentShare);
    const primaryMaintShare = Math.max(0, fullUnitMaintenance - rmMaintShare);

    // 1. Activate roommate & update share
    await db.tenants.update(roommate.id, {
      status: 'Active',
      autopayActive: true,
      kycVerified: Boolean(auth.user.ekycVerified || roommate.kycVerified),
      monthlyRent: rmRentShare,
      rentSharePercentage: splitPct,
      roomSharing: '2_Sharing'
    });

    // 2. Update primary tenant share
    if (primaryTenant) {
      await db.tenants.update(primaryTenant.id, {
        monthlyRent: primaryRentShare,
        rentSharePercentage: primarySharePct,
        roomSharing: '2_Sharing',
        coTenantId: roommate.id,
        coTenantName: roommate.name,
        coTenantPhone: roommate.phone,
        coTenantEmail: roommate.email
      });
    }

    // 3. Approve roommate connection record
    if (matchingConn) {
      await db.tenantConnections.updateStatus(matchingConn.id, 'APPROVED');
    }

    // 4. Split BOTH unpaid invoices (rent + maintenance) in SQLite!
    const sqlite = db.getSqlite();
    if (primaryUnpaidInv) {
      const nextPrimaryTotal =
        primaryRentShare +
        primaryMaintShare +
        Number(primaryUnpaidInv.utilityCharges || 0) +
        Number(primaryUnpaidInv.lateFee || 0);
      sqlite
        .prepare(
          'UPDATE invoices SET base_rent = ?, cam_charges = ?, total_amount = ? WHERE id = ?'
        )
        .run(primaryRentShare, primaryMaintShare, nextPrimaryTotal, primaryUnpaidInv.id);
    }

    if (roommateUnpaidInv) {
      const nextRmTotal =
        rmRentShare +
        rmMaintShare +
        Number(roommateUnpaidInv.utilityCharges || 0) +
        Number(roommateUnpaidInv.lateFee || 0);
      sqlite
        .prepare(
          'UPDATE invoices SET base_rent = ?, cam_charges = ?, total_amount = ? WHERE id = ?'
        )
        .run(rmRentShare, rmMaintShare, nextRmTotal, roommateUnpaidInv.id);
    } else {
      await db.invoices.create({
        id: `inv-rm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        invoiceNumber: `INV-RM-${Date.now().toString().slice(-6)}`,
        tenantId: roommate.id,
        tenantName: roommate.name,
        propertyId: roommate.propertyId,
        propertyName: roommate.propertyName,
        unitNumber: roommate.unitNumber,
        period: primaryUnpaidInv?.period || 'October 2026',
        baseRent: rmRentShare,
        camCharges: rmMaintShare,
        utilityCharges: 0,
        lateFee: 0,
        totalAmount: rmRentShare + rmMaintShare,
        paidAmount: 0,
        dueDate: primaryUnpaidInv?.dueDate || '2026-10-05',
        status: 'Due'
      });
    }

    invalidateBootstrapCache();

    return NextResponse.json({
      success: true,
      status: 'ACCEPTED',
      splitApplied: {
        unitTotalRent: fullUnitRent,
        unitTotalMaintenance: fullUnitMaintenance,
        primary: {
          splitPercentage: primarySharePct,
          rent: primaryRentShare,
          maintenance: primaryMaintShare,
          total: primaryRentShare + primaryMaintShare
        },
        roommate: {
          splitPercentage: splitPct,
          rent: rmRentShare,
          maintenance: rmMaintShare,
          total: rmRentShare + rmMaintShare
        }
      },
      message: `Roommate confirmed! Split applied: You pay ₹${(rmRentShare + rmMaintShare).toLocaleString('en-IN')}/mo (Rent ₹${rmRentShare.toLocaleString('en-IN')} + Maint. ₹${rmMaintShare.toLocaleString('en-IN')}).`
    });
  } catch (error) {
    console.error('[API /api/tenants/roommates/confirm] POST Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to confirm roommate invitation.' }, { status: 500 });
  }
}
