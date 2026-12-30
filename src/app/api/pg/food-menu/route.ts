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
        { success: false, error: 'UNAUTHORIZED: Sign in required to view food menu items.' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const propertyId = String(searchParams.get('propertyId') || '').trim();

    if (auth.user.role === 'admin' || auth.user.role === 'manager') {
      const data = await db.pg.getFoodMenuItems(propertyId ? { propertyId } : undefined);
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
          { success: false, error: 'FORBIDDEN: You can only view menu items for your assigned PG.' },
          { status: 403 }
        );
      }
      const targetPropIds = propertyId ? [propertyId] : myPropIds;
      const allProps = await db.properties.findMany();
      const propOwnerIds = Array.from(new Set(allProps.filter(p => targetPropIds.includes(p.id)).map(p => p.ownerId).filter(Boolean) as string[]));
      const allItems = await db.pg.getFoodMenuItems();
      const data = allItems.filter(m =>
        (m.propertyId && targetPropIds.includes(m.propertyId)) ||
        (!m.propertyId && m.ownerId && propOwnerIds.includes(m.ownerId))
      );
      return NextResponse.json({ success: true, data }, { headers: { 'Cache-Control': 'no-store' } });
    }

    // Owner: strictly scoped to own items and owned properties
    const ownerProps = await db.properties.findMany({ ownerId: auth.user.id });
    const ownerPropIds = ownerProps.map(p => p.id);
    if (propertyId && !ownerPropIds.includes(propertyId)) {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: You do not own this property.' },
        { status: 403 }
      );
    }

    const data = await db.pg.getFoodMenuItems(
      propertyId ? { propertyId } : { ownerId: auth.user.id, propertyIds: ownerPropIds }
    );
    return NextResponse.json({ success: true, data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[API GET /api/pg/food-menu] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to load food menu items.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Sign in required to add food menu items.' },
        { status: 401 }
      );
    }

    if (!['owner', 'manager', 'admin'].includes(auth.user.role)) {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: Only owners, managers, or admins can publish food menu items.' },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const name = String(body.name || '').trim();
    const category = String(body.category || 'Standard').trim();
    const mealType = String(body.mealType || 'Breakfast').trim() as typeof VALID_MEAL_TYPES[number];
    const dietaryTag = String(body.dietaryTag || body.dietaryType || 'Vegetarian').trim();
    const price = Number(body.price ?? body.costPerMeal ?? 0);
    const availableTimings = String(body.availableTimings || '').trim();
    const description = String(body.description || '').trim();
    const propertyId = String(body.propertyId || '').trim() || undefined;

    if (name.length < 2) {
      return NextResponse.json({ success: false, error: 'Dish name is required.' }, { status: 400 });
    }
    if (!VALID_MEAL_TYPES.includes(mealType)) {
      return NextResponse.json({ success: false, error: 'Invalid meal slot.' }, { status: 400 });
    }
    if (!Number.isFinite(price) || price < 0) {
      return NextResponse.json({ success: false, error: 'Price must be ₹0 or higher.' }, { status: 400 });
    }

    let resolvedOwnerId = auth.user.id;
    if (propertyId) {
      const prop = await db.properties.findById(propertyId);
      if (!prop) {
        return NextResponse.json({ success: false, error: 'Selected PG property not found.' }, { status: 404 });
      }
      if (auth.user.role === 'owner' && prop.ownerId !== auth.user.id) {
        return NextResponse.json(
          { success: false, error: 'FORBIDDEN: You can only add menu items to your own properties.' },
          { status: 403 }
        );
      }
      if (prop.ownerId) {
        resolvedOwnerId = prop.ownerId;
      }
    }

    const created = await db.pg.createFoodMenuItem({
      ownerId: resolvedOwnerId,
      propertyId,
      name,
      category,
      mealType,
      dietaryTag,
      price,
      availableTimings,
      description
    });

    invalidateBootstrapCache();

    return NextResponse.json({
      success: true,
      message: `${name} published to food menu.`,
      data: created
    }, { status: 201 });
  } catch (error) {
    console.error('[API POST /api/pg/food-menu] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to publish food menu item.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Sign in required to delete food menu items.' },
        { status: 401 }
      );
    }

    if (!['owner', 'manager', 'admin'].includes(auth.user.role)) {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: Only owners, managers, or admins can delete food menu items.' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const id = String(searchParams.get('id') || '').trim();
    if (!id) {
      return NextResponse.json({ success: false, error: 'Menu item id is required.' }, { status: 400 });
    }

    const existing = await db.pg.getFoodMenuItemById(id);
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Food menu item not found.' }, { status: 404 });
    }

    if (auth.user.role === 'owner' && existing.ownerId && existing.ownerId !== auth.user.id) {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: You can only delete your own food menu items.' },
        { status: 403 }
      );
    }

    const deleted = await db.pg.deleteFoodMenuItem(id);
    if (!deleted) {
      return NextResponse.json({ success: false, error: 'Food menu item not found.' }, { status: 404 });
    }

    invalidateBootstrapCache();
    return NextResponse.json({ success: true, message: 'Food menu item deleted from database.' });
  } catch (error) {
    console.error('[API DELETE /api/pg/food-menu] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to delete food menu item.' }, { status: 500 });
  }
}
