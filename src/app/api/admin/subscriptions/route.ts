import { NextRequest, NextResponse } from 'next/server';
import path from 'path';
import fs from 'fs';
import { DatabaseSync } from 'node:sqlite';
import { db } from '../../../../lib/db';
import { getAuthenticatedUser } from '../../../../lib/security/authorization';

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Sign in required.' }, { status: 401 });
    }
    if (auth.user.role !== 'admin') {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: Admin access only.' }, { status: 403 });
    }

    const allUsers = await db.users.findMany();
    const dataPath = path.join(process.cwd(), 'data', 'database.db');
    const rootPath = path.join(process.cwd(), 'database.db');
    const sqlite = new DatabaseSync(fs.existsSync(dataPath) ? dataPath : rootPath);

    let subRows: any[] = [];
    try {
      subRows = sqlite.prepare('SELECT * FROM subscriptions').all() as any[];
    } catch {
      subRows = [];
    } finally {
      sqlite.close();
    }

    const subByUser = new Map(subRows.map(s => [s.user_id, s]));
    const members = allUsers
      .filter(u => u.role !== 'admin')
      .map(u => {
        const sub = subByUser.get(u.id);
        const isTrial = Boolean(sub?.is_trial || sub?.status === 'TRIAL');
        const isPaid = Boolean(sub && !isTrial && (sub.status === 'ACTIVE' || sub.status === 'PAID') && Number(sub.amount || 0) > 0);
        const category = isPaid ? 'PAID' : (sub ? 'TRIAL' : 'FREE');
        return {
          userId: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          ekycVerified: Boolean(u.ekycVerified),
          planId: sub?.plan_id || 'free',
          planName: sub?.plan_name || (isPaid ? String(sub?.plan_id || 'Paid') : (isTrial ? '7-Day Free Trial' : 'Free Member')),
          status: sub?.status || 'FREE',
          category,
          amount: Number(sub?.amount || 0),
          billingCycle: sub?.billing_cycle || '-',
          daysRemaining: Number(sub?.trial_days_remaining ?? 0),
          autoRenew: Boolean(sub?.auto_renew),
          periodEnd: sub?.current_period_end || sub?.next_billing_date || ''
        };
      });

    const summary = {
      totalMembers: members.length,
      paidCount: members.filter(m => m.category === 'PAID').length,
      trialCount: members.filter(m => m.category === 'TRIAL').length,
      freeCount: members.filter(m => m.category === 'FREE').length,
      totalPaidRevenue: members.filter(m => m.category === 'PAID').reduce((s, m) => s + m.amount, 0)
    };

    return NextResponse.json(
      { success: true, data: { summary, members } },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('[API GET /api/admin/subscriptions] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to load subscriptions.' }, { status: 500 });
  }
}
