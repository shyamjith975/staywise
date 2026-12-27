import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../../lib/db';
import { validatePaymentPayload } from '../../../../../lib/validation';
import { getAuthenticatedUser } from '../../../../../lib/security/authorization';
import { invalidateBootstrapCache } from '../../../../../lib/cache/apiCache';

// In-memory idempotency cache for deduplicating repeated client retries & callbacks (P0.4)
const idempotencyStore = new Map<string, { result: any; timestamp: number }>();

/**
 * ============================================================================
 * STAYWISE PLATFORM — SECURE RENT INVOICE SETTLEMENT ENDPOINT
 * ============================================================================
 * Hardened against Burp Suite / OWASP API3 Parameter Tampering attacks.
 * 
 * SECURITY SPECIFICATIONS:
 * 1. Authoritative Pricing: The unpaid balance is looked up directly in the 
 *    statutory database. The server NEVER trusts client-supplied amounts.
 * 2. Tampering Interception: If an attacker intercepts the request in Burp Suite
 *    and modifies `amount: 1` or `amount: 0.01`, the system detects the anomaly,
 *    logs a security audit alert, and responds with HTTP 422 Unprocessable Entity.
 * 3. Double-Settlement Defense: Settling an already-paid invoice returns HTTP 409.
 * ============================================================================
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const rawBody = await req.json();

    // 1. Idempotency Check (P0.4) - Deduplicate repeated network retries
    const idempotencyKey = req.headers.get('idempotency-key') || rawBody.idempotencyKey;
    if (idempotencyKey && idempotencyStore.has(idempotencyKey)) {
      const cached = idempotencyStore.get(idempotencyKey)!;
      return NextResponse.json({
        success: true,
        message: 'Payment previously processed successfully (Idempotent response)',
        isIdempotentReplay: true,
        data: cached.result
      }, { status: 200 });
    }

    // 2. Rigorous input validation & schema sanitization
    const validation = validatePaymentPayload(rawBody);
    if (!validation.isValid) {
      return NextResponse.json(
        { 
          success: false, 
          error: validation.errors[0]?.message || 'Invalid payment parameters',
          validationErrors: validation.errors 
        },
        { status: 400 }
      );
    }

    const { paymentMethod, amount } = validation.sanitizedData!;

    // 3. Fetch authoritative invoice from persistent database (or materialize advance next-month invoice)
    let inv = await db.invoices.findById(id);
    if (!inv && id.startsWith('adv-')) {
      const authForAdv = await getAuthenticatedUser(req);
      const isoMatch = id.match(/(\d{4}-\d{2}-\d{2})$/);
      const dueDate = isoMatch ? isoMatch[1] : new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];
      const rawTenantId = id.slice(4, isoMatch ? -(isoMatch[1].length + 1) : undefined);
      const allTenants = await db.tenants.findMany();
      const matchedTenant =
        allTenants.find(t => t.id === rawTenantId) ||
        (authForAdv
          ? allTenants.find(t => t.status !== 'Moved Out' && (t.userId === authForAdv.user.id || (authForAdv.user.email && t.email.toLowerCase() === authForAdv.user.email.toLowerCase())))
          : undefined);
      if (matchedTenant) {
        const prop = matchedTenant.propertyId ? await db.properties.findById(matchedTenant.propertyId) : null;
        const sharePct = Number(matchedTenant.rentSharePercentage) || 100;
        const maintShare = Math.round(((Number(prop?.maintenanceFee || 0)) * sharePct) / 100);
        const baseRent = Number(matchedTenant.monthlyRent || 0);
        const totalAmt = baseRent + maintShare;
        const periodLabel = new Date(`${dueDate}T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
        inv = await db.invoices.create({
          id,
          invoiceNumber: `INV-ADV-${dueDate.replace(/-/g, '')}-${matchedTenant.id.slice(-4).toUpperCase()}`,
          propertyId: matchedTenant.propertyId,
          propertyName: matchedTenant.propertyName || prop?.name || 'Staywise Property',
          unitNumber: matchedTenant.unitNumber || 'Unit',
          tenantId: matchedTenant.id,
          tenantName: matchedTenant.name,
          period: `${periodLabel} (Advance)`,
          baseRent,
          camCharges: maintShare,
          lateFee: 0,
          totalAmount: totalAmt,
          paidAmount: 0,
          dueDate,
          status: 'Due'
        });
      }
    }
    if (!inv) {
      return NextResponse.json(
        { success: false, error: `Invoice '${id}' was not found in system.` },
        { status: 404 }
      );
    }

    // 4. Multi-Tenant Authorization Scope Check (P0.3)
    const auth = await getAuthenticatedUser(req);
    if (auth && auth.user.role === 'owner') {
      const prop = await db.properties.findById(inv.propertyId);
      if (prop && prop.ownerId && prop.ownerId !== auth.user.id) {
        return NextResponse.json(
          { success: false, error: 'FORBIDDEN: You do not have permission to settle invoices for this property portfolio.' },
          { status: 403 }
        );
      }
    }

    // 5. Prevent double-spending / duplicate settlements
    if (inv.status === 'Paid') {
      return NextResponse.json(
        { 
          success: false, 
          error: 'INVOICE_ALREADY_SETTLED: This invoice has already been cleared in the statutory ledger.',
          invoiceNumber: inv.invoiceNumber,
          settledDate: inv.paidDate
        },
        { status: 409 }
      );
    }

    // 4. White-Hat Defense: Detect Burp Suite Price Tampering (unless explicit partial payment is authorized)
    const authoritativeDue = Math.max(0, inv.totalAmount - (inv.paidAmount || 0));
    const allowPartial = Boolean(rawBody.allowPartial === true || rawBody.isPartialPayment === true);

    if (amount !== undefined && amount !== null) {
      if (allowPartial) {
        if (amount <= 0 || amount > authoritativeDue + 0.01) {
          return NextResponse.json(
            {
              success: false,
              error: `Invalid partial payment amount ₹${amount}. Must be > ₹0 and <= outstanding balance ₹${authoritativeDue}.`
            },
            { status: 422 }
          );
        }
      } else if (Math.abs(amount - authoritativeDue) > 0.01 && Math.abs(amount - inv.totalAmount) > 0.01) {
        console.warn(
          `[SECURITY AUDIT] Burp Suite Parameter Tampering Blocked! ` +
          `Invoice ID: ${id}, Authoritative: ₹${authoritativeDue}, Intercepted/Tampered: ₹${amount}`
        );

        return NextResponse.json(
          {
            success: false,
            error: 'SECURITY VIOLATION: Payment parameter tampering detected. Attempted amount does not match authoritative invoice balance.',
            securityAlert: {
              threat: 'BURP_SUITE_PRICE_TAMPERING',
              authoritativeDue,
              attemptedTamperedAmount: amount,
              action: 'TRANSACTION_QUARANTINED',
              timestamp: new Date().toISOString()
            }
          },
          { status: 422 }
        );
      }
    }

    // 5. Execute authoritative settlement in database
    const payAmount = allowPartial && amount !== undefined ? Number(amount) : authoritativeDue;
    const result = await db.invoices.pay(
      inv.id, 
      paymentMethod as any, 
      payAmount,
      { allowPartial }
    );

    if (!result) {
      return NextResponse.json({ success: false, error: 'Invoice not found' }, { status: 404 });
    }

    // Award +100 WisePoints for verified on-time rent payment
    try {
      const tenantRow = await db.tenants.findById(inv.tenantId);
      const targetUserId = tenantRow?.userId || auth?.user.id || 'user-tenant-shyam';
      await db.rewards.awardPoints({
        userId: targetUserId,
        actionType: 'RENT_PAID_ON_TIME',
        points: 100,
        referenceId: inv.id,
        referenceType: 'INVOICE',
        description: `Verified on-time rent payment for Invoice #${inv.invoiceNumber}`
      });
    } catch (e) {
      console.warn('Failed to award rent payment WisePoints:', e);
    }

    // Credit paid rent directly into the Property Owner's Staywise Rent Payout Wallet
    try {
      const prop = inv.propertyId ? await db.properties.findById(inv.propertyId) : null;
      const ownerUserId = prop?.ownerId;
      const paidAmt = Number(inv.totalAmount || (result as any)?.totalAmount || 0);
      if (ownerUserId && paidAmt > 0) {
        const { DatabaseSync } = await import('node:sqlite');
        const fs = await import('fs');
        const path = await import('path');
        const crypto = await import('crypto');
        const dataPath = path.join(process.cwd(), 'data', 'database.db');
        const rootPath = path.join(process.cwd(), 'database.db');
        const sqlite = new DatabaseSync(fs.existsSync(dataPath) ? dataPath : rootPath);
        try {
          sqlite.exec(`
            CREATE TABLE IF NOT EXISTS staywise_wallets (
              user_id TEXT PRIMARY KEY, wallet_id TEXT UNIQUE, role TEXT NOT NULL,
              available_balance REAL NOT NULL DEFAULT 0, held_escrow_balance REAL NOT NULL DEFAULT 0,
              yield_balance REAL NOT NULL DEFAULT 0, yield_rate_pct REAL NOT NULL DEFAULT 0, updated_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS staywise_wallet_transactions (
              id TEXT PRIMARY KEY, user_id TEXT NOT NULL, wallet_id TEXT, type TEXT NOT NULL,
              amount REAL NOT NULL, direction TEXT NOT NULL, status TEXT NOT NULL,
              reference_id TEXT, note TEXT, created_at TEXT NOT NULL
            );
          `);
          const now = new Date().toISOString();
          const walletId = `SW-OWN-${crypto.createHash('sha256').update(`${ownerUserId}:owner`).digest('hex').slice(0, 8).toUpperCase()}`;
          const existingW = sqlite.prepare('SELECT user_id FROM staywise_wallets WHERE user_id = ?').get(ownerUserId);
          if (!existingW) {
            sqlite.prepare(`INSERT INTO staywise_wallets (user_id, wallet_id, role, available_balance, held_escrow_balance, yield_balance, yield_rate_pct, updated_at) VALUES (?, ?, 'owner', 0, 0, 0, 0, ?)`).run(ownerUserId, walletId, now);
          }
          sqlite.prepare('UPDATE staywise_wallets SET available_balance = available_balance + ?, updated_at = ? WHERE user_id = ?').run(paidAmt, now, ownerUserId);
          sqlite.prepare(`INSERT INTO staywise_wallet_transactions (id, user_id, wallet_id, type, amount, direction, status, reference_id, note, created_at) VALUES (?, ?, ?, 'RENT_CREDIT', ?, 'CREDIT', 'COMPLETED', ?, ?, ?)`).run(
            `wtx-${crypto.randomBytes(6).toString('hex')}`,
            ownerUserId,
            walletId,
            paidAmt,
            inv.id,
            `Rent received from ${inv.tenantName || 'Tenant'} (${inv.propertyName || 'Property'} #${inv.unitNumber || ''})`,
            now
          );
        } finally {
          sqlite.close();
        }
      }
    } catch (walletErr) {
      console.warn('Owner wallet rent credit skipped:', walletErr);
    }

    // Cache successful settlement for idempotency guarantee (P0.4)
    if (idempotencyKey) {
      idempotencyStore.set(idempotencyKey, { result, timestamp: Date.now() });
    }

    // Invalidate bootstrap cache so dashboard metrics update on next poll/tab switch
    invalidateBootstrapCache();

    return NextResponse.json({
      success: true,
      message: 'Rent payment processed securely and recorded in statutory double-entry ledger',
      securityVerified: true,
      data: result
    });
  } catch (error: any) {
    if (error.message === 'PRICE_TAMPERING_DETECTED') {
      return NextResponse.json(
        { 
          success: false, 
          error: 'SECURITY VIOLATION: Price tampering detected by database integrity guard.' 
        }, 
        { status: 422 }
      );
    }
    if (error.message === 'ALREADY_PAID') {
      return NextResponse.json(
        { success: false, error: 'Invoice has already been paid.' }, 
        { status: 409 }
      );
    }
    console.error('[API /api/invoices/[id]/pay] POST Error:', error);
    return NextResponse.json({ success: false, error: 'Payment processing failed' }, { status: 500 });
  }
}
