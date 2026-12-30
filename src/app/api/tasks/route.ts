import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../lib/db';
import { getAuthenticatedUser } from '../../../lib/security/authorization';

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Sign in required.' }, { status: 401 });
    }
    if (auth.user.role === 'tenant') {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: Tenants cannot access operational tasks.' }, { status: 403 });
    }

    if (auth.user.role === 'admin') {
      const data = await db.tasks.findMany();
      return NextResponse.json({ success: true, data }, { headers: { 'Cache-Control': 'no-store' } });
    }

    if (auth.user.role === 'manager') {
      // Find any owner who invited this manager email
      const allInvites = await db.delegates.findMany();
      const myInvites = allInvites.filter(
        d => d.email.toLowerCase() === auth.user.email.toLowerCase() && d.status !== 'Revoked'
      );
      const ownerIds = new Set(myInvites.map(i => i.ownerId));
      const all = await db.tasks.findMany();
      const data = all.filter(
        t =>
          (t.assignedToEmail && t.assignedToEmail.toLowerCase() === auth.user.email.toLowerCase()) ||
          ownerIds.has(t.ownerId)
      );
      return NextResponse.json({ success: true, data }, { headers: { 'Cache-Control': 'no-store' } });
    }

    const data = await db.tasks.findMany({ ownerId: auth.user.id });
    return NextResponse.json({ success: true, data }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[API GET /api/tasks] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to load operational tasks.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Sign in required.' }, { status: 401 });
    }
    if (!['owner', 'admin'].includes(auth.user.role)) {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: Only owners or admins can assign tasks.' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const title = String(body.title || '').trim();
    if (title.length < 2) {
      return NextResponse.json({ success: false, error: 'Task title is required.' }, { status: 400 });
    }

    const propertyId = body.propertyId ? String(body.propertyId).trim() : undefined;
    let propertyName = body.propertyName ? String(body.propertyName).trim() : undefined;
    if (propertyId) {
      const prop = await db.properties.findById(propertyId);
      if (prop) propertyName = prop.name;
    }

    const created = await db.tasks.create({
      ownerId: auth.user.id,
      propertyId,
      propertyName,
      title,
      notes: body.notes ? String(body.notes).trim() : undefined,
      assignedToName: body.assignedToName ? String(body.assignedToName).trim() : undefined,
      assignedToEmail: body.assignedToEmail ? String(body.assignedToEmail).trim().toLowerCase() : undefined,
      dueDate: body.dueDate ? String(body.dueDate).trim() : undefined,
      priority: body.priority ? String(body.priority).trim() : 'Medium'
    });

    return NextResponse.json({ success: true, message: 'Operational task saved.', data: created }, { status: 201 });
  } catch (error) {
    console.error('[API POST /api/tasks] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to create task.' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Sign in required.' }, { status: 401 });
    }
    if (!['owner', 'manager', 'admin'].includes(auth.user.role)) {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: Unauthorized to update tasks.' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const id = String(body.id || '').trim();
    if (!id) {
      return NextResponse.json({ success: false, error: 'Task id is required.' }, { status: 400 });
    }

    const existing = await db.tasks.findById(id);
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Task not found.' }, { status: 404 });
    }
    if (auth.user.role === 'owner' && existing.ownerId !== auth.user.id) {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: You do not own this task.' }, { status: 403 });
    }

    const status = body.status ? String(body.status).trim() : existing.status;
    const updated = await db.tasks.update(id, {
      status,
      proofNote: body.proofNote !== undefined ? String(body.proofNote).trim() : undefined,
      proofFileName: body.proofFileName !== undefined ? String(body.proofFileName).trim() : undefined,
      proofFileData: body.proofFileData !== undefined ? String(body.proofFileData) : undefined,
      completedByName: status === 'Completed' ? (auth.user.name || auth.user.email) : undefined
    });

    return NextResponse.json({
      success: true,
      message: status === 'Completed' ? 'Task marked Completed.' : `Task updated to ${status}.`,
      data: updated
    });
  } catch (error) {
    console.error('[API PATCH /api/tasks] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to update task.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Sign in required.' }, { status: 401 });
    }
    if (!['owner', 'admin'].includes(auth.user.role)) {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: Only owners or admins can delete tasks.' }, { status: 403 });
    }
    const { searchParams } = new URL(req.url);
    const id = String(searchParams.get('id') || '').trim();
    if (!id) return NextResponse.json({ success: false, error: 'Task id is required.' }, { status: 400 });
    const existing = await db.tasks.findById(id);
    if (!existing) return NextResponse.json({ success: false, error: 'Task not found.' }, { status: 404 });
    if (auth.user.role === 'owner' && existing.ownerId !== auth.user.id) {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: Unauthorized.' }, { status: 403 });
    }
    await db.tasks.delete(id);
    return NextResponse.json({ success: true, message: 'Task deleted.' });
  } catch (error) {
    console.error('[API DELETE /api/tasks] Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to delete task.' }, { status: 500 });
  }
}
