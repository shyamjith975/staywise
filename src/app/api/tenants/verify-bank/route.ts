import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { invalidateBootstrapCache, invalidateSettingsCache } from '../../../../lib/cache/apiCache';

const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const ACCOUNT_REGEX = /^\d{9,18}$/;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const bankName = String(body.bankName || '').trim();
    const bankAccount = String(body.bankAccount || '').replace(/\s/g, '').trim();
    const ifsc = String(body.ifsc || '').trim().toUpperCase();
    const upiId = String(body.upiId || '').trim();
    const autopayMethod = (['UPI_AUTOPAY', 'CARD', 'BANK_MANDATE'].includes(body.autopayMethod)
      ? body.autopayMethod
      : 'UPI_AUTOPAY') as 'UPI_AUTOPAY' | 'CARD' | 'BANK_MANDATE';
    const autopayDetails = String(body.autopayDetails || '').trim();
    const autopayConsent = Boolean(body.autopayConsent);
    const rentProtectionOpted = Boolean(body.rentProtectionOpted);
    const userId = String(body.userId || '').trim();

    if (!bankName || bankName.length < 2) {
      return NextResponse.json(
        { success: false, error: 'Please enter a valid bank name.' },
        { status: 400 }
      );
    }
    if (!ACCOUNT_REGEX.test(bankAccount)) {
      return NextResponse.json(
        { success: false, error: 'Bank account number must be 9 to 18 numeric digits.' },
        { status: 400 }
      );
    }
    if (!IFSC_REGEX.test(ifsc)) {
      return NextResponse.json(
        { success: false, error: 'Invalid IFSC code format (e.g. HDFC0001234).' },
        { status: 400 }
      );
    }
    if (autopayMethod === 'UPI_AUTOPAY' && (!upiId || !upiId.includes('@'))) {
      return NextResponse.json(
        { success: false, error: 'Please enter a valid UPI ID (e.g. name@okhdfcbank) for UPI AutoPay.' },
        { status: 400 }
      );
    }
    if (autopayMethod !== 'UPI_AUTOPAY' && !autopayDetails) {
      return NextResponse.json(
        {
          success: false,
          error: autopayMethod === 'CARD'
            ? 'Please enter the last 4 digits of your card for Auto-Debit.'
            : 'Please enter your eNACH / Bank mandate reference.'
        },
        { status: 400 }
      );
    }
    if (!autopayConsent) {
      return NextResponse.json(
        { success: false, error: 'Please authorize the mandatory Auto-Debit mandate for deposit and rent.' },
        { status: 400 }
      );
    }

    const verificationRef = `PENNY-1RS-${Date.now().toString().slice(-8)}`;
    const verifiedAt = new Date().toISOString();
    const maskedAccount = `••••${bankAccount.slice(-4)}`;
    const resolvedAutopayDetails = autopayMethod === 'UPI_AUTOPAY' ? upiId : autopayDetails;

    // Persist directly to SQLite settings if userId is already known (e.g. logged-in tenant modal)
    if (userId) {
      const existing = await db.settings.getForUser(userId);
      await db.settings.save({
        userId,
        ownerName: existing?.ownerName || String(body.accountHolderName || ''),
        bankName,
        bankAccount,
        ifsc,
        upiId: upiId || existing?.upiId || '',
        preferences: {
          ...(existing?.preferences || {}),
          autopayEnabled: true,
          autopayMethod,
          autopayDetails: resolvedAutopayDetails,
          bankVerified: true,
          pennyDropVerified: true,
          pennyDropAmount: 1,
          pennyDropRef: verificationRef,
          bankConfirmedAt: verifiedAt,
          rentProtectionOpted
        }
      });
      invalidateSettingsCache(userId);
      invalidateBootstrapCache();
    }

    return NextResponse.json({
      success: true,
      sandbox: true,
      message: `₹1 test verification succeeded (sandbox simulation). Bank ${bankName} ${maskedAccount} & Auto-Debit mandate activated.`,
      data: {
        verified: true,
        sandbox: true,
        testAmount: 1,
        verificationRef,
        verifiedAt,
        bankName,
        maskedAccount,
        ifsc,
        upiId,
        autopayEnabled: true,
        autopayMethod,
        autopayDetails: resolvedAutopayDetails,
        rentProtectionOpted
      }
    });
  } catch (error) {
    console.error('[API /api/tenants/verify-bank] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to verify bank account.' },
      { status: 500 }
    );
  }
}
