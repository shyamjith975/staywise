import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { getAuthenticatedUser, enforceTenantIsolation } from '../../../../lib/security/authorization';
import { invalidateBootstrapCache } from '../../../../lib/cache/apiCache';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const property = await db.properties.findById(id);
    if (!property) {
      return NextResponse.json({ success: false, error: 'Property not found' }, { status: 404 });
    }

    // Multi-tenant isolation check: if caller is authenticated as an owner, ensure they own it (P0.3)
    const auth = await getAuthenticatedUser(req);
    if (auth && auth.user.role === 'owner') {
      const isolation = enforceTenantIsolation(auth, property.ownerId, 'Property');
      if (!isolation.allowed) {
        return isolation.errorResponse!;
      }
    }

    return NextResponse.json({ success: true, data: property });
  } catch (error) {
    console.error('[API /api/properties/[id]] GET Error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const existing = await db.properties.findById(id);
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Property not found' }, { status: 404 });
    }

    // Multi-tenant isolation check: require valid owner/admin session
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        {
          success: false,
          code: 'SESSION_EXPIRED',
          error: 'UNAUTHORIZED: Your session expired or was revoked. Please sign in again as the property owner.'
        },
        { status: 401 }
      );
    }
    const isolation = enforceTenantIsolation(auth, existing.ownerId, 'Property');
    if (!isolation.allowed) {
      return isolation.errorResponse!;
    }

    const body = await req.json();
    if (body.name !== undefined) {
      const cleanName = String(body.name).trim();
      if (cleanName.length < 3) {
        return NextResponse.json(
          { success: false, error: 'Property name is required (min 3 characters).' },
          { status: 400 }
        );
      }
      const ownerProps = await db.properties.findMany({ ownerId: existing.ownerId });
      const dupProp = ownerProps.find(
        p => p.id !== id && (p.name || '').trim().toLowerCase() === cleanName.toLowerCase()
      );
      if (dupProp) {
        return NextResponse.json(
          {
            success: false,
            code: 'DUPLICATE_PROPERTY_NAME',
            error: `Another property named "${cleanName}" already exists in your portfolio.`
          },
          { status: 409 }
        );
      }
    }

    const updated = await db.properties.update(id, body);
    if (!updated) {
      return NextResponse.json({ success: false, error: 'Property not found' }, { status: 404 });
    }

    invalidateBootstrapCache();

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error('[API /api/properties/[id]] PUT Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to update property' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const existing = await db.properties.findById(id);
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Property not found' }, { status: 404 });
    }

    // Multi-tenant isolation check: require valid owner/admin session
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        {
          success: false,
          code: 'SESSION_EXPIRED',
          error: 'UNAUTHORIZED: Your session expired or was revoked. Please sign in again as the property owner.'
        },
        { status: 401 }
      );
    }
    const isolation = enforceTenantIsolation(auth, existing.ownerId, 'Property');
    if (!isolation.allowed) {
      return isolation.errorResponse!;
    }

    const deleted = await db.properties.delete(id);
    if (!deleted) {
      return NextResponse.json({ success: false, error: 'Property not found' }, { status: 404 });
    }

    invalidateBootstrapCache();

    return NextResponse.json({ success: true, message: 'Property deleted successfully' });
  } catch (error) {
    console.error('[API /api/properties/[id]] DELETE Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to delete property' }, { status: 500 });
  }
}
