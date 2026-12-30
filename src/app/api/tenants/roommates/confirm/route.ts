import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../../lib/db';
import { getAuthenticatedUser } from '../../../../../lib/security/authorization';
import { invalidateBootstrapCache } from '../../../../../lib/cache/apiCache';

/**
 * POST /api/tenants/roommates/confirm
 * Supports:
 * - ACCEPT: activates invited roommate, assigns shared roommateGroupId, and EVENLY splits
 *           unit rent, monthly maintenance, AND advance/deposit share across ALL N roommates!
 * - DECLINE: cancels invitation and preserves existing roommates' shares.
 * - MARK_ADVANCE_PAID: records that an existing roommate received their equal advance reimbursement.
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

    if (!roommateTenantId || !['ACCEPT', 'DECLINE', 'MARK_ADVANCE_PAID'].includes(action)) {
      return NextResponse.json(
        { success: false, error: 'roommateTenantId and action (ACCEPT, DECLINE, or MARK_ADVANCE_PAID) are required.' },
        { status: 400 }
      );
    }

    const allTenants = await db.tenants.findMany();
    const roommate = allTenants.find(t => t.id === roommateTenantId);
    if (!roommate) {
      return NextResponse.json(
        { success: false, error: 'Roommate record not found.' },
        { status: 404 }
      );
    }

    const targetProperty = await db.properties.findById(roommate.propertyId);
    const isAdmin = auth.user.role === 'admin';
    const isOwner = targetProperty?.ownerId === auth.user.id;
    const isRoommateSelf =
      roommate.userId === auth.user.id ||
      (roommate.email && roommate.email.toLowerCase() === auth.user.email.toLowerCase());
    const reimburseHolder = roommate.depositReimburseToTenantId
      ? allTenants.find(t => t.id === roommate.depositReimburseToTenantId)
      : undefined;
    const isReimburseHolder = Boolean(
      reimburseHolder &&
      (reimburseHolder.userId === auth.user.id ||
        (reimburseHolder.email && reimburseHolder.email.toLowerCase() === auth.user.email.toLowerCase()))
    );

    if (action === 'MARK_ADVANCE_PAID') {
      if (!isAdmin && !isOwner && !isReimburseHolder) {
        return NextResponse.json(
          { success: false, error: 'FORBIDDEN: Only the roommate who originally paid the advance (or owner/admin) can confirm receipt.' },
          { status: 403 }
        );
      }
      await db.tenants.update(roommate.id, {
        depositReimburseStatus: 'PAID',
        depositStatus: 'PAID'
      });
      const shareAmt = Number(roommate.depositShareAmount || roommate.depositPaid || 0);
      if (shareAmt > 0) {
        await db.ledger.create({
          description: `Roommate advance reimbursement received: ${roommate.name} paid ₹${shareAmt.toLocaleString('en-IN')} to ${reimburseHolder?.name || 'primary roommate'} (Unit ${roommate.unitNumber}, Group ${roommate.roommateGroupId || 'N/A'})`,
          type: 'CREDIT',
          amount: shareAmt,
          account: '2100-SECURITY-DEPOSIT-ESCROW',
          entityType: 'SECURITY_DEPOSIT',
          referenceId: roommate.roommateGroupId || roommate.id,
          settlementStatus: 'CLEARED'
        });
      }
      invalidateBootstrapCache();
      return NextResponse.json({
        success: true,
        status: 'ADVANCE_REIMBURSED',
        message: `Confirmed ₹${shareAmt.toLocaleString('en-IN')} advance reimbursement from ${roommate.name}.`
      });
    }

    if (!isRoommateSelf && !isAdmin && !isOwner) {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: Only the invited roommate can accept or decline this invitation.' },
        { status: 403 }
      );
    }

    // All active peers + the roommate in the same unit (cross-checked by propertyId + unitNumber OR roommateGroupId)
    const unitActivePeers = allTenants.filter(
      t =>
        t.id !== roommate.id &&
        t.status !== 'Moved Out' &&
        ((roommate.roommateGroupId && t.roommateGroupId === roommate.roommateGroupId) ||
          (t.propertyId === roommate.propertyId &&
            String(t.unitNumber || '').trim().toLowerCase() === String(roommate.unitNumber || '').trim().toLowerCase()))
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
      for (const peer of unitActivePeers) {
        if (peer.coTenantId === roommate.id) {
          await db.tenants.update(peer.id, {
            coTenantId: undefined,
            coTenantName: undefined,
            coTenantPhone: undefined,
            coTenantEmail: undefined
          });
        }
      }
      invalidateBootstrapCache();
      return NextResponse.json({
        success: true,
        status: 'DECLINED',
        message: 'Roommate invitation declined. Existing roommates’ rent, maintenance, and advance remain unchanged.'
      });
    }

    // ACCEPT: Activate roommate & EVENLY split rent, maintenance, and advance across ALL N roommates!
    const allGroupMembers = [...unitActivePeers, roommate];
    const memberCount = allGroupMembers.length;
    const basePct = Math.floor(100 / memberCount);
    const pctRemainder = 100 - basePct * memberCount;

    const groupId =
      allGroupMembers.find(m => m.roommateGroupId)?.roommateGroupId ||
      `RMG-${String(roommate.propertyId || '').slice(-6).toUpperCase()}-${String(roommate.unitNumber || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase()}`;

    const allInvoices = await db.invoices.findMany();

    // Determine authoritative ORIGINAL unit rent, maintenance & deposit
    const originalUnitRent = (() => {
      const explicit = allGroupMembers.find(m => Number(m.originalUnitRent) > 0)?.originalUnitRent;
      if (explicit && explicit > 0) return Number(explicit);
      const maxPeerPct = unitActivePeers.find(m => (Number(m.rentSharePercentage) || 100) === 100);
      if (maxPeerPct && maxPeerPct.monthlyRent > 0) return Number(maxPeerPct.monthlyRent);
      return Math.max(
        unitActivePeers.reduce((s, p) => s + (Number(p.monthlyRent) || 0), 0),
        Number(roommate.monthlyRent || 0) * memberCount
      );
    })();

    const originalUnitMaintenance = (() => {
      if (Number(targetProperty?.maintenanceFee || 0) > 0) return Number(targetProperty!.maintenanceFee);
      const existingUnpaid = allInvoices.find(
        i => i.status !== 'Paid' && allGroupMembers.some(m => m.id === i.tenantId) && Number(i.camCharges) > 0
      );
      return existingUnpaid ? Number(existingUnpaid.camCharges) : 0;
    })();

    const depositHolder =
      unitActivePeers.find(p => p.depositStatus === 'PAID' && (Number(p.depositPaid) || 0) > 0) || null;
    const originalUnitDeposit = Math.max(
      0,
      Number(allGroupMembers.find(m => Number(m.originalUnitDeposit) > 0)?.originalUnitDeposit) ||
      Number(depositHolder?.depositPaid) ||
      unitActivePeers.reduce((s, p) => s + (Number(p.depositPaid) || 0), 0)
    );

    const equalRentBase = Math.floor(originalUnitRent / memberCount);
    const rentRemainder = originalUnitRent - equalRentBase * memberCount;
    const equalMaintBase = Math.floor(originalUnitMaintenance / memberCount);
    const maintRemainder = originalUnitMaintenance - equalMaintBase * memberCount;
    const equalDepositShare = originalUnitDeposit > 0 ? Math.round(originalUnitDeposit / memberCount) : 0;

    const sqlite = db.getSqlite();
    const memberResults: any[] = [];

    for (let idx = 0; idx < allGroupMembers.length; idx++) {
      const m = allGroupMembers[idx];
      const mPct = idx === 0 ? basePct + pctRemainder : basePct;
      const mRent = idx === 0 ? equalRentBase + rentRemainder : equalRentBase;
      const mMaint = idx === 0 ? equalMaintBase + maintRemainder : equalMaintBase;
      const isJoiningMember = m.id === roommate.id;
      const shouldReimburse = Boolean(
        depositHolder && m.id !== depositHolder.id && m.depositReimburseStatus !== 'NONE' && equalDepositShare > 0
      );

      await db.tenants.update(m.id, {
        status: 'Active',
        autopayActive: true,
        kycVerified: isJoiningMember ? Boolean(auth.user.ekycVerified || m.kycVerified) : m.kycVerified,
        monthlyRent: mRent,
        rentSharePercentage: mPct,
        roomSharing: `${memberCount}_Sharing`,
        roommateGroupId: groupId,
        originalUnitRent,
        originalUnitDeposit,
        depositShareAmount: equalDepositShare,
        ...(shouldReimburse
          ? {
              depositReimburseToTenantId: depositHolder!.id,
              depositReimburseStatus: m.depositReimburseStatus === 'PAID' ? 'PAID' : 'REQUESTED'
            }
          : {}),
        ...(idx === 0 && allGroupMembers[1]
          ? {
              coTenantId: allGroupMembers[1].id,
              coTenantName: allGroupMembers[1].name,
              coTenantPhone: allGroupMembers[1].phone,
              coTenantEmail: allGroupMembers[1].email
            }
          : {})
      });

      const unpaidInv = allInvoices.find(i => i.tenantId === m.id && i.status !== 'Paid');
      if (unpaidInv) {
        const nextTotal = mRent + mMaint + Number(unpaidInv.utilityCharges || 0) + Number(unpaidInv.lateFee || 0);
        sqlite
          .prepare('UPDATE invoices SET base_rent = ?, cam_charges = ?, total_amount = ? WHERE id = ?')
          .run(mRent, mMaint, nextTotal, unpaidInv.id);
      } else {
        const refInv = allInvoices.find(i => i.status !== 'Paid' && allGroupMembers.some(gm => gm.id === i.tenantId));
        await db.invoices.create({
          id: `inv-rm-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
          invoiceNumber: `INV-RM-${Date.now().toString().slice(-5)}-${idx + 1}`,
          tenantId: m.id,
          tenantName: m.name,
          propertyId: m.propertyId,
          propertyName: m.propertyName,
          unitNumber: m.unitNumber,
          period: refInv?.period || 'October 2026',
          baseRent: mRent,
          camCharges: mMaint,
          utilityCharges: 0,
          lateFee: 0,
          totalAmount: mRent + mMaint,
          paidAmount: 0,
          dueDate: refInv?.dueDate || '2026-10-05',
          status: 'Due'
        });
      }

      memberResults.push({
        id: m.id,
        name: m.name,
        splitPercentage: mPct,
        rent: mRent,
        maintenance: mMaint,
        depositShare: equalDepositShare,
        total: mRent + mMaint
      });
    }

    if (matchingConn) {
      await db.tenantConnections.updateStatus(matchingConn.id, 'APPROVED');
    }

    invalidateBootstrapCache();

    return NextResponse.json({
      success: true,
      status: 'ACCEPTED',
      roommateGroupId: groupId,
      splitApplied: {
        roommateGroupId: groupId,
        memberCount,
        originalUnitRent,
        originalUnitMaintenance,
        originalUnitDeposit,
        equalDepositShare,
        members: memberResults
      },
      message: `Roommate confirmed! Group ${groupId} split evenly across ${memberCount} roommates: ₹${(equalRentBase + equalMaintBase).toLocaleString('en-IN')}/mo each.`
    });
  } catch (error) {
    console.error('[API /api/tenants/roommates/confirm] POST Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to confirm roommate invitation.' }, { status: 500 });
  }
}
