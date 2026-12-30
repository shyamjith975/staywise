import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../../lib/db';
import { rentProtectRepo } from '../../../../../lib/rent-protect/repository';
import { getPartnerEnvironmentConfig, verifyPartnerWebhookSignature } from '../../../../../lib/rent-protect/partnerAdapter';
import { NotificationDispatcher } from '../../../../../lib/notifications/notificationDispatcher';

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const sig = req.headers.get('x-partner-signature') || req.headers.get('x-webhook-signature');

    if (!verifyPartnerWebhookSignature(rawBody, sig)) {
      return NextResponse.json(
        { success: false, code: 'WEBHOOK_SIGNATURE_INVALID', error: 'Invalid or missing partner webhook signature.' },
        { status: 401 }
      );
    }

    const payload = JSON.parse(rawBody);
    const { eventId, eventType, data } = payload;

    if (!eventId || !eventType || !data) {
      return NextResponse.json({ success: false, error: 'Missing eventId, eventType, or data.' }, { status: 400 });
    }

    // Persistent replay / duplicate webhook guard (RP-045, RP-089, RP-105)
    if (rentProtectRepo.hasWebhookEvent(eventId)) {
      return NextResponse.json({
        success: true,
        duplicate: true,
        message: `Webhook event '${eventId}' already processed (idempotent duplicate).`
      });
    }

    const payloadHash = crypto.createHash('sha256').update(rawBody).digest('hex');
    const cfg = getPartnerEnvironmentConfig();
    const dispatcher = NotificationDispatcher.getInstance();

    if (eventType === 'claim.approved' && data.claimId) {
      const claim = rentProtectRepo.getClaimById(data.claimId);
      if (!claim) return NextResponse.json({ success: false, error: 'Claim not found.' }, { status: 404 });
      const approved = Math.min(Number(data.approvedAmount ?? claim.eligibleAmount), claim.eligibleAmount);
      const updated = rentProtectRepo.updateClaim(claim.id, {
        status: 'APPROVED',
        approvedAmount: approved,
        rejectedAmount: Math.max(0, claim.claimedAmount - approved),
        partnerRef: data.partnerRef
      });
      dispatcher.enqueue({
        recipientId: claim.ownerId,
        recipientName: 'Property Owner',
        title: 'Claim Approved by Guarantee Partner',
        body: `Claim ${claim.id} approved for ₹${approved.toLocaleString('en-IN')}.`,
        priority: 'IMPORTANT',
        category: 'LEGAL_NOTICE',
        idempotencyKey: `rp_wh:${eventId}`
      });
      rentProtectRepo.recordWebhookEvent(eventId, cfg.partnerName, eventType, payloadHash);
      return NextResponse.json({ success: true, data: updated });
    }

    if (eventType === 'claim.partially_approved' && data.claimId) {
      const claim = rentProtectRepo.getClaimById(data.claimId);
      if (!claim) return NextResponse.json({ success: false, error: 'Claim not found.' }, { status: 404 });
      const approved = Math.min(Number(data.approvedAmount || 0), claim.eligibleAmount);
      const rejected = Math.max(0, claim.claimedAmount - approved);
      const updated = rentProtectRepo.updateClaim(claim.id, {
        status: 'PARTIALLY_APPROVED',
        approvedAmount: approved,
        rejectedAmount: rejected,
        rejectionReason: data.rejectionReason || 'Partial deduction applied per policy terms.',
        partnerRef: data.partnerRef
      });
      dispatcher.enqueue({
        recipientId: claim.ownerId,
        recipientName: 'Property Owner',
        title: 'Claim Partially Approved',
        body: `Claim ${claim.id}: ₹${approved} approved, ₹${rejected} rejected.`,
        priority: 'IMPORTANT',
        category: 'LEGAL_NOTICE',
        idempotencyKey: `rp_wh:${eventId}`
      });
      rentProtectRepo.recordWebhookEvent(eventId, cfg.partnerName, eventType, payloadHash);
      return NextResponse.json({ success: true, data: updated });
    }

    if (eventType === 'claim.rejected' && data.claimId) {
      const claim = rentProtectRepo.getClaimById(data.claimId);
      if (!claim) return NextResponse.json({ success: false, error: 'Claim not found.' }, { status: 404 });
      const updated = rentProtectRepo.updateClaim(claim.id, {
        status: 'REJECTED',
        approvedAmount: 0,
        rejectedAmount: claim.claimedAmount,
        rejectionReason: data.rejectionReason || 'Rejected by partner underwriter.',
        partnerRef: data.partnerRef
      });
      dispatcher.enqueue({
        recipientId: claim.ownerId,
        recipientName: 'Property Owner',
        title: 'Claim Rejected by Guarantee Partner',
        body: `Claim ${claim.id} rejected: ${updated?.rejectionReason}`,
        priority: 'IMPORTANT',
        category: 'LEGAL_NOTICE',
        idempotencyKey: `rp_wh:${eventId}`
      });
      rentProtectRepo.recordWebhookEvent(eventId, cfg.partnerName, eventType, payloadHash);
      return NextResponse.json({ success: true, data: updated });
    }

    if (eventType === 'claim.docs_required' && data.claimId) {
      const claim = rentProtectRepo.getClaimById(data.claimId);
      if (!claim) return NextResponse.json({ success: false, error: 'Claim not found.' }, { status: 404 });
      const updated = rentProtectRepo.updateClaim(claim.id, {
        status: 'ADDITIONAL_DOCS_REQUIRED',
        additionalDocsRequested: Array.isArray(data.docs) ? data.docs : ['SIGNED_EVICTION_NOTICE', 'BANK_STATEMENT']
      });
      dispatcher.enqueue({
        recipientId: claim.ownerId,
        recipientName: 'Property Owner',
        title: 'Additional Documents Requested for Claim',
        body: `Guarantee partner requested additional documents for Claim ${claim.id}.`,
        priority: 'IMPORTANT',
        category: 'LEGAL_NOTICE',
        idempotencyKey: `rp_wh:${eventId}`
      });
      rentProtectRepo.recordWebhookEvent(eventId, cfg.partnerName, eventType, payloadHash);
      return NextResponse.json({ success: true, data: updated });
    }

    if (eventType === 'claim.settled' && data.claimId) {
      const claim = rentProtectRepo.getClaimById(data.claimId);
      if (!claim) return NextResponse.json({ success: false, error: 'Claim not found.' }, { status: 404 });
      const settlementAmount = Math.min(Number(data.settlementAmount ?? claim.approvedAmount ?? claim.eligibleAmount), claim.eligibleAmount);
      const settlementTxnId = data.settlementTxnId || `PARTNER-SETTLE-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const settlementDate = new Date().toISOString();

      const updated = db.withTransaction(() => {
        const res = rentProtectRepo.updateClaim(claim.id, {
          status: 'SETTLED',
          approvedAmount: settlementAmount,
          settlementAmount,
          settlementTxnId,
          settlementDate
        });
        rentProtectRepo.recordWebhookEvent(eventId, cfg.partnerName, eventType, payloadHash);
        return res;
      });

      await db.ledger.create({
        description: `Partner Claim Settlement Reconciled: Claim #${claim.id} (${settlementTxnId})`,
        type: 'CREDIT',
        amount: settlementAmount,
        account: '2050-UNDERWRITER-CLAIM-SETTLEMENT',
        entityType: 'SETTLEMENT',
        referenceId: claim.id,
        settlementStatus: 'CLEARED'
      });

      dispatcher.enqueue({
        recipientId: claim.ownerId,
        recipientName: 'Property Owner',
        title: 'Rent Protect Claim Settled',
        body: `Partner settled ₹${settlementAmount.toLocaleString('en-IN')} for Claim ${claim.id} (${settlementTxnId}).`,
        priority: 'IMPORTANT',
        category: 'PAYMENT_RECEIPT',
        idempotencyKey: `rp_wh:${eventId}`
      });

      return NextResponse.json({ success: true, data: updated });
    }

    rentProtectRepo.recordWebhookEvent(eventId, cfg.partnerName, eventType, payloadHash);
    return NextResponse.json({ success: true, acknowledged: true, eventType });
  } catch (err: any) {
    console.error('[API /api/rent-protect/webhooks/partner] Error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
