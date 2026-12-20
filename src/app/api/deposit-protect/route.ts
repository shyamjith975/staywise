import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../lib/db';
import { getAuthenticatedUser } from '../../../lib/security/authorization';

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Authentication is required.' },
        { status: 401 }
      );
    }

    const reqTenantId = req.nextUrl.searchParams.get('tenantId') || undefined;
    const reqOwnerId = req.nextUrl.searchParams.get('ownerId') || undefined;

    let filter: { tenantId?: string; ownerId?: string } = {};
    if (auth.user.role === 'tenant') {
      if (reqTenantId && reqTenantId !== auth.user.id) {
        return NextResponse.json(
          { success: false, error: 'FORBIDDEN: Cannot access another tenant applications or contracts.', code: 'CROSS_TENANT_ACCESS_DENIED' },
          { status: 403 }
        );
      }
      filter = { tenantId: auth.user.id };
    } else if (auth.user.role === 'owner') {
      if (reqOwnerId && reqOwnerId !== auth.user.id) {
        return NextResponse.json(
          { success: false, error: 'FORBIDDEN: Cannot access another owner portfolio protection records.', code: 'CROSS_TENANT_ACCESS_DENIED' },
          { status: 403 }
        );
      }
      filter = { ownerId: auth.user.id };
    } else if (auth.user.role === 'admin') {
      filter = { tenantId: reqTenantId, ownerId: reqOwnerId };
    } else {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: Insufficient permissions.' }, { status: 403 });
    }

    const applications = await db.depositProtect.getApplications(filter);
    const contracts = await db.depositProtect.getContracts(filter);

    return NextResponse.json({
      success: true,
      disabled: true,
      data: {
        applications,
        contracts
      }
    });
  } catch (err: any) {
    console.error('[API /api/deposit-protect GET] Error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await getAuthenticatedUser(req);
  if (!auth) {
    return NextResponse.json(
      { success: false, error: 'UNAUTHORIZED: Authentication is required.' },
      { status: 401 }
    );
  }

  return NextResponse.json(
    {
      success: false,
      code: 'ZERO_DEPOSIT_DISABLED',
      error: 'Zero-Deposit scheme is disabled and not currently offered.'
    },
    { status: 410 }
  );
}
