import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { getAuthenticatedUser } from '../../../../lib/security/authorization';
import { invalidateBootstrapCache, invalidateSettingsCache } from '../../../../lib/cache/apiCache';

export interface TenantProtectionRow {
  tenantId: string;
  userId: string;
  name: string;
  email: string;
  propertyName: string;
  unitNumber: string;
  protectionActive: boolean;
  ekycVerified: boolean;
  bankVerified: boolean;
  backgroundConsent: boolean;
  cibilChecked: boolean;
  rentalScore: number;
}

function hasBankDetails(settings: any): boolean {
  if (!settings) return false;
  if (settings.bankAccount && String(settings.bankAccount).trim().length >= 6) return true;
  const prefs = settings.preferences || {};
  if (prefs.tenantBankConfirmed) return true;
  if (Array.isArray(prefs.ownerBankAccounts) && prefs.ownerBankAccounts.length > 0) return true;
  return false;
}

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Sign in required.' }, { status: 401 });
    }

    const [userSettings, allUsers, allProps, allTenants, allInvoices, allConns] = await Promise.all([
      db.settings.getForUser(auth.user.id),
      db.users.findMany(),
      db.properties.findMany(),
      db.tenants.findMany(),
      db.invoices.findMany(),
      db.tenantConnections.findMany()
    ]);

    const adminUser = allUsers.find(u => u.role === 'admin');
    const adminSettings = adminUser ? await db.settings.getForUser(adminUser.id) : null;
    const rawKey = String(adminSettings?.preferences?.rentProtectApiKey || process.env.RENT_PROTECT_API_KEY || '');
    const providerName = String(adminSettings?.preferences?.rentProtectProvider || 'CIBIL / External Guarantee Partner');

    const myUser = allUsers.find(u => u.id === auth.user.id);
    const myTenancy = allTenants.find(
      t => t.status !== 'Moved Out' && (t.userId === auth.user.id || (auth.user.email && t.email.toLowerCase() === auth.user.email.toLowerCase()))
    );
    const myProp = myTenancy?.propertyId
      ? allProps.find(p => p.id === myTenancy.propertyId)
      : (auth.user.role === 'owner' ? allProps.find(p => p.ownerId === auth.user.id) : null);
    const landlordUser = myProp?.ownerId ? allUsers.find(u => u.id === myProp.ownerId) : null;

    const myInvoices = myTenancy ? allInvoices.filter(i => i.tenantId === myTenancy.id) : [];
    const paidCount = myInvoices.filter(i => i.status === 'Paid').length;
    const overdueCount = myInvoices.filter(i => i.status === 'Overdue').length;
    const myConn = allConns.find(
      c => c.tenantUserId === auth.user.id || (auth.user.email && c.tenantEmail?.toLowerCase() === auth.user.email.toLowerCase())
    );

    const hasAgreement = Boolean(myConn?.agreementUrl);
    const hasDocs = Boolean(myProp && Array.isArray(myProp.submittedDocs) && myProp.submittedDocs.length > 0);
    const identityVerified = Boolean(myUser?.ekycVerified || (myUser?.aadhaarNumber && myUser?.panNumber));
    const bankVerified = hasBankDetails(userSettings);
    const landlordVerified = Boolean(landlordUser?.ekycVerified);
    const propertyApproved = Boolean(myProp && myProp.verificationStatus === 'APPROVED');

    // Compute transparent rental score strictly from real DB verification signals (0-100)
    let rentalScore = 0;
    if (identityVerified) rentalScore += 20;
    if (bankVerified) rentalScore += 15;
    if (propertyApproved) rentalScore += 15;
    if (hasDocs) rentalScore += 15;
    if (hasAgreement) rentalScore += 15;
    if (landlordVerified) rentalScore += 5;
    if (paidCount > 0 && overdueCount === 0) rentalScore += 15;
    else if (myInvoices.length > 0 && overdueCount === 0) rentalScore += 5;

    // For Owner & Admin: build tenant protections list showing which tenants activated Rent Protection
    let tenantProtections: TenantProtectionRow[] = [];
    if (auth.user.role === 'owner' || auth.user.role === 'admin') {
      const isDemoOwner = auth.user.id === 'user-owner-vikram' || auth.user.email === 'owner@staywise.com';
      const ownerPropIds = new Set(
        allProps
          .filter(p =>
            auth.user.role === 'admin' ||
            p.ownerId === auth.user.id ||
            (isDemoOwner && p.ownerId === 'user-owner-vikram')
          )
          .map(p => p.id)
      );

      const scopedTenants = allTenants.filter(
        t => t.status !== 'Moved Out' && (auth.user.role === 'admin' || (t.propertyId && ownerPropIds.has(t.propertyId)))
      );

      const userMap = new Map(allUsers.map(u => [u.id, u]));
      const userByEmail = new Map(allUsers.map(u => [u.email.toLowerCase(), u]));
      const propMap = new Map(allProps.map(p => [p.id, p]));

      tenantProtections = await Promise.all(
        scopedTenants.map(async (t) => {
          const linkedUser = (t.userId && userMap.get(t.userId)) || (t.email ? userByEmail.get(t.email.toLowerCase()) : undefined);
          const tSettings = linkedUser ? await db.settings.getForUser(linkedUser.id) : null;
          const tProp = t.propertyId ? propMap.get(t.propertyId) : undefined;
          const tInvoices = allInvoices.filter(i => i.tenantId === t.id);
          const tPaid = tInvoices.filter(i => i.status === 'Paid').length;
          const tOverdue = tInvoices.filter(i => i.status === 'Overdue').length;
          const tConn = allConns.find(
            c => (linkedUser && c.tenantUserId === linkedUser.id) || (t.email && c.tenantEmail?.toLowerCase() === t.email.toLowerCase())
          );

          const tIdentity = Boolean(linkedUser?.ekycVerified || (linkedUser?.aadhaarNumber && linkedUser?.panNumber));
          const tBank = hasBankDetails(tSettings);
          const tPropApproved = Boolean(tProp && tProp.verificationStatus === 'APPROVED');
          const tDocs = Boolean(tProp && Array.isArray(tProp.submittedDocs) && tProp.submittedDocs.length > 0);
          const tAgreement = Boolean(tConn?.agreementUrl);

          let tScore = 0;
          if (tIdentity) tScore += 20;
          if (tBank) tScore += 15;
          if (tPropApproved) tScore += 15;
          if (tDocs) tScore += 15;
          if (tAgreement) tScore += 15;
          if (tPaid > 0 && tOverdue === 0) tScore += 20;
          else if (tInvoices.length > 0 && tOverdue === 0) tScore += 10;

          return {
            tenantId: t.id,
            userId: linkedUser?.id || t.userId || '',
            name: t.name,
            email: t.email,
            propertyName: t.propertyName || tProp?.name || 'Property',
            unitNumber: t.unitNumber || '-',
            protectionActive: Boolean(tSettings?.preferences?.rentProtectionActive),
            ekycVerified: tIdentity,
            bankVerified: tBank,
            backgroundConsent: Boolean(tSettings?.preferences?.backgroundConsent),
            cibilChecked: Boolean(tSettings?.preferences?.lastCibilResult),
            rentalScore: tScore
          };
        })
      );
    }

    const ownerVerification = {
      ekycVerified: identityVerified,
      bankVerified,
      propertiesApproved: propertyApproved,
      documentsUploaded: hasDocs,
      complete: identityVerified && bankVerified
    };

    const tenantVerification = {
      ekycVerified: identityVerified,
      bankVerified,
      autopayEnabled: Boolean(userSettings?.preferences?.tenantAutopayEnabled),
      backgroundConsent: Boolean(userSettings?.preferences?.backgroundConsent),
      agreementSigned: hasAgreement,
      cibilChecked: Boolean(userSettings?.preferences?.lastCibilResult),
      paidInvoices: paidCount,
      overdueInvoices: overdueCount,
      complete: identityVerified && bankVerified
    };

    return NextResponse.json({
      success: true,
      data: {
        role: auth.user.role,
        protectionActive: Boolean(userSettings?.preferences?.rentProtectionActive),
        backgroundConsent: Boolean(userSettings?.preferences?.backgroundConsent),
        apiKeyConfigured: Boolean(rawKey),
        apiKeyMasked: rawKey ? `${rawKey.slice(0, 4)}••••${rawKey.slice(-4)}` : '',
        providerName,
        lastCibilResult: userSettings?.preferences?.lastCibilResult || null,
        rentalScore,
        ownerVerification,
        tenantVerification,
        tenantProtections
      }
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[API GET /api/rent-protect/config] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to load Rent Protect configuration.' }, { status: 500 });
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

    // 1. Tenant-only activate Rent Protection (Mandatory once active — cannot be deactivated)
    if (action === 'TOGGLE_PROTECTION') {
      if (auth.user.role !== 'tenant') {
        return NextResponse.json(
          { success: false, error: 'FORBIDDEN: Rent Protection activation is available strictly for tenants.' },
          { status: 403 }
        );
      }
      const enabled = Boolean(body.enabled);
      const currentSettings = await db.settings.getForUser(auth.user.id);
      if (!enabled && Boolean(currentSettings?.preferences?.rentProtectionActive)) {
        return NextResponse.json(
          {
            success: false,
            code: 'RENT_PROTECTION_LOCKED',
            error: 'Rent Protection is mandatory and cannot be deactivated once enabled. If unpaid after the due date, Rent Protect settles the owner and collects via bank Auto-Pay with a ₹100 service fee.'
          },
          { status: 403 }
        );
      }
      await db.settings.save({
        userId: auth.user.id,
        preferences: {
          rentProtectionActive: enabled,
          rentProtectServiceFee: 100,
          backgroundConsent: body.backgroundConsent !== undefined ? Boolean(body.backgroundConsent) : undefined
        }
      });
      invalidateSettingsCache(auth.user.id);
      invalidateBootstrapCache();
      return NextResponse.json({
        success: true,
        protectionActive: enabled,
        serviceFee: 100,
        message: 'Rent Protection activated (mandatory). Unpaid rent after the due date is settled to the owner via Auto-Pay with a ₹100 service fee.'
      });
    }

    // 2. Admin saves 3rd-party API Key (never hardcoded)
    if (action === 'SAVE_API_KEY') {
      if (auth.user.role !== 'admin') {
        return NextResponse.json({ success: false, error: 'FORBIDDEN: Only Admin can configure third-party API keys.' }, { status: 403 });
      }
      const apiKey = String(body.apiKey || '').trim();
      const providerName = String(body.providerName || 'CIBIL / Credit Bureau Partner').trim();
      if (apiKey.length < 8) {
        return NextResponse.json({ success: false, error: 'Please enter a valid API key (minimum 8 characters).' }, { status: 400 });
      }
      await db.settings.save({
        userId: auth.user.id,
        preferences: {
          rentProtectApiKey: apiKey,
          rentProtectProvider: providerName
        }
      });
      invalidateSettingsCache(auth.user.id);
      invalidateBootstrapCache();
      return NextResponse.json({
        success: true,
        apiKeyConfigured: true,
        apiKeyMasked: `${apiKey.slice(0, 4)}••••${apiKey.slice(-4)}`,
        providerName,
        message: 'Third-party API key saved securely to database.'
      });
    }

    // 3. Tenant-only CIBIL Score & Eligibility Check
    if (action === 'CHECK_CIBIL') {
      if (auth.user.role !== 'tenant') {
        return NextResponse.json(
          { success: false, error: 'FORBIDDEN: CIBIL score & eligibility checks are strictly for tenants.' },
          { status: 403 }
        );
      }
      const pan = String(body.pan || '').trim().toUpperCase();
      if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) {
        return NextResponse.json(
          { success: false, error: 'Invalid PAN format. Enter a valid 10-character PAN (e.g. ABCDE1234F).' },
          { status: 400 }
        );
      }

      const allUsers = await db.users.findMany();
      const adminUser = allUsers.find(u => u.role === 'admin');
      const adminSettings = adminUser ? await db.settings.getForUser(adminUser.id) : null;
      const configuredKey = String(adminSettings?.preferences?.rentProtectApiKey || process.env.RENT_PROTECT_API_KEY || '');

      const result = {
        pan,
        checkedAt: new Date().toISOString(),
        status: configuredKey ? 'READY_FOR_BUREAU_QUERY' : 'API_KEY_REQUIRED',
        eligible: false,
        score: null as number | null,
        message: configuredKey
          ? 'API key is configured. Connect your live CIBIL bureau webhook endpoint to return real credit scores (no fake scores are ever shown).'
          : 'No third-party CIBIL API key is configured yet. Ask Admin to add the API key above to run live eligibility checks.'
      };

      await db.settings.save({
        userId: auth.user.id,
        preferences: { lastCibilResult: result, backgroundConsent: true }
      });
      invalidateSettingsCache(auth.user.id);
      invalidateBootstrapCache();

      return NextResponse.json({ success: true, data: result });
    }

    return NextResponse.json({ success: false, error: 'Unsupported action.' }, { status: 400 });
  } catch (error) {
    console.error('[API POST /api/rent-protect/config] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to update Rent Protect settings.' }, { status: 500 });
  }
}
