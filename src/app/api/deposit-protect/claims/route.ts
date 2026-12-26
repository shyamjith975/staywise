import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { getAuthenticatedUser } from '../../../../lib/security/authorization';
import { generateClaimId, generateTransactionId } from '../../../../lib/utils/uniqueId';
import { ProtectionClaim } from '../../../../types';
import { NotificationDispatcher } from '../../../../lib/notifications/notificationDispatcher';

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Authentication is required.' },
        { status: 401 }
      );
    }

    const reqOwnerId = req.nextUrl.searchParams.get('ownerId') || undefined;
    const reqTenantId = req.nextUrl.searchParams.get('tenantId') || undefined;

    let filter: { ownerId?: string; tenantId?: string } = {};
    if (auth.user.role === 'owner') {
      if (reqOwnerId && reqOwnerId !== auth.user.id) {
        return NextResponse.json(
          { success: false, error: 'FORBIDDEN: Cannot access claims belonging to another owner.', code: 'CROSS_TENANT_ACCESS_DENIED' },
          { status: 403 }
        );
      }
      filter = { ownerId: auth.user.id };
    } else if (auth.user.role === 'tenant') {
      if (reqTenantId && reqTenantId !== auth.user.id) {
        return NextResponse.json(
          { success: false, error: 'FORBIDDEN: Cannot access claims belonging to another tenant.', code: 'CROSS_TENANT_ACCESS_DENIED' },
          { status: 403 }
        );
      }
      filter = { tenantId: auth.user.id };
    } else if (auth.user.role === 'admin') {
      filter = { ownerId: reqOwnerId, tenantId: reqTenantId };
    } else {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: Insufficient permissions.' }, { status: 403 });
    }

    const claims = await db.depositProtect.getClaims(filter);
    return NextResponse.json({ success: true, data: claims });
  } catch (err: any) {
    console.error('[API /api/deposit-protect/claims GET] Error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json(
        { success: false, error: 'UNAUTHORIZED: Authentication is required.' },
        { status: 401 }
      );
    }

    const body = await req.json();

    const {
      action, // 'FILE_CLAIM' | 'DISPUTE_CLAIM' | 'SETTLE_CLAIM' | 'REJECT_CLAIM'
      claimId,
      contractId,
      policyNumber,
      propertyId,
      propertyName,
      unitNumber,
      ownerId,
      ownerName,
      tenantId,
      tenantName,
      claimType,
      claimedAmount,
      description,
      evidenceUrls,
      disputeReason,
      approvedAmount,
      rejectionReason
    } = body;

    // 1. Handling Dispute of an existing claim (Tenant or Admin)
    if (action === 'DISPUTE_CLAIM' && claimId) {
      const claims = await db.depositProtect.getClaims();
      const targetClaim = claims.find(c => c.id === claimId);
      if (!targetClaim) {
        return NextResponse.json({ success: false, error: 'Claim not found.' }, { status: 404 });
      }
      if (auth.user.role !== 'admin' && targetClaim.tenantId !== auth.user.id) {
        return NextResponse.json({ success: false, error: 'FORBIDDEN: Only the associated tenant may dispute this claim.' }, { status: 403 });
      }
      const updated = await db.depositProtect.updateClaimStatus(claimId, 'DISPUTED', {
        disputeReason: disputeReason || 'Tenant disputed the deductions and requested inspection audit review.'
      });
      return NextResponse.json({
        success: updated,
        message: 'Claim disputed. Sent to Staywise Arbitration & Review Desk.'
      });
    }

    // 2. Handling Settlement of an existing claim (Admin / Partner Adjudication ONLY, never self-settled by owner)
    if (action === 'SETTLE_CLAIM' && claimId) {
      if (auth.user.role !== 'admin') {
        return NextResponse.json(
          { success: false, error: 'FORBIDDEN: Only authorized underwriter/platform settlement workflows can settle claims.', code: 'SETTLEMENT_FORBIDDEN' },
          { status: 403 }
        );
      }

      const claims = await db.depositProtect.getClaims();
      const targetClaim = claims.find(c => c.id === claimId);
      if (!targetClaim) {
        return NextResponse.json({ success: false, error: 'Claim not found.' }, { status: 404 });
      }

      const contracts = await db.depositProtect.getContracts();
      const contract = contracts.find(c => c.id === targetClaim.contractId);
      const maxCap = contract ? contract.coverageLimit : targetClaim.claimedAmount;
      const requestedApprove = Number(approvedAmount ?? targetClaim.claimedAmount ?? 0);
      if (requestedApprove <= 0 || requestedApprove > maxCap) {
        return NextResponse.json(
          { success: false, error: `Approved settlement amount ₹${requestedApprove} exceeds policy coverage limit ₹${maxCap}.` },
          { status: 422 }
        );
      }

      const txnId = generateTransactionId('UPI_SETTLE');
      const now = new Date().toISOString();
      const updated = await db.depositProtect.updateClaimStatus(claimId, 'SETTLED', {
        approvedAmount: requestedApprove,
        settlementDate: now,
        settlementTxnId: txnId
      });

      await db.ledger.create({
        description: `Underwriter Claim Settlement: Claim #${claimId} (${targetClaim.policyNumber}) Txn #${txnId}`,
        type: 'CREDIT',
        amount: requestedApprove,
        account: '2050-UNDERWRITER-CLAIM-SETTLEMENT',
        entityType: 'SETTLEMENT',
        referenceId: claimId,
        settlementStatus: 'CLEARED'
      });

      NotificationDispatcher.getInstance().enqueue({
        recipientId: targetClaim.ownerId,
        recipientName: targetClaim.ownerName,
        title: 'Claim Settled',
        body: `Claim #${claimId} settled for ₹${requestedApprove.toLocaleString('en-IN')}.`,
        priority: 'IMPORTANT',
        category: 'PAYMENT_RECEIPT',
        idempotencyKey: `claim_settled:${claimId}`
      });

      return NextResponse.json({
        success: updated,
        message: 'Claim approved and settled via institutional underwriter payout!',
        settlementTxnId: txnId,
        approvedAmount: requestedApprove
      });
    }

    // 2b. Handling Rejection of an existing claim (RP-078)
    if (action === 'REJECT_CLAIM' && claimId) {
      if (auth.user.role !== 'admin') {
        return NextResponse.json({ success: false, error: 'FORBIDDEN: Insufficient permissions.' }, { status: 403 });
      }
      const updated = await db.depositProtect.updateClaimStatus(claimId, 'REJECTED', {
        approvedAmount: 0,
        disputeReason: rejectionReason || 'Claim rejected by underwriter review.'
      });
      return NextResponse.json({ success: updated, message: 'Claim rejected.', status: 'REJECTED' });
    }

    // 3. Filing a new protection claim
    if (!contractId || !claimedAmount || !claimType) {
      return NextResponse.json({ success: false, error: 'contractId, claimType, and claimedAmount are required.' }, { status: 400 });
    }

    const amt = Number(claimedAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      return NextResponse.json({ success: false, error: 'claimedAmount must be a positive number.' }, { status: 400 });
    }

    // Evidence validation (RP-070)
    if (!Array.isArray(evidenceUrls) || evidenceUrls.length === 0) {
      return NextResponse.json(
        { success: false, error: 'EVIDENCE_REQUIRED: At least one supporting document or photo URL is required to file a claim.', code: 'EVIDENCE_REQUIRED' },
        { status: 400 }
      );
    }

    // Lookup contract and verify ownership + status + expiry + coverage limit
    const allContracts = await db.depositProtect.getContracts();
    const contract = allContracts.find(c => c.id === contractId);
    if (!contract) {
      return NextResponse.json({ success: false, error: 'Protection contract not found.' }, { status: 404 });
    }

    if (auth.user.role !== 'admin' && contract.ownerId !== auth.user.id) {
      return NextResponse.json(
        { success: false, error: 'FORBIDDEN: You cannot file claims on another owner contract.', code: 'CROSS_TENANT_ACCESS_DENIED' },
        { status: 403 }
      );
    }

    const todayStr = new Date().toISOString().split('T')[0];
    if (contract.status === 'EXPIRED' || contract.status === 'CANCELLED' || contract.endDate < todayStr) {
      return NextResponse.json(
        { success: false, error: 'CONTRACT_EXPIRED: Cannot file a claim against an expired or cancelled guarantee.', code: 'CONTRACT_EXPIRED' },
        { status: 422 }
      );
    }

    if (amt > contract.coverageLimit) {
      const excessAmount = amt - contract.coverageLimit;
      return NextResponse.json(
        {
          success: false,
          error: `COVERAGE_LIMIT_EXCEEDED: Claimed amount ₹${amt.toLocaleString('en-IN')} exceeds policy limit ₹${contract.coverageLimit.toLocaleString('en-IN')} by ₹${excessAmount.toLocaleString('en-IN')}.`,
          code: 'COVERAGE_LIMIT_EXCEEDED',
          coverageLimit: contract.coverageLimit,
          excessAmount
        },
        { status: 422 }
      );
    }

    // Duplicate claim guard (RP-075)
    const existingClaims = await db.depositProtect.getClaims({ ownerId: contract.ownerId });
    const openDup = existingClaims.find(
      c => c.contractId === contractId && c.claimType === claimType && !['SETTLED', 'REJECTED'].includes(c.status)
    );
    if (openDup) {
      return NextResponse.json(
        { success: false, error: `DUPLICATE_CLAIM: An active claim (${openDup.id}) of type ${claimType} is already open on this contract.`, code: 'DUPLICATE_CLAIM' },
        { status: 409 }
      );
    }

    const newClaimId = generateClaimId();
    const now = new Date().toISOString();

    const newClaim: ProtectionClaim = {
      id: newClaimId,
      contractId,
      policyNumber: policyNumber || contract.policyNumber,
      propertyId: propertyId || contract.propertyId,
      propertyName: propertyName || contract.propertyName,
      unitNumber: unitNumber || contract.unitNumber,
      ownerId: ownerId || contract.ownerId,
      ownerName: ownerName || contract.ownerName,
      tenantId: tenantId || contract.tenantId,
      tenantName: tenantName || contract.tenantName,
      claimType: claimType || 'TENANT_DAMAGE',
      claimedAmount: amt,
      approvedAmount: Math.min(amt, contract.coverageLimit),
      deductible: 0,
      description: description || 'Damage claim filed with contractor quotation and photos.',
      evidenceUrls,
      status: 'UNDER_REVIEW',
      createdAt: now
    };

    const saved = await db.depositProtect.createClaim(newClaim);

    NotificationDispatcher.getInstance().enqueue({
      recipientId: contract.tenantId,
      recipientName: contract.tenantName,
      title: 'Protection Claim Filed',
      body: `Claim #${newClaimId} for ₹${amt.toLocaleString('en-IN')} is under review.`,
      priority: 'IMPORTANT',
      category: 'LEGAL_NOTICE',
      idempotencyKey: `claim_filed:${newClaimId}`
    });

    return NextResponse.json({
      success: true,
      message: 'Protection claim filed successfully! Transmitted to Underwriter Risk Desk for review.',
      data: saved
    });
  } catch (err: any) {
    console.error('[API /api/deposit-protect/claims POST] Error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
