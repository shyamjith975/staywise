import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { getAuthenticatedUser } from '../../../../lib/security/authorization';
import { invalidateBootstrapCache } from '../../../../lib/cache/apiCache';
import { normalizeUnitKey } from '../../../../lib/occupancy/calculator';

type RecipientType = 'OWNER_ESCROW' | 'PRIMARY_ROOMMATE';

interface DestinationOption {
  recipientType: RecipientType;
  recipientTenantId?: string;
  recipientName: string;
  bankName: string;
  accountMasked: string;
  ifsc: string;
  upiId: string;
  bankVerified: boolean;
  hasDestination: boolean;
  destinationMasked: string;
  amount: number;
}

function maskAccountNumber(acct?: string): string {
  const clean = String(acct || '').replace(/\s+/g, '');
  if (!clean) return '';
  if (clean.length <= 4) return `••••${clean}`;
  return `••••${clean.slice(-4)}`;
}

function formatDestinationMasked(bankName: string, accountMasked: string, upiId: string): string {
  if (bankName && accountMasked) {
    return `${bankName} ${accountMasked}`;
  }
  if (accountMasked) {
    return `Bank A/C ${accountMasked}`;
  }
  if (upiId) {
    return `UPI ${upiId}`;
  }
  return 'Staywise Escrow Ledger (Bank Pending)';
}

function readBankSettingsForUser(sqlite: any, userId?: string) {
  if (!userId) {
    return {
      ownerName: '',
      entityName: '',
      bankName: '',
      accountMasked: '',
      ifsc: '',
      upiId: '',
      bankVerified: false,
      hasDestination: false
    };
  }
  try {
    const row = sqlite
      .prepare(
        `SELECT owner_name, entity_name, bank_name, bank_account, ifsc, upi_id, preferences_json
         FROM platform_settings WHERE user_id = ? LIMIT 1`
      )
      .get(userId) as any;
    if (!row) {
      return {
        ownerName: '',
        entityName: '',
        bankName: '',
        accountMasked: '',
        ifsc: '',
        upiId: '',
        bankVerified: false,
        hasDestination: false
      };
    }
    let prefs: any = {};
    try {
      prefs = JSON.parse(row.preferences_json || '{}');
    } catch {}
    const bankName = String(row.bank_name || '').trim();
    const accountMasked = maskAccountNumber(row.bank_account);
    const ifsc = String(row.ifsc || '').trim();
    const upiId = String(row.upi_id || '').trim();
    const hasDestination = Boolean(accountMasked || upiId);
    const bankVerified = Boolean(prefs.bankVerified || prefs.pennyDropVerified || hasDestination);
    return {
      ownerName: String(row.owner_name || '').trim(),
      entityName: String(row.entity_name || '').trim(),
      bankName,
      accountMasked,
      ifsc,
      upiId,
      bankVerified,
      hasDestination
    };
  } catch {
    return {
      ownerName: '',
      entityName: '',
      bankName: '',
      accountMasked: '',
      ifsc: '',
      upiId: '',
      bankVerified: false,
      hasDestination: false
    };
  }
}

function findPrimaryRoommateRow(sqlite: any, tenant: any): any | null {
  try {
    if (tenant.depositReimburseToTenantId) {
      const explicit = sqlite
        .prepare(
          `SELECT * FROM tenants
           WHERE id = ? AND (status IS NULL OR status != 'Moved Out')
           LIMIT 1`
        )
        .get(tenant.depositReimburseToTenantId) as any;
      if (explicit) return explicit;
    }

    if (!tenant.propertyId) return null;
    const samePropPaid = sqlite
      .prepare(
        `SELECT * FROM tenants
         WHERE property_id = ?
           AND id != ?
           AND (status IS NULL OR status != 'Moved Out')
           AND UPPER(COALESCE(deposit_status, '')) = 'PAID'`
      )
      .all(tenant.propertyId, tenant.id) as any[];

    const myUnitKey = normalizeUnitKey(tenant.unitNumber);
    if (!myUnitKey) return null;

    const matching = samePropPaid.filter(r => normalizeUnitKey(r.unit_number) === myUnitKey);
    if (matching.length === 0) return null;

    // Prefer the primary holder who has no reimbursement target of their own and largest deposit_paid
    matching.sort((a, b) => {
      const aPrimary = a.deposit_reimburse_to_tenant_id ? 0 : 1;
      const bPrimary = b.deposit_reimburse_to_tenant_id ? 0 : 1;
      if (aPrimary !== bPrimary) return bPrimary - aPrimary;
      return Number(b.deposit_paid || 0) - Number(a.deposit_paid || 0);
    });
    return matching[0];
  } catch {
    return null;
  }
}

async function resolveRoutingOptions(sqlite: any, tenant: any, overrideAmount?: number) {
  const prop = tenant.propertyId ? await db.properties.findById(tenant.propertyId) : null;
  const ownerId = prop?.ownerId;
  const ownerBank = readBankSettingsForUser(sqlite, ownerId);

  let ownerDisplayName = ownerBank.ownerName || 'Property Owner';
  if (!ownerBank.ownerName && ownerId) {
    try {
      const u = sqlite.prepare('SELECT name FROM users WHERE id = ? LIMIT 1').get(ownerId) as any;
      if (u?.name) ownerDisplayName = u.name;
    } catch {}
  }
  const ownerLabel =
    ownerBank.entityName && ownerBank.entityName !== ownerDisplayName
      ? `${ownerDisplayName} (${ownerBank.entityName})`
      : ownerDisplayName;

  const roommateRow = findPrimaryRoommateRow(sqlite, tenant);
  const effectiveAmount =
    overrideAmount && overrideAmount > 0
      ? overrideAmount
      : Number(tenant.depositShareAmount || 0) > 0 && roommateRow
      ? Number(tenant.depositShareAmount)
      : Number(tenant.depositPaid || 0);

  const ownerOption: DestinationOption = {
    recipientType: 'OWNER_ESCROW',
    recipientName: ownerLabel,
    bankName: ownerBank.bankName,
    accountMasked: ownerBank.accountMasked,
    ifsc: ownerBank.ifsc,
    upiId: ownerBank.upiId,
    bankVerified: ownerBank.bankVerified,
    hasDestination: ownerBank.hasDestination,
    destinationMasked: formatDestinationMasked(
      ownerBank.bankName,
      ownerBank.accountMasked,
      ownerBank.upiId
    ),
    amount: effectiveAmount
  };

  let roommateOption: DestinationOption | null = null;
  if (roommateRow) {
    const rmBank = readBankSettingsForUser(sqlite, roommateRow.user_id || undefined);
    roommateOption = {
      recipientType: 'PRIMARY_ROOMMATE',
      recipientTenantId: roommateRow.id,
      recipientName: String(roommateRow.name || 'Primary Roommate'),
      bankName: rmBank.bankName,
      accountMasked: rmBank.accountMasked,
      ifsc: rmBank.ifsc,
      upiId: rmBank.upiId,
      bankVerified: rmBank.bankVerified,
      hasDestination: rmBank.hasDestination,
      destinationMasked: formatDestinationMasked(
        rmBank.bankName,
        rmBank.accountMasked,
        rmBank.upiId
      ),
      amount: effectiveAmount
    };
  }

  const ownerDepositAlreadyHeld = Boolean(
    roommateRow && String(roommateRow.deposit_status || '').toUpperCase() === 'PAID'
  );
  const ownerOptionLocked = Boolean(ownerDepositAlreadyHeld && roommateOption);
  const recommendedRecipient: RecipientType =
    tenant.depositReimburseToTenantId || ownerDepositAlreadyHeld
      ? 'PRIMARY_ROOMMATE'
      : 'OWNER_ESCROW';

  return {
    tenantId: tenant.id,
    depositAmount: effectiveAmount,
    originalUnitDeposit:
      Number(tenant.originalUnitDeposit || 0) ||
      (roommateRow ? Number(roommateRow.original_unit_deposit || roommateRow.deposit_paid || 0) : 0) ||
      Number(tenant.depositPaid || 0),
    depositStatus: tenant.depositStatus || 'PENDING',
    depositReimburseStatus: tenant.depositReimburseStatus || 'NONE',
    ownerDepositAlreadyHeld,
    ownerOptionLocked,
    recommendedRecipient,
    settlementModel: 'STAYWISE_ESCROW_ROUTED',
    ownerOption,
    roommateOption
  };
}

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Sign in required to view deposit routing details.' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const tenantId = String(searchParams.get('tenantId') || '').trim();
    if (!tenantId) {
      return NextResponse.json(
        { success: false, error: 'tenantId query parameter is required.' },
        { status: 400 }
      );
    }

    const tenant = await db.tenants.findById(tenantId);
    if (!tenant) {
      return NextResponse.json(
        { success: false, error: 'Tenant record not found.' },
        { status: 404 }
      );
    }

    if (auth.user.role !== 'admin') {
      const userEmail = auth.user.email.toLowerCase();
      const isSelf =
        tenant.userId === auth.user.id ||
        (tenant.email && tenant.email.toLowerCase() === userEmail);
      let isOwner = false;
      if (auth.user.role === 'owner' && tenant.propertyId) {
        const prop = await db.properties.findById(tenant.propertyId);
        isOwner = Boolean(prop && prop.ownerId === auth.user.id);
      }
      if (!isSelf && !isOwner) {
        return NextResponse.json(
          { success: false, error: 'FORBIDDEN: Unauthorized to view deposit routing for this tenant.' },
          { status: 403 }
        );
      }
    }

    const sqlite = db.getSqlite();
    const options = await resolveRoutingOptions(sqlite, tenant);

    return NextResponse.json({
      success: true,
      data: options
    });
  } catch (error) {
    console.error('[API GET /api/tenants/deposit-payment] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to load deposit escrow routing options.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Sign in required to pay security deposit.' },
        { status: 401 }
      );
    }

    const body = await req.json();
    const action = String(body.action || '').trim().toUpperCase();

    // Special action: Primary roommate refunds a moving-out/exited roommate's equal deposit share via Staywise Escrow
    if (action === 'REFUND_ROOMMATE_SHARE') {
      const roommateTenantId = String(body.roommateTenantId || body.tenantId || '').trim();
      if (!roommateTenantId) {
        return NextResponse.json({ success: false, error: 'roommateTenantId is required.' }, { status: 400 });
      }
      const sqlite = db.getSqlite();
      const rmRow = sqlite.prepare('SELECT * FROM tenants WHERE id = ? LIMIT 1').get(roommateTenantId) as any;
      if (!rmRow) {
        return NextResponse.json({ success: false, error: 'Roommate tenant record not found.' }, { status: 404 });
      }
      const primaryId = rmRow.deposit_reimburse_to_tenant_id;
      const primaryRow = primaryId
        ? (sqlite.prepare('SELECT * FROM tenants WHERE id = ? LIMIT 1').get(primaryId) as any)
        : null;
      const isPrimaryCaller = primaryRow && (
        primaryRow.user_id === auth.user.id ||
        String(primaryRow.email || '').toLowerCase() === auth.user.email.toLowerCase()
      );
      if (auth.user.role !== 'admin' && !isPrimaryCaller) {
        return NextResponse.json(
          { success: false, error: 'FORBIDDEN: Only the primary deposit holder or admin can refund this roommate share.' },
          { status: 403 }
        );
      }
      const refundAmt = Number(body.amount) > 0
        ? Number(body.amount)
        : Number(rmRow.deposit_share_amount || rmRow.deposit_paid || 0);
      if (refundAmt <= 0) {
        return NextResponse.json({ success: false, error: 'Invalid roommate refund amount.' }, { status: 400 });
      }
      const rmBank = readBankSettingsForUser(sqlite, rmRow.user_id || undefined);
      const rmDest = formatDestinationMasked(rmBank.bankName, rmBank.accountMasked, rmBank.upiId);
      const refundRef = `SW-ESC-REF-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const paidAt = new Date().toISOString();

      sqlite.prepare(
        "UPDATE tenants SET deposit_status = 'REFUNDED', deposit_reimburse_status = 'REFUNDED' WHERE id = ?"
      ).run(rmRow.id);
      db.syncCache();

      await db.ledger.create({
        description: `Escrow Roommate Deposit Refund: ${primaryRow?.name || 'Primary Holder'} → ${rmRow.name} (${rmDest}, Unit ${rmRow.unit_number}) [${refundRef}]`,
        type: 'DEBIT',
        amount: refundAmt,
        account: '2100-SECURITY-DEPOSIT-ESCROW',
        entityType: 'SECURITY_DEPOSIT',
        referenceId: rmRow.id,
        settlementStatus: 'CLEARED'
      });

      invalidateBootstrapCache();
      return NextResponse.json({
        success: true,
        message: `₹${refundAmt.toLocaleString('en-IN')} refunded back to ${rmRow.name} (${rmDest}) via Staywise Escrow.`,
        refundTxnRef: refundRef,
        destinationMasked: rmDest,
        amount: refundAmt,
        paidAt
      });
    }

    const tenantId = String(body.tenantId || '').trim();
    const paymentMethod = String(body.paymentMethod || 'UPI').trim();
    const paymentReference = String(body.paymentReference || `DEP-${Date.now().toString().slice(-6)}`).trim();
    const requestedRecipientRaw = String(body.recipientType || '').trim().toUpperCase();

    if (!tenantId) {
      return NextResponse.json(
        { success: false, error: 'Tenant ID is required.' },
        { status: 400 }
      );
    }

    const tenant = await db.tenants.findById(tenantId);
    if (!tenant) {
      return NextResponse.json(
        { success: false, error: 'Tenant record not found.' },
        { status: 404 }
      );
    }

    if (auth.user.role !== 'admin') {
      const userEmail = auth.user.email.toLowerCase();
      const isSelf =
        tenant.userId === auth.user.id ||
        (tenant.email && tenant.email.toLowerCase() === userEmail);
      let isOwner = false;
      if (auth.user.role === 'owner' && tenant.propertyId) {
        const prop = await db.properties.findById(tenant.propertyId);
        isOwner = Boolean(prop && prop.ownerId === auth.user.id);
      }
      if (!isSelf && !isOwner) {
        return NextResponse.json(
          { success: false, error: 'FORBIDDEN: Unauthorized to record deposit payment for this tenant.' },
          { status: 403 }
        );
      }
    }

    if (tenant.depositStatus === 'PAID') {
      return NextResponse.json({
        success: true,
        alreadyPaid: true,
        message: 'Security deposit is already marked as Paid.',
        data: tenant
      });
    }

    const sqlite = db.getSqlite();
    const bodyAmount = Number(body.amount);
    const routingOptions = await resolveRoutingOptions(
      sqlite,
      tenant,
      bodyAmount > 0 ? bodyAmount : undefined
    );

    const recipientType: RecipientType =
      requestedRecipientRaw === 'PRIMARY_ROOMMATE'
        ? 'PRIMARY_ROOMMATE'
        : requestedRecipientRaw === 'OWNER_ESCROW'
        ? 'OWNER_ESCROW'
        : routingOptions.recommendedRecipient;

    if (recipientType === 'PRIMARY_ROOMMATE' && !routingOptions.roommateOption) {
      return NextResponse.json(
        {
          success: false,
          error: 'No verified primary roommate holding the full deposit was found for this unit.'
        },
        { status: 400 }
      );
    }

    // Lock owner payment option when a primary roommate already paid the full deposit to the owner
    if (
      recipientType === 'OWNER_ESCROW' &&
      routingOptions.ownerOptionLocked &&
      auth.user.role !== 'admin'
    ) {
      return NextResponse.json(
        {
          success: false,
          code: 'OWNER_DEPOSIT_ALREADY_HELD',
          error: `Owner already holds the full deposit paid by ${routingOptions.roommateOption?.recipientName}. Your share must be routed to your primary roommate.`
        },
        { status: 400 }
      );
    }

    const chosenDestination: DestinationOption =
      recipientType === 'PRIMARY_ROOMMATE' && routingOptions.roommateOption
        ? routingOptions.roommateOption
        : routingOptions.ownerOption;

    const depositAmount = routingOptions.depositAmount;
    if (depositAmount <= 0) {
      return NextResponse.json(
        { success: false, error: 'No security deposit amount configured for this lease.' },
        { status: 400 }
      );
    }

    const paidAt = new Date().toISOString();
    const escrowTxnRef = `SW-ESC-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;

    // Update deposit status directly in SQLite tenants table
    if (recipientType === 'PRIMARY_ROOMMATE') {
      sqlite
        .prepare(
          `UPDATE tenants
           SET deposit_status = 'PAID',
               deposit_paid_at = ?,
               deposit_paid = ?,
               deposit_reimburse_to_tenant_id = COALESCE(deposit_reimburse_to_tenant_id, ?),
               deposit_reimburse_status = 'PAID'
           WHERE id = ?`
        )
        .run(
          paidAt,
          depositAmount,
          chosenDestination.recipientTenantId || null,
          tenant.id
        );
    } else {
      sqlite
        .prepare(
          "UPDATE tenants SET deposit_status = 'PAID', deposit_paid_at = ?, deposit_paid = ? WHERE id = ?"
        )
        .run(paidAt, depositAmount, tenant.id);
    }
    db.syncCache();

    // Double-entry Escrow-Routed Ledger Pair:
    // 1. CREDIT collection from tenant into Staywise Escrow
    await db.ledger.create({
      description: `Escrow Collection: ${
        recipientType === 'PRIMARY_ROOMMATE' ? 'Advance share reimbursement' : 'Security deposit'
      } from ${tenant.name} (Unit ${tenant.unitNumber}, ${tenant.propertyName}) via ${paymentMethod} [Ref: ${paymentReference} | ${escrowTxnRef}]`,
      type: 'CREDIT',
      amount: depositAmount,
      account: '2100-SECURITY-DEPOSIT-ESCROW',
      entityType: 'SECURITY_DEPOSIT',
      referenceId: tenant.id,
      settlementStatus: 'CLEARED'
    });

    // 2. DEBIT routed payout from Staywise Escrow to verified Owner or Primary Roommate destination
    await db.ledger.create({
      description: `Escrow Routed Payout → ${
        recipientType === 'PRIMARY_ROOMMATE' ? 'Primary Roommate' : 'Property Owner'
      } ${chosenDestination.recipientName} (${chosenDestination.destinationMasked}) for ${tenant.name}, Unit ${tenant.unitNumber} [${escrowTxnRef}]`,
      type: 'DEBIT',
      amount: depositAmount,
      account: '2100-SECURITY-DEPOSIT-ESCROW',
      entityType: 'SECURITY_DEPOSIT',
      referenceId: tenant.id,
      settlementStatus: 'CLEARED'
    });

    invalidateBootstrapCache();
    const updatedTenant = await db.tenants.findById(tenant.id);

    const routingReceipt = {
      escrowTxnRef,
      paymentReference,
      recipientType,
      recipientName: chosenDestination.recipientName,
      destinationMasked: chosenDestination.destinationMasked,
      bankName: chosenDestination.bankName,
      ifsc: chosenDestination.ifsc,
      upiId: chosenDestination.upiId,
      amount: depositAmount,
      paymentMethod,
      paidAt
    };

    return NextResponse.json({
      success: true,
      message: `₹${depositAmount.toLocaleString('en-IN')} collected into Staywise Escrow and routed to ${
        recipientType === 'PRIMARY_ROOMMATE' ? 'Roommate' : 'Owner'
      } ${chosenDestination.recipientName} (${chosenDestination.destinationMasked}).`,
      data: updatedTenant,
      paymentReference,
      escrowTxnRef,
      routingReceipt,
      paidAt
    });
  } catch (error) {
    console.error('[API /api/tenants/deposit-payment] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to record security deposit payment.' },
      { status: 500 }
    );
  }
}
