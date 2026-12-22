import { NextRequest, NextResponse } from 'next/server';
import { checkKycDuplicates, normalizeAadhaar, normalizePan } from '../../../../lib/security/kycUniqueness';

const AADHAAR_REGEX = /^\d{12}$/;
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const cleanAadhaar = normalizeAadhaar(body.aadhaarNumber);
    const cleanPan = normalizePan(body.panNumber);

    if (!AADHAAR_REGEX.test(cleanAadhaar)) {
      return NextResponse.json(
        { success: false, field: 'aadhaar', error: 'Aadhaar number must be exactly 12 numeric digits.' },
        { status: 400 }
      );
    }
    if (!PAN_REGEX.test(cleanPan)) {
      return NextResponse.json(
        { success: false, field: 'pan', error: 'PAN number must match format ABCDE1234F (10 characters).' },
        { status: 400 }
      );
    }

    const dup = await checkKycDuplicates(cleanAadhaar, cleanPan, {
      userId: body.userId,
      email: body.email,
      tenantId: body.tenantId
    });

    if (dup.duplicate) {
      return NextResponse.json(
        {
          success: false,
          code: 'DUPLICATE_KYC',
          field: dup.field,
          error: dup.message || 'These KYC details are already registered in the database.'
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      success: true,
      available: true,
      aadhaarNumber: cleanAadhaar,
      panNumber: cleanPan,
      message: 'Aadhaar & PAN verified unique in database.'
    });
  } catch (error) {
    console.error('[API /api/auth/check-kyc] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to validate KYC uniqueness.' },
      { status: 500 }
    );
  }
}
