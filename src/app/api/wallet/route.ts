import { NextRequest, NextResponse } from 'next/server';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { DatabaseSync } from 'node:sqlite';
import { db } from '../../../lib/db';
import { getAuthenticatedUser } from '../../../lib/security/authorization';
import { invalidateBootstrapCache } from '../../../lib/cache/apiCache';

function openWalletDb(): DatabaseSync {
  const dataPath = path.join(process.cwd(), 'data', 'database.db');
  const rootPath = path.join(process.cwd(), 'database.db');
  const dbPath = fs.existsSync(dataPath) ? dataPath : rootPath;
  const sqlite = new DatabaseSync(dbPath);
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS staywise_wallets (
      user_id TEXT PRIMARY KEY,
      wallet_id TEXT UNIQUE,
      role TEXT NOT NULL,
      available_balance REAL NOT NULL DEFAULT 0,
      held_escrow_balance REAL NOT NULL DEFAULT 0,
      yield_balance REAL NOT NULL DEFAULT 0,
      yield_rate_pct REAL NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS staywise_wallet_transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      wallet_id TEXT,
      type TEXT NOT NULL,
      amount REAL NOT NULL,
      direction TEXT NOT NULL,
      status TEXT NOT NULL,
      reference_id TEXT,
      note TEXT,
      created_at TEXT NOT NULL
    );
  `);
  // Safe additive migrations for existing tables
  try { sqlite.exec('ALTER TABLE staywise_wallets ADD COLUMN wallet_id TEXT;'); } catch {}
  try { sqlite.exec('ALTER TABLE staywise_wallets ADD COLUMN yield_balance REAL NOT NULL DEFAULT 0;'); } catch {}
  try { sqlite.exec('ALTER TABLE staywise_wallet_transactions ADD COLUMN wallet_id TEXT;'); } catch {}
  return sqlite;
}

function makeUniqueWalletId(userId: string, role: string): string {
  const prefix = role === 'owner' ? 'SW-OWN' : role === 'tenant' ? 'SW-TEN' : role === 'admin' ? 'SW-ADM' : 'SW-USR';
  const digest = crypto.createHash('sha256').update(`${userId}:${role}`).digest('hex').slice(0, 8).toUpperCase();
  return `${prefix}-${digest}`;
}

function getOrCreateWallet(sqlite: DatabaseSync, userId: string, role: string) {
  let row = sqlite.prepare('SELECT * FROM staywise_wallets WHERE user_id = ?').get(userId) as any;
  const expectedWalletId = makeUniqueWalletId(userId, role);
  if (!row) {
    const now = new Date().toISOString();
    sqlite.prepare(`
      INSERT INTO staywise_wallets (user_id, wallet_id, role, available_balance, held_escrow_balance, yield_balance, yield_rate_pct, updated_at)
      VALUES (?, ?, ?, 0, 0, 0, 0, ?)
    `).run(userId, expectedWalletId, role, now);
    row = sqlite.prepare('SELECT * FROM staywise_wallets WHERE user_id = ?').get(userId) as any;
  } else if (!row.wallet_id || row.role !== role) {
    sqlite.prepare('UPDATE staywise_wallets SET wallet_id = ?, role = ?, updated_at = ? WHERE user_id = ?')
      .run(expectedWalletId, role, new Date().toISOString(), userId);
    row = sqlite.prepare('SELECT * FROM staywise_wallets WHERE user_id = ?').get(userId) as any;
  }
  return row;
}

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Sign in required.' }, { status: 401 });
    }

    const sqlite = openWalletDb();
    try {
      const wallet = getOrCreateWallet(sqlite, auth.user.id, auth.user.role);
      const txns = sqlite
        .prepare('SELECT * FROM staywise_wallet_transactions WHERE user_id = ? AND (wallet_id IS NULL OR wallet_id = ?) ORDER BY created_at DESC LIMIT 50')
        .all(auth.user.id, wallet.wallet_id) as any[];

      // Read live fintech partner yield rate configured by Admin (default 0% — never fake)
      const allUsers = await db.users.findMany();
      const adminUser = allUsers.find(u => u.role === 'admin');
      const adminSettings = adminUser ? await db.settings.getForUser(adminUser.id) : null;
      const yieldRatePct = Number(adminSettings?.preferences?.walletYieldRatePct || 0);

      // Compute strictly role-scoped DB escrow & rent totals
      const [allProps, allTenants, allInvoices, mySettings] = await Promise.all([
        db.properties.findMany(),
        db.tenants.findMany(),
        db.invoices.findMany(),
        db.settings.getForUser(auth.user.id)
      ]);

      let derivedEscrowHeld = 0;
      let derivedRentCollected = 0;
      let depositRefunded = 0;
      let depositDeducted = 0;
      let deductionHistory: Array<{
        id: string;
        propertyName: string;
        unitOrBed: string;
        tenantName: string;
        depositPaid: number;
        totalDeducted: number;
        refundAmount: number;
        status: string;
        deductions: Array<{ item: string; amount: number; category?: string }>;
        createdAt: string;
      }> = [];
      if (auth.user.role === 'owner' || auth.user.role === 'admin') {
        const myPropIds = new Set(
          allProps
            .filter(p => auth.user.role === 'admin' || p.ownerId === auth.user.id)
            .map(p => p.id)
        );
        derivedEscrowHeld = allTenants
          .filter(t => t.status !== 'Moved Out' && t.propertyId && myPropIds.has(t.propertyId) && t.depositStatus === 'PAID')
          .reduce((s, t) => s + Number(t.depositPaid || 0), 0);
        derivedRentCollected = allInvoices
          .filter(i => i.status === 'Paid' && i.propertyId && myPropIds.has(i.propertyId))
          .reduce((s, i) => s + Number(i.paidAmount || i.totalAmount || 0), 0);

        const allDisputes = await db.disputes.findMany();
        const ownerDisputes = allDisputes.filter(
          d => auth.user.role === 'admin' || (d.propertyId && myPropIds.has(d.propertyId))
        );
        for (const d of ownerDisputes) {
          const deds = Array.isArray(d.deductions) ? d.deductions : [];
          const dedSum = deds.reduce((s: number, item: any) => s + Number(item?.amount || 0), 0) || Number(d.disputedAmount || 0);
          const refundAmt = Number(d.proposedRefund || 0) > 0
            ? Number(d.proposedRefund)
            : Math.max(0, Number(d.depositPaid || 0) - dedSum);
          depositDeducted += dedSum;
          if (d.status === 'Refund Processed' || d.status === 'Agreed') {
            depositRefunded += refundAmt;
          }
          if (dedSum > 0) {
            deductionHistory.push({
              id: d.id,
              propertyName: d.propertyName || 'Property',
              unitOrBed: d.unitOrBed || '-',
              tenantName: d.tenantName || 'Tenant',
              depositPaid: Number(d.depositPaid || 0),
              totalDeducted: dedSum,
              refundAmount: refundAmt,
              status: d.status || 'Disputed',
              deductions: deds.map((item: any) => ({
                item: String(item?.item || 'Deduction'),
                amount: Number(item?.amount || 0),
                category: item?.category ? String(item.category) : undefined
              })),
              createdAt: d.createdAt || ''
            });
          }
        }
        deductionHistory.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      } else {
        const myTenancies = allTenants.filter(
          t => t.userId === auth.user.id || (auth.user.email && t.email.toLowerCase() === auth.user.email.toLowerCase())
        );
        derivedEscrowHeld = myTenancies
          .filter(t => t.status !== 'Moved Out' && t.depositStatus === 'PAID')
          .reduce((s, t) => s + Number(t.depositPaid || 0), 0);
        const allDisputes = await db.disputes.findMany();
        const myDisputes = allDisputes.filter(
          d => myTenancies.some(mt => mt.name && d.tenantName && mt.name.toLowerCase() === d.tenantName.toLowerCase()) ||
            (auth.user.name && d.tenantName && d.tenantName.toLowerCase() === auth.user.name.toLowerCase())
        );
        for (const d of myDisputes) {
          const deds = Array.isArray(d.deductions) ? d.deductions : [];
          const dedSum = deds.reduce((s: number, item: any) => s + Number(item?.amount || 0), 0) || Number(d.disputedAmount || 0);
          depositDeducted += dedSum;
          if (d.status === 'Refund Processed' || d.status === 'Agreed') {
            depositRefunded += Number(d.proposedRefund || 0) > 0
              ? Number(d.proposedRefund)
              : Math.max(0, Number(d.depositPaid || 0) - dedSum);
          }
        }
      }

      const hasVerifiedBank = Boolean(
        (mySettings?.bankAccount && String(mySettings.bankAccount).trim().length >= 6) ||
        mySettings?.preferences?.tenantBankConfirmed ||
        (Array.isArray(mySettings?.preferences?.ownerBankAccounts) && mySettings.preferences.ownerBankAccounts.length > 0)
      );

      // Masked bank details strictly for THIS authenticated user
      const ownerBanks = Array.isArray(mySettings?.preferences?.ownerBankAccounts)
        ? mySettings!.preferences!.ownerBankAccounts
        : [];
      const primaryOwnerBank = auth.user.role === 'owner'
        ? (ownerBanks.find((b: any) => b?.isPrimary) || ownerBanks[0] || null)
        : null;
      const rawAcct = String(mySettings?.bankAccount || primaryOwnerBank?.accountMasked || '').trim();
      const maskedAcct = rawAcct
        ? (rawAcct.includes('•') || rawAcct.includes('*') ? rawAcct : `•••• •••• ${rawAcct.slice(-4)}`)
        : '';
      const bankDetails = hasVerifiedBank
        ? {
            holderName: String(mySettings?.ownerName || primaryOwnerBank?.holderName || auth.user.name || '').trim(),
            bankName: String(mySettings?.bankName || primaryOwnerBank?.bankName || 'Linked Bank').trim(),
            accountMasked: maskedAcct || 'Verified Account',
            ifsc: String(mySettings?.ifsc || primaryOwnerBank?.ifsc || '').trim()
          }
        : null;

      const yieldBalance = Number(wallet.yield_balance || 0);
      const totalWithdrawn = txns
        .filter(t => t.type === 'WITHDRAW_TO_BANK' && t.direction === 'DEBIT')
        .reduce((s, t) => s + Number(t.amount || 0), 0);
      const totalManualDeposits = txns
        .filter(t => t.type === 'WALLET_DEPOSIT' && t.direction === 'CREDIT')
        .reduce((s, t) => s + Number(t.amount || 0), 0);
      const totalSettlementRefunds = txns
        .filter(t => t.type === 'SETTLEMENT_REFUND' && t.direction === 'CREDIT')
        .reduce((s, t) => s + Number(t.amount || 0), 0);

      // Authoritative available balance derived strictly from SQLite (NO double-counting with Yield Pool!)
      // Owner: total collected rent + held deposits + manual deposits - withdrawn - moved to yield
      // Tenant: refunded settlements + manual deposits - withdrawn - moved to yield
      const derivedGrossBalance = (auth.user.role === 'owner' || auth.user.role === 'admin')
        ? (derivedRentCollected + derivedEscrowHeld + totalManualDeposits)
        : (totalSettlementRefunds + totalManualDeposits);
      const availableBalance = Math.max(0, derivedGrossBalance - totalWithdrawn - yieldBalance);

      // Keep stored available_balance synced for consistency
      sqlite.prepare('UPDATE staywise_wallets SET available_balance = ?, held_escrow_balance = ?, updated_at = ? WHERE user_id = ?')
        .run(availableBalance, derivedEscrowHeld, new Date().toISOString(), auth.user.id);

      const estAnnualYield = yieldRatePct > 0
        ? Math.round((yieldBalance * yieldRatePct) / 100)
        : 0;

      // Admin Platform-Wide Wallet Surveillance (all owners & tenants, read-only)
      let adminOverview: any = null;
      if (auth.user.role === 'admin') {
        const allWalletRows = sqlite.prepare('SELECT * FROM staywise_wallets ORDER BY updated_at DESC').all() as any[];
        const allTxnsRows = sqlite.prepare('SELECT * FROM staywise_wallet_transactions ORDER BY created_at DESC LIMIT 100').all() as any[];
        const userMap = new Map(allUsers.map(u => [u.id, u]));

        // Ensure every owner & tenant in DB appears with accurate live figures
        const walletMap = new Map(allWalletRows.map(w => [w.user_id, w]));
        const trackedUsers = allUsers.filter(u => u.role === 'owner' || u.role === 'tenant');

        const userWallets = trackedUsers.map(u => {
          const w = walletMap.get(u.id);
          const uTxns = allTxnsRows.filter(t => t.user_id === u.id);
          const uWithdrawn = uTxns.filter(t => t.type === 'WITHDRAW_TO_BANK' && t.direction === 'DEBIT').reduce((s, t) => s + Number(t.amount || 0), 0);
          const uManualDep = uTxns.filter(t => t.type === 'WALLET_DEPOSIT' && t.direction === 'CREDIT').reduce((s, t) => s + Number(t.amount || 0), 0);
          const uRefunds = uTxns.filter(t => t.type === 'SETTLEMENT_REFUND' && t.direction === 'CREDIT').reduce((s, t) => s + Number(t.amount || 0), 0);
          const uYield = Number(w?.yield_balance || 0);

          let uRent = 0;
          let uEscrow = 0;
          if (u.role === 'owner') {
            const pIds = new Set(allProps.filter(p => p.ownerId === u.id).map(p => p.id));
            uRent = allInvoices.filter(i => i.status === 'Paid' && i.propertyId && pIds.has(i.propertyId)).reduce((s, i) => s + Number(i.paidAmount || i.totalAmount || 0), 0);
            uEscrow = allTenants.filter(t => t.status !== 'Moved Out' && t.propertyId && pIds.has(t.propertyId) && t.depositStatus === 'PAID').reduce((s, t) => s + Number(t.depositPaid || 0), 0);
          } else {
            uEscrow = allTenants.filter(t => t.status !== 'Moved Out' && (t.userId === u.id || (u.email && t.email.toLowerCase() === u.email.toLowerCase())) && t.depositStatus === 'PAID').reduce((s, t) => s + Number(t.depositPaid || 0), 0);
          }

          const uGross = u.role === 'owner' ? (uRent + uEscrow + uManualDep) : (uRefunds + uManualDep);
          const uAvail = Math.max(0, uGross - uWithdrawn - uYield);
          const wId = w?.wallet_id || makeUniqueWalletId(u.id, u.role);

          return {
            walletId: wId,
            userId: u.id,
            name: u.name,
            email: u.email,
            role: u.role,
            availableBalance: uAvail,
            heldEscrowBalance: uEscrow,
            yieldBalance: uYield,
            totalWithdrawn: uWithdrawn,
            rentCollected: uRent
          };
        });

        adminOverview = {
          totals: {
            walletCount: userWallets.length,
            totalAvailable: userWallets.reduce((s, w) => s + w.availableBalance, 0),
            totalEscrowHeld: userWallets.reduce((s, w) => s + w.heldEscrowBalance, 0),
            totalYieldPool: userWallets.reduce((s, w) => s + w.yieldBalance, 0),
            totalWithdrawn: userWallets.reduce((s, w) => s + w.totalWithdrawn, 0)
          },
          wallets: userWallets,
          transactions: allTxnsRows.map(t => {
            const u = userMap.get(t.user_id);
            return {
              id: t.id,
              walletId: t.wallet_id || (u ? makeUniqueWalletId(u.id, u.role) : ''),
              userName: u?.name || 'User',
              userRole: u?.role || '',
              type: t.type,
              amount: Number(t.amount || 0),
              direction: t.direction,
              status: t.status,
              referenceId: t.reference_id || '',
              note: t.note || '',
              createdAt: t.created_at
            };
          })
        };
      }

      return NextResponse.json({
        success: true,
        data: {
          walletId: String(wallet.wallet_id),
          userId: auth.user.id,
          role: auth.user.role,
          ownerName: auth.user.name,
          availableBalance,
          yieldBalance,
          heldEscrowBalance: derivedEscrowHeld,
          depositRefunded,
          depositDeducted,
          deductionHistory,
          rentCollectedTotal: derivedRentCollected,
          totalWithdrawn,
          yieldRatePct,
          estAnnualYield,
          hasVerifiedBank,
          bankDetails,
          adminOverview,
          transactions: txns.map(t => ({
            id: t.id,
            walletId: t.wallet_id || wallet.wallet_id,
            type: t.type,
            amount: Number(t.amount || 0),
            direction: t.direction,
            status: t.status,
            referenceId: t.reference_id || '',
            note: t.note || '',
            createdAt: t.created_at
          }))
        }
      }, { headers: { 'Cache-Control': 'no-store' } });
    } finally {
      sqlite.close();
    }
  } catch (error) {
    console.error('[API GET /api/wallet] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to load Staywise Wallet.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Sign in required.' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || '').toUpperCase();
    const sqlite = openWalletDb();

    try {
      const wallet = getOrCreateWallet(sqlite, auth.user.id, auth.user.role);
      const walletId = String(wallet.wallet_id);

      // 1. Deposit funds into personal Staywise Wallet (Owner or Tenant) — requires bank confirmation
      if (action === 'DEPOSIT') {
        const amount = Number(body.amount || 0);
        if (!Number.isFinite(amount) || amount <= 0) {
          return NextResponse.json({ success: false, error: 'Enter a valid deposit amount greater than ₹0.' }, { status: 400 });
        }
        if (body.bankConfirmed === false) {
          return NextResponse.json({ success: false, error: 'Please confirm the bank deposit before submitting.' }, { status: 400 });
        }
        const now = new Date().toISOString();
        const txnId = `wtx-${crypto.randomBytes(6).toString('hex')}`;
        const userRef = String(body.bankReference || '').trim();
        sqlite.exec('BEGIN');
        try {
          sqlite.prepare('UPDATE staywise_wallets SET available_balance = available_balance + ?, updated_at = ? WHERE user_id = ?')
            .run(amount, now, auth.user.id);
          sqlite.prepare(`
            INSERT INTO staywise_wallet_transactions (id, user_id, wallet_id, type, amount, direction, status, reference_id, note, created_at)
            VALUES (?, ?, ?, 'WALLET_DEPOSIT', ?, 'CREDIT', 'COMPLETED', ?, ?, ?)
          `).run(txnId, auth.user.id, walletId, amount, userRef, String(body.note || 'Wallet deposit (bank confirmed)'), now);
          sqlite.exec('COMMIT');
        } catch (err) {
          sqlite.exec('ROLLBACK');
          throw err;
        }
        invalidateBootstrapCache();
        return NextResponse.json({ success: true, txnId, walletId, message: `₹${amount.toLocaleString('en-IN')} deposited to wallet ${walletId}.` });
      }

      // 2. Move available wallet balance into Yield Pool (Monthly or Yearly Fixed plan)
      if (action === 'ALLOCATE_YIELD') {
        const amount = Number(body.amount || 0);
        const plan = String(body.yieldPlan || 'MONTHLY').toUpperCase() === 'YEARLY' ? 'YEARLY' : 'MONTHLY';
        if (!Number.isFinite(amount) || amount <= 0) {
          return NextResponse.json({ success: false, error: 'Enter a valid amount to allocate to yield.' }, { status: 400 });
        }
        const available = Number(wallet.available_balance || 0);
        if (amount > available) {
          return NextResponse.json({ success: false, error: `Insufficient available balance. Available: ₹${available.toLocaleString('en-IN')}.` }, { status: 400 });
        }
        const now = new Date().toISOString();
        const txnId = `wtx-${crypto.randomBytes(6).toString('hex')}`;
        sqlite.exec('BEGIN');
        try {
          sqlite.prepare('UPDATE staywise_wallets SET available_balance = available_balance - ?, yield_balance = yield_balance + ?, updated_at = ? WHERE user_id = ?')
            .run(amount, amount, now, auth.user.id);
          sqlite.prepare(`
            INSERT INTO staywise_wallet_transactions (id, user_id, wallet_id, type, amount, direction, status, reference_id, note, created_at)
            VALUES (?, ?, ?, 'YIELD_ALLOCATION', ?, 'DEBIT', 'COMPLETED', '', ?, ?)
          `).run(txnId, auth.user.id, walletId, amount, `Allocated to ${plan === 'YEARLY' ? 'Yearly Fixed' : 'Monthly Fixed'} Yield Pool`, now);
          sqlite.exec('COMMIT');
        } catch (err) {
          sqlite.exec('ROLLBACK');
          throw err;
        }
        invalidateBootstrapCache();
        return NextResponse.json({ success: true, txnId, walletId, message: `₹${amount.toLocaleString('en-IN')} allocated to ${plan === 'YEARLY' ? 'Yearly' : 'Monthly'} Fixed Yield Pool.` });
      }

      // 2b. Return funds back from Yield Pool to Main Available Balance
      if (action === 'REDEEM_YIELD') {
        const amount = Number(body.amount || 0);
        if (!Number.isFinite(amount) || amount <= 0) {
          return NextResponse.json({ success: false, error: 'Enter a valid amount to return from Yield Pool.' }, { status: 400 });
        }
        const currentYield = Number(wallet.yield_balance || 0);
        if (amount > currentYield) {
          return NextResponse.json({ success: false, error: `Insufficient Yield Pool balance. Available in yield: ₹${currentYield.toLocaleString('en-IN')}.` }, { status: 400 });
        }
        const now = new Date().toISOString();
        const txnId = `wtx-${crypto.randomBytes(6).toString('hex')}`;
        sqlite.exec('BEGIN');
        try {
          sqlite.prepare('UPDATE staywise_wallets SET yield_balance = yield_balance - ?, available_balance = available_balance + ?, updated_at = ? WHERE user_id = ?')
            .run(amount, amount, now, auth.user.id);
          sqlite.prepare(`
            INSERT INTO staywise_wallet_transactions (id, user_id, wallet_id, type, amount, direction, status, reference_id, note, created_at)
            VALUES (?, ?, ?, 'YIELD_REDEEM', ?, 'CREDIT', 'COMPLETED', '', ?, ?)
          `).run(txnId, auth.user.id, walletId, amount, 'Returned from Yield Pool to main balance', now);
          sqlite.exec('COMMIT');
        } catch (err) {
          sqlite.exec('ROLLBACK');
          throw err;
        }
        invalidateBootstrapCache();
        return NextResponse.json({ success: true, txnId, walletId, message: `₹${amount.toLocaleString('en-IN')} returned to your main available balance.` });
      }

      // 3. Owner or Tenant withdraws available balance to their verified bank account
      if (action === 'WITHDRAW') {
        if (auth.user.role !== 'owner' && auth.user.role !== 'tenant' && auth.user.role !== 'admin') {
          return NextResponse.json({ success: false, error: 'FORBIDDEN: Unauthorized role for wallet withdrawal.' }, { status: 403 });
        }
        // Block withdrawals for owners whose subscription / free trial has ended
        if (auth.user.role === 'owner' && auth.user.id !== 'user-owner-vikram' && auth.user.email !== 'owner@staywise.com') {
          const ownerSub = await db.subscriptions.getForUser(auth.user.id);
          const subExpired = ownerSub && (ownerSub.status === 'EXPIRED' || (Boolean(ownerSub.isTrial || ownerSub.status === 'TRIAL') && Number(ownerSub.daysRemaining ?? 0) <= 0));
          if (subExpired) {
            return NextResponse.json(
              { success: false, code: 'SUBSCRIPTION_EXPIRED', error: 'Your subscription plan has ended. Please renew your plan in Settings to withdraw funds.' },
              { status: 403 }
            );
          }
        }
        const amount = Number(body.amount || 0);
        if (!Number.isFinite(amount) || amount <= 0) {
          return NextResponse.json({ success: false, error: 'Enter a valid withdrawal amount greater than ₹0.' }, { status: 400 });
        }
        const settings = await db.settings.getForUser(auth.user.id);
        const hasBank = Boolean(
          (settings?.bankAccount && String(settings.bankAccount).trim().length >= 6) ||
          settings?.preferences?.tenantBankConfirmed ||
          (Array.isArray(settings?.preferences?.ownerBankAccounts) && settings.preferences.ownerBankAccounts.length > 0)
        );
        if (!hasBank) {
          return NextResponse.json({ success: false, error: 'Connect a verified bank account before withdrawing.' }, { status: 400 });
        }
        // Recompute authoritative balance strictly from SQLite so withdrawals always reflect real rent + deposits - yield - prior withdrawals
        const walletTxnsNow = sqlite
          .prepare('SELECT type, direction, amount FROM staywise_wallet_transactions WHERE user_id = ?')
          .all(auth.user.id) as any[];
        const withdrawnNow = walletTxnsNow.filter(t => t.type === 'WITHDRAW_TO_BANK' && t.direction === 'DEBIT').reduce((s, t) => s + Number(t.amount || 0), 0);
        const manualDepNow = walletTxnsNow.filter(t => t.type === 'WALLET_DEPOSIT' && t.direction === 'CREDIT').reduce((s, t) => s + Number(t.amount || 0), 0);
        const refundsNow = walletTxnsNow.filter(t => t.type === 'SETTLEMENT_REFUND' && t.direction === 'CREDIT').reduce((s, t) => s + Number(t.amount || 0), 0);
        let grossNow = refundsNow + manualDepNow;
        if (auth.user.role === 'owner' || auth.user.role === 'admin') {
          const [pList, tList, iList] = await Promise.all([db.properties.findMany(), db.tenants.findMany(), db.invoices.findMany()]);
          const pIds = new Set(pList.filter(p => auth.user.role === 'admin' || p.ownerId === auth.user.id).map(p => p.id));
          const rentNow = iList.filter(i => i.status === 'Paid' && i.propertyId && pIds.has(i.propertyId)).reduce((s, i) => s + Number(i.paidAmount || i.totalAmount || 0), 0);
          const depNow = tList.filter(t => t.status !== 'Moved Out' && t.propertyId && pIds.has(t.propertyId) && t.depositStatus === 'PAID').reduce((s, t) => s + Number(t.depositPaid || 0), 0);
          grossNow = rentNow + depNow + manualDepNow;
        }
        const available = Math.max(0, grossNow - withdrawnNow - Number(wallet.yield_balance || 0));
        if (amount > available) {
          return NextResponse.json(
            { success: false, error: `Insufficient withdrawable balance. Available: ₹${available.toLocaleString('en-IN')}.` },
            { status: 400 }
          );
        }

        const now = new Date().toISOString();
        const txnId = `wtx-${crypto.randomBytes(6).toString('hex')}`;
        const userWithdrawRef = String(body.bankReference || '').trim();
        sqlite.exec('BEGIN');
        try {
          sqlite.prepare('UPDATE staywise_wallets SET available_balance = available_balance - ?, updated_at = ? WHERE user_id = ?')
            .run(amount, now, auth.user.id);
          sqlite.prepare(`
            INSERT INTO staywise_wallet_transactions (id, user_id, wallet_id, type, amount, direction, status, reference_id, note, created_at)
            VALUES (?, ?, ?, 'WITHDRAW_TO_BANK', ?, 'DEBIT', 'PENDING_BANK_CONFIRM', ?, ?, ?)
          `).run(txnId, auth.user.id, walletId, amount, userWithdrawRef, String(body.note || 'Withdrawal requested to linked bank account'), now);
          sqlite.exec('COMMIT');
        } catch (err) {
          sqlite.exec('ROLLBACK');
          throw err;
        }
        invalidateBootstrapCache();
        return NextResponse.json({ success: true, txnId, walletId, message: `₹${amount.toLocaleString('en-IN')} withdrawal queued to your verified bank account.` });
      }

      // 4. Admin sets live fintech partner return rate (% p.a.)
      if (action === 'SET_YIELD_RATE') {
        if (auth.user.role !== 'admin') {
          return NextResponse.json({ success: false, error: 'FORBIDDEN: Only Admin can configure fintech yield rate.' }, { status: 403 });
        }
        const rate = Math.max(0, Math.min(20, Number(body.yieldRatePct || 0)));
        await db.settings.save({
          userId: auth.user.id,
          preferences: { walletYieldRatePct: rate }
        });
        invalidateBootstrapCache();
        return NextResponse.json({ success: true, yieldRatePct: rate, message: `Fintech partner wallet return rate updated to ${rate}% p.a.` });
      }

      // 5. Admin settles move-out refund directly into tenant's unique Staywise Wallet
      if (action === 'ADMIN_SETTLE_TO_TENANT') {
        if (auth.user.role !== 'admin') {
          return NextResponse.json({ success: false, error: 'FORBIDDEN: Only Admin can release escrow settlements to tenant wallets.' }, { status: 403 });
        }
        const tenantUserId = String(body.tenantUserId || '').trim();
        const refundAmount = Number(body.refundAmount || 0);
        const deductionAmount = Number(body.deductionAmount || 0);
        const referenceId = String(body.referenceId || '').trim();
        if (!tenantUserId || !Number.isFinite(refundAmount) || refundAmount < 0) {
          return NextResponse.json({ success: false, error: 'Valid tenantUserId and refundAmount required.' }, { status: 400 });
        }
        const now = new Date().toISOString();
        sqlite.exec('BEGIN');
        try {
          const tenantWallet = getOrCreateWallet(sqlite, tenantUserId, 'tenant');
          if (refundAmount > 0) {
            sqlite.prepare('UPDATE staywise_wallets SET available_balance = available_balance + ?, updated_at = ? WHERE user_id = ?')
              .run(refundAmount, now, tenantUserId);
            sqlite.prepare(`
              INSERT INTO staywise_wallet_transactions (id, user_id, wallet_id, type, amount, direction, status, reference_id, note, created_at)
              VALUES (?, ?, ?, 'SETTLEMENT_REFUND', ?, 'CREDIT', 'COMPLETED', ?, ?, ?)
            `).run(
              `wtx-${crypto.randomBytes(6).toString('hex')}`,
              tenantUserId,
              String(tenantWallet.wallet_id),
              refundAmount,
              referenceId,
              String(body.note || `Admin-verified escrow refund (Deducted: ₹${deductionAmount.toLocaleString('en-IN')})`),
              now
            );
          }
          sqlite.exec('COMMIT');
        } catch (err) {
          sqlite.exec('ROLLBACK');
          throw err;
        }
        invalidateBootstrapCache();
        return NextResponse.json({
          success: true,
          message: `Settled ₹${refundAmount.toLocaleString('en-IN')} into tenant Staywise Wallet.`
        });
      }

      return NextResponse.json({ success: false, error: 'Unsupported wallet action.' }, { status: 400 });
    } finally {
      sqlite.close();
    }
  } catch (error) {
    console.error('[API POST /api/wallet] Error:', error);
    return NextResponse.json({ success: false, error: 'Wallet operation failed.' }, { status: 500 });
  }
}
