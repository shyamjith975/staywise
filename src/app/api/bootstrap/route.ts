import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { db } from '../../../lib/db';
import { getAuthenticatedUser } from '../../../lib/security/authorization';
import { secureJsonResponse, maskSensitivePII } from '../../../lib/security/mitmProtection';

import { 
  getBootstrapCache, 
  setBootstrapCache, 
  invalidateBootstrapCache, 
  BOOTSTRAP_CACHE_TTL 
} from '../../../lib/cache/apiCache';

function clearBootstrapCache() {
  invalidateBootstrapCache();
}

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    const queryUserId = req.nextUrl.searchParams.get('userId');

    // Enforce strict authentication & tenant isolation: never honor unauthenticated ?userId=
    let targetUserId: string | null = auth?.user.id || null;
    let userRole = auth?.user.role;
    let userEmail = auth?.user.email;

    if (auth && auth.user.role === 'admin' && queryUserId) {
      const u = (await db.users.findById(queryUserId)) || (await db.users.findByEmail(queryUserId));
      if (u) {
        targetUserId = u.id;
        userRole = u.role;
        userEmail = u.email;
      }
    }

    const isSuperAdmin = userRole === 'admin';

    // Fast-path: Check in-memory cache and client ETag (HTTP 304)
    const cacheKey = `${targetUserId || 'anon'}:${userRole || 'public'}:${isSuperAdmin}`;
    const cached = getBootstrapCache(cacheKey);
    const clientEtag = req.headers.get('if-none-match');

    if (cached) {
      if (clientEtag && clientEtag === cached.etag) {
        return new NextResponse(null, {
          status: 304,
          headers: {
            'ETag': cached.etag,
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'X-Staywise-Cache': 'HIT_304'
          }
        });
      }

      return secureJsonResponse({
        success: true,
        authValid: Boolean(targetUserId),
        data: cached.data
      }, {
        headers: {
          'ETag': cached.etag,
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'X-Staywise-Cache': 'HIT_RAM'
        }
      });
    }

    // Unauthenticated requests receive clean empty dataset without burning DB queries
    if (!targetUserId) {
      const emptyData = {
        properties: [],
        tenants: [],
        invoices: [],
        ledger: [],
        depositDisputes: [],
        influencerOffers: [],
        tickets: [],
        pgBeds: [],
        pgRooms: [],
        pgMeals: [],
        foodMenuItems: [],
        commercialUnits: [],
        camExpenses: [],
        commercialVisitors: [],
        estateAssets: [],
        staff: [],
        electricityBills: [],
        subscription: null,
        leads: [],
        utilities: [],
        aiInsights: [],
        moveFlowChecklist: [],
        referrals: [],
        users: [],
        tenantConnectionRequests: [],
        rewardsAccount: null,
        rewardsLedger: [],
        rewardRules: [],
        merchantOffers: [],
        depositApplications: [],
        protectionContracts: [],
        conditionReports: [],
        protectionClaims: []
      };

      const etag = `W/"${crypto.createHash('md5').update(JSON.stringify(emptyData)).digest('hex').slice(0, 16)}"`;
      setBootstrapCache(cacheKey, emptyData, etag);

      if (clientEtag && clientEtag === etag) {
        return new NextResponse(null, {
          status: 304,
          headers: {
            'ETag': etag,
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'X-Staywise-Cache': 'REVALIDATED_304'
          }
        });
      }

      return NextResponse.json({
        success: true,
        authValid: false,
        code: 'SESSION_EXPIRED',
        data: emptyData
      }, {
        headers: {
          'ETag': etag,
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'X-Staywise-Cache': 'MISS_ANON'
        }
      });
    }

    const [
      allProperties,
      allTenants,
      allInvoices,
      allLedger,
      allDisputes,
      allInfluencerOffers,
      allTickets,
      allPgBeds,
      allPgRooms,
      allPgMeals,
      allFoodMenuItems,
      allCommercialUnits,
      allCamExpenses,
      allCommercialVisitors,
      allEstateAssets,
      allStaff,
      allBills,
      allSubscription,
      allLeads,
      allUtilities,
      allAiInsights,
      allMoveFlowChecklist,
      allReferrals,
      allUsers,
      allTenantConnections,
      allRewardRules,
      allMerchantOffers,
      allDepositApps,
      allProtectionContracts,
      allConditionReports,
      allProtectionClaims
    ] = await Promise.all([
      db.properties.findMany(),
      db.tenants.findMany(),
      db.invoices.findMany(),
      db.ledger.findMany(),
      db.disputes.findMany(),
      db.influencerOffers.findMany(),
      db.tickets.findMany(),
      db.pg.getBeds(),
      db.pg.getRooms(),
      db.pg.getMeals(),
      db.pg.getFoodMenuItems(),
      db.commercial.getUnits(),
      db.commercial.getExpenses(),
      db.commercial.getVisitors(),
      db.estate.getAssets(),
      db.estate.getStaff(),
      db.bills.findMany(),
      db.subscriptions.getForUser(targetUserId || undefined),
      db.leads.findMany(),
      db.utilities.findMany(),
      db.aiInsights.findMany(),
      db.moveFlow.findMany(),
      db.referrals.findMany(),
      db.users.findMany(),
      db.tenantConnections.findMany(),
      db.rewards.getRules(),
      db.rewards.getOffers(),
      db.depositProtect.getApplications(),
      db.depositProtect.getContracts(),
      db.depositProtect.getConditionReports(),
      db.depositProtect.getClaims()
    ]);

    const activeUserAccount = targetUserId 
      ? await db.rewards.getAccount(targetUserId)
      : null;

    const activeLedger = targetUserId 
      ? await db.rewards.getLedger(targetUserId)
      : [];

    let responseData: any;

    // For Super Admin: return platform-wide catalog. All other roles are strictly scoped by ID!
    if (isSuperAdmin) {
      responseData = {
        properties: allProperties,
        tenants: allTenants,
        invoices: allInvoices,
        ledger: allLedger,
        depositDisputes: allDisputes,
        influencerOffers: allInfluencerOffers,
        tickets: allTickets,
        pgBeds: allPgBeds,
        pgRooms: allPgRooms,
        pgMeals: allPgMeals,
        foodMenuItems: allFoodMenuItems,
        commercialUnits: allCommercialUnits,
        camExpenses: allCamExpenses,
        commercialVisitors: allCommercialVisitors,
        estateAssets: allEstateAssets,
        staff: allStaff,
        electricityBills: allBills,
        subscription: allSubscription,
        leads: allLeads,
        utilities: allUtilities,
        aiInsights: allAiInsights,
        moveFlowChecklist: allMoveFlowChecklist,
        referrals: allReferrals,
        users: allUsers.map(({ password, ...u }) => u),
        tenantConnectionRequests: allTenantConnections,
        rewardsAccount: activeUserAccount,
        rewardsLedger: activeLedger,
        rewardRules: allRewardRules,
        merchantOffers: allMerchantOffers,
        depositApplications: allDepositApps,
        protectionContracts: allProtectionContracts,
        conditionReports: allConditionReports,
        protectionClaims: allProtectionClaims
      };
    } else {

    // Approved connection emails & user IDs for this owner
    const ownerApprovedConnections = allTenantConnections
      .filter(r => (r.ownerId === targetUserId || (userEmail && r.ownerEmail?.toLowerCase() === userEmail.toLowerCase()) || (r.propertyId && allProperties.some(p => p.id === r.propertyId && p.ownerId === targetUserId))) && r.status === 'APPROVED');
    const approvedTenantEmails = ownerApprovedConnections
      .map(r => r.tenantEmail?.toLowerCase() || '')
      .filter(Boolean);
    const approvedTenantUserIds = ownerApprovedConnections
      .map(r => r.tenantUserId || '')
      .filter(Boolean);

    const ownTenants = (userRole === 'tenant')
      ? allTenants.filter(t => t.userId === targetUserId || (userEmail && t.email.toLowerCase() === userEmail.toLowerCase()))
      : [];

    const unitRoommates = (userRole === 'tenant' && ownTenants.length > 0)
      ? allTenants
          .filter(t =>
            t.status !== 'Moved Out' &&
            !ownTenants.some(ot => ot.id === t.id) &&
            ownTenants.some(ot => ot.propertyId === t.propertyId && String(ot.unitNumber).trim().toLowerCase() === String(t.unitNumber).trim().toLowerCase())
          )
          .map(({ aadhaarNumber, panNumber, ...safeRoommate }) => safeRoommate)
      : [];

    const ownerPropIdsEarly = allProperties.filter(p => p.ownerId === targetUserId).map(p => p.id);
    const ownerPropNamesEarly = allProperties.filter(p => p.ownerId === targetUserId).map(p => p.name.toLowerCase());
    const userTenants = (userRole === 'tenant')
      ? [...ownTenants, ...unitRoommates]
      : allTenants.filter(t => 
          ownerPropIdsEarly.includes(t.propertyId) || 
          (t.propertyName && ownerPropNamesEarly.includes(t.propertyName.toLowerCase())) ||
          (t.email && approvedTenantEmails.includes(t.email.toLowerCase())) ||
          (t.userId && approvedTenantUserIds.includes(t.userId))
        );
    const userTenantIds = (userRole === 'tenant' ? ownTenants : userTenants).map(t => t.id);

    // For Tenants: supply verified platform properties catalog so tenants can discover homes, select properties to connect, and apply for Zero-Deposit Protect
    // For Owners: supply only properties owned by this owner
    const isDemoOwner = targetUserId === 'user-owner-vikram' || userEmail?.toLowerCase() === 'owner@staywise.com';
    const userByIdMap = new Map(allUsers.map(u => [u.id, u]));
    const rawUserProperties = (userRole === 'tenant')
      ? allProperties.filter(p => p.verificationStatus === 'APPROVED' || p.status === 'ACTIVE')
      : allProperties.filter(p => p.ownerId === targetUserId || (isDemoOwner && p.ownerId === 'user-owner-vikram'));
    const userProperties = rawUserProperties.map(p => {
      const owner = p.ownerId ? userByIdMap.get(p.ownerId) : undefined;
      return owner ? { ...p, ownerEmail: owner.email, ownerName: owner.name } : p;
    });
    const userPropIds = (userRole === 'tenant')
      ? userTenants.map(t => t.propertyId).filter(Boolean)
      : userProperties.map(p => p.id);
    const userPropNames = (userRole === 'tenant')
      ? userTenants.map(t => t.propertyName?.toLowerCase()).filter(Boolean)
      : userProperties.map(p => p.name.toLowerCase());

    const userInvoices = (userRole === 'tenant')
      ? allInvoices.filter(i => userTenantIds.includes(i.tenantId) || (userEmail && i.tenantName?.toLowerCase().includes(userEmail.toLowerCase())))
      : allInvoices.filter(i => userPropIds.includes(i.propertyId) || userTenantIds.includes(i.tenantId));

    const userTickets = (userRole === 'tenant')
      ? allTickets.filter(t => userTenants.some(ut => ut.propertyId === t.propertyId && ut.unitNumber === t.unitNumber))
      : allTickets.filter(t => userPropIds.includes(t.propertyId));

    const userBills = (userRole === 'tenant')
      ? allBills.filter(b =>
          userTenants.some(ut =>
            (ut.propertyId === b.propertyId &&
              (ut.unitNumber || '').trim().toLowerCase() === (b.unitNumber || '').trim().toLowerCase()) ||
            (b.roommateGroupId && ut.roommateGroupId && b.roommateGroupId === ut.roommateGroupId) ||
            (b.tenantId && (b.tenantId === ut.id || b.tenantId === ut.userId)) ||
            (Array.isArray(b.sharedWithTenants) && (b.sharedWithTenants.includes(ut.id) || (ut.userId ? b.sharedWithTenants.includes(ut.userId) : false)))
          )
        )
      : allBills.filter(b => userPropIds.includes(b.propertyId));

    const userLedger = (userRole === 'tenant')
      ? allLedger.filter(l => 
          (targetUserId && l.referenceId.includes(targetUserId)) || 
          userTenantIds.some(tid => l.referenceId.includes(tid)) ||
          userTenants.some(ut => ut.name && l.description.toLowerCase().includes(ut.name.toLowerCase()))
        )
      : allLedger.filter(l => userPropIds.some(pid => l.referenceId.includes(pid)));

    const userEstateNames = userProperties.map(p => p.name);
    const userEstateAssets = allEstateAssets.filter(a => userEstateNames.includes(a.estateName));
    const userStaff = allStaff.filter(s => userEstateNames.includes(s.estateName));
    const userUtilities = allUtilities.filter(u => userEstateNames.includes(u.estateName));

    const userPgRooms = allPgRooms.filter(r => userPropIds.includes(r.propertyId));
    const userPgRoomIds = userPgRooms.map(r => r.id);
    const userPgBeds = allPgBeds.filter(b =>
      userPgRoomIds.includes(b.roomId) || (b.propertyId && userPropIds.includes(b.propertyId))
    );
    const userPropOwnerIds = Array.from(
      new Set(allProperties.filter(p => userPropIds.includes(p.id)).map(p => p.ownerId).filter(Boolean) as string[])
    );
    const userPgMeals = (userRole === 'tenant')
      ? allPgMeals.filter(m =>
          (m.propertyId && userPropIds.includes(m.propertyId)) ||
          (!m.propertyId && m.ownerId && userPropOwnerIds.includes(m.ownerId))
        )
      : allPgMeals.filter(m =>
          (m.ownerId && m.ownerId === targetUserId) ||
          (m.propertyId && userPropIds.includes(m.propertyId))
        );
    const userFoodMenuItems = (userRole === 'tenant')
      ? allFoodMenuItems.filter(m =>
          (m.propertyId && userPropIds.includes(m.propertyId)) ||
          (!m.propertyId && m.ownerId && userPropOwnerIds.includes(m.ownerId))
        )
      : allFoodMenuItems.filter(m =>
          (m.ownerId && m.ownerId === targetUserId) ||
          (m.propertyId && userPropIds.includes(m.propertyId))
        );

    const userCommercialUnits = allCommercialUnits.filter(u => userPropIds.includes(u.propertyId || ''));

    const userMoveFlowChecklist = userTenants.length > 0 ? allMoveFlowChecklist : [];
    const userDepositDisputes = allDisputes.filter(d => 
      userPropIds.includes(d.propertyId) || userTenants.some(t => t.name === d.tenantName)
    );

      responseData = {
        properties: userProperties,
        tenants: userTenants,
        invoices: userInvoices,
        ledger: userLedger,
        depositDisputes: userDepositDisputes,
        influencerOffers: (isSuperAdmin || userProperties.length > 0) ? allInfluencerOffers : [],
        tickets: userTickets,
        pgBeds: userPgBeds,
        pgRooms: userPgRooms,
        pgMeals: userPgMeals,
        foodMenuItems: userFoodMenuItems,
        commercialUnits: userCommercialUnits,
        camExpenses: isDemoOwner ? allCamExpenses : [],
        commercialVisitors: allCommercialVisitors.filter(v =>
          (v.ownerId && v.ownerId === targetUserId) ||
          (v.propertyId && userPropIds.includes(v.propertyId))
        ),
        estateAssets: userEstateAssets,
        staff: userStaff,
        electricityBills: userBills,
        subscription: allSubscription,
        leads: userProperties.length > 0 ? allLeads : [],
        utilities: userUtilities,
        aiInsights: userProperties.length > 0 ? allAiInsights : [],
        moveFlowChecklist: userMoveFlowChecklist,
        referrals: isDemoOwner
          ? allReferrals.filter(r => !r.referrerUserId || r.referrerUserId === targetUserId)
          : allReferrals.filter(r => r.referrerUserId === targetUserId),
        users: allUsers.map(({ password, ...u }) => u),
        tenantConnectionRequests: allTenantConnections.filter(r => 
          r.tenantUserId === targetUserId || 
          (userEmail && r.tenantEmail?.toLowerCase() === userEmail.toLowerCase()) ||
          (r.ownerId && r.ownerId === targetUserId) || 
          (userEmail && r.ownerEmail && r.ownerEmail.toLowerCase() === userEmail.toLowerCase()) || 
          (r.propertyId && userPropIds.includes(r.propertyId)) ||
          (r.propertyName && userPropNames.includes(r.propertyName.toLowerCase()))
        ),
        rewardsAccount: activeUserAccount,
        rewardsLedger: activeLedger,
        rewardRules: allRewardRules,
        merchantOffers: allMerchantOffers,
        depositApplications: (userRole === 'tenant')
          ? allDepositApps.filter(a => a.tenantId === targetUserId || userTenantIds.includes(a.tenantId) || (userEmail && a.tenantName?.toLowerCase().includes(userEmail.toLowerCase())))
          : allDepositApps.filter(a => a.ownerId === targetUserId || userPropIds.includes(a.propertyId)),
        protectionContracts: (userRole === 'tenant')
          ? allProtectionContracts.filter(c => c.tenantId === targetUserId || userTenantIds.includes(c.tenantId) || (userEmail && c.tenantName?.toLowerCase().includes(userEmail.toLowerCase())))
          : allProtectionContracts.filter(c => c.ownerId === targetUserId || userPropIds.includes(c.propertyId)),
        conditionReports: (userRole === 'tenant')
          ? allConditionReports.filter(cr => cr.tenantId === targetUserId || userTenantIds.includes(cr.tenantId) || (userEmail && cr.tenantName?.toLowerCase().includes(userEmail.toLowerCase())))
          : allConditionReports.filter(cr => userPropIds.includes(cr.propertyId)),
        protectionClaims: (userRole === 'tenant')
          ? allProtectionClaims.filter(cl => cl.tenantId === targetUserId || userTenantIds.includes(cl.tenantId) || (userEmail && cl.tenantName?.toLowerCase().includes(userEmail.toLowerCase())))
          : allProtectionClaims.filter(cl => cl.ownerId === targetUserId || userPropIds.includes(cl.propertyId))
      };
    }


    const etag = `W/"${crypto.createHash('md5').update(JSON.stringify(responseData)).digest('hex').slice(0, 16)}"`;
    setBootstrapCache(cacheKey, responseData, etag);

    if (clientEtag && clientEtag === etag) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          'ETag': etag,
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'X-Staywise-Cache': 'REVALIDATED_304'
        }
      });
    }

    return secureJsonResponse({
      success: true,
      authValid: true,
      data: responseData
    }, {
      headers: {
        'ETag': etag,
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        'X-Staywise-Cache': 'MISS_COMPUTED'
      }
    });

  } catch (error) {
    console.error('[API /api/bootstrap] Error loading database data:', error);
    return NextResponse.json(
      { success: false, error: 'Database read failure' },
      { status: 500 }
    );
  }
}
