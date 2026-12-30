import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { getAuthenticatedUser } from '../../../../lib/security/authorization';
import { isPgCategory } from '../../../../lib/security/kycUniqueness';

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Sign in required.' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const tenantIdParam = searchParams.get('tenantId')?.trim();

    const allTenants = await db.tenants.findMany();
    const tenant = tenantIdParam
      ? allTenants.find(t => t.id === tenantIdParam)
      : allTenants.find(
          t =>
            t.status !== 'Moved Out' &&
            (t.userId === auth.user.id ||
              (t.email && t.email.toLowerCase() === auth.user.email.toLowerCase()))
        );

    if (!tenant) {
      return NextResponse.json(
        { success: false, error: 'Tenant record not found.' },
        { status: 404 }
      );
    }

    const prop = tenant.propertyId ? await db.properties.findById(tenant.propertyId) : null;
    if (auth.user.role !== 'admin') {
      const isSelf =
        tenant.userId === auth.user.id ||
        (tenant.email && tenant.email.toLowerCase() === auth.user.email.toLowerCase());
      const isOwner = Boolean(prop && prop.ownerId === auth.user.id);
      if (!isSelf && !isOwner) {
        return NextResponse.json(
          { success: false, error: 'FORBIDDEN: Unauthorized access to tenancy readiness.' },
          { status: 403 }
        );
      }
    }

    // 1. Check Security Deposit Gate
    const depositRequired = Number(tenant.depositPaid || 0) > 0;
    const depositStatus = tenant.depositStatus || 'PENDING';
    const depositReady = !depositRequired || depositStatus === 'PAID' || depositStatus === 'REFUNDED';

    // 2. Check Tenant Bank & Auto-Debit Gate (SQLite settings)
    const tenantLookupIds = [tenant.userId, tenant.id].filter(Boolean) as string[];
    let tenantSettings: any = null;
    for (const uid of tenantLookupIds) {
      const s = await db.settings.getForUser(uid);
      if (s) {
        tenantSettings = s;
        break;
      }
    }
    const tenantBankReady = Boolean(
      tenantSettings?.bankName &&
      tenantSettings?.bankAccount &&
      tenantSettings?.ifsc
    );
    const tenantAutopayReady = Boolean(tenantSettings?.preferences?.autopayEnabled);
    const pennyDropVerified = Boolean(tenantSettings?.preferences?.pennyDropVerified);
    const pennyDropRef = tenantSettings?.preferences?.pennyDropRef || '';
    const rentProtectionOpted = Boolean(tenantSettings?.preferences?.rentProtectionOpted);
    const refundDestination = tenantBankReady
      ? `${tenantSettings.bankName} ••${String(tenantSettings.bankAccount).slice(-4)} (${tenantSettings.ifsc})${tenantSettings.upiId ? ` / ${tenantSettings.upiId}` : ''}`
      : (tenantSettings?.upiId || '');

    // 3. Check Owner eKYC & Payout Bank Gate
    const ownerUser = prop?.ownerId ? await db.users.findById(prop.ownerId) : null;
    const ownerSettings = prop?.ownerId ? await db.settings.getForUser(prop.ownerId) : null;
    const ownerKycReady = ownerUser ? Boolean(ownerUser.ekycVerified) : true;
    const ownerBankReady = Boolean(
      (ownerSettings?.bankName && ownerSettings?.bankAccount && ownerSettings?.ifsc) ||
      ownerSettings?.upiId
    );

    // 4. Compute exact unpaid rent/utility dues for this tenant
    const allInvoices = await db.invoices.findMany({ tenantId: tenant.id });
    const unpaidDuesTotal = allInvoices
      .filter(i => i.status !== 'Paid')
      .reduce((sum, i) => sum + Math.max(0, (Number(i.totalAmount) || 0) - (Number(i.paidAmount) || 0)), 0);

    const depositHeld = depositStatus === 'PAID' ? Number(tenant.depositPaid || 0) : 0;
    const estimatedRefund = Math.max(0, depositHeld - unpaidDuesTotal);

    const blockers: string[] = [];
    if (!depositReady) {
      blockers.push(`Security deposit (₹${Number(tenant.depositPaid || 0).toLocaleString('en-IN')}) must be paid into escrow.`);
    }
    if (!tenantBankReady) {
      blockers.push('Tenant must link and verify their Bank Account (Bank Name, A/C #, IFSC).');
    }
    if (!tenantAutopayReady) {
      blockers.push('Tenant must activate mandatory Rent Auto-Debit (UPI AutoPay, Card, or eNACH).');
    }
    if (!ownerKycReady) {
      blockers.push('Owner must complete mandatory Aadhaar & PAN eKYC verification.');
    }
    if (!ownerBankReady) {
      blockers.push('Owner must connect their Payout Bank Account to receive rent & deposits.');
    }

    const agreementRequired = !isPgCategory(tenant.tenancyType) && !isPgCategory(prop?.type);
    const agreementUnlocked = agreementRequired
      ? (depositReady && tenantBankReady && tenantAutopayReady && ownerKycReady && ownerBankReady)
      : true;

    return NextResponse.json({
      success: true,
      data: {
        tenantId: tenant.id,
        agreementRequired,
        agreementUnlocked,
        depositRequired,
        depositAmount: Number(tenant.depositPaid || 0),
        depositStatus,
        depositReady,
        tenantBankReady,
        tenantAutopayReady,
        pennyDropVerified,
        pennyDropRef,
        rentProtectionOpted,
        ownerKycReady,
        ownerBankReady,
        unpaidDuesTotal,
        depositHeld,
        estimatedRefund,
        refundDestination,
        blockers
      }
    }, {
      headers: { 'Cache-Control': 'no-store' }
    });
  } catch (error) {
    console.error('[API /api/tenants/agreement-readiness] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to check agreement readiness.' },
      { status: 500 }
    );
  }
}
