import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../lib/db';
import { getAuthenticatedUser } from '../../../lib/security/authorization';

async function resolveAndAuthorizeThread(req: NextRequest, ownerIdInput: string, tenantIdInput: string) {
  const auth = await getAuthenticatedUser(req);
  if (!auth) {
    return {
      errorResponse: NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Sign in required to access chats.' },
        { status: 401 }
      )
    };
  }

  const ownerId = ownerIdInput.trim();
  const tenantId = tenantIdInput.trim();
  if (!ownerId || !tenantId) {
    return {
      errorResponse: NextResponse.json(
        { success: false, error: 'Both ownerId and tenantId are required to cross-check chat access.' },
        { status: 400 }
      )
    };
  }

  const [allTenants, allConnections] = await Promise.all([
    db.tenants.findMany(),
    db.tenantConnections.findMany()
  ]);

  // Match tenant record by tenant.id or tenant.userId
  const tenant = allTenants.find(t => t.id === tenantId || t.userId === tenantId) || null;
  const canonicalTenantId = tenant?.id || tenantId;

  // Include active co-tenants / roommates in the same unit (or explicitly linked via coTenantId)
  const normUnit = (tenant?.unitNumber || '').trim().toLowerCase();
  const unitCoTenants = tenant
    ? allTenants.filter(t => {
        if (t.id === tenant.id) return true;
        const explicitlyLinked =
          (tenant.coTenantId && t.id === tenant.coTenantId) ||
          (t.coTenantId && t.coTenantId === tenant.id);
        if (tenant.status === 'Moved Out') {
          return Boolean(explicitlyLinked);
        }
        if (t.status === 'Moved Out') return false;
        const sameUnit =
          Boolean(tenant.propertyId) &&
          t.propertyId === tenant.propertyId &&
          Boolean(normUnit) &&
          (t.unitNumber || '').trim().toLowerCase() === normUnit;
        return sameUnit || Boolean(explicitlyLinked);
      })
    : [];

  const threadTenantIds = Array.from(
    new Set([
      canonicalTenantId,
      ...unitCoTenants.map(t => t.id),
      ...unitCoTenants.map(t => t.userId).filter((id): id is string => Boolean(id))
    ])
  );

  const prop = tenant?.propertyId ? await db.properties.findById(tenant.propertyId) : null;
  const matchedConn = allConnections.find(
    r =>
      r.status !== 'REJECTED' &&
      ((r.tenantUserId && (r.tenantUserId === tenantId || r.tenantUserId === tenant?.userId)) ||
        (tenant?.email && r.tenantEmail?.toLowerCase() === tenant.email.toLowerCase())) &&
      (r.ownerId === ownerId || (prop && r.propertyId === prop.id))
  );

  // Verify the ownerId and tenantId are genuinely linked
  const tenantLinkedToOwner =
    Boolean(prop && prop.ownerId === ownerId) ||
    Boolean(matchedConn && (matchedConn.ownerId === ownerId || prop?.ownerId === ownerId));

  if (!tenantLinkedToOwner) {
    return {
      errorResponse: NextResponse.json(
        {
          success: false,
          code: 'OWNER_TENANT_MISMATCH',
          error: 'FORBIDDEN: Owner ID and Tenant ID do not match an authorized tenancy relationship.'
        },
        { status: 403 }
      )
    };
  }

  const role = auth.user.role;
  if (role === 'owner' || role === 'estate_manager') {
    if (auth.user.id !== ownerId) {
      return {
        errorResponse: NextResponse.json(
          { success: false, error: 'FORBIDDEN: You can only view or send chats for your own owner ID.' },
          { status: 403 }
        )
      };
    }
  } else if (role === 'tenant') {
    const isCallerTenant =
      unitCoTenants.some(
        t =>
          t.userId === auth.user.id ||
          (t.email && t.email.toLowerCase() === auth.user.email.toLowerCase())
      ) ||
      (matchedConn &&
        (matchedConn.tenantUserId === auth.user.id ||
          matchedConn.tenantEmail?.toLowerCase() === auth.user.email.toLowerCase()));
    if (!isCallerTenant) {
      return {
        errorResponse: NextResponse.json(
          { success: false, error: 'FORBIDDEN: You can only access chats for your own tenant ID.' },
          { status: 403 }
        )
      };
    }
  } else if (role !== 'admin') {
    return {
      errorResponse: NextResponse.json(
        { success: false, error: 'FORBIDDEN: Unsupported role for tenant-owner chat.' },
        { status: 403 }
      )
    };
  }

  return {
    auth,
    ownerId,
    tenantId: canonicalTenantId,
    threadTenantIds,
    propertyId: prop?.id || matchedConn?.propertyId,
    tenantName: tenant?.name || matchedConn?.tenantName || 'Tenant',
    propertyName: prop?.name || tenant?.propertyName || matchedConn?.propertyName || 'Property',
    unitNumber: tenant?.unitNumber || matchedConn?.unitNumber || ''
  };
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const ownerId = searchParams.get('ownerId') || '';
    const tenantId = searchParams.get('tenantId') || '';
    const limit = Math.min(200, Math.max(1, parseInt(searchParams.get('limit') || '100', 10)));

    const resolved = await resolveAndAuthorizeThread(req, ownerId, tenantId);
    if (resolved.errorResponse) return resolved.errorResponse;

    const messages = await db.chats.findByThreadIds(
      resolved.ownerId!,
      resolved.threadTenantIds!,
      limit
    );

    return NextResponse.json(
      {
        success: true,
        ownerId: resolved.ownerId,
        tenantId: resolved.tenantId,
        propertyId: resolved.propertyId,
        tenantName: resolved.tenantName,
        propertyName: resolved.propertyName,
        unitNumber: resolved.unitNumber,
        count: messages.length,
        data: messages
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('[API /api/chats] GET Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to load chat history' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const ownerId = String(body.ownerId || '');
    const tenantId = String(body.tenantId || '');
    const rawMessage = String(body.message || '').trim();

    if (!rawMessage) {
      return NextResponse.json(
        { success: false, error: 'Message cannot be empty.' },
        { status: 400 }
      );
    }
    if (rawMessage.length > 2000) {
      return NextResponse.json(
        { success: false, error: 'Message exceeds maximum length of 2000 characters.' },
        { status: 400 }
      );
    }

    const resolved = await resolveAndAuthorizeThread(req, ownerId, tenantId);
    if (resolved.errorResponse) return resolved.errorResponse;

    const created = await db.chats.create({
      id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      ownerId: resolved.ownerId!,
      tenantId: resolved.tenantId!,
      propertyId: resolved.propertyId,
      senderId: resolved.auth!.user.id,
      senderRole: resolved.auth!.user.role,
      senderName: resolved.auth!.user.name || (resolved.auth!.user.role === 'owner' ? 'Owner' : 'Tenant'),
      message: rawMessage,
      attachmentName: body.attachmentName ? String(body.attachmentName).slice(0, 120) : undefined,
      createdAt: new Date().toISOString()
    });

    return NextResponse.json({ success: true, data: created }, { status: 201 });
  } catch (error) {
    console.error('[API /api/chats] POST Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to send chat message' }, { status: 500 });
  }
}
