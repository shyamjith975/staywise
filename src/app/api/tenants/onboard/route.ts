import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { validateEmail, validatePhone } from '../../../../lib/validation';
import { checkKycDuplicates } from '../../../../lib/security/kycUniqueness';

export async function POST(req: NextRequest) {
  try {
    const apiKey = 
      req.headers.get('x-api-key') || 
      req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ||
      req.headers.get('x-staywise-client-key');

    const body = await req.json();
    if (!body.name || !body.email || !body.propertyId || !body.unitNumber) {
      return NextResponse.json(
        { 
          success: false, 
          error: 'Missing required onboarding fields: name, email, propertyId, unitNumber' 
        },
        { status: 400 }
      );
    }

    const emailCheck = validateEmail(body.email);
    if (!emailCheck.isValid) {
      return NextResponse.json({ success: false, error: emailCheck.message }, { status: 400 });
    }
    if (body.phone !== undefined && body.phone !== null && String(body.phone).trim() !== '') {
      const phoneCheck = validatePhone(body.phone);
      if (!phoneCheck.isValid) {
        return NextResponse.json({ success: false, error: phoneCheck.message }, { status: 400 });
      }
    }

    // Verify property exists and is approved by Platform Admin before allowing onboarding
    const targetProperty = await db.properties.findById(body.propertyId);
    if (!targetProperty) {
      return NextResponse.json(
        { success: false, error: 'You must add at least one property before onboarding a tenant.' },
        { status: 400 }
      );
    }
    if (targetProperty.verificationStatus !== 'APPROVED') {
      return NextResponse.json(
        {
          success: false,
          code: 'PROPERTY_PENDING_APPROVAL',
          error: `Admin Approval Required: "${targetProperty.name}" is currently ${targetProperty.verificationStatus || 'PENDING'}. Tenants can only be added after Platform Admin approves this property.`
        },
        { status: 403 }
      );
    }

    // Cross-check Aadhaar & PAN uniqueness across the entire database
    if (body.aadhaarNumber || body.panNumber) {
      const kycDup = await checkKycDuplicates(body.aadhaarNumber, body.panNumber, { email: body.email });
      if (kycDup.duplicate) {
        return NextResponse.json(
          { success: false, code: 'DUPLICATE_KYC', field: kycDup.field, error: kycDup.message },
          { status: 409 }
        );
      }
    }

    // Duplicate tenant guard
    const existingTenants = await db.tenants.findMany();
    const activeTenants = existingTenants.filter(t => t.status !== 'Moved Out');
    const normEmail = String(body.email).trim().toLowerCase();
    const normPhone = body.phone ? String(body.phone).replace(/\D/g, '').slice(-10) : '';
    const dupEmail = activeTenants.find(t => (t.email || '').trim().toLowerCase() === normEmail);
    if (dupEmail) {
      return NextResponse.json(
        { success: false, code: 'DUPLICATE_TENANT_EMAIL', error: `Tenant with email "${body.email}" is already onboarded.` },
        { status: 409 }
      );
    }
    if (normPhone.length === 10 && normPhone !== '9800000000' && normPhone !== '0000000000') {
      const dupPhone = activeTenants.find(t => (t.phone || '').replace(/\D/g, '').slice(-10) === normPhone);
      if (dupPhone) {
        return NextResponse.json(
          { success: false, code: 'DUPLICATE_TENANT_PHONE', error: `Tenant with phone "${body.phone}" is already onboarded.` },
          { status: 409 }
        );
      }
    }

    const onboardResult = await db.tenants.onboard({
      name: body.name,
      phone: body.phone || '+91 98000 00000',
      email: body.email,
      propertyId: body.propertyId,
      unitNumber: body.unitNumber,
      monthlyRent: Number(body.monthlyRent) || 25000,
      deposit: Number(body.deposit) || 50000,
      depositStatus: body.depositStatus === 'PAID' ? 'PAID' : 'PENDING',
      leaseStart: body.leaseStart || new Date().toISOString().split('T')[0],
      leaseEnd: body.leaseEnd || '2027-09-30',
      rentDueDate: Number(body.rentDueDate) || 5,
      password: body.password || 'Tenant@123',
      tenancyType: body.tenancyType || 'Residential',
      hasFood: body.hasFood ?? false,
      roomSharing: body.roomSharing || 'Single',
      coTenant: body.coTenant,
      aadhaarNumber: body.aadhaarNumber,
      panNumber: body.panNumber,
      documents: body.documents
    });

    return NextResponse.json({
      success: true,
      message: `Tenant ${body.name} successfully onboarded into SQLite database.`,
      data: onboardResult
    }, { 
      status: 201,
      headers: {
        'x-api-authenticated': apiKey ? 'true' : 'false'
      }
    });
  } catch (error) {
    console.error('[API /api/tenants/onboard] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to onboard tenant into SQLite database' },
      { status: 500 }
    );
  }
}
