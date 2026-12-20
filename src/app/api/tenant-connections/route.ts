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
    if ((!body.tenantUserId && !body.tenantEmail) || !body.tenantName || !body.unitNumber) {
      return NextResponse.json(
        { success: false, error: 'Missing required connection request fields (tenantUserId/tenantEmail, tenantName, unitNumber)' },
        { status: 400 }
      );
    }

    let ownerId = body.ownerId;
    let ownerEmail = body.ownerEmail;
    let ownerPhone = body.ownerPhone;
    let propertyId = body.propertyId;
    let propertyName = body.propertyName;

    // 1. If propertyId provided, lookup property to resolve ownerId & name
    if (propertyId) {
      const prop = await db.properties.findById(propertyId);
      if (prop) {
        if (!ownerId && prop.ownerId) ownerId = prop.ownerId;
        if (!propertyName) propertyName = prop.name;
      }
    }

    // 2. If propertyName provided but no propertyId, lookup by name
    if (!propertyId && propertyName) {
      const allProps = await db.properties.findMany();
      const matchedProp = allProps.find(p => p.name.toLowerCase() === propertyName.toLowerCase());
      if (matchedProp) {
        propertyId = matchedProp.id;
        if (!ownerId && matchedProp.ownerId) ownerId = matchedProp.ownerId;
      }
    }

    // 3. If ownerIdentifier / ownerCode / ownerEmail is provided, lookup owner user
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

    // 4. If tenantUserId is missing, lookup tenant by email
    let tenantUserId = body.tenantUserId;
    if (!tenantUserId && body.tenantEmail) {
      const tUser = await db.users.findByEmail(body.tenantEmail);
      if (tUser) tenantUserId = tUser.id;
    }

    // 5. Prevent duplicate active/pending connection requests for same tenant+property+unit
    const existingReqs = await db.tenantConnections.findMany();
    const cleanEmail = String(body.tenantEmail || '').trim().toLowerCase();
    const cleanUnit = String(body.unitNumber || '').trim().toLowerCase();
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
          error: `A connection request (${dupReq.status}) already exists for ${body.tenantName} in Unit ${body.unitNumber}.`
        },
        { status: 409 }
      );
    }

    const newReq = await db.tenantConnections.create({
      id: body.id || `conn-${Date.now()}`,
      tenantUserId: tenantUserId || 'usr-tenant',
      tenantName: body.tenantName,
      tenantEmail: body.tenantEmail || '',
      tenantPhone: body.tenantPhone || '',
      ownerId: ownerId || undefined,
      ownerCode: body.ownerCode || undefined,
      ownerEmail: ownerEmail || undefined,
      ownerPhone: ownerPhone || undefined,
      propertyId: propertyId || undefined,
      propertyName: propertyName || undefined,
      unitNumber: body.unitNumber,
      monthlyRent: Number(body.monthlyRent) || 20000,
      depositAmount: Number(body.depositAmount) || 40000,
      leaseStartDate: body.leaseStartDate || new Date().toISOString().split('T')[0],
      status: body.status || 'PENDING_APPROVAL',
      createdAt: body.createdAt || new Date().toISOString(),
      tenancyType: body.tenancyType || 'Residential',
      includeFoodPlan: body.tenancyType === 'PG' && Boolean(body.includeFoodPlan),
      hasFood: body.tenancyType === 'PG' && Boolean(body.includeFoodPlan),
      depositScheme: 'STANDARD_ADVANCE',
      aadhaarNumber: body.aadhaarNumber,
      panNumber: body.panNumber,
      ekycVerified: body.ekycVerified !== false,
      documents: body.documents || [],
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
