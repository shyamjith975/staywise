import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../lib/db';
import { invalidateBootstrapCache } from '../../../lib/cache/apiCache';
import { validateEmail, validatePhone } from '../../../lib/validation';
import { getAuthenticatedUser } from '../../../lib/security/authorization';
import { generateLeaseAgreementDocument } from '../../../lib/lease/agreementGenerator';
import { hashPassword } from '../../../lib/security/auth';
import { checkKycDuplicates, isPgCategory } from '../../../lib/security/kycUniqueness';

const AADHAAR_REGEX = /^\d{12}$/;
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

export async function GET() {
  try {
    const tenants = await db.tenants.findMany();
    return NextResponse.json({ success: true, count: tenants.length, data: tenants });
  } catch (error) {
    console.error('[API /api/tenants] GET Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to fetch tenants from SQLite database' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const apiKey = 
      req.headers.get('x-api-key') || 
      req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ||
      req.headers.get('x-staywise-client-key');

    const body = await req.json();
    if (!body.name || !body.email || !body.propertyId) {
      return NextResponse.json(
        { success: false, error: 'Missing required tenant fields (name, email, propertyId)' },
        { status: 400 }
      );
    }

    const emailCheck = validateEmail(body.email);
    if (!emailCheck.isValid) {
      return NextResponse.json(
        { success: false, error: emailCheck.message || 'Invalid tenant email address.' },
        { status: 400 }
      );
    }

    if (body.phone !== undefined && body.phone !== null && String(body.phone).trim() !== '') {
      const phoneCheck = validatePhone(body.phone);
      if (!phoneCheck.isValid) {
        return NextResponse.json(
          { success: false, error: phoneCheck.message || 'Invalid tenant phone number.' },
          { status: 400 }
        );
      }
    }

    // Verify target property exists in the database
    const targetProperty = await db.properties.findById(body.propertyId);
    if (!targetProperty) {
      return NextResponse.json(
        { success: false, error: 'You must add at least one property before onboarding a tenant.' },
        { status: 400 }
      );
    }

    const isInviteAcceptance = Boolean(body.inviteAcceptance);

    // Require Platform Admin approval before onboarding new tenants onto a property
    if (!isInviteAcceptance && targetProperty.verificationStatus !== 'APPROVED') {
      return NextResponse.json(
        {
          success: false,
          code: 'PROPERTY_PENDING_APPROVAL',
          error: `Admin Approval Required: "${targetProperty.name}" is currently ${targetProperty.verificationStatus || 'PENDING'}. Tenants can only be added after Platform Admin approves this property.`
        },
        { status: 403 }
      );
    }
    const cleanAadhaar = body.aadhaarNumber ? String(body.aadhaarNumber).replace(/[\s-]/g, '').trim() : undefined;
    const cleanPan = body.panNumber ? String(body.panNumber).toUpperCase().trim() : undefined;

    if (isInviteAcceptance) {
      if (!body.password || String(body.password).length < 6) {
        return NextResponse.json(
          { success: false, error: 'Please set an account password (minimum 6 characters).' },
          { status: 400 }
        );
      }
      if (body.confirmPassword !== undefined && String(body.password) !== String(body.confirmPassword)) {
        return NextResponse.json(
          { success: false, error: 'Password and Confirm Password do not match.' },
          { status: 400 }
        );
      }
      if (!cleanAadhaar || !AADHAAR_REGEX.test(cleanAadhaar)) {
        return NextResponse.json(
          { success: false, error: 'Mandatory eKYC: Please enter a valid 12-digit Aadhaar number.' },
          { status: 400 }
        );
      }
      if (!cleanPan || !PAN_REGEX.test(cleanPan)) {
        return NextResponse.json(
          { success: false, error: 'Mandatory eKYC: Please enter a valid 10-character PAN (e.g. ABCDE1234F).' },
          { status: 400 }
        );
      }
    }

    // Cross-check Aadhaar & PAN against entire database (users, tenants, connection requests)
    if (cleanAadhaar || cleanPan) {
      const dupKyc = await checkKycDuplicates(cleanAadhaar, cleanPan, {
        userId: body.userId,
        email: body.email
      });
      if (dupKyc.duplicate) {
        return NextResponse.json(
          {
            success: false,
            code: 'DUPLICATE_KYC',
            field: dupKyc.field,
            error: dupKyc.message
          },
          { status: 409 }
        );
      }
    }

    if (isInviteAcceptance) {
      const bankName = String(body.bankName || '').trim();
      const bankAccount = String(body.bankAccount || '').replace(/\s/g, '').trim();
      const ifsc = String(body.ifsc || '').trim().toUpperCase();
      if (body.requireBank !== false && (!bankName || !/^\d{9,18}$/.test(bankAccount) || !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc))) {
        return NextResponse.json(
          {
            success: false,
            code: 'BANK_VERIFICATION_REQUIRED',
            error: 'Mandatory: Please connect a valid bank account (Bank Name, 9–18 digit Account #, IFSC) and complete the ₹1 verification test.'
          },
          { status: 400 }
        );
      }
      if (body.requireBank !== false && !body.pennyDropRef) {
        return NextResponse.json(
          {
            success: false,
            code: 'PENNY_DROP_REQUIRED',
            error: 'Mandatory: Please complete the ₹1 bank verification test and activate Auto-Debit before continuing.'
          },
          { status: 400 }
        );
      }
    }

    // Prevent duplicate active tenants (same email, phone, or same name in same property/unit)
    const existingTenants = await db.tenants.findMany();
    const activeTenants = existingTenants.filter(t => t.status !== 'Moved Out');
    const normEmail = String(body.email).trim().toLowerCase();
    const normPhone = body.phone ? String(body.phone).replace(/\D/g, '').slice(-10) : '';
    const normName = String(body.name).trim().toLowerCase();
    const normUnit = String(body.unitNumber || '').trim().toLowerCase();

    // When accepting an account creation / invite link for a roommate/tenant already pre-registered in the SAME unit,
    // activate their password + verified eKYC instead of blocking with 409.
    const existingSameUnitByEmail = isInviteAcceptance
      ? activeTenants.find(
          t =>
            (t.email || '').trim().toLowerCase() === normEmail &&
            t.propertyId === body.propertyId &&
            String(t.unitNumber || '').trim().toLowerCase() === normUnit
        )
      : undefined;

    if (existingSameUnitByEmail) {
      const ownerUser = targetProperty.ownerId ? await db.users.findById(targetProperty.ownerId) : null;
      let user =
        (existingSameUnitByEmail.userId ? await db.users.findById(existingSameUnitByEmail.userId) : null) ||
        (await db.users.findByEmail(normEmail));

      if (!user) {
        user = await db.users.create({
          email: normEmail,
          password: String(body.password),
          name: body.name,
          role: 'tenant',
          phone: body.phone || existingSameUnitByEmail.phone,
          roleLabel: 'Tenant / Resident',
          avatar: '👩‍🎓',
          title: `Resident • Unit ${existingSameUnitByEmail.unitNumber}`,
          description: `${targetProperty.name} • Verified via Invite & eKYC`
        });
      } else {
        await db.users.updatePassword(user.id, hashPassword(String(body.password)));
        await db.users.updateProfile(user.id, {
          name: body.name,
          phone: body.phone || existingSameUnitByEmail.phone
        });
      }

      await db.users.updateEkyc(user.id, {
        aadhaarNumber: cleanAadhaar,
        panNumber: cleanPan,
        ekycVerified: true
      });

      if (body.bankAccount && body.ifsc) {
        const existingSet = await db.settings.getForUser(user.id);
        await db.settings.save({
          userId: user.id,
          ownerName: body.name || existingSet?.ownerName || '',
          bankName: String(body.bankName || '').trim(),
          bankAccount: String(body.bankAccount || '').replace(/\s/g, '').trim(),
          ifsc: String(body.ifsc || '').trim().toUpperCase(),
          upiId: String(body.upiId || '').trim(),
          preferences: {
            ...(existingSet?.preferences || {}),
            autopayEnabled: true,
            autopayMethod: body.autopayMethod || 'UPI_AUTOPAY',
            autopayDetails: String(body.autopayDetails || body.upiId || '').trim(),
            bankVerified: true,
            pennyDropVerified: Boolean(body.pennyDropRef),
            pennyDropAmount: 1,
            pennyDropRef: String(body.pennyDropRef || ''),
            bankConfirmedAt: new Date().toISOString(),
            rentProtectionOpted: Boolean(body.rentProtectionOpted)
          }
        });
      }

      const existingDocs = Array.isArray(existingSameUnitByEmail.documents) ? existingSameUnitByEmail.documents : [];
      const hasAgreement = existingDocs.some((d: any) => d?.type === 'RENTAL_AGREEMENT');
      const ekycDoc = {
        id: `doc-ekyc-${Date.now()}`,
        name: 'UIDAI_Aadhaar_PAN_eKYC_Verified.pdf',
        size: '310.0 KB',
        date: new Date().toISOString().split('T')[0],
        type: 'EKYC_IDENTITY'
      };
      const agreementDocument = hasAgreement
        ? undefined
        : generateLeaseAgreementDocument({
            tenantName: body.name,
            tenantEmail: normEmail,
            tenantPhone: body.phone || existingSameUnitByEmail.phone,
            aadhaarNumber: cleanAadhaar,
            panNumber: cleanPan,
            ownerName: ownerUser?.name || targetProperty.portfolio || 'Verified Property Owner',
            ownerEmail: ownerUser?.email,
            ownerId: ownerUser?.id || targetProperty.ownerId,
            propertyName: targetProperty.name,
            propertyAddress: targetProperty.address,
            propertyCity: targetProperty.city,
            unitNumber: existingSameUnitByEmail.unitNumber,
            tenancyType: existingSameUnitByEmail.tenancyType || body.tenancyType || 'Residential',
            monthlyRent: existingSameUnitByEmail.monthlyRent,
            depositAmount: existingSameUnitByEmail.depositPaid,
            leaseStartDate: existingSameUnitByEmail.leaseStart,
            leaseEndDate: existingSameUnitByEmail.leaseEnd,
            rentDueDate: existingSameUnitByEmail.rentDueDate,
            includeFoodPlan: existingSameUnitByEmail.hasFood
          });

      const mergedDocs = [
        ...existingDocs,
        ekycDoc,
        ...(agreementDocument ? [agreementDocument] : [])
      ];

      const updatedTenant = await db.tenants.update(existingSameUnitByEmail.id, {
        userId: user.id,
        name: body.name,
        phone: body.phone || existingSameUnitByEmail.phone,
        emergencyContact: body.emergencyContact ? String(body.emergencyContact).trim() : existingSameUnitByEmail.emergencyContact,
        depositStatus: body.depositStatus === 'PAID' ? 'PAID' : existingSameUnitByEmail.depositStatus,
        kycVerified: true,
        aadhaarNumber: cleanAadhaar,
        panNumber: cleanPan,
        documents: mergedDocs
      });

      invalidateBootstrapCache();
      return NextResponse.json(
        {
          success: true,
          message: `Account activated, connected to ${targetProperty.name} (Unit ${existingSameUnitByEmail.unitNumber}), and eKYC verified.`,
          agreementDocument,
          data: { tenant: updatedTenant, property: targetProperty, user }
        },
        { status: 201 }
      );
    }

    const dupEmail = activeTenants.find(t => (t.email || '').trim().toLowerCase() === normEmail);
    if (dupEmail) {
      return NextResponse.json(
        {
          success: false,
          code: 'DUPLICATE_TENANT_EMAIL',
          error: `A tenant with email "${body.email}" is already registered (${dupEmail.name}, Unit ${dupEmail.unitNumber}).`
        },
        { status: 409 }
      );
    }

    if (normPhone.length === 10 && normPhone !== '9800000000' && normPhone !== '0000000000') {
      const dupPhone = activeTenants.find(t => (t.phone || '').replace(/\D/g, '').slice(-10) === normPhone);
      if (dupPhone) {
        return NextResponse.json(
          {
            success: false,
            code: 'DUPLICATE_TENANT_PHONE',
            error: `A tenant with phone "${body.phone}" is already registered (${dupPhone.name}, Unit ${dupPhone.unitNumber}).`
          },
          { status: 409 }
        );
      }
    }

    if (body.unitNumber) {
      const dupNameInUnit = activeTenants.find(
        t =>
          t.propertyId === body.propertyId &&
          String(t.unitNumber).trim().toLowerCase() === String(body.unitNumber).trim().toLowerCase() &&
          (t.name || '').trim().toLowerCase() === normName
      );
      if (dupNameInUnit) {
        return NextResponse.json(
          {
            success: false,
            code: 'DUPLICATE_TENANT_UNIT',
            error: `Tenant "${body.name}" is already registered in Unit ${body.unitNumber} of ${targetProperty.name}.`
          },
          { status: 409 }
        );
      }
    }

    const inputDocs = Array.isArray(body.documents) ? body.documents : [];
    const hasAgreementDoc = inputDocs.some((d: any) => d?.type === 'RENTAL_AGREEMENT');
    let agreementDocument: ReturnType<typeof generateLeaseAgreementDocument> | undefined;
    let finalDocuments = inputDocs;

    const isPgTenancy = isPgCategory(body.tenancyType) || isPgCategory(targetProperty.type);
    if (!hasAgreementDoc && !isPgTenancy) {
      const ownerUser = targetProperty.ownerId ? await db.users.findById(targetProperty.ownerId) : null;
      agreementDocument = generateLeaseAgreementDocument({
        tenantName: body.name,
        tenantEmail: body.email,
        tenantPhone: body.phone,
        aadhaarNumber: body.aadhaarNumber,
        panNumber: body.panNumber,
        ownerName: ownerUser?.name || targetProperty.portfolio || 'Verified Property Owner',
        ownerEmail: ownerUser?.email,
        ownerId: ownerUser?.id || targetProperty.ownerId,
        propertyName: targetProperty.name,
        propertyAddress: targetProperty.address,
        propertyCity: targetProperty.city,
        unitNumber: body.unitNumber || 'Unit 101',
        tenancyType: body.tenancyType || 'Residential',
        roomSharing: body.roomSharing || 'Single',
        companyName: body.companyName,
        gstin: body.gstin,
        camCharges: Number(body.camCharges) || 0,
        lockInMonths: Number(body.lockInMonths) || 0,
        bedCode: body.bedCode,
        coTenants: Array.isArray(body.coTenants) && body.coTenants.length > 0
          ? body.coTenants
          : body.coTenant?.name
          ? [body.coTenant]
          : undefined,
        monthlyRent: Number(body.monthlyRent) || 25000,
        depositAmount: Number(body.deposit) || 50000,
        leaseStartDate: body.leaseStart || new Date().toISOString().split('T')[0],
        leaseEndDate: body.leaseEnd || '2027-09-30',
        rentDueDate: Number(body.rentDueDate) || 5,
        includeFoodPlan: Boolean(body.hasFood)
      });
      finalDocuments = [...inputDocs, agreementDocument];
    }

    // If unitNumber & monthlyRent provided, run full authoritative onboarding pipeline
    if (body.unitNumber && (body.monthlyRent !== undefined || body.deposit !== undefined)) {
      const onboardResult = await db.tenants.onboard({
        userId: body.userId,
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
        emergencyContact: body.emergencyContact ? String(body.emergencyContact).trim() : undefined,
        companyName: body.companyName,
        gstin: body.gstin,
        camCharges: body.camCharges !== undefined && body.camCharges !== '' ? Number(body.camCharges) || 0 : undefined,
        bedCode: body.bedCode,
        coTenant: body.coTenant,
        coTenants: body.coTenants,
        aadhaarNumber: cleanAadhaar || body.aadhaarNumber,
        panNumber: cleanPan || body.panNumber,
        documents: finalDocuments
      });

      // If invited as a co-tenant / roommate into an occupied unit, cross-link primary & co-tenant records in SQLite
      if (isInviteAcceptance && body.unitNumber) {
        const primaryMate = activeTenants.find(
          t =>
            t.id !== onboardResult.tenant.id &&
            t.propertyId === body.propertyId &&
            String(t.unitNumber || '').trim().toLowerCase() === normUnit
        );
        if (primaryMate) {
          await db.tenants.update(onboardResult.tenant.id, {
            roomSharing: '2_Sharing',
            coTenantId: primaryMate.id,
            coTenantName: primaryMate.name,
            coTenantPhone: primaryMate.phone,
            coTenantEmail: primaryMate.email
          });
          await db.tenants.update(primaryMate.id, {
            roomSharing: '2_Sharing',
            coTenantId: onboardResult.tenant.id,
            coTenantName: onboardResult.tenant.name,
            coTenantPhone: onboardResult.tenant.phone,
            coTenantEmail: onboardResult.tenant.email
          });
        }
      }

      invalidateBootstrapCache();

      return NextResponse.json({
        success: true,
        message: `Tenant ${body.name} successfully onboarded into Unit ${body.unitNumber} and saved to SQLite database.`,
        agreementDocument,
        data: onboardResult
      }, { status: 201 });
    }

    // Direct tenant create fallback
    const newTenant = await db.tenants.create({
      ...body,
      documents: finalDocuments,
      id: body.id || `t-${Date.now()}`
    });

    invalidateBootstrapCache();

    return NextResponse.json({ success: true, agreementDocument, data: newTenant }, { status: 201 });
  } catch (error) {
    console.error('[API /api/tenants] POST Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to onboard tenant' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Authentication is required to update tenant details.' },
        { status: 401 }
      );
    }

    const body = await req.json();
    if (!body.id) {
      return NextResponse.json({ success: false, error: 'Tenant ID is required' }, { status: 400 });
    }

    const existing = await db.tenants.findById(body.id);
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Tenant record not found.' }, { status: 404 });
    }

    const role = auth.user.role;
    if (role !== 'admin') {
      if (role === 'tenant') {
        const isSelf = existing.userId === auth.user.id || existing.email.toLowerCase() === auth.user.email.toLowerCase();
        if (!isSelf) {
          return NextResponse.json(
            { success: false, error: 'FORBIDDEN: You cannot modify another tenant record.' },
            { status: 403 }
          );
        }
        const restrictedFields = ['monthlyRent', 'depositPaid', 'propertyId', 'unitNumber', 'leaseStart', 'leaseEnd'];
        for (const f of restrictedFields) {
          if (body[f] !== undefined && body[f] !== (existing as any)[f]) {
            return NextResponse.json(
              { success: false, error: `FORBIDDEN: Tenants cannot alter lease term field '${f}'.` },
              { status: 403 }
            );
          }
        }
      } else if (role === 'owner') {
        const prop = await db.properties.findById(existing.propertyId);
        if (prop && prop.ownerId && prop.ownerId !== auth.user.id) {
          return NextResponse.json(
            { success: false, error: 'FORBIDDEN: You do not own this tenant property.' },
            { status: 403 }
          );
        }
      } else {
        return NextResponse.json({ success: false, error: 'FORBIDDEN: Insufficient permissions.' }, { status: 403 });
      }
    }

    if (body.email !== undefined) {
      const emailCheck = validateEmail(body.email);
      if (!emailCheck.isValid) {
        return NextResponse.json({ success: false, error: emailCheck.message }, { status: 400 });
      }
    }
    if (body.phone !== undefined) {
      const phoneCheck = validatePhone(body.phone);
      if (!phoneCheck.isValid) {
        return NextResponse.json({ success: false, error: phoneCheck.message }, { status: 400 });
      }
    }

    const updated = await db.tenants.update(body.id, body);
    invalidateBootstrapCache();
    return NextResponse.json({ success: true, updated, message: 'Tenant record updated in SQLite database.' });
  } catch (error) {
    console.error('[API /api/tenants] PATCH Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to update tenant' }, { status: 500 });
  }
}
