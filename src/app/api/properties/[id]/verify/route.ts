import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../../lib/db';
import { requireRole } from '../../../../../lib/security/authorization';
import { invalidateBootstrapCache } from '../../../../../lib/cache/apiCache';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // 1. Authoritative Super Admin Role Check (P0.2)
    const { auth, errorResponse } = await requireRole(req, ['admin']);
    if (errorResponse) {
      return errorResponse;
    }

    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const status = body.status === 'REJECTED' ? 'REJECTED' : 'APPROVED';

    const existingProp = await db.properties.findById(id);
    if (!existingProp) {
      return NextResponse.json({ success: false, error: 'Property not found' }, { status: 404 });
    }

    // Enforce Owner eKYC before Admin can approve a property
    if (status === 'APPROVED' && existingProp.ownerId) {
      const ownerUser = await db.users.findById(existingProp.ownerId);
      if (ownerUser && !ownerUser.ekycVerified) {
        return NextResponse.json(
          {
            success: false,
            code: 'OWNER_KYC_REQUIRED',
            error: `Owner eKYC Required: ${ownerUser.name} must complete Aadhaar & PAN KYC before "${existingProp.name}" can be approved.`
          },
          { status: 403 }
        );
      }
    }

    const verifiedProperty = await db.properties.verify(id, status);
    if (!verifiedProperty) {
      return NextResponse.json({ success: false, error: 'Property not found' }, { status: 404 });
    }

    // Record statutory audit trail in double-entry ledger
    await db.ledger.create({
      description: `Chief Admin verified & approved legal compliance documents for: "${verifiedProperty.name}" [Status: ACTIVE]`,
      type: 'CREDIT',
      amount: 0,
      account: '9990-LEGAL-COMPLIANCE',
      entityType: 'SETTLEMENT',
      referenceId: verifiedProperty.id,
      settlementStatus: 'CLEARED'
    });

    invalidateBootstrapCache();

    return NextResponse.json({
      success: true,
      message: `Property successfully ${status.toLowerCase()}`,
      data: verifiedProperty
    });
  } catch (error) {
    console.error('[API /api/properties/[id]/verify] POST Error:', error);
    return NextResponse.json({ success: false, error: 'Failed to verify property' }, { status: 500 });
  }
}
