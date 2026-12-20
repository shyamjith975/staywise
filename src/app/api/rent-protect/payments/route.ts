import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { getAuthenticatedUser } from '../../../../lib/security/authorization';
import { rentProtectRepo } from '../../../../lib/rent-protect/repository';
import { requestPartnerIssuance } from '../../../../lib/rent-protect/partnerAdapter';
import type { PartnerSimulationDirective } from '../../../../lib/rent-protect/partnerAdapter';
import { NotificationDispatcher } from '../../../../lib/notifications/notificationDispatcher';

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: 'UNAUTHORIZED: Authentication required.' }, { status: 401 });
    }

    const body = await req.json();
    const {
      action = 'PAY', // 'PAY' | 'RECONCILE' | 'REFUND'
      applicationId,
      quoteId,
      paymentId,
      amount,
      paymentMethod = 'UPI',
      transactionId,
      simulatePaymentStatus, // 'SUCCEEDED' | 'FAILED' | 'INTERRUPTED'
      simulation // Partner issuance directive
    } = body;

    const idempotencyKey = req.headers.get('idempotency-key') || body.idempotencyKey || undefined;

    // 1. Reconcile an interrupted transaction (RP-044)
    if (action === 'RECONCILE' && paymentId) {
      const payment = rentProtectRepo.getPaymentById(paymentId);
      if (!payment) {
        return NextResponse.json({ success: false, error: 'Payment not found.' }, { status: 404 });
      }
      if (auth.user.role !== 'admin' && payment.payerUserId !== auth.user.id) {
        return NextResponse.json({ success: false, error: 'FORBIDDEN: Access denied.' }, { status: 403 });
      }
      const nextStatus = body.gatewayConfirmed === false ? 'FAILED' : 'SUCCEEDED';
      const updated = rentProtectRepo.updatePayment(paymentId, {
        status: nextStatus,
        reconciliationStatus: nextStatus === 'SUCCEEDED' ? 'RECONCILED' : 'FAILED_RECONCILED'
      });
      return NextResponse.json({ success: true, data: { payment: updated } });
    }

    // 2. Authorized refund workflow (RP-048)
    if (action === 'REFUND' && paymentId) {
      const payment = rentProtectRepo.getPaymentById(paymentId);
      if (!payment) {
        return NextResponse.json({ success: false, error: 'Payment not found.' }, { status: 404 });
      }
      if (auth.user.role !== 'admin' && payment.payerUserId !== auth.user.id) {
        return NextResponse.json({ success: false, error: 'FORBIDDEN: Only authorized admin or payer may request refund.' }, { status: 403 });
      }
      const refundTxnId = `RFND-RP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const updated = rentProtectRepo.updatePayment(paymentId, {
        status: 'REFUNDED',
        reconciliationStatus: 'REFUND_RECONCILED',
        refundStatus: 'REFUNDED',
        refundTxnId
      });
      await db.ledger.create({
        description: `Rent Protect Guarantee Fee Refund: Payment #${paymentId} (${refundTxnId})`,
        type: 'DEBIT',
        amount: payment.paidAmount,
        account: '2060-GUARANTEE-FEE-REFUNDS',
        entityType: 'SETTLEMENT',
        referenceId: paymentId,
        settlementStatus: 'CLEARED'
      });
      rentProtectRepo.logAudit(auth.user.id, auth.user.role, 'GUARANTEE_PAYMENT_REFUNDED', 'PAYMENT', paymentId, { refundTxnId });
      return NextResponse.json({ success: true, data: { payment: updated } });
    }

    // 3. Payment execution (RP-040..RP-049)
    if (!applicationId || !quoteId) {
      return NextResponse.json({ success: false, error: 'applicationId and quoteId are required.' }, { status: 400 });
    }

    if (idempotencyKey) {
      const existingByIdem = rentProtectRepo.getPaymentByIdempotencyKey(`${applicationId}:${idempotencyKey}`);
      if (existingByIdem) {
        return NextResponse.json({ success: true, duplicate: true, data: { payment: existingByIdem } });
      }
    }
    if (transactionId) {
      const existingByTxn = rentProtectRepo.getPaymentByTxnId(transactionId);
      if (existingByTxn) {
        return NextResponse.json({ success: true, duplicate: true, data: { payment: existingByTxn } });
      }
    }

    const app = rentProtectRepo.getApplicationById(applicationId);
    if (!app) {
      return NextResponse.json({ success: false, error: 'Application not found.' }, { status: 404 });
    }
    if (auth.user.role !== 'admin' && app.ownerId !== auth.user.id && app.tenantId !== auth.user.id) {
      return NextResponse.json({ success: false, error: 'FORBIDDEN: Access denied.' }, { status: 403 });
    }
    if (app.status !== 'APPROVED') {
      return NextResponse.json(
        { success: false, error: `Application status is '${app.status}'. Only APPROVED applications can be paid.` },
        { status: 422 }
      );
    }
    if (app.approvalExpiresAt && app.approvalExpiresAt < new Date().toISOString()) {
      rentProtectRepo.updateApplication(app.id, { status: 'APPROVAL_EXPIRED' });
      return NextResponse.json(
        { success: false, code: 'APPROVAL_EXPIRED', error: 'Partner approval has expired; reassessment required.' },
        { status: 422 }
      );
    }

    const quote = rentProtectRepo.getQuoteById(quoteId);
    if (!quote || quote.applicationId !== applicationId) {
      return NextResponse.json({ success: false, error: 'Quote not found for this application.' }, { status: 404 });
    }

    // Quote expiry check (RP-041)
    if (quote.status === 'EXPIRED' || quote.expiresAt < new Date().toISOString()) {
      rentProtectRepo.markQuoteStatus(quote.id, 'EXPIRED');
      return NextResponse.json(
        { success: false, code: 'QUOTE_EXPIRED', error: 'Guarantee quote has expired and cannot be purchased.' },
        { status: 422 }
      );
    }

    // Prevent concurrent/dual-payer double charge (RP-049)
    const existingCharge = rentProtectRepo.findPaidOrPendingPaymentForApplication(applicationId);
    if (existingCharge) {
      return NextResponse.json(
        {
          success: false,
          code: 'DUPLICATE_CHARGE_PREVENTED',
          error: `A payment (${existingCharge.id}, status=${existingCharge.status}) already exists for this application.`,
          existingPaymentId: existingCharge.id
        },
        { status: 409 }
      );
    }

    // Server-authoritative quote amount check (RP-046, RP-103)
    const paidAmount = amount !== undefined ? Number(amount) : quote.feeAmount;
    const txnId = transactionId || `TXN-RP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    if (!Number.isFinite(paidAmount) || Math.abs(paidAmount - quote.feeAmount) > 0.01) {
      const flaggedPayment = rentProtectRepo.createPayment({
        applicationId,
        quoteId,
        payerUserId: auth.user.id,
        payerRole: auth.user.role,
        expectedAmount: quote.feeAmount,
        paidAmount: Number.isFinite(paidAmount) ? paidAmount : 0,
        paymentMethod,
        transactionId: txnId,
        idempotencyKey: idempotencyKey ? `${applicationId}:${idempotencyKey}` : undefined,
        status: 'FLAGGED',
        reconciliationStatus: 'AMOUNT_MISMATCH',
        flaggedReason: `Received ₹${paidAmount} against authoritative quote ₹${quote.feeAmount}.`
      });
      return NextResponse.json(
        {
          success: false,
          code: 'PAYMENT_AMOUNT_MISMATCH',
          flagged: true,
          error: `Transaction flagged: paid ₹${paidAmount} does not match authoritative quote ₹${quote.feeAmount}.`,
          data: { payment: flaggedPayment }
        },
        { status: 422 }
      );
    }

    if (simulatePaymentStatus === 'FAILED') {
      const failedPay = rentProtectRepo.createPayment({
        applicationId,
        quoteId,
        payerUserId: auth.user.id,
        payerRole: auth.user.role,
        expectedAmount: quote.feeAmount,
        paidAmount,
        paymentMethod,
        transactionId: txnId,
        status: 'FAILED',
        reconciliationStatus: 'UNPAID'
      });
      return NextResponse.json(
        { success: false, code: 'PAYMENT_FAILED', error: 'Guarantee fee payment failed; application remains unpaid.', data: { payment: failedPay } },
        { status: 402 }
      );
    }

    if (simulatePaymentStatus === 'INTERRUPTED') {
      const pendingPay = rentProtectRepo.createPayment({
        applicationId,
        quoteId,
        payerUserId: auth.user.id,
        payerRole: auth.user.role,
        expectedAmount: quote.feeAmount,
        paidAmount,
        paymentMethod,
        transactionId: txnId,
        status: 'PROCESSING',
        reconciliationStatus: 'PENDING_RECONCILIATION'
      });
      return NextResponse.json(
        {
          success: false,
          code: 'PAYMENT_INTERRUPTED',
          message: 'Payment interrupted; awaiting gateway reconciliation.',
          data: { payment: pendingPay }
        },
        { status: 202 }
      );
    }

    // Record successful payment
    const payment = rentProtectRepo.createPayment({
      applicationId,
      quoteId,
      payerUserId: auth.user.id,
      payerRole: auth.user.role,
      expectedAmount: quote.feeAmount,
      paidAmount,
      paymentMethod,
      transactionId: txnId,
      idempotencyKey: idempotencyKey ? `${applicationId}:${idempotencyKey}` : undefined,
      status: 'SUCCEEDED',
      reconciliationStatus: 'PAID_PENDING_ISSUANCE'
    });

    await db.ledger.create({
      description: `Rent Protect Fee Paid: App #${applicationId} Txn #${txnId}`,
      type: 'CREDIT',
      amount: paidAmount,
      account: '1030-RENT-PROTECT-PARTNER-ESCROW',
      entityType: 'SETTLEMENT',
      referenceId: payment.id,
      settlementStatus: 'CLEARED'
    });

    // Trigger Partner Guarantee Issuance
    const issuance = await requestPartnerIssuance({
      applicationId,
      guaranteeId: `rp-pending-${app.id}`,
      simulation: simulation as PartnerSimulationDirective | undefined
    });

    if (!issuance.ok) {
      // Payment succeeded, but partner issuance/document failed (RP-047, RP-054, RP-055)
      const isDocIssue = issuance.status === 'PENDING_ISSUANCE' || issuance.status === 'INVALID_DOCUMENT';
      const createdPending = rentProtectRepo.createGuaranteeAndDocument({
        applicationId,
        guaranteeNumber: issuance.guaranteeNumber || `SW-RP-PEND-${Date.now().toString(36).toUpperCase()}`,
        ownerId: app.ownerId,
        tenantId: app.tenantId,
        propertyId: app.propertyId,
        unitNumber: app.unitNumber,
        monthlyRent: app.monthlyRent,
        coverageLimit: quote.coverageLimit,
        coverMonths: quote.coverMonths,
        partnerProvider: app.partnerProvider,
        partnerRef: issuance.partnerRef,
        startDate: app.leaseStart,
        expiryDate: app.leaseEnd,
        status: issuance.status
      });

      const refundTxnId = `RFND-AUTO-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const reconciledPay = rentProtectRepo.updatePayment(payment.id, {
        reconciliationStatus: 'ISSUANCE_FAILED_REFUND_TRIGGERED',
        refundStatus: simulation === 'ISSUANCE_FAIL' ? 'REFUNDED' : 'PENDING_HOLD',
        refundTxnId: simulation === 'ISSUANCE_FAIL' ? refundTxnId : undefined,
        flaggedReason: issuance.error
      });

      if (simulation === 'ISSUANCE_FAIL') {
        await db.ledger.create({
          description: `Auto-Refund for Failed Partner Issuance: Payment #${payment.id} (${refundTxnId})`,
          type: 'DEBIT',
          amount: paidAmount,
          account: '2060-GUARANTEE-FEE-REFUNDS',
          entityType: 'SETTLEMENT',
          referenceId: payment.id,
          settlementStatus: 'CLEARED'
        });
      }

      return NextResponse.json(
        {
          success: false,
          code: isDocIssue ? issuance.status : 'ISSUANCE_FAILED',
          error: issuance.error,
          reconciliationTriggered: true,
          data: {
            payment: reconciledPay,
            guarantee: createdPending.guarantee
          }
        },
        { status: 502 }
      );
    }

    // Issuance succeeded! Create guarantee + verified document atomically & consume quote
    const issued = rentProtectRepo.createGuaranteeAndDocument({
      applicationId,
      guaranteeNumber: issuance.guaranteeNumber!,
      ownerId: app.ownerId,
      tenantId: app.tenantId,
      propertyId: app.propertyId,
      unitNumber: app.unitNumber,
      monthlyRent: app.monthlyRent,
      coverageLimit: quote.coverageLimit,
      coverMonths: quote.coverMonths,
      partnerProvider: app.partnerProvider,
      partnerRef: issuance.partnerRef,
      startDate: app.leaseStart,
      expiryDate: app.leaseEnd,
      status: 'ACTIVE',
      document: issuance.document ? { ...issuance.document, verifiedByPartner: true } : undefined
    });

    rentProtectRepo.markQuoteStatus(quote.id, 'CONSUMED');
    rentProtectRepo.updateApplication(app.id, { status: 'ISSUED' });
    const finalizedPay = rentProtectRepo.updatePayment(payment.id, {
      reconciliationStatus: 'RECONCILED_ISSUED'
    });

    // Payment success notification (RP-085)
    NotificationDispatcher.getInstance().enqueue({
      recipientId: auth.user.id,
      recipientName: auth.user.name,
      recipientEmail: auth.user.email,
      title: 'Rent Protect Payment Receipt & Guarantee Issued',
      body: `Paid ₹${paidAmount}. Guarantee #${issued.guarantee.guaranteeNumber} is now ACTIVE.`,
      priority: 'IMPORTANT',
      category: 'PAYMENT_RECEIPT',
      idempotencyKey: `rp_pay_receipt:${payment.id}`
    });

    rentProtectRepo.logAudit(auth.user.id, auth.user.role, 'GUARANTEE_ISSUED', 'GUARANTEE', issued.guarantee.id, {
      guaranteeNumber: issued.guarantee.guaranteeNumber,
      paymentId: payment.id
    });

    return NextResponse.json({
      success: true,
      data: {
        payment: finalizedPay,
        guarantee: issued.guarantee,
        documentId: issued.documentId
      }
    });
  } catch (err: any) {
    console.error('[API /api/rent-protect/payments POST] Error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
