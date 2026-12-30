import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { getAuthenticatedUser } from '../../../../lib/security/authorization';

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    const body = await req.json().catch(() => ({}));
    const excludeUserId = body.excludeUserId || auth?.user.id || '';

    const errors: Record<string, string> = {};
    const [allUsers, allTenants] = await Promise.all([
      db.users.findMany(),
      db.tenants.findMany()
    ]);

    // 1. Phone: exact 10 digits (after stripping optional leading +91 / spaces)
    if (body.phone !== undefined && String(body.phone).trim() !== '') {
      let digits = String(body.phone).replace(/\D/g, '');
      if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
      if (digits.length !== 10) {
        errors.phone = 'Mobile number must be exactly 10 digits.';
      } else {
        const dupUser = allUsers.find(u => {
          if (u.id === excludeUserId) return false;
          let ud = String(u.phone || '').replace(/\D/g, '');
          if (ud.length === 12 && ud.startsWith('91')) ud = ud.slice(2);
          return ud === digits;
        });
        if (dupUser) {
          errors.phone = 'This 10-digit mobile number is already registered in the database.';
        }
      }
    }

    // 2. Aadhaar: exact 12 digits + duplicate check
    if (body.aadhaarNumber !== undefined && String(body.aadhaarNumber).trim() !== '') {
      const aDigits = String(body.aadhaarNumber).replace(/\D/g, '');
      if (aDigits.length !== 12) {
        errors.aadhaarNumber = 'Aadhaar number must be exactly 12 digits.';
      } else {
        const dupUser = allUsers.find(u => u.id !== excludeUserId && String(u.aadhaarNumber || '').replace(/\D/g, '') === aDigits);
        const dupTenant = allTenants.find(t => t.userId !== excludeUserId && String(t.aadhaarNumber || '').replace(/\D/g, '') === aDigits);
        if (dupUser || dupTenant) {
          errors.aadhaarNumber = 'This Aadhaar number is already registered in the database.';
        }
      }
    }

    // 3. PAN: exact 10-char format + duplicate check
    if (body.panNumber !== undefined && String(body.panNumber).trim() !== '') {
      const pan = String(body.panNumber).trim().toUpperCase();
      if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) {
        errors.panNumber = 'PAN must be 10 characters (e.g. ABCDE1234F).';
      } else {
        const dupUser = allUsers.find(u => u.id !== excludeUserId && String(u.panNumber || '').trim().toUpperCase() === pan);
        const dupTenant = allTenants.find(t => t.userId !== excludeUserId && String(t.panNumber || '').trim().toUpperCase() === pan);
        if (dupUser || dupTenant) {
          errors.panNumber = 'This PAN number is already registered in the database.';
        }
      }
    }

    // 4. Bank account number: 9-18 digits + duplicate check across platform_settings
    if (body.bankAccount !== undefined && String(body.bankAccount).trim() !== '') {
      const acct = String(body.bankAccount).replace(/\D/g, '');
      if (acct.length < 9 || acct.length > 18) {
        errors.bankAccount = 'Bank account number must be between 9 and 18 digits.';
      } else {
        const sqlite = db.getSqlite();
        const rows = sqlite.prepare('SELECT user_id, bank_account FROM platform_settings WHERE bank_account IS NOT NULL AND bank_account != ""').all() as any[];
        const dup = rows.find(r => r.user_id !== excludeUserId && String(r.bank_account || '').replace(/\D/g, '') === acct);
        if (dup) {
          errors.bankAccount = 'This bank account number is already linked to another user in the database.';
        }
      }
    }

    // 5. Email duplicate check
    if (body.email !== undefined && String(body.email).trim() !== '') {
      const email = String(body.email).trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errors.email = 'Please enter a valid email address.';
      } else {
        const dup = allUsers.find(u => u.id !== excludeUserId && u.email.toLowerCase() === email);
        if (dup) {
          errors.email = 'This email address is already registered.';
        }
      }
    }

    return NextResponse.json({
      success: true,
      valid: Object.keys(errors).length === 0,
      errors
    });
  } catch (error) {
    console.error('[API POST /api/validation/check] Error:', error);
    return NextResponse.json({ success: false, error: 'Validation check failed.' }, { status: 500 });
  }
}
