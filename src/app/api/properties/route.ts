import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../lib/db';
import { validatePropertyPayload } from '../../../lib/validation';
import { getAuthenticatedUser } from '../../../lib/security/authorization';
import { invalidateBootstrapCache } from '../../../lib/cache/apiCache';
import { getPlanLimits } from '../../../lib/security/subscriptionCatalog';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const portfolio = searchParams.get('portfolio') || undefined;
    const verificationStatus = searchParams.get('verificationStatus') || undefined;
    const requestedOwnerId = searchParams.get('ownerId') || undefined;
    const requestedOwnerEmail = searchParams.get('ownerEmail') || undefined;
    const searchQuery = (searchParams.get('q') || searchParams.get('search') || '').trim();

    // Multi-tenant boundary check (P0.3)
    const auth = await getAuthenticatedUser(req);
    let effectiveOwnerId = requestedOwnerId;

    if (auth && auth.user.role === 'owner') {
      // If caller explicitly asked for another owner's portfolio, block cross-tenant access
      if (requestedOwnerId && requestedOwnerId !== auth.user.id) {
        return NextResponse.json(
          { 
            success: false, 
            error: 'FORBIDDEN: Cross-organization breach attempt blocked. You cannot view properties outside your authorized workspace.',
            code: 'CROSS_TENANT_ACCESS_DENIED'
          },
          { status: 403 }
        );
      }
      effectiveOwnerId = auth.user.id;
    } else if (!effectiveOwnerId && requestedOwnerEmail) {
      const matchedOwner = await db.users.findByEmail(requestedOwnerEmail.trim());
      if (!matchedOwner) {
        return NextResponse.json({
          success: true,
          count: 0,
          pagination: { page: 1, limit: 50, count: 0 },
          data: []
        });
      }
      effectiveOwnerId = matchedOwner.id;
    }

    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '50', 10)));
    const offset = (page - 1) * limit;

    let properties = await db.properties.findMany({ 
      portfolio, 
      verificationStatus, 
      ownerId: effectiveOwnerId,
      limit: searchQuery ? 500 : limit,
      offset: searchQuery ? 0 : offset
    });

    const allUsers = await db.users.findMany();
    const userById = new Map(allUsers.map(u => [u.id, u]));

    let enriched = properties.map(p => {
      const owner = p.ownerId ? userById.get(p.ownerId) : undefined;
      return {
        ...p,
        ownerEmail: owner?.email,
        ownerName: owner?.name
      };
    });

    // When searching across public/tenant discovery, return active/approved properties matching name, city, address, owner ID, or owner email
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const isPrivileged = auth && (auth.user.role === 'admin' || auth.user.role === 'owner');
      enriched = enriched
        .filter(p => isPrivileged || p.verificationStatus === 'APPROVED' || p.status === 'ACTIVE')
        .filter(p =>
          p.id.toLowerCase().includes(q) ||
          p.name.toLowerCase().includes(q) ||
          (p.city && p.city.toLowerCase().includes(q)) ||
          (p.address && p.address.toLowerCase().includes(q)) ||
          (p.type && p.type.toLowerCase().includes(q)) ||
          (p.portfolio && p.portfolio.toLowerCase().includes(q)) ||
          (p.ownerId && p.ownerId.toLowerCase().includes(q)) ||
          (p.ownerEmail && p.ownerEmail.toLowerCase().includes(q)) ||
          (p.ownerName && p.ownerName.toLowerCase().includes(q))
        )
        .slice(offset, offset + limit);
    }

    return NextResponse.json({ 
      success: true, 
      count: enriched.length, 
      pagination: {
        page,
        limit,
        count: enriched.length
      },
      data: enriched 
    }, {
      headers: {
        'Cache-Control': searchQuery || requestedOwnerEmail || requestedOwnerId
          ? 'no-store'
          : 'private, max-age=15, stale-while-revalidate=60'
      }
    });
  } catch (error) {
    console.error('[API /api/properties] GET Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to fetch properties' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.json();

    // 1. Rigorous input validation & sanitization
    const validation = validatePropertyPayload(rawBody);
    if (!validation.isValid) {
      return NextResponse.json(
        {
          success: false,
          error: validation.errors[0]?.message || 'Invalid property registration payload.',
          validationErrors: validation.errors
        },
        { status: 400 }
      );
    }

    const payload = validation.sanitizedData!;
    const auth = await getAuthenticatedUser(req);
    const effectiveOwnerId = (auth && auth.user.role === 'owner' ? auth.user.id : undefined) || rawBody.ownerId || payload.ownerId || 'user-owner-vikram';

    // 1b. Prevent duplicate property creation with the same name in the same owner portfolio
    const ownerProperties = await db.properties.findMany({ ownerId: effectiveOwnerId });
    const normalizedNewName = payload.name.trim().toLowerCase();
    const duplicateProp = ownerProperties.find(
      p => (p.name || '').trim().toLowerCase() === normalizedNewName
    );
    if (duplicateProp) {
      return NextResponse.json(
        {
          success: false,
          code: 'DUPLICATE_PROPERTY_NAME',
          error: `A property named "${payload.name}" already exists in your portfolio (Status: ${duplicateProp.verificationStatus || 'PENDING'}). View it in Properties & Units or choose a unique name.`
        },
        { status: 409 }
      );
    }

    // 1c. Enforce mandatory real property ownership documents / deeds / lease agreements for PG & Co-living
    const typeLower = String(payload.type || '').toLowerCase();
    const isPgAsset = typeLower.includes('pg') || typeLower.includes('hostel') || typeLower.includes('co-living') || typeLower.includes('coliving') || typeLower.includes('dorm');
    const submittedDocsList = Array.isArray(rawBody.submittedDocs)
      ? rawBody.submittedDocs.map((d: any) => String(d || '').trim()).filter(Boolean)
      : [];

    // 1d. Enforce mandatory Owner Verification (eKYC + Payout Bank) & Subscription Plan limits (skip for Admin & demo account)
    const isDemoOrAdmin =
      auth?.user.role === 'admin' ||
      effectiveOwnerId === 'user-owner-vikram' ||
      auth?.user.email === 'owner@staywise.com';

    if (!isDemoOrAdmin) {
      // Mandatory post-signup Owner Verification before adding a property
      const ownerRecord = await db.users.findById(effectiveOwnerId);
      const ownerSettings = await db.settings.getForUser(effectiveOwnerId);
      const hasOwnerKyc = Boolean(
        ownerRecord?.ekycVerified || (ownerRecord?.aadhaarNumber && ownerRecord?.panNumber)
      );
      const hasOwnerBank = Boolean(
        (ownerSettings?.bankAccount && String(ownerSettings.bankAccount).trim().length >= 6) ||
        (Array.isArray(ownerSettings?.preferences?.ownerBankAccounts) && ownerSettings.preferences.ownerBankAccounts.length > 0)
      );
      if (!hasOwnerKyc || !hasOwnerBank) {
        const missing = [!hasOwnerKyc ? 'Owner eKYC (Aadhaar & PAN)' : '', !hasOwnerBank ? 'Payout Bank Account' : '']
          .filter(Boolean)
          .join(' and ');
        return NextResponse.json(
          {
            success: false,
            code: 'OWNER_VERIFICATION_REQUIRED',
            error: `Complete mandatory verification before adding a property: missing ${missing}.`
          },
          { status: 403 }
        );
      }

      const ownerSub = await db.subscriptions.getForUser(effectiveOwnerId);
      const isSubExpired = Boolean(
        ownerSub && (
          ownerSub.status === 'EXPIRED' ||
          (Boolean(ownerSub.isTrial || ownerSub.status === 'TRIAL') && Number(ownerSub.daysRemaining ?? 0) <= 0)
        )
      );
      if (isSubExpired) {
        return NextResponse.json(
          {
            success: false,
            code: 'SUBSCRIPTION_EXPIRED',
            error: 'Your subscription plan has ended. Please renew your plan in Settings before adding new properties.'
          },
          { status: 403 }
        );
      }
      const limits = getPlanLimits(ownerSub?.planId || 'starter');

      if (!limits.isUnlimited) {
        if (ownerProperties.length >= limits.maxBuildings) {
          return NextResponse.json(
            {
              success: false,
              code: 'PLAN_BUILDING_LIMIT_REACHED',
              error: `Plan limit reached: Your plan allows up to ${limits.maxBuildings} building(s) (${limits.label}). Upgrade your subscription to add more buildings.`
            },
            { status: 403 }
          );
        }

        const requestedRoomsCount = isPgAsset && Array.isArray(rawBody.pgRoomsConfig) && rawBody.pgRoomsConfig.length > 0
          ? rawBody.pgRoomsConfig.length
          : Array.isArray(rawBody.units) && rawBody.units.length > 0
          ? rawBody.units.length
          : Math.max(1, Number(payload.totalUnits) || 1);

        const allPgRooms = await db.pg.getRooms();
        const ownerPropIdSet = new Set(ownerProperties.map(p => p.id));
        const existingPgRoomsCount = allPgRooms.filter(r => ownerPropIdSet.has(r.propertyId)).length;
        const existingNonPgRoomsCount = ownerProperties.reduce((sum, p) => {
          const ptl = String(p.type || '').toLowerCase();
          const pIsPg = ptl.includes('pg') || ptl.includes('hostel') || ptl.includes('co-living') || ptl.includes('coliving') || ptl.includes('dorm');
          if (pIsPg) return sum;
          return sum + (Array.isArray(p.units) && p.units.length > 0 ? p.units.length : Math.max(1, Number(p.totalUnits) || 1));
        }, 0);
        const existingRoomsTotal = existingPgRoomsCount + existingNonPgRoomsCount;

        if (existingRoomsTotal + requestedRoomsCount > limits.maxRooms) {
          const remaining = Math.max(0, limits.maxRooms - existingRoomsTotal);
          return NextResponse.json(
            {
              success: false,
              code: 'PLAN_ROOM_LIMIT_REACHED',
              error: `Plan room limit reached: Your plan allows up to ${limits.maxRooms} room(s) (${limits.label}). You currently use ${existingRoomsTotal} room(s) (${remaining} remaining), and tried to add ${requestedRoomsCount}. Upgrade to Growth Pro or Enterprise to add more rooms.`
            },
            { status: 403 }
          );
        }
      }
    }

    if (isPgAsset && submittedDocsList.length === 0) {
      return NextResponse.json(
        {
          success: false,
          code: 'MANDATORY_PROPERTY_DOCS_REQUIRED',
          error: 'Mandatory Documents Required: Please upload a valid property deed, lease agreement, or ownership proof before adding a PG / Co-living property.'
        },
        { status: 400 }
      );
    }

    // 2. Owner created property defaults to PENDING verification for admin audit
    const newProperty = await db.properties.create({
      ...payload,
      ownerId: effectiveOwnerId,
      verificationStatus: 'PENDING',
      submittedDocs: submittedDocsList,
      lockInPeriodMonths: Number(rawBody.lockInPeriodMonths) > 0 ? Number(rawBody.lockInPeriodMonths) : 0
    });

    // 2b. Auto-generate real SQLite parking slots if configured during property creation
    const pc = rawBody.parkingConfig;
    if (pc && (Number(pc.bikeSlots) > 0 || Number(pc.carSlots) > 0 || Number(pc.heavyVehicleSlots) > 0)) {
      try {
        await db.parking.bulkGenerateForProperty({
          ownerId: effectiveOwnerId,
          propertyId: newProperty.id,
          propertyName: newProperty.name,
          bikeSlots: Number(pc.bikeSlots) || 0,
          carSlots: Number(pc.carSlots) || 0,
          heavyVehicleSlots: Number(pc.heavyVehicleSlots) || 0,
          monthlyFee: Number(pc.monthlyFee) || 0,
          allocationMode: pc.allocationMode ? String(pc.allocationMode) : undefined
        });
      } catch (parkErr) {
        console.warn('[API /api/properties] Parking slot generation skipped:', parkErr);
      }
    }

    // 2c. Auto-create real SQLite PG meal plans if meals were selected during PG registration
    const mealsList = Array.isArray(rawBody.pgMealsIncluded)
      ? rawBody.pgMealsIncluded.map((m: any) => String(m || '').trim()).filter(Boolean)
      : [];
    if (isPgAsset && mealsList.length > 0) {
      const todayIso = new Date().toISOString().split('T')[0];
      for (const mealName of mealsList) {
        const mealType: 'Breakfast' | 'Lunch' | 'Dinner' =
          mealName.toLowerCase().includes('break') ? 'Breakfast'
          : mealName.toLowerCase().includes('lunch') ? 'Lunch'
          : 'Dinner';
        try {
          await db.pg.createMeal({
            ownerId: effectiveOwnerId,
            propertyId: newProperty.id,
            date: todayIso,
            mealType,
            menu: `${mealName} — update menu in Food & Mess section`,
            vendor: 'In-House Mess',
            costPerMeal: 0,
            optedInCount: 0
          });
        } catch (mealErr) {
          console.warn('[API /api/properties] Meal plan creation skipped:', mealErr);
        }
      }
    }

    // 3. Record audit event in ledger
    await db.ledger.create({
      description: `New property registered: "${newProperty.name}" submitted by owner [Pending Legal Audit]`,
      type: 'DEBIT',
      amount: 0,
      account: '9990-AUDIT-REGISTRATION',
      entityType: 'SETTLEMENT',
      referenceId: newProperty.id,
      settlementStatus: 'CLEARED'
    });

    invalidateBootstrapCache();

    return NextResponse.json({ success: true, data: newProperty }, { status: 201 });
  } catch (error) {
    console.error('[API /api/properties] POST Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to create property' }, { status: 500 });
  }
}
