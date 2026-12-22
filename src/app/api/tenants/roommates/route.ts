import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { getAuthenticatedUser } from '../../../../lib/security/authorization';
import { validateEmail, validatePhone } from '../../../../lib/validation';
import { invalidateBootstrapCache } from '../../../../lib/cache/apiCache';
import { generateLeaseAgreementDocument } from '../../../../lib/lease/agreementGenerator';

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Sign in required to add a roommate.' },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const rawName = String(body.name || '').trim();
    const rawEmail = String(body.email || '').trim().toLowerCase();
    const rawPhone = String(body.phone || '').trim();
    const splitPct = Math.min(90, Math.max(10, Number(body.splitPercentage) || 50));

    if (rawName.length < 2) {
      return NextResponse.json(
        { success: false, error: 'Roommate full name is required (min 2 characters).' },
        { status: 400 }
      );
    }
    const emailCheck = validateEmail(rawEmail);
    if (!emailCheck.isValid) {
      return NextResponse.json(
        { success: false, error: emailCheck.message || 'Valid roommate email is required so they can create their account and complete eKYC.' },
        { status: 400 }
      );
    }
    const phoneCheck = validatePhone(rawPhone);
    if (!phoneCheck.isValid) {
      return NextResponse.json(
        { success: false, error: phoneCheck.message || 'Valid 10-digit roommate phone number is required.' },
        { status: 400 }
      );
    }

    const allTenants = await db.tenants.findMany();
    const activeTenants = allTenants.filter(t => t.status !== 'Moved Out');

    const primaryTenant = body.primaryTenantId
      ? activeTenants.find(t => t.id === body.primaryTenantId)
      : activeTenants.find(
          t => t.userId === auth.user.id || t.email?.toLowerCase() === auth.user.email.toLowerCase()
        );

    if (!primaryTenant) {
      return NextResponse.json(
        { success: false, error: 'Primary active tenancy record not found for your account.' },
        { status: 404 }
      );
    }

    const targetProperty = await db.properties.findById(primaryTenant.propertyId);
    const isAdmin = auth.user.role === 'admin';
    const isOwner = targetProperty?.ownerId === auth.user.id;
    const isCallerPrimary =
      primaryTenant.userId === auth.user.id ||
      primaryTenant.email?.toLowerCase() === auth.user.email.toLowerCase();

    // PG / Co-Living bed-space residents cannot add roommates (beds are assigned by the property owner)
    const propTypeLower = String(targetProperty?.type || '').toLowerCase();
    const tenancyTypeLower = String(primaryTenant.tenancyType || '').toLowerCase();
    const isPgUnit =
      tenancyTypeLower.includes('pg') ||
      tenancyTypeLower.includes('hostel') ||
      tenancyTypeLower.includes('co-living') ||
      propTypeLower.includes('pg') ||
      propTypeLower.includes('hostel') ||
      propTypeLower.includes('co-living') ||
      propTypeLower.includes('dorm');
    if (isPgUnit && !isOwner && !isAdmin) {
      return NextResponse.json(
        {
          success: false,
          code: 'PG_ROOMMATE_DISABLED',
          error: 'PG / bed-space residents cannot add roommates. Room and bed allocation is managed directly by the property owner.'
        },
        { status: 403 }
      );
    }

    if (!isAdmin && !isOwner && !isCallerPrimary) {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: You can only add roommates to your own unit.' },
        { status: 403 }
      );
    }

    const normPhone = rawPhone.replace(/\D/g, '').slice(-10);
    if (activeTenants.some(t => (t.email || '').trim().toLowerCase() === rawEmail)) {
      return NextResponse.json(
        {
          success: false,
          code: 'DUPLICATE_TENANT_EMAIL',
          error: `A tenant or roommate with email "${rawEmail}" is already registered.`
        },
        { status: 409 }
      );
    }
    if (normPhone.length === 10 && normPhone !== '9800000000' && normPhone !== '0000000000') {
      if (activeTenants.some(t => (t.phone || '').replace(/\D/g, '').slice(-10) === normPhone)) {
        return NextResponse.json(
          {
            success: false,
            code: 'DUPLICATE_TENANT_PHONE',
            error: `A tenant or roommate with phone "${rawPhone}" is already registered.`
          },
          { status: 409 }
        );
      }
    }

    // Create or find user account for the roommate (pending eKYC until they accept invite link)
    let roommateUser = await db.users.findByEmail(rawEmail);
    if (!roommateUser) {
      roommateUser = await db.users.create({
        email: rawEmail,
        password: `RmInvite@${Date.now().toString().slice(-6)}`,
        name: rawName,
        role: 'tenant',
        phone: rawPhone,
        roleLabel: 'Co-Tenant / Roommate',
        avatar: '👩‍🎓',
        title: `Roommate • Unit ${primaryTenant.unitNumber}`,
        description: `${primaryTenant.propertyName} • Invited by ${primaryTenant.name}`
      });
    }

    const primarySharePct = Number(primaryTenant.rentSharePercentage) || 100;
    const baseUnitRent =
      primarySharePct < 100 && primaryTenant.monthlyRent > 0
        ? Math.round((primaryTenant.monthlyRent * 100) / primarySharePct)
        : Number(primaryTenant.monthlyRent) || 15000;

    // Fetch exact full unit monthly maintenance from unpaid invoice (scaled if already split) or property.maintenanceFee
    const allInvoices = await db.invoices.findMany();
    const primaryUnpaidInv = allInvoices.find(
      i => i.tenantId === primaryTenant.id && i.status !== 'Paid'
    );
    const baseUnitMaintenance = (() => {
      if (primaryUnpaidInv && primaryUnpaidInv.camCharges !== undefined && primaryUnpaidInv.camCharges > 0) {
        return primarySharePct < 100
          ? Math.round((Number(primaryUnpaidInv.camCharges) * 100) / primarySharePct)
          : Number(primaryUnpaidInv.camCharges);
      }
      return Math.max(0, Number(targetProperty?.maintenanceFee || 0));
    })();

    const roommateRent = Math.round((baseUnitRent * splitPct) / 100);
    const roommateMaintenance = Math.round((baseUnitMaintenance * splitPct) / 100);
    const primaryNewRent = Math.max(0, baseUnitRent - roommateRent);
    const primaryNewMaintenance = Math.max(0, baseUnitMaintenance - roommateMaintenance);
    const roommateId = `t-rm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const ownerUser = targetProperty?.ownerId ? await db.users.findById(targetProperty.ownerId) : null;
    const agreementDoc = generateLeaseAgreementDocument({
      tenantName: rawName,
      tenantEmail: rawEmail,
      tenantPhone: rawPhone,
      ownerName: ownerUser?.name || targetProperty?.portfolio || 'Verified Property Owner',
      ownerEmail: ownerUser?.email,
      ownerId: ownerUser?.id || targetProperty?.ownerId,
      propertyName: targetProperty?.name || primaryTenant.propertyName,
      propertyAddress: targetProperty?.address,
      propertyCity: targetProperty?.city,
      unitNumber: primaryTenant.unitNumber,
      tenancyType: primaryTenant.tenancyType,
      camCharges: roommateMaintenance,
      monthlyRent: roommateRent,
      depositAmount: 0,
      depositScheme: 'STANDARD_ADVANCE',
      leaseStartDate: primaryTenant.leaseStart,
      leaseEndDate: primaryTenant.leaseEnd,
      rentDueDate: primaryTenant.rentDueDate,
      includeFoodPlan: primaryTenant.hasFood
    });

    // Save roommate as PENDING until they explicitly verify & accept the split!
    const roommateTenant = await db.tenants.create({
      id: roommateId,
      userId: roommateUser.id,
      name: rawName,
      email: rawEmail,
      phone: rawPhone,
      propertyId: primaryTenant.propertyId,
      propertyName: primaryTenant.propertyName,
      unitNumber: primaryTenant.unitNumber,
      monthlyRent: roommateRent,
      depositPaid: 0,
      depositScheme: 'STANDARD_ADVANCE',
      leaseStart: primaryTenant.leaseStart,
      leaseEnd: primaryTenant.leaseEnd,
      rentDueDate: primaryTenant.rentDueDate || 5,
      autopayActive: false,
      reliabilityScore: 100,
      kycVerified: Boolean(roommateUser.ekycVerified),
      rewardsBalance: 500,
      emergencyContact: `${primaryTenant.name} (Roommate)`,
      tenancyType: primaryTenant.tenancyType || 'Residential',
      hasFood: primaryTenant.hasFood,
      roomSharing: '2_Sharing',
      coTenantId: primaryTenant.id,
      coTenantName: primaryTenant.name,
      coTenantPhone: primaryTenant.phone,
      coTenantEmail: primaryTenant.email,
      rentSharePercentage: splitPct,
      documents: [agreementDoc],
      status: 'Pending'
    });

    // Store pending roommate link on primary tenant (do NOT split primary invoice until roommate confirms!)
    await db.tenants.update(primaryTenant.id, {
      coTenantId: roommateTenant.id,
      coTenantName: roommateTenant.name,
      coTenantPhone: roommateTenant.phone,
      coTenantEmail: roommateTenant.email
    });

    // Record PENDING connection request awaiting roommate verification & confirmation
    await db.tenantConnections.create({
      id: `conn-rm-${Date.now()}`,
      tenantUserId: roommateUser.id,
      tenantName: rawName,
      tenantEmail: rawEmail,
      tenantPhone: rawPhone,
      ownerId: targetProperty?.ownerId,
      ownerEmail: ownerUser?.email,
      propertyId: primaryTenant.propertyId,
      propertyName: primaryTenant.propertyName,
      unitNumber: primaryTenant.unitNumber,
      monthlyRent: roommateRent,
      depositAmount: 0,
      leaseStartDate: primaryTenant.leaseStart || new Date().toISOString().split('T')[0],
      status: 'PENDING_APPROVAL',
      createdAt: new Date().toISOString(),
      tenancyType: primaryTenant.tenancyType || 'Residential',
      depositScheme: 'STANDARD_ADVANCE',
      ekycVerified: Boolean(roommateUser.ekycVerified),
      documents: [agreementDoc],
      agreementUrl: agreementDoc.agreementUrl,
      coTenantName: primaryTenant.name,
      coTenantPhone: primaryTenant.phone,
      coTenantEmail: primaryTenant.email
    });

    invalidateBootstrapCache();

    const origin = req.headers.get('origin') || req.nextUrl.origin;
    const inviteLink = `${origin}/invite?propertyId=${encodeURIComponent(primaryTenant.propertyId)}&propertyName=${encodeURIComponent(primaryTenant.propertyName)}&unitNumber=${encodeURIComponent(primaryTenant.unitNumber)}&rent=${roommateRent}&maintenance=${roommateMaintenance}&deposit=0&name=${encodeURIComponent(rawName)}&email=${encodeURIComponent(rawEmail)}&phone=${encodeURIComponent(rawPhone)}&ownerId=${encodeURIComponent(targetProperty?.ownerId || '')}&ownerEmail=${encodeURIComponent(ownerUser?.email || '')}&type=${encodeURIComponent(primaryTenant.tenancyType || 'Residential')}&isCoTenant=true&roommateTenantId=${encodeURIComponent(roommateTenant.id)}`;

    return NextResponse.json(
      {
        success: true,
        message: `Invite sent to ${rawName}. Split (Rent ₹${roommateRent.toLocaleString('en-IN')} + Maint. ₹${roommateMaintenance.toLocaleString('en-IN')}) will activate after ${rawName} confirms.`,
        data: {
          roommate: roommateTenant,
          inviteLink,
          splitPreview: {
            unitTotalRent: baseUnitRent,
            unitTotalMaintenance: baseUnitMaintenance,
            splitPercentage: splitPct,
            roommateRent,
            roommateMaintenance,
            roommateTotal: roommateRent + roommateMaintenance,
            primaryNewRent,
            primaryNewMaintenance,
            primaryNewTotal: primaryNewRent + primaryNewMaintenance
          }
        }
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('[API /api/tenants/roommates] POST Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to add roommate' }, { status: 500 });
  }
}
