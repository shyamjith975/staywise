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

      // When Admin/Owner marks settlement as Refund Processed, credit net refund directly into Tenant's Staywise Wallet
      if (body.updates.status === 'Refund Processed' && existing.status !== 'Refund Processed') {
        try {
          const allTenants = await db.tenants.findMany();
          const allUsers = await db.users.findMany();
          const matchedTenant = allTenants.find(
            t =>
              (existing.propertyId ? t.propertyId === existing.propertyId : true) &&
              (existing.unitOrBed ? String(t.unitNumber || '').toLowerCase() === String(existing.unitOrBed).toLowerCase() : true) &&
              (existing.tenantName ? String(t.name || '').toLowerCase() === String(existing.tenantName).toLowerCase() : false)
          ) || allTenants.find(t => existing.tenantName && String(t.name || '').toLowerCase() === String(existing.tenantName).toLowerCase());

          const tenantUserId = matchedTenant?.userId || allUsers.find(
            u => matchedTenant?.email && u.email.toLowerCase() === matchedTenant.email.toLowerCase()
          )?.id;

          const deds = Array.isArray(existing.deductions) ? existing.deductions : [];
          const totalDeducted = deds.reduce((s: number, d: any) => s + Number(d?.amount || 0), 0) || Number(existing.disputedAmount || 0);
          const netRefund = Number(existing.proposedRefund || 0) > 0
            ? Number(existing.proposedRefund)
            : Math.max(0, Number(existing.depositPaid || 0) - totalDeducted);

          if (tenantUserId && netRefund > 0) {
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
              const walletId = `SW-TEN-${crypto.createHash('sha256').update(`${tenantUserId}:tenant`).digest('hex').slice(0, 8).toUpperCase()}`;
              const existingWallet = sqlite.prepare('SELECT user_id FROM staywise_wallets WHERE user_id = ?').get(tenantUserId);
              if (!existingWallet) {
                sqlite.prepare(`INSERT INTO staywise_wallets (user_id, wallet_id, role, available_balance, held_escrow_balance, yield_balance, yield_rate_pct, updated_at) VALUES (?, ?, 'tenant', 0, 0, 0, 0, ?)`).run(tenantUserId, walletId, now);
              }
              sqlite.prepare('UPDATE staywise_wallets SET available_balance = available_balance + ?, updated_at = ? WHERE user_id = ?').run(netRefund, now, tenantUserId);
              sqlite.prepare(`INSERT INTO staywise_wallet_transactions (id, user_id, wallet_id, type, amount, direction, status, reference_id, note, created_at) VALUES (?, ?, ?, 'SETTLEMENT_REFUND', ?, 'CREDIT', 'COMPLETED', ?, ?, ?)`).run(
                `wtx-${crypto.randomBytes(6).toString('hex')}`,
                tenantUserId,
                walletId,
                netRefund,
                existing.id,
                `Move-out deposit refund (${existing.propertyName} • ${existing.unitOrBed}) — Deducted: ₹${totalDeducted.toLocaleString('en-IN')}`,
                now
              );
            } finally {
              sqlite.close();
            }
          }
          if (matchedTenant) {
            await db.tenants.update(matchedTenant.id, { depositStatus: 'REFUNDED' });
          }
        } catch (walletErr) {
          console.warn('[API /api/disputes] Wallet credit skipped:', walletErr);
        }
      }

      invalidateBootstrapCache();
      return NextResponse.json({ success: true, data: updated, message: 'Deposit settlement updated and wallet synced.' });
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
