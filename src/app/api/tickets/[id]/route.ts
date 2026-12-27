import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { getAuthenticatedUser } from '../../../../lib/security/authorization';
import { invalidateBootstrapCache } from '../../../../lib/cache/apiCache';

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Sign in required to update maintenance requests.' },
        { status: 401 }
      );
    }

    if (!['owner', 'manager', 'admin'].includes(auth.user.role)) {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: Only property owners, managers, or admins can update maintenance status.' },
        { status: 403 }
      );
    }

    const { id } = await params;
    const allTickets = await db.tickets.findMany();
    const existing = allTickets.find(t => t.id === id);
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Ticket not found' }, { status: 404 });
    }

    if (auth.user.role === 'owner') {
      const ownerProps = await db.properties.findMany({ ownerId: auth.user.id });
      const ownsProp = ownerProps.some(
        p => p.id === existing.propertyId || (existing.propertyName && p.name.toLowerCase() === existing.propertyName.toLowerCase())
      );
      if (!ownsProp) {
        return NextResponse.json(
          { success: false, error: 'FORBIDDEN: You can only update tickets for your own properties.' },
          { status: 403 }
        );
      }
    }

    const rawUpdates = await req.json();
    const updates: Record<string, any> = {};
    if (rawUpdates.status !== undefined) updates.status = rawUpdates.status;
    if (rawUpdates.estimatedCost !== undefined) updates.estimatedCost = Math.max(0, Number(rawUpdates.estimatedCost) || 0);
    if (rawUpdates.actualCost !== undefined) updates.actualCost = Math.max(0, Number(rawUpdates.actualCost) || 0);
    if (rawUpdates.ownerApproved !== undefined) updates.ownerApproved = Boolean(rawUpdates.ownerApproved);
    if (rawUpdates.vendorName !== undefined) updates.vendorName = String(rawUpdates.vendorName);
    if (rawUpdates.scheduledDate !== undefined) updates.scheduledDate = String(rawUpdates.scheduledDate);
    if (rawUpdates.status === 'Completed' && !rawUpdates.completedAt) {
      updates.completedAt = new Date().toISOString();
    } else if (rawUpdates.completedAt !== undefined) {
      updates.completedAt = rawUpdates.completedAt;
    }

    const updated = await db.tickets.update(id, updates);
    if (!updated) {
      return NextResponse.json({ success: false, error: 'Ticket not found' }, { status: 404 });
    }

    // Notify tenant in chat when marked Completed or In Progress
    if (updates.status === 'Completed' || updates.status === 'In Progress') {
      try {
        const allTenants = await db.tenants.findMany();
        const prop = await db.properties.findById(existing.propertyId);
        const ownerId = prop?.ownerId || auth.user.id;
        const unitTenants = allTenants.filter(
          t =>
            t.status !== 'Moved Out' &&
            t.propertyId === existing.propertyId &&
            (t.unitNumber || '').trim().toLowerCase() === (existing.unitNumber || '').trim().toLowerCase()
        );
        const targetTenants = unitTenants.length > 0
          ? unitTenants
          : allTenants.filter(t => t.name && existing.tenantName && t.name.toLowerCase() === existing.tenantName.toLowerCase());
        for (const t of targetTenants) {
          const msgText = updates.status === 'Completed'
            ? `Maintenance request #${existing.ticketNumber} ("${existing.title}") has been marked COMPLETED.`
            : `Maintenance request #${existing.ticketNumber} ("${existing.title}") is now IN PROGRESS.`;
          // Deduplicate: skip inserting if the exact same status notification already exists for this ticket & tenant
          const priorMsgs = await db.chats.findByThread(ownerId, t.id);
          const alreadySent = priorMsgs.some(
            m => (m.message || '').trim() === msgText
          );
          if (alreadySent) continue;
          await db.chats.create({
            id: `chat-tkt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            ownerId,
            tenantId: t.id,
            propertyId: existing.propertyId,
            senderId: auth.user.id,
            senderRole: auth.user.role,
            senderName: auth.user.name || 'Property Owner',
            message: msgText,
            createdAt: new Date().toISOString()
          });
        }
      } catch (chatErr) {
        console.warn('[API /api/tickets/[id]] Chat notify skipped:', chatErr);
      }
    }

    invalidateBootstrapCache();
    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error('[API /api/tickets/[id]] PATCH Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to update ticket' }, { status: 500 });
  }
}
