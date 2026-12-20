import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { getAuthenticatedUser } from '../../../../lib/security/authorization';
import { validateEmail, validatePhone } from '../../../../lib/validation';
import { rentProtectRepo } from '../../../../lib/rent-protect/repository';

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Authentication required.' }, { status: 401 });
    }
    if (auth.user.role !== 'owner' && auth.user.role !== 'admin') {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: Only property owners can send Rent Protect invitations.' }, { status: 403 });
    }

    const body = await req.json();
    const { propertyId, unitNumber, tenantName, tenantEmail, tenantPhone, monthlyRent, securityDeposit, leaseDurationMonths } = body;

    if (!propertyId || !unitNumber || !tenantName || !tenantEmail) {
      return NextResponse.json({ success: false, error: 'propertyId, unitNumber, tenantName, and tenantEmail are required.' }, { status: 400 });
    }

    const emailCheck = validateEmail(tenantEmail);
    if (!emailCheck.isValid) {
      return NextResponse.json({ success: false, error: emailCheck.message }, { status: 400 });
    }
    if (tenantPhone) {
      const phoneCheck = validatePhone(tenantPhone);
      if (!phoneCheck.isValid) {
        return NextResponse.json({ success: false, error: phoneCheck.message }, { status: 400 });
      }
    }

    const prop = await db.properties.findById(propertyId);
    if (!prop) {
      return NextResponse.json({ success: false, error: 'Property not found.' }, { status: 404 });
    }
    if (auth.user.role === 'owner' && prop.ownerId !== auth.user.id) {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: Cannot invite tenant to another owner property.' }, { status: 403 });
    }

    const invite = rentProtectRepo.createInvitation({
      ownerId: prop.ownerId || auth.user.id,
      propertyId,
      unitNumber,
      tenantName: String(tenantName).trim(),
      tenantEmail: String(tenantEmail).trim().toLowerCase(),
      tenantPhone: tenantPhone ? String(tenantPhone).trim() : undefined,
      monthlyRent: Number(monthlyRent) || 20000,
      securityDeposit: Number(securityDeposit) || 40000,
      leaseDurationMonths: Number(leaseDurationMonths) || 12
    });

    rentProtectRepo.logAudit(auth.user.id, auth.user.role, 'INVITATION_CREATED', 'INVITATION', invite.id, { propertyId, unitNumber });

    return NextResponse.json({
      success: true,
      data: {
        invitation: invite,
        inviteUrl: `/invite?rpToken=${invite.token}&propertyId=${propertyId}&unitNumber=${encodeURIComponent(unitNumber)}`
      }
    }, { status: 201 });
  } catch (err: any) {
    console.error('[API /api/rent-protect/invites POST] Error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Authentication required.' }, { status: 401 });
    }

    const body = await req.json();
    const { token } = body;
    if (!token) {
      return NextResponse.json({ success: false, error: 'Invitation token is required.' }, { status: 400 });
    }

    const invite = rentProtectRepo.findInvitationByToken(token);
    if (!invite) {
      return NextResponse.json({ success: false, error: 'Invitation not found.' }, { status: 404 });
    }
    if (invite.status !== 'PENDING') {
      return NextResponse.json({ success: false, error: `Invitation is already ${invite.status}.` }, { status: 409 });
    }

    rentProtectRepo.acceptInvitation(token, auth.user.id);
    const prop = await db.properties.findById(invite.propertyId);

    const conn = await db.tenantConnections.create({
      id: `rp-conn-${Date.now()}`,
      tenantUserId: auth.user.id,
      tenantName: auth.user.name || invite.tenantName,
      tenantEmail: auth.user.email || invite.tenantEmail,
      tenantPhone: auth.user.phone || invite.tenantPhone || '',
      ownerId: invite.ownerId,
      propertyId: invite.propertyId,
      propertyName: prop?.name || 'Staywise Property',
      unitNumber: invite.unitNumber,
      monthlyRent: invite.monthlyRent,
      depositAmount: invite.securityDeposit,
      leaseStartDate: new Date().toISOString().split('T')[0],
      status: 'APPROVED',
      createdAt: new Date().toISOString(),
      tenancyType: prop?.type === 'PG' ? 'PG' : 'Residential',
      depositScheme: 'STANDARD_ADVANCE',
      ekycVerified: Boolean(auth.user.ekycVerified)
    });

    rentProtectRepo.logAudit(auth.user.id, auth.user.role, 'INVITATION_ACCEPTED', 'INVITATION', invite.id, { propertyId: invite.propertyId });

    return NextResponse.json({
      success: true,
      data: {
        invitation: rentProtectRepo.findInvitationByToken(token),
        connection: conn
      }
    });
  } catch (err: any) {
    console.error('[API /api/rent-protect/invites PUT] Error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
