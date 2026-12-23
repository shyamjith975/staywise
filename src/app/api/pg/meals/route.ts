import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { getAuthenticatedUser } from '../../../../lib/security/authorization';
import { invalidateBootstrapCache } from '../../../../lib/cache/apiCache';

const VALID_MEAL_TYPES = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'] as const;

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Sign in required to view PG meal plans.' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const propertyId = String(searchParams.get('propertyId') || '').trim();

    if (auth.user.role === 'admin' || auth.user.role === 'manager') {
      const data = await db.pg.getMeals(propertyId ? { propertyId } : undefined);
      return NextResponse.json({ success: true, data }, { headers: { 'Cache-Control': 'no-store' } });
    }

    if (auth.user.role === 'tenant') {
      const allTenants = await db.tenants.findMany();
      const myTenancies = allTenants.filter(
        t => t.userId === auth.user.id || (auth.user.email && t.email.toLowerCase() === auth.user.email.toLowerCase())
      );
      const myPropIds = Array.from(new Set(myTenancies.map(t => t.propertyId).filter(Boolean)));
      if (myPropIds.length === 0) {
        return NextResponse.json({ success: true, data: [] }, { headers: { 'Cache-Control': 'no-store' } });
      }
      if (propertyId && !myPropIds.includes(propertyId)) {
        return NextResponse.json(
          { success: false, error: 'FORBIDDEN: You can only view meal plans for your assigned PG.' },
          { status: 403 }
        );
      }
      const targetPropIds = propertyId ? [propertyId] : myPropIds;
      const allProps = await db.properties.findMany();
      const propOwnerIds = Array.from(new Set(allProps.filter(p => targetPropIds.includes(p.id)).map(p => p.ownerId).filter(Boolean) as string[]));
      const allMeals = await db.pg.getMeals();
      const data = allMeals.filter(m =>
        (m.propertyId && targetPropIds.includes(m.propertyId)) ||
        (!m.propertyId && m.ownerId && propOwnerIds.includes(m.ownerId))
      );
      return NextResponse.json({ success: true, data }, { headers: { 'Cache-Control': 'no-store' } });
    }

    // Owner: strictly scoped to own meals and owned properties
    const ownerProps = await db.properties.findMany({ ownerId: auth.user.id });
    const ownerPropIds = ownerProps.map(p => p.id);
    if (propertyId && !ownerPropIds.includes(propertyId)) {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: You do not own this property.' },
        { status: 403 }
      );
    }

    const data = await db.pg.getMeals(
      propertyId ? { propertyId } : { ownerId: auth.user.id, propertyIds: ownerPropIds }
    );
    return NextResponse.json({ success: true, data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[API GET /api/pg/meals] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to load PG meal plans.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Sign in required to add meal plans.' },
        { status: 401 }
      );
    }

    if (!['owner', 'manager', 'admin'].includes(auth.user.role)) {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: Only owners, managers, or admins can manage meal plans.' },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const mealType = String(body.mealType || 'Breakfast').trim() as typeof VALID_MEAL_TYPES[number];
    const menu = String(body.menu || '').trim();
    const vendor = String(body.vendor || '').trim();
    const costPerMeal = Number(body.costPerMeal);
    const optedInCount = Number(body.optedInCount ?? 0);
    const date = String(body.date || new Date().toISOString().split('T')[0]).trim();
    const propertyId = String(body.propertyId || '').trim() || undefined;

    if (!VALID_MEAL_TYPES.includes(mealType)) {
      return NextResponse.json({ success: false, error: 'Invalid meal type.' }, { status: 400 });
    }
    if (menu.length < 2) {
      return NextResponse.json({ success: false, error: 'Menu description is required.' }, { status: 400 });
    }
    if (!vendor) {
      return NextResponse.json({ success: false, error: 'Kitchen / catering vendor name is required.' }, { status: 400 });
    }
    if (!Number.isFinite(costPerMeal) || costPerMeal <= 0) {
      return NextResponse.json({ success: false, error: 'Cost per plate must be greater than ₹0.' }, { status: 400 });
    }
    if (!Number.isFinite(optedInCount) || optedInCount < 0) {
      return NextResponse.json({ success: false, error: 'Opted-in count cannot be negative.' }, { status: 400 });
    }

    let resolvedOwnerId = auth.user.id;
    if (propertyId) {
      const prop = await db.properties.findById(propertyId);
      if (!prop) {
        return NextResponse.json({ success: false, error: 'Selected PG property not found.' }, { status: 404 });
      }
      if (auth.user.role === 'owner' && prop.ownerId !== auth.user.id) {
        return NextResponse.json(
          { success: false, error: 'FORBIDDEN: You can only add meal plans to your own properties.' },
          { status: 403 }
        );
      }
      if (prop.ownerId) {
        resolvedOwnerId = prop.ownerId;
      }
    }

    const created = await db.pg.createMeal({
      ownerId: resolvedOwnerId,
      propertyId,
      date,
      mealType,
      menu,
      vendor,
      costPerMeal,
      optedInCount: Math.floor(optedInCount)
    });

    invalidateBootstrapCache();

    return NextResponse.json({
      success: true,
      message: `${mealType} meal plan saved to database.`,
      data: created
    }, { status: 201 });
  } catch (error) {
    console.error('[API POST /api/pg/meals] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to save meal plan.' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Sign in required to update meal plans.' },
        { status: 401 }
      );
    }

    if (!['owner', 'manager', 'admin'].includes(auth.user.role)) {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: Only owners, managers, or admins can update meal plans.' },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const id = String(body.id || '').trim();
    if (!id) {
      return NextResponse.json({ success: false, error: 'Meal plan id is required.' }, { status: 400 });
    }

    const existing = await db.pg.getMealById(id);
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Meal plan not found.' }, { status: 404 });
    }

    if (auth.user.role === 'owner' && existing.ownerId && existing.ownerId !== auth.user.id) {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: You can only update your own meal plans.' },
        { status: 403 }
      );
    }

    const updates: Record<string, any> = {};
    if (body.mealType !== undefined) {
      const mt = String(body.mealType).trim();
      if (!VALID_MEAL_TYPES.includes(mt as any)) {
        return NextResponse.json({ success: false, error: 'Invalid meal type.' }, { status: 400 });
      }
      updates.mealType = mt;
    }
    if (body.menu !== undefined) {
      const menu = String(body.menu).trim();
      if (menu.length < 2) {
        return NextResponse.json({ success: false, error: 'Menu description is required.' }, { status: 400 });
      }
      updates.menu = menu;
    }
    if (body.vendor !== undefined) {
      const vendor = String(body.vendor).trim();
      if (!vendor) {
        return NextResponse.json({ success: false, error: 'Vendor name is required.' }, { status: 400 });
      }
      updates.vendor = vendor;
    }
    if (body.costPerMeal !== undefined) {
      const cost = Number(body.costPerMeal);
      if (!Number.isFinite(cost) || cost <= 0) {
        return NextResponse.json({ success: false, error: 'Cost per plate must be greater than ₹0.' }, { status: 400 });
      }
      updates.costPerMeal = cost;
    }
    if (body.optedInCount !== undefined) {
      const count = Number(body.optedInCount);
      if (!Number.isFinite(count) || count < 0) {
        return NextResponse.json({ success: false, error: 'Opted-in count cannot be negative.' }, { status: 400 });
      }
      updates.optedInCount = Math.floor(count);
    }
    if (body.date !== undefined) updates.date = String(body.date).trim();
    if (body.propertyId !== undefined) {
      const propId = String(body.propertyId || '').trim() || undefined;
      if (propId) {
        const prop = await db.properties.findById(propId);
        if (!prop) {
          return NextResponse.json({ success: false, error: 'Selected PG property not found.' }, { status: 404 });
        }
        if (auth.user.role === 'owner' && prop.ownerId !== auth.user.id) {
          return NextResponse.json({ success: false, error: 'FORBIDDEN: You do not own this property.' }, { status: 403 });
        }
      }
      updates.propertyId = propId;
    }

    const updated = await db.pg.updateMeal(id, updates);
    invalidateBootstrapCache();

    return NextResponse.json({
      success: true,
      message: 'Meal plan updated in database.',
      data: updated
    });
  } catch (error) {
    console.error('[API PATCH /api/pg/meals] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to update meal plan.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Sign in required to delete meal plans.' },
        { status: 401 }
      );
    }

    if (!['owner', 'manager', 'admin'].includes(auth.user.role)) {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: Only owners, managers, or admins can delete meal plans.' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const id = String(searchParams.get('id') || '').trim();
    if (!id) {
      return NextResponse.json({ success: false, error: 'Meal plan id is required.' }, { status: 400 });
    }

    const existing = await db.pg.getMealById(id);
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Meal plan not found.' }, { status: 404 });
    }

    if (auth.user.role === 'owner' && existing.ownerId && existing.ownerId !== auth.user.id) {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: You can only delete your own meal plans.' },
        { status: 403 }
      );
    }

    const deleted = await db.pg.deleteMeal(id);
    if (!deleted) {
      return NextResponse.json({ success: false, error: 'Meal plan not found.' }, { status: 404 });
    }

    invalidateBootstrapCache();
    return NextResponse.json({ success: true, message: 'Meal plan deleted from database.' });
  } catch (error) {
    console.error('[API DELETE /api/pg/meals] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to delete meal plan.' }, { status: 500 });
  }
}
