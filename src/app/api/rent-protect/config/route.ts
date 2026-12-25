import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { getAuthenticatedUser } from '../../../../lib/security/authorization';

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
    const landlordVerified = Boolean(landlordUser?.ekycVerified);
    const propertyApproved = Boolean(myProp && myProp.verificationStatus === 'APPROVED');

    // Compute transparent rental score strictly from real DB verification signals (0-100)
    let rentalScore = 0;
    if (identityVerified) rentalScore += 20;
    if (propertyApproved) rentalScore += 20;
    if (hasDocs) rentalScore += 15;
    if (hasAgreement) rentalScore += 15;
    if (landlordVerified) rentalScore += 10;
    if (paidCount > 0 && overdueCount === 0) rentalScore += 20;
    else if (myInvoices.length > 0 && overdueCount === 0) rentalScore += 10;

    const verificationChecklist = [
      { key: 'identity', label: 'Identity / KYC', verified: identityVerified, detail: identityVerified ? 'Aadhaar & PAN verified in DB' : 'Pending KYC submission' },
      { key: 'property', label: 'Property Ownership', verified: propertyApproved, detail: propertyApproved ? `${myProp?.name} approved by Admin` : 'Pending admin property approval' },
      { key: 'documents', label: 'Documents Authenticity', verified: hasDocs, detail: hasDocs ? `${myProp?.submittedDocs?.length} document(s) attached` : 'No property deed uploaded' },
      { key: 'rental_history', label: 'Rental History / Past Tenancies', verified: paidCount > 0, detail: `${paidCount} paid invoice(s) recorded` },
      { key: 'background', label: 'Background Check (With Consent)', verified: Boolean(userSettings?.preferences?.backgroundConsent), detail: userSettings?.preferences?.backgroundConsent ? 'Consent granted' : 'Consent not granted yet' },
      { key: 'agreement', label: 'Agreement e-Signed', verified: hasAgreement, detail: hasAgreement ? 'Lease agreement linked' : 'No e-signed agreement attached' },
      { key: 'risk', label: 'Risk Assessment', verified: overdueCount === 0 && identityVerified, detail: overdueCount > 0 ? `${overdueCount} overdue invoice(s)` : 'Zero overdue dues' },
      { key: 'tenant_ver', label: 'Tenant Verification', verified: identityVerified, detail: identityVerified ? 'Verified' : 'Pending' },
      { key: 'landlord_ver', label: 'Landlord Verification', verified: landlordVerified, detail: landlordVerified ? 'Verified' : 'Pending landlord eKYC' },
      { key: 'society_ver', label: 'Society Verification', verified: Boolean(userSettings?.preferences?.societyVerified), detail: userSettings?.preferences?.societyVerified ? 'Confirmed' : 'Pending society confirmation' },
      { key: 'complete_prop', label: 'Complete Property Verification', verified: propertyApproved && hasDocs, detail: propertyApproved && hasDocs ? 'Complete' : 'Incomplete' },
      { key: 'financial_check', label: 'Financial History Check', verified: Boolean(userSettings?.preferences?.lastCibilResult), detail: userSettings?.preferences?.lastCibilResult ? `Checked (${userSettings.preferences.lastCibilResult.status})` : 'Not checked yet' },
      { key: 'police_ver', label: 'Police Verification', verified: Boolean(userSettings?.preferences?.policeVerified), detail: userSettings?.preferences?.policeVerified ? 'Verified' : 'Pending external verification' },
      { key: 'court_check', label: 'Court Records Check', verified: Boolean(userSettings?.preferences?.courtCheckDone), detail: userSettings?.preferences?.courtCheckDone ? 'Verified' : 'Pending external verification' },
      { key: 'rental_score', label: 'Rental Score', verified: rentalScore >= 60, detail: `${rentalScore} / 100` }
    ];

    return NextResponse.json({
      success: true,
      data: {
        protectionActive: Boolean(userSettings?.preferences?.rentProtectionActive),
        backgroundConsent: Boolean(userSettings?.preferences?.backgroundConsent),
        apiKeyConfigured: Boolean(rawKey),
        apiKeyMasked: rawKey ? `${rawKey.slice(0, 4)}••••${rawKey.slice(-4)}` : '',
        providerName,
        lastCibilResult: userSettings?.preferences?.lastCibilResult || null,
        rentalScore,
        verificationChecklist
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

    // 1. Tenant / Owner toggle Rent Protection Activate / Deactivate
    if (action === 'TOGGLE_PROTECTION') {
      const enabled = Boolean(body.enabled);
      await db.settings.save({
        userId: auth.user.id,
        preferences: {
          rentProtectionActive: enabled,
          backgroundConsent: body.backgroundConsent !== undefined ? Boolean(body.backgroundConsent) : undefined
        }
      });
      return NextResponse.json({
        success: true,
        protectionActive: enabled,
        message: enabled ? 'Rent Protection activated and saved to database.' : 'Rent Protection deactivated.'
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
      return NextResponse.json({
        success: true,
        apiKeyConfigured: true,
        apiKeyMasked: `${apiKey.slice(0, 4)}••••${apiKey.slice(-4)}`,
        providerName,
        message: 'Third-party API key saved securely to database.'
      });
    }

    // 3. CIBIL Score & Eligibility Check
    if (action === 'CHECK_CIBIL') {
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

      return NextResponse.json({ success: true, data: result });
    }

    return NextResponse.json({ success: false, error: 'Unsupported action.' }, { status: 400 });
  } catch (error) {
    console.error('[API POST /api/rent-protect/config] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to update Rent Protect settings.' }, { status: 500 });
  }
}
