import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { getAuthenticatedUser } from '../../../../lib/security/authorization';
import { invalidateBootstrapCache } from '../../../../lib/cache/apiCache';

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
    const tenantId = String(body.tenantId || '').trim();
    const paymentMethod = String(body.paymentMethod || 'UPI').trim();
    const paymentReference = String(body.paymentReference || `DEP-${Date.now().toString().slice(-6)}`).trim();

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

    const depositAmount = Number(body.amount) > 0 ? Number(body.amount) : Number(tenant.depositPaid || 0);
    if (depositAmount <= 0) {
      return NextResponse.json(
        { success: false, error: 'No security deposit amount configured for this lease.' },
        { status: 400 }
      );
    }

    const paidAt = new Date().toISOString();

    // Update deposit status directly in SQLite tenants table
    const sqlite = (db as any).sqlite;
    sqlite.prepare(
      "UPDATE tenants SET deposit_status = 'PAID', deposit_paid_at = ?, deposit_paid = ? WHERE id = ?"
    ).run(paidAt, depositAmount, tenant.id);
    if (typeof (db as any).syncRootDb === 'function') {
      (db as any).syncRootDb();
    }

    // Record double-entry ledger transaction visible to Owner & Admin
    await db.ledger.create({
      description: `Security Deposit paid by ${tenant.name} (Unit ${tenant.unitNumber}, ${tenant.propertyName}) via ${paymentMethod} [Ref: ${paymentReference}]`,
      type: 'CREDIT',
      amount: depositAmount,
      account: '2100-SECURITY-DEPOSIT-ESCROW',
      entityType: 'SECURITY_DEPOSIT',
      referenceId: tenant.id,
      settlementStatus: 'CLEARED'
    });

    invalidateBootstrapCache();
    const updatedTenant = await db.tenants.findById(tenant.id);

    return NextResponse.json({
      success: true,
      message: `Security deposit of ₹${depositAmount.toLocaleString('en-IN')} paid and recorded in escrow ledger.`,
      data: updatedTenant,
      paymentReference,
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
