import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../lib/db';
import { invalidateBootstrapCache } from '../../../lib/cache/apiCache';
import { generateLeaseAgreementDocument } from '../../../lib/lease/agreementGenerator';
import { getAuthenticatedUser } from '../../../lib/security/authorization';

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Sign in required to view connection requests.' },
        { status: 401 }
      );
    }

    const requests = await db.tenantConnections.findMany();
    let scoped = requests;
    if (auth.user.role === 'owner' || auth.user.role === 'estate_manager') {
      const ownerProps = await db.properties.findMany({ ownerId: auth.user.id });
      const ownerPropIds = new Set(ownerProps.map(p => p.id));
      const userEmail = auth.user.email.toLowerCase();
      scoped = requests.filter(
        r =>
          r.ownerId === auth.user.id ||
          (r.ownerEmail && r.ownerEmail.toLowerCase() === userEmail) ||
          (r.propertyId && ownerPropIds.has(r.propertyId))
      );
    } else if (auth.user.role === 'tenant') {
      const userEmail = auth.user.email.toLowerCase();
      scoped = requests.filter(
        r =>
          r.tenantUserId === auth.user.id ||
          (r.tenantEmail && r.tenantEmail.toLowerCase() === userEmail)
      );
    }

    return NextResponse.json({ success: true, count: scoped.length, data: scoped });
  } catch (error) {
    console.error('[API /api/tenant-connections] GET Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to fetch tenant connection requests' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Sign in required to submit a connection request.' },
        { status: 401 }
      );
    }

    const body = await req.json();
    const cleanName = String(body.tenantName || '').trim();
    const cleanUnitInput = String(body.unitNumber || '').trim();
    const cleanTenantEmail = String(body.tenantEmail || auth.user.email || '').trim().toLowerCase();
    const cleanTenantPhone = String(body.tenantPhone || '').trim();
    const cleanMonthlyRent = Number(body.monthlyRent);
    const cleanDepositAmount = Number(body.depositAmount);

    if ((!body.tenantUserId && !cleanTenantEmail) || !cleanName || !cleanUnitInput) {
      return NextResponse.json(
        { success: false, error: 'Missing required connection request fields (tenant name, email, and unit/bed number are required).' },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanTenantEmail)) {
      return NextResponse.json(
        { success: false, error: 'Please provide a valid tenant email address.' },
        { status: 400 }
      );
    }

    const phoneDigits = cleanTenantPhone.replace(/\D/g, '');
    if (phoneDigits.length < 10) {
      return NextResponse.json(
        { success: false, error: 'Please provide a valid 10-digit mobile number.' },
        { status: 400 }
      );
    }

    if (!Number.isFinite(cleanMonthlyRent) || cleanMonthlyRent <= 0) {
      return NextResponse.json(
        { success: false, error: 'Monthly rent must be a valid amount greater than ₹0.' },
        { status: 400 }
      );
    }

    if (!Number.isFinite(cleanDepositAmount) || cleanDepositAmount < 0) {
      return NextResponse.json(
        { success: false, error: 'Security deposit cannot be negative.' },
        { status: 400 }
      );
    }

    let ownerId = body.ownerId;
    let ownerEmail = body.ownerEmail;
    let ownerPhone = body.ownerPhone;
    let propertyId = body.propertyId;
    let propertyName = body.propertyName;

    const allProps = await db.properties.findMany();

    // 1. If propertyId provided, verify property actually exists in DB
    let matchedProp = propertyId ? allProps.find(p => p.id === propertyId) : undefined;
    if (propertyId && !matchedProp) {
      return NextResponse.json(
        { success: false, code: 'PROPERTY_NOT_FOUND', error: 'Selected property was not found. Please select a valid listed property.' },
        { status: 400 }
      );
    }

    // 2. If propertyName provided (not placeholder 'Property') and no propertyId, match exactly
    if (!matchedProp && propertyName && String(propertyName).trim().toLowerCase() !== 'property') {
      matchedProp = allProps.find(p => p.name.toLowerCase() === String(propertyName).trim().toLowerCase());
    }

    // 3. Resolve owner user from identifier/email/ID if provided
    const ownerLookupVal = body.ownerCode || ownerEmail || body.ownerIdentifier;
    if (!ownerId && ownerLookupVal) {
      const cleanVal = String(ownerLookupVal).trim();
      const ownerUser = (await db.users.findByEmail(cleanVal)) || (await db.users.findById(cleanVal));
      if (ownerUser) {
        ownerId = ownerUser.id;
        if (!ownerEmail) ownerEmail = ownerUser.email;
        if (!ownerPhone && ownerUser.phone) ownerPhone = ownerUser.phone;
      }
    }

    // 4. Strictly require a valid listed property (block connecting when no property is listed!)
    if (!matchedProp) {
      const ownerHasAnyProp = ownerId ? allProps.some(p => p.ownerId === ownerId) : false;
      return NextResponse.json(
        {
          success: false,
          code: ownerHasAnyProp ? 'PROPERTY_SELECTION_REQUIRED' : 'NO_LISTED_PROPERTY',
          error: ownerHasAnyProp
            ? 'Please select one of the owner’s listed properties before sending a connection request.'
            : 'Cannot send connection request: no listed property found for this owner. The owner must list and register a property first.'
        },
        { status: 400 }
      );
    }

    // Lock resolved property & owner metadata to the actual listed property
    propertyId = matchedProp.id;
    propertyName = matchedProp.name;
    if (matchedProp.ownerId) {
      ownerId = matchedProp.ownerId;
      const propOwner = await db.users.findById(matchedProp.ownerId);
      if (propOwner) {
        if (!ownerEmail) ownerEmail = propOwner.email;
        if (!ownerPhone && propOwner.phone) ownerPhone = propOwner.phone;
      }
    }

    // 5. If tenantUserId is missing, lookup tenant by email
    let tenantUserId = body.tenantUserId || auth.user.id;
    if (!tenantUserId && cleanTenantEmail) {
      const tUser = await db.users.findByEmail(cleanTenantEmail);
      if (tUser) tenantUserId = tUser.id;
    }

    // 6. Enforce mandatory eKYC fields
    const cleanAadhaar = String(body.aadhaarNumber || '').replace(/[\s-]/g, '');
    const cleanPan = String(body.panNumber || '').trim().toUpperCase();
    if (!/^\d{12}$/.test(cleanAadhaar)) {
      return NextResponse.json(
        { success: false, error: 'Mandatory eKYC: Please enter a valid 12-digit Aadhaar number.' },
        { status: 400 }
      );
    }
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(cleanPan)) {
      return NextResponse.json(
        { success: false, error: 'Mandatory eKYC: Please enter a valid 10-character PAN (e.g. ABCDE1234F).' },
        { status: 400 }
      );
    }

    // 7. Prevent duplicate active/pending connection requests for same tenant+property+unit
    const existingReqs = await db.tenantConnections.findMany();
    const cleanEmail = cleanTenantEmail;
    const cleanUnit = cleanUnitInput.toLowerCase();
    const dupReq = existingReqs.find(
      r =>
        (r.status === 'PENDING_APPROVAL' || r.status === 'APPROVED') &&
        r.propertyId === propertyId &&
        String(r.unitNumber || '').trim().toLowerCase() === cleanUnit &&
        ((cleanEmail && String(r.tenantEmail || '').trim().toLowerCase() === cleanEmail) ||
          (tenantUserId && r.tenantUserId === tenantUserId))
    );
    if (dupReq) {
      return NextResponse.json(
        {
          success: false,
          code: 'DUPLICATE_CONNECTION_REQUEST',
          error: `A connection request (${dupReq.status}) already exists for ${cleanName} in Unit ${cleanUnitInput}.`
        },
        { status: 409 }
      );
    }

    const newReq = await db.tenantConnections.create({
      id: body.id || `conn-${Date.now()}`,
      tenantUserId: tenantUserId || 'usr-tenant',
      tenantName: cleanName,
      tenantEmail: cleanTenantEmail,
      tenantPhone: cleanTenantPhone,
      ownerId: ownerId || undefined,
      ownerCode: body.ownerCode || undefined,
      ownerEmail: ownerEmail || undefined,
      ownerPhone: ownerPhone || undefined,
      propertyId,
      propertyName,
      unitNumber: cleanUnitInput,
      monthlyRent: cleanMonthlyRent,
      depositAmount: cleanDepositAmount,
      leaseStartDate: body.leaseStartDate || new Date().toISOString().split('T')[0],
      status: 'PENDING_APPROVAL',
      createdAt: body.createdAt || new Date().toISOString(),
      tenancyType: body.tenancyType || 'Residential',
      includeFoodPlan: body.tenancyType === 'PG' && Boolean(body.includeFoodPlan),
      hasFood: body.tenancyType === 'PG' && Boolean(body.includeFoodPlan),
      depositScheme: 'STANDARD_ADVANCE',
      aadhaarNumber: body.aadhaarNumber,
      panNumber: cleanPan,
      ekycVerified: body.ekycVerified !== false,
      documents: Array.isArray(body.documents) ? body.documents : [],
      agreementUrl: body.agreementUrl,
      coTenantName: body.coTenantName,
      coTenantPhone: body.coTenantPhone,
      coTenantEmail: body.coTenantEmail
    });

    invalidateBootstrapCache();

    return NextResponse.json({ success: true, data: newReq }, { status: 201 });
  } catch (error) {
    console.error('[API /api/tenant-connections] POST Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to create tenant connection request' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Sign in required to update connection requests.' },
        { status: 401 }
      );
    }

    const body = await req.json();
    if (!body.id || !body.status) {
      return NextResponse.json(
        { success: false, error: 'Missing required fields (id, status)' },
        { status: 400 }
      );
    }

    const allReqs = await db.tenantConnections.findMany();
    const targetReq = allReqs.find(r => r.id === body.id);
    if (!targetReq) {
      return NextResponse.json(
        { success: false, error: 'Connection request not found.' },
        { status: 404 }
      );
    }

    if (auth.user.role !== 'admin') {
      const targetProp = targetReq.propertyId ? await db.properties.findById(targetReq.propertyId) : null;
      const userEmail = auth.user.email.toLowerCase();
      const isOwner =
        targetReq.ownerId === auth.user.id ||
        targetProp?.ownerId === auth.user.id ||
        (targetReq.ownerEmail && targetReq.ownerEmail.toLowerCase() === userEmail);
      const isTenant =
        targetReq.tenantUserId === auth.user.id ||
        (targetReq.tenantEmail && targetReq.tenantEmail.toLowerCase() === userEmail);

      if (body.status === 'MOVE_OUT_PENDING') {
        if (!isTenant && !isOwner) {
          return NextResponse.json({ success: false, error: 'FORBIDDEN: Unauthorized move-out request.' }, { status: 403 });
        }
      } else if (!isOwner) {
        return NextResponse.json({ success: false, error: 'FORBIDDEN: Only the property owner or admin may approve/update this connection.' }, { status: 403 });
      }
    }

    let generatedAgreementDoc: ReturnType<typeof generateLeaseAgreementDocument> | undefined;
    let agreementUrl: string | undefined;

    if (body.status === 'APPROVED') {
      if (targetReq) {
        const existingDocs = Array.isArray(targetReq.documents) ? targetReq.documents : [];
        const hasAgreement = existingDocs.some((d: any) => d?.type === 'RENTAL_AGREEMENT');
        if (!hasAgreement) {
          const allProps = await db.properties.findMany();
          const targetProp =
            (targetReq.propertyId ? allProps.find(p => p.id === targetReq.propertyId) : undefined) ||
            (targetReq.propertyName ? allProps.find(p => p.name.toLowerCase() === targetReq.propertyName!.toLowerCase()) : undefined);
          const ownerId = targetReq.ownerId || targetProp?.ownerId;
          const ownerUser =
            (ownerId ? await db.users.findById(ownerId) : null) ||
            (targetReq.ownerEmail ? await db.users.findByEmail(targetReq.ownerEmail) : null);

          generatedAgreementDoc = generateLeaseAgreementDocument({
            tenantName: targetReq.tenantName,
            tenantEmail: targetReq.tenantEmail,
            tenantPhone: targetReq.tenantPhone,
            aadhaarNumber: targetReq.aadhaarNumber,
            panNumber: targetReq.panNumber,
            ownerName: ownerUser?.name || targetProp?.portfolio || 'Verified Property Owner',
            ownerEmail: ownerUser?.email || targetReq.ownerEmail,
            ownerId: ownerUser?.id || ownerId,
            propertyName: targetProp?.name || targetReq.propertyName || 'Staywise Property',
            propertyAddress: targetProp?.address,
            propertyCity: targetProp?.city,
            unitNumber: targetReq.unitNumber,
            tenancyType: targetReq.tenancyType,
            monthlyRent: targetReq.monthlyRent,
            depositAmount: targetReq.depositAmount,
            depositScheme: targetReq.depositScheme,
            leaseStartDate: targetReq.leaseStartDate,
            includeFoodPlan: targetReq.includeFoodPlan
          });
          agreementUrl = generatedAgreementDoc.agreementUrl;
          await db.tenantConnections.updateStatus(body.id, body.status, {
            agreementUrl,
            documents: [...existingDocs, generatedAgreementDoc]
          });
        } else {
          agreementUrl = targetReq.agreementUrl;
          await db.tenantConnections.updateStatus(body.id, body.status, {
            agreementUrl: body.agreementUrl ?? agreementUrl
          });
        }
      } else {
        await db.tenantConnections.updateStatus(body.id, body.status);
      }
    } else {
      await db.tenantConnections.updateStatus(body.id, body.status, {
        moveOutDate: body.moveOutDate,
        moveOutReason: body.moveOutReason,
        inspectionNotes: body.inspectionNotes,
        depositSettledAmount: body.depositSettledAmount
      });
    }

    invalidateBootstrapCache();

    return NextResponse.json({
      success: true,
      message: `Connection request ${body.id} updated to ${body.status}`,
      agreementUrl,
      agreementDocument: generatedAgreementDoc
    });
  } catch (error) {
    console.error('[API /api/tenant-connections] PATCH Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to update tenant connection request' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Sign in required to cancel a connection request.' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    let id = searchParams.get('id') || '';
    if (!id) {
      try {
        const body = await req.json();
        id = String(body?.id || '').trim();
      } catch {}
    }

    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Connection request ID is required.' },
        { status: 400 }
      );
    }

    const allReqs = await db.tenantConnections.findMany();
    const targetReq = allReqs.find(r => r.id === id);
    if (!targetReq) {
      return NextResponse.json(
        { success: false, error: 'Connection request not found.' },
        { status: 404 }
      );
    }

    const userEmail = auth.user.email.toLowerCase();
    const isRequester =
      targetReq.tenantUserId === auth.user.id ||
      (targetReq.tenantEmail && targetReq.tenantEmail.toLowerCase() === userEmail);

    if (auth.user.role !== 'admin' && !isRequester) {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: Only the tenant who created this connection request can cancel or remove it.' },
        { status: 403 }
      );
    }

    if (targetReq.status === 'APPROVED') {
      return NextResponse.json(
        { success: false, error: 'Approved connections cannot be cancelled directly. Please submit a Move-Out request instead.' },
        { status: 400 }
      );
    }

    await db.tenantConnections.delete(id);
    invalidateBootstrapCache();

    return NextResponse.json({ success: true, message: 'Connection request cancelled and removed.', id });
  } catch (error) {
    console.error('[API /api/tenant-connections] DELETE Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to cancel connection request' }, { status: 500 });
  }
}
