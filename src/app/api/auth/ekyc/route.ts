import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { invalidateBootstrapCache } from '../../../../lib/cache/apiCache';
import { getAuthenticatedUser } from '../../../../lib/security/authorization';
import { checkKycDuplicates } from '../../../../lib/security/kycUniqueness';

const AADHAAR_REGEX = /^\d{12}$/;
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Authentication required to submit KYC.' },
        { status: 401 }
      );
    }

    const body = await req.json();
    const identifier = body.userId || body.email || auth.user.id;

    // Ownership isolation: non-admins may only verify their own KYC
    if (auth.user.role !== 'admin') {
      const matchesSelf =
        identifier === auth.user.id ||
        String(identifier).toLowerCase() === auth.user.email.toLowerCase();
      if (!matchesSelf) {
        return NextResponse.json(
          { success: false, error: 'FORBIDDEN: You cannot submit KYC for another user.' },
          { status: 403 }
        );
      }
    }

    const targetUser = (await db.users.findById(identifier)) || (await db.users.findByEmail(identifier));
    if (!targetUser) {
      return NextResponse.json({ success: false, error: 'Target user not found.' }, { status: 404 });
    }

    const cleanAadhaar = body.aadhaarNumber ? String(body.aadhaarNumber).replace(/[\s-]/g, '').trim() : undefined;
    const cleanPan = body.panNumber ? String(body.panNumber).toUpperCase().trim() : undefined;

    if (!cleanAadhaar && !cleanPan) {
      return NextResponse.json(
        { success: false, error: 'Aadhaar number or PAN number is required for KYC verification.' },
        { status: 400 }
      );
    }

    // 1. Validate format or simulated partner KYC rejection / manual review (RP-015)
    const aadhaarInvalid = cleanAadhaar !== undefined && !AADHAAR_REGEX.test(cleanAadhaar);
    const panInvalid = cleanPan !== undefined && !PAN_REGEX.test(cleanPan);

    if (body.simulateFailure || aadhaarInvalid || panInvalid) {
      const kycStatus = body.manualReview ? 'MANUAL_REVIEW' : 'REJECTED';
      await db.users.updateEkyc(targetUser.id, {
        aadhaarNumber: targetUser.aadhaarNumber,
        panNumber: targetUser.panNumber,
        ekycVerified: false
      });
      invalidateBootstrapCache();
      return NextResponse.json(
        {
          success: false,
          ekycVerified: false,
          kycStatus,
          error: aadhaarInvalid
            ? 'KYC_FAILED: Aadhaar number must be 12 numeric digits.'
            : panInvalid
            ? 'KYC_FAILED: PAN number must match format ABCDE1234F.'
            : 'KYC_FAILED: Verification failed and routed to manual review.'
        },
        { status: 422 }
      );
    }

    // 2. Duplicate KYC guard (RP-016): already verified for this user or linked to another verified user
    if (targetUser.ekycVerified) {
      return NextResponse.json(
        {
          success: false,
          code: 'DUPLICATE_KYC',
          ekycVerified: true,
          error: 'DUPLICATE_KYC: KYC is already verified for this account. Re-submission blocked.'
        },
        { status: 409 }
      );
    }

    const dupCheck = await checkKycDuplicates(cleanAadhaar, cleanPan, {
      userId: targetUser.id,
      email: targetUser.email
    });
    if (dupCheck.duplicate) {
      return NextResponse.json(
        {
          success: false,
          code: 'DUPLICATE_KYC',
          field: dupCheck.field,
          error: dupCheck.message || 'DUPLICATE_KYC: These KYC credentials are already verified on another account.'
        },
        { status: 409 }
      );
    }

    await db.users.updateEkyc(targetUser.id, {
      aadhaarNumber: cleanAadhaar,
      panNumber: cleanPan,
      ekycVerified: true
    });

    // Save mandatory tenant emergency contact details to SQLite settings & tenant record
    const ecName = String(body.emergencyContactName || '').trim();
    const ecPhoneDigits = String(body.emergencyContactPhone || '').replace(/\D/g, '');
    if (ecName || ecPhoneDigits) {
      if (ecPhoneDigits && !/^[6-9]\d{9}$/.test(ecPhoneDigits)) {
        return NextResponse.json(
          { success: false, error: 'Emergency contact phone must be a valid 10-digit Indian mobile number.' },
          { status: 400 }
        );
      }
      const combinedEmergency = ecName && ecPhoneDigits ? `${ecName} (${ecPhoneDigits})` : (ecPhoneDigits || ecName);
      await db.settings.save({
        userId: targetUser.id,
        preferences: {
          emergencyContactName: ecName,
          emergencyContactPhone: ecPhoneDigits,
          emergencyContact: combinedEmergency,
          ...(targetUser.role === 'tenant' ? { rentProtectionActive: true, rentProtectServiceFee: 100 } : {})
        }
      });
      // Update matching tenant record(s) so Owner Hostel Guardians & Resident Log fetches it live
      const allTenants = await db.tenants.findMany();
      const matchingTenants = allTenants.filter(
        t => t.userId === targetUser.id || (targetUser.email && t.email.toLowerCase() === targetUser.email.toLowerCase())
      );
      for (const mt of matchingTenants) {
        await db.tenants.update(mt.id, { emergencyContact: combinedEmergency });
      }
    }

    invalidateBootstrapCache();

    return NextResponse.json({
      success: true,
      message: 'Resident Digital KYC verified and recorded successfully in database.',
      ekycVerified: true,
      kycStatus: 'VERIFIED',
      aadhaarNumber: cleanAadhaar,
      panNumber: cleanPan
    });
  } catch (error) {
    console.error('[API /api/auth/ekyc] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to record eKYC in database' },
      { status: 500 }
    );
  }
}
