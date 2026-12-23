import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../lib/db';
import { getAuthenticatedUser } from '../../../lib/security/authorization';
import { invalidateBootstrapCache } from '../../../lib/cache/apiCache';

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Sign in required to view expenses.' },
        { status: 401 }
      );
    }

    if (auth.user.role === 'tenant') {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: Tenants cannot access owner/manager operating expenses.' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const propertyId = String(searchParams.get('propertyId') || '').trim();

    if (auth.user.role === 'admin' || auth.user.role === 'manager') {
      const data = await db.expenses.findMany(propertyId ? { propertyId } : undefined);
      return NextResponse.json({ success: true, data }, { headers: { 'Cache-Control': 'no-store' } });
    }

    // Owner: strictly scoped to properties owned by this user
    const ownerProps = await db.properties.findMany({ ownerId: auth.user.id });
    const ownerPropIds = ownerProps.map(p => p.id);
    if (propertyId) {
      if (!ownerPropIds.includes(propertyId)) {
        return NextResponse.json(
          { success: false, error: 'FORBIDDEN: You do not own this property.' },
          { status: 403 }
        );
      }
      const data = await db.expenses.findMany({ propertyId });
      return NextResponse.json({ success: true, data }, { headers: { 'Cache-Control': 'no-store' } });
    }

    const data = await db.expenses.findMany({ propertyIds: ownerPropIds });
    return NextResponse.json({ success: true, data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[API GET /api/expenses] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to load expenses.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Sign in required to add expenses.' },
        { status: 401 }
      );
    }

    if (!['owner', 'manager', 'admin'].includes(auth.user.role)) {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: Only owners, managers, or admins can record property expenses.' },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const propertyId = String(body.propertyId || '').trim();
    const title = String(body.title || '').trim();
    const category = String(body.category || 'Owner Maintenance').trim();
    const amount = Number(body.amount);
    const expenseDate = String(body.expenseDate || new Date().toISOString().split('T')[0]).trim();
    const unitOrRoom = String(body.unitOrRoom || '').trim();
    const vendorName = String(body.vendorName || '').trim();
    const paymentMethod = String(body.paymentMethod || 'UPI').trim();
    const paidBy = String(
      body.paidBy || (auth.user.role === 'manager' ? 'Manager' : auth.user.role === 'admin' ? 'Admin' : 'Owner')
    ).trim();
    const notes = String(body.notes || '').trim();

    if (!propertyId) {
      return NextResponse.json({ success: false, error: 'Please select a property / building.' }, { status: 400 });
    }
    if (title.length < 2) {
      return NextResponse.json({ success: false, error: 'Expense title / description is required.' }, { status: 400 });
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ success: false, error: 'Amount must be greater than ₹0.' }, { status: 400 });
    }

    const prop = await db.properties.findById(propertyId);
    if (!prop) {
      return NextResponse.json({ success: false, error: 'Selected property not found.' }, { status: 404 });
    }

    if (auth.user.role === 'owner' && prop.ownerId !== auth.user.id) {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: You can only add expenses for your own properties.' },
        { status: 403 }
      );
    }

    const created = await db.expenses.create({
      ownerId: prop.ownerId || auth.user.id,
      propertyId: prop.id,
      propertyName: prop.name,
      unitOrRoom,
      category,
      title,
      vendorName,
      amount,
      expenseDate,
      paymentMethod,
      paidBy,
      notes,
      addedById: auth.user.id,
      addedByName: auth.user.name,
      addedByRole: auth.user.role
    });

    invalidateBootstrapCache();

    return NextResponse.json({
      success: true,
      message: `Expense of ₹${amount.toLocaleString('en-IN')} saved for ${prop.name}${unitOrRoom ? ` (${unitOrRoom})` : ''}.`,
      data: created
    }, { status: 201 });
  } catch (error) {
    console.error('[API POST /api/expenses] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to save expense.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Sign in required to delete expenses.' },
        { status: 401 }
      );
    }

    if (!['owner', 'manager', 'admin'].includes(auth.user.role)) {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: Unauthorized to delete property expenses.' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const id = String(searchParams.get('id') || '').trim();
    if (!id) {
      return NextResponse.json({ success: false, error: 'Expense id is required.' }, { status: 400 });
    }

    const existing = await db.expenses.findById(id);
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Expense record not found.' }, { status: 404 });
    }

    if (auth.user.role === 'owner' && existing.ownerId && existing.ownerId !== auth.user.id) {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: You can only delete expenses for your own properties.' },
        { status: 403 }
      );
    }

    const deleted = await db.expenses.delete(id);
    if (!deleted) {
      return NextResponse.json({ success: false, error: 'Expense not found.' }, { status: 404 });
    }

    invalidateBootstrapCache();
    return NextResponse.json({ success: true, message: 'Expense deleted from database.' });
  } catch (error) {
    console.error('[API DELETE /api/expenses] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to delete expense.' }, { status: 500 });
  }
}
