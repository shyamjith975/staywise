import crypto from 'crypto';
import { db } from '../db';

function genId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
}

export interface RentProtectInvitation {
  id: string;
  token: string;
  ownerId: string;
  propertyId: string;
  unitNumber: string;
  tenantName: string;
  tenantEmail: string;
  tenantPhone?: string;
  monthlyRent: number;
  securityDeposit: number;
  leaseDurationMonths: number;
  status: 'PENDING' | 'ACCEPTED' | 'EXPIRED';
  acceptedByUserId?: string;
  createdAt: string;
  acceptedAt?: string;
}

export interface RentProtectApplication {
  id: string;
  ownerId: string;
  tenantId: string;
  propertyId: string;
  propertyType: string;
  unitNumber: string;
  monthlyRent: number;
  securityDeposit: number;
  leaseStart: string;
  leaseEnd: string;
  leaseDurationMonths: number;
  proposedGuaranteeMonths: number;
  maxCoverAmount: number;
  consentGiven: boolean;
  kycVerified: boolean;
  partnerProvider: string;
  partnerEnvironment: string;
  partnerRef?: string;
  partnerDecision?: string;
  partnerDecisionLocked: boolean;
  approvalExpiresAt?: string;
  additionalDocsRequested?: string[];
  rejectionReason?: string;
  status: string;
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

function mapApp(r: any): RentProtectApplication {
  let docs: string[] | undefined = undefined;
  if (r.additional_docs_requested) {
    try { docs = JSON.parse(r.additional_docs_requested); } catch {}
  }
  return {
    id: r.id,
    ownerId: r.owner_id,
    tenantId: r.tenant_id,
    propertyId: r.property_id,
    propertyType: r.property_type,
    unitNumber: r.unit_number,
    monthlyRent: Number(r.monthly_rent),
    securityDeposit: Number(r.security_deposit || 0),
    leaseStart: r.lease_start,
    leaseEnd: r.lease_end,
    leaseDurationMonths: Number(r.lease_duration_months || 12),
    proposedGuaranteeMonths: Number(r.proposed_guarantee_months || 3),
    maxCoverAmount: Number(r.max_cover_amount),
    consentGiven: Boolean(r.consent_given),
    kycVerified: Boolean(r.kyc_verified),
    partnerProvider: r.partner_provider,
    partnerEnvironment: r.partner_environment,
    partnerRef: r.partner_ref || undefined,
    partnerDecision: r.partner_decision || undefined,
    partnerDecisionLocked: Boolean(r.partner_decision_locked),
    approvalExpiresAt: r.approval_expires_at || undefined,
    additionalDocsRequested: docs,
    rejectionReason: r.rejection_reason || undefined,
    status: r.status,
    idempotencyKey: r.idempotency_key || undefined,
    createdAt: r.created_at,
    updatedAt: r.updated_at
  };
}

export const rentProtectRepo = {
  // Audit Logger
  logAudit(actorId: string, actorRole: string, action: string, entityType: string, entityId: string, details: Record<string, any> = {}) {
    const sqlite = db.getSqlite();
    const id = genId('rpaud');
    const now = new Date().toISOString();
    sqlite.prepare(`
      INSERT INTO rent_protect_audit_logs (id, actor_id, actor_role, action, entity_type, entity_id, details_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, actorId, actorRole, action, entityType, entityId, JSON.stringify(details), now);
    return id;
  },

  listAuditLogs(limit = 100) {
    const sqlite = db.getSqlite();
    return sqlite.prepare('SELECT * FROM rent_protect_audit_logs ORDER BY created_at DESC LIMIT ?').all(limit);
  },

  // Invitations
  createInvitation(input: Omit<RentProtectInvitation, 'id' | 'token' | 'status' | 'createdAt'>): RentProtectInvitation {
    const sqlite = db.getSqlite();
    const id = genId('rpinv');
    const token = `rp_inv_${crypto.randomBytes(8).toString('hex')}`;
    const now = new Date().toISOString();
    sqlite.prepare(`
      INSERT INTO rent_protect_invitations (
        id, token, owner_id, property_id, unit_number, tenant_name, tenant_email,
        tenant_phone, monthly_rent, security_deposit, lease_duration_months, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)
    `).run(
      id, token, input.ownerId, input.propertyId, input.unitNumber, input.tenantName,
      input.tenantEmail.toLowerCase().trim(), input.tenantPhone || null,
      input.monthlyRent, input.securityDeposit, input.leaseDurationMonths, now
    );
    db.syncCache();
    return {
      ...input,
      id,
      token,
      status: 'PENDING',
      createdAt: now
    };
  },

  findInvitationByToken(token: string) {
    const row = db.getSqlite().prepare('SELECT * FROM rent_protect_invitations WHERE token = ? LIMIT 1').get(token) as any;
    if (!row) return null;
    return {
      id: row.id,
      token: row.token,
      ownerId: row.owner_id,
      propertyId: row.property_id,
      unitNumber: row.unit_number,
      tenantName: row.tenant_name,
      tenantEmail: row.tenant_email,
      tenantPhone: row.tenant_phone || undefined,
      monthlyRent: Number(row.monthly_rent),
      securityDeposit: Number(row.security_deposit),
      leaseDurationMonths: Number(row.lease_duration_months),
      status: row.status,
      acceptedByUserId: row.accepted_by_user_id || undefined,
      createdAt: row.created_at,
      acceptedAt: row.accepted_at || undefined
    } as RentProtectInvitation;
  },

  acceptInvitation(token: string, userId: string) {
    const now = new Date().toISOString();
    const res = db.getSqlite().prepare(`
      UPDATE rent_protect_invitations SET status = 'ACCEPTED', accepted_by_user_id = ?, accepted_at = ?
      WHERE token = ? AND status = 'PENDING'
    `).run(userId, now, token);
    db.syncCache();
    return (res as any).changes > 0;
  },

  // Applications
  createApplication(app: Omit<RentProtectApplication, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): RentProtectApplication {
    const id = app.id || genId('rpapp');
    const now = new Date().toISOString();
    db.getSqlite().prepare(`
      INSERT INTO rent_protect_applications (
        id, owner_id, tenant_id, property_id, property_type, unit_number,
        monthly_rent, security_deposit, lease_start, lease_end, lease_duration_months,
        proposed_guarantee_months, max_cover_amount, consent_given, kyc_verified,
        partner_provider, partner_environment, partner_ref, partner_decision, partner_decision_locked,
        approval_expires_at, additional_docs_requested, rejection_reason, status, idempotency_key,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, app.ownerId, app.tenantId, app.propertyId, app.propertyType, app.unitNumber,
      app.monthlyRent, app.securityDeposit, app.leaseStart, app.leaseEnd, app.leaseDurationMonths,
      app.proposedGuaranteeMonths, app.maxCoverAmount, app.consentGiven ? 1 : 0, app.kycVerified ? 1 : 0,
      app.partnerProvider, app.partnerEnvironment, app.partnerRef || null, app.partnerDecision || null,
      app.partnerDecisionLocked ? 1 : 0, app.approvalExpiresAt || null,
      app.additionalDocsRequested ? JSON.stringify(app.additionalDocsRequested) : null,
      app.rejectionReason || null, app.status, app.idempotencyKey || null, now, now
    );
    db.syncCache();
    return this.getApplicationById(id)!;
  },

  getApplicationById(id: string): RentProtectApplication | null {
    const row = db.getSqlite().prepare('SELECT * FROM rent_protect_applications WHERE id = ? LIMIT 1').get(id) as any;
    return row ? mapApp(row) : null;
  },

  getApplicationByIdempotencyKey(key: string): RentProtectApplication | null {
    const row = db.getSqlite().prepare('SELECT * FROM rent_protect_applications WHERE idempotency_key = ? LIMIT 1').get(key) as any;
    return row ? mapApp(row) : null;
  },

  findActiveApplicationForUnit(tenantId: string, propertyId: string, unitNumber: string): RentProtectApplication | null {
    const row = db.getSqlite().prepare(`
      SELECT * FROM rent_protect_applications
      WHERE tenant_id = ? AND property_id = ? AND unit_number = ?
        AND status NOT IN ('REJECTED', 'APPROVAL_EXPIRED', 'CANCELLED')
      LIMIT 1
    `).get(tenantId, propertyId, unitNumber) as any;
    return row ? mapApp(row) : null;
  },

  listApplications(filter?: { ownerId?: string; tenantId?: string; status?: string; searchId?: string }): RentProtectApplication[] {
    let query = 'SELECT * FROM rent_protect_applications';
    const conds: string[] = [];
    const params: any[] = [];
    if (filter?.ownerId) { conds.push('owner_id = ?'); params.push(filter.ownerId); }
    if (filter?.tenantId) { conds.push('tenant_id = ?'); params.push(filter.tenantId); }
    if (filter?.status) { conds.push('status = ?'); params.push(filter.status); }
    if (filter?.searchId) { conds.push('id LIKE ?'); params.push(`%${filter.searchId}%`); }
    if (conds.length > 0) query += ' WHERE ' + conds.join(' AND ');
    query += ' ORDER BY created_at DESC';
    const rows = db.getSqlite().prepare(query).all(...params) as any[];
    return rows.map(mapApp);
  },

  updateApplication(id: string, updates: Partial<{
    monthlyRent: number;
    maxCoverAmount: number;
    leaseEnd: string;
    partnerRef: string;
    partnerDecision: string;
    partnerDecisionLocked: boolean;
    approvalExpiresAt: string | null;
    additionalDocsRequested: string[] | null;
    rejectionReason: string | null;
    status: string;
  }>): RentProtectApplication | null {
    const existing = this.getApplicationById(id);
    if (!existing) return null;
    const now = new Date().toISOString();
    db.getSqlite().prepare(`
      UPDATE rent_protect_applications SET
        monthly_rent = ?, max_cover_amount = ?, lease_end = ?,
        partner_ref = ?, partner_decision = ?, partner_decision_locked = ?,
        approval_expires_at = ?, additional_docs_requested = ?, rejection_reason = ?,
        status = ?, updated_at = ?
      WHERE id = ?
    `).run(
      updates.monthlyRent ?? existing.monthlyRent,
      updates.maxCoverAmount ?? existing.maxCoverAmount,
      updates.leaseEnd ?? existing.leaseEnd,
      updates.partnerRef !== undefined ? updates.partnerRef : (existing.partnerRef || null),
      updates.partnerDecision !== undefined ? updates.partnerDecision : (existing.partnerDecision || null),
      updates.partnerDecisionLocked !== undefined ? (updates.partnerDecisionLocked ? 1 : 0) : (existing.partnerDecisionLocked ? 1 : 0),
      updates.approvalExpiresAt !== undefined ? updates.approvalExpiresAt : (existing.approvalExpiresAt || null),
      updates.additionalDocsRequested !== undefined ? (updates.additionalDocsRequested ? JSON.stringify(updates.additionalDocsRequested) : null) : (existing.additionalDocsRequested ? JSON.stringify(existing.additionalDocsRequested) : null),
      updates.rejectionReason !== undefined ? updates.rejectionReason : (existing.rejectionReason || null),
      updates.status ?? existing.status,
      now,
      id
    );
    db.syncCache();
    return this.getApplicationById(id);
  },

  // Quotes
  createQuote(q: {
    applicationId: string;
    partnerProvider: string;
    feeAmount: number;
    coverageLimit: number;
    coverMonths: number;
    expiresAt: string;
    partnerQuoteRef?: string;
  }) {
    const id = genId('rpqt');
    const now = new Date().toISOString();
    db.getSqlite().prepare(`
      INSERT INTO rent_protect_quotes (id, application_id, partner_provider, fee_amount, coverage_limit, cover_months, expires_at, status, partner_quote_ref, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?)
    `).run(id, q.applicationId, q.partnerProvider, q.feeAmount, q.coverageLimit, q.coverMonths, q.expiresAt, q.partnerQuoteRef || null, now);
    return this.getQuoteById(id)!;
  },

  getQuoteById(id: string) {
    const row = db.getSqlite().prepare('SELECT * FROM rent_protect_quotes WHERE id = ? LIMIT 1').get(id) as any;
    if (!row) return null;
    return {
      id: row.id,
      applicationId: row.application_id,
      partnerProvider: row.partner_provider,
      feeAmount: Number(row.fee_amount),
      coverageLimit: Number(row.coverage_limit),
      coverMonths: Number(row.cover_months),
      expiresAt: row.expires_at,
      status: row.status as 'ACTIVE' | 'EXPIRED' | 'CONSUMED',
      partnerQuoteRef: row.partner_quote_ref || undefined,
      createdAt: row.created_at
    };
  },

  markQuoteStatus(id: string, status: 'ACTIVE' | 'EXPIRED' | 'CONSUMED') {
    db.getSqlite().prepare('UPDATE rent_protect_quotes SET status = ? WHERE id = ?').run(status, id);
  },

  // Payments
  createPayment(p: {
    applicationId: string;
    quoteId: string;
    payerUserId: string;
    payerRole: string;
    expectedAmount: number;
    paidAmount: number;
    paymentMethod: string;
    transactionId?: string;
    idempotencyKey?: string;
    status: string;
    reconciliationStatus: string;
    flaggedReason?: string;
  }) {
    const id = genId('rppay');
    const now = new Date().toISOString();
    db.getSqlite().prepare(`
      INSERT INTO rent_protect_payments (
        id, application_id, quote_id, payer_user_id, payer_role,
        expected_amount, paid_amount, payment_method, transaction_id, idempotency_key,
        status, reconciliation_status, flagged_reason, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, p.applicationId, p.quoteId, p.payerUserId, p.payerRole,
      p.expectedAmount, p.paidAmount, p.paymentMethod, p.transactionId || null, p.idempotencyKey || null,
      p.status, p.reconciliationStatus, p.flaggedReason || null, now, now
    );
    return this.getPaymentById(id)!;
  },

  getPaymentById(id: string) {
    const r = db.getSqlite().prepare('SELECT * FROM rent_protect_payments WHERE id = ? LIMIT 1').get(id) as any;
    if (!r) return null;
    return {
      id: r.id,
      applicationId: r.application_id,
      quoteId: r.quote_id,
      payerUserId: r.payer_user_id,
      payerRole: r.payer_role,
      expectedAmount: Number(r.expected_amount),
      paidAmount: Number(r.paid_amount),
      paymentMethod: r.payment_method,
      transactionId: r.transaction_id || undefined,
      idempotencyKey: r.idempotency_key || undefined,
      status: r.status,
      reconciliationStatus: r.reconciliation_status,
      refundStatus: r.refund_status || undefined,
      refundTxnId: r.refund_txn_id || undefined,
      flaggedReason: r.flagged_reason || undefined,
      createdAt: r.created_at,
      updatedAt: r.updated_at
    };
  },

  getPaymentByTxnId(txnId: string) {
    const r = db.getSqlite().prepare('SELECT * FROM rent_protect_payments WHERE transaction_id = ? LIMIT 1').get(txnId) as any;
    return r ? this.getPaymentById(r.id) : null;
  },

  getPaymentByIdempotencyKey(key: string) {
    const r = db.getSqlite().prepare('SELECT * FROM rent_protect_payments WHERE idempotency_key = ? LIMIT 1').get(key) as any;
    return r ? this.getPaymentById(r.id) : null;
  },

  findPaidOrPendingPaymentForApplication(applicationId: string) {
    const r = db.getSqlite().prepare(`
      SELECT * FROM rent_protect_payments
      WHERE application_id = ? AND status IN ('SUCCEEDED', 'PROCESSING', 'INITIATED')
      ORDER BY created_at DESC LIMIT 1
    `).get(applicationId) as any;
    return r ? this.getPaymentById(r.id) : null;
  },

  updatePayment(id: string, updates: Partial<{ status: string; reconciliationStatus: string; refundStatus: string; refundTxnId: string; flaggedReason: string }>) {
    const existing = this.getPaymentById(id);
    if (!existing) return null;
    const now = new Date().toISOString();
    db.getSqlite().prepare(`
      UPDATE rent_protect_payments SET
        status = ?, reconciliation_status = ?, refund_status = ?, refund_txn_id = ?, flagged_reason = ?, updated_at = ?
      WHERE id = ?
    `).run(
      updates.status ?? existing.status,
      updates.reconciliationStatus ?? existing.reconciliationStatus,
      updates.refundStatus ?? existing.refundStatus ?? null,
      updates.refundTxnId ?? existing.refundTxnId ?? null,
      updates.flaggedReason ?? existing.flaggedReason ?? null,
      now,
      id
    );
    return this.getPaymentById(id);
  },

  // Guarantees & Documents
  createGuaranteeAndDocument(params: {
    applicationId: string;
    guaranteeNumber: string;
    ownerId: string;
    tenantId: string;
    propertyId: string;
    unitNumber: string;
    monthlyRent: number;
    coverageLimit: number;
    coverMonths: number;
    partnerProvider: string;
    partnerRef?: string;
    startDate: string;
    expiryDate: string;
    status: string;
    document?: {
      fileName: string;
      mimeType: string;
      sizeBytes: number;
      sha256: string;
      storagePath: string;
      verifiedByPartner: boolean;
    };
  }) {
    return db.withTransaction(() => {
      const sqlite = db.getSqlite();
      const guaranteeId = genId('rpguar');
      const now = new Date().toISOString();
      let docId: string | null = null;

      if (params.document) {
        docId = genId('rpdoc');
        sqlite.prepare(`
          INSERT INTO rent_protect_documents (id, guarantee_id, owner_id, tenant_id, file_name, mime_type, size_bytes, sha256, storage_path, verified_by_partner, status, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'VERIFIED', ?)
        `).run(
          docId, guaranteeId, params.ownerId, params.tenantId,
          params.document.fileName, params.document.mimeType, params.document.sizeBytes,
          params.document.sha256, params.document.storagePath,
          params.document.verifiedByPartner ? 1 : 0, now
        );
      }

      sqlite.prepare(`
        INSERT INTO rent_protect_guarantees (
          id, application_id, guarantee_number, owner_id, tenant_id, property_id, unit_number,
          monthly_rent, coverage_limit, cover_months, partner_provider, partner_ref, document_id,
          start_date, expiry_date, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        guaranteeId, params.applicationId, params.guaranteeNumber, params.ownerId, params.tenantId,
        params.propertyId, params.unitNumber, params.monthlyRent, params.coverageLimit, params.coverMonths,
        params.partnerProvider, params.partnerRef || null, docId, params.startDate, params.expiryDate,
        params.status, now, now
      );

      return { guarantee: this.getGuaranteeById(guaranteeId)!, documentId: docId };
    });
  },

  getGuaranteeById(id: string) {
    const r = db.getSqlite().prepare('SELECT * FROM rent_protect_guarantees WHERE id = ? OR guarantee_number = ? LIMIT 1').get(id, id) as any;
    if (!r) return null;
    return {
      id: r.id,
      applicationId: r.application_id,
      guaranteeNumber: r.guarantee_number,
      ownerId: r.owner_id,
      tenantId: r.tenant_id,
      propertyId: r.property_id,
      unitNumber: r.unit_number,
      monthlyRent: Number(r.monthly_rent),
      coverageLimit: Number(r.coverage_limit),
      coverMonths: Number(r.cover_months),
      partnerProvider: r.partner_provider,
      partnerRef: r.partner_ref || undefined,
      documentId: r.document_id || undefined,
      startDate: r.start_date,
      expiryDate: r.expiry_date,
      status: r.status,
      reassessmentRequired: Boolean(r.reassessment_required),
      renewalStatus: r.renewal_status || undefined,
      terminatedAt: r.terminated_at || undefined,
      createdAt: r.created_at,
      updatedAt: r.updated_at
    };
  },

  listGuarantees(filter?: { ownerId?: string; tenantId?: string; propertyId?: string }) {
    let query = 'SELECT * FROM rent_protect_guarantees';
    const conds: string[] = [];
    const params: any[] = [];
    if (filter?.ownerId) { conds.push('owner_id = ?'); params.push(filter.ownerId); }
    if (filter?.tenantId) { conds.push('tenant_id = ?'); params.push(filter.tenantId); }
    if (filter?.propertyId) { conds.push('property_id = ?'); params.push(filter.propertyId); }
    if (conds.length > 0) query += ' WHERE ' + conds.join(' AND ');
    query += ' ORDER BY created_at DESC';
    const rows = db.getSqlite().prepare(query).all(...params) as any[];
    return rows.map(r => this.getGuaranteeById(r.id)!);
  },

  updateGuarantee(id: string, updates: Partial<{
    status: string;
    monthlyRent: number;
    coverageLimit: number;
    expiryDate: string;
    reassessmentRequired: boolean;
    renewalStatus: string;
    terminatedAt: string;
  }>) {
    const existing = this.getGuaranteeById(id);
    if (!existing) return null;
    const now = new Date().toISOString();
    db.getSqlite().prepare(`
      UPDATE rent_protect_guarantees SET
        status = ?, monthly_rent = ?, coverage_limit = ?, expiry_date = ?,
        reassessment_required = ?, renewal_status = ?, terminated_at = ?, updated_at = ?
      WHERE id = ?
    `).run(
      updates.status ?? existing.status,
      updates.monthlyRent ?? existing.monthlyRent,
      updates.coverageLimit ?? existing.coverageLimit,
      updates.expiryDate ?? existing.expiryDate,
      updates.reassessmentRequired !== undefined ? (updates.reassessmentRequired ? 1 : 0) : (existing.reassessmentRequired ? 1 : 0),
      updates.renewalStatus ?? existing.renewalStatus ?? null,
      updates.terminatedAt ?? existing.terminatedAt ?? null,
      now,
      existing.id
    );
    db.syncCache();
    return this.getGuaranteeById(existing.id);
  },

  // Defaults
  recordDefault(d: { guaranteeId: string; invoiceId: string; ownerId: string; tenantId: string; amountDue: number; amountPaid: number; dueDate: string }) {
    const id = genId('rpdef');
    const now = new Date().toISOString();
    const outstanding = Math.max(0, d.amountDue - d.amountPaid);
    db.getSqlite().prepare(`
      INSERT INTO rent_protect_defaults (id, guarantee_id, invoice_id, owner_id, tenant_id, amount_due, amount_paid, outstanding_amount, due_date, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'OVERDUE', ?, ?)
    `).run(id, d.guaranteeId, d.invoiceId, d.ownerId, d.tenantId, d.amountDue, d.amountPaid, outstanding, d.dueDate, now, now);
    return db.getSqlite().prepare('SELECT * FROM rent_protect_defaults WHERE id = ?').get(id) as any;
  },

  listDefaults(filter?: { guaranteeId?: string; ownerId?: string }) {
    let q = 'SELECT * FROM rent_protect_defaults';
    const conds: string[] = [];
    const params: any[] = [];
    if (filter?.guaranteeId) { conds.push('guarantee_id = ?'); params.push(filter.guaranteeId); }
    if (filter?.ownerId) { conds.push('owner_id = ?'); params.push(filter.ownerId); }
    if (conds.length) q += ' WHERE ' + conds.join(' AND ');
    return db.getSqlite().prepare(q + ' ORDER BY created_at DESC').all(...params);
  },

  // Claims
  createClaim(c: {
    guaranteeId: string;
    defaultId?: string;
    ownerId: string;
    tenantId: string;
    propertyId: string;
    claimedAmount: number;
    eligibleAmount: number;
    excessAmount: number;
    deductible?: number;
    evidenceUrls: string[];
    description: string;
    slaDeadlineAt: string;
  }) {
    const id = genId('rpclm');
    const now = new Date().toISOString();
    db.getSqlite().prepare(`
      INSERT INTO rent_protect_claims (
        id, guarantee_id, default_id, owner_id, tenant_id, property_id,
        claimed_amount, eligible_amount, excess_amount, approved_amount, rejected_amount, deductible,
        evidence_urls_json, description, status, sla_deadline_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, 'SUBMITTED', ?, ?, ?)
    `).run(
      id, c.guaranteeId, c.defaultId || null, c.ownerId, c.tenantId, c.propertyId,
      c.claimedAmount, c.eligibleAmount, c.excessAmount, c.deductible || 0,
      JSON.stringify(c.evidenceUrls), c.description, c.slaDeadlineAt, now, now
    );
    return this.getClaimById(id)!;
  },

  getClaimById(id: string) {
    const r = db.getSqlite().prepare('SELECT * FROM rent_protect_claims WHERE id = ? LIMIT 1').get(id) as any;
    if (!r) return null;
    let evidenceUrls: string[] = [];
    let additionalDocs: string[] | undefined = undefined;
    try { evidenceUrls = JSON.parse(r.evidence_urls_json || '[]'); } catch {}
    if (r.additional_docs_requested) {
      try { additionalDocs = JSON.parse(r.additional_docs_requested); } catch {}
    }
    return {
      id: r.id,
      guaranteeId: r.guarantee_id,
      defaultId: r.default_id || undefined,
      ownerId: r.owner_id,
      tenantId: r.tenant_id,
      propertyId: r.property_id,
      claimedAmount: Number(r.claimed_amount),
      eligibleAmount: Number(r.eligible_amount),
      excessAmount: Number(r.excess_amount),
      approvedAmount: Number(r.approved_amount || 0),
      rejectedAmount: Number(r.rejected_amount || 0),
      deductible: Number(r.deductible || 0),
      evidenceUrls,
      description: r.description,
      status: r.status,
      rejectionReason: r.rejection_reason || undefined,
      additionalDocsRequested: additionalDocs,
      settlementAmount: r.settlement_amount !== null ? Number(r.settlement_amount) : undefined,
      settlementTxnId: r.settlement_txn_id || undefined,
      settlementDate: r.settlement_date || undefined,
      slaDeadlineAt: r.sla_deadline_at || undefined,
      escalatedAt: r.escalated_at || undefined,
      partnerRef: r.partner_ref || undefined,
      createdAt: r.created_at,
      updatedAt: r.updated_at
    };
  },

  listClaims(filter?: { ownerId?: string; tenantId?: string; guaranteeId?: string }) {
    let q = 'SELECT * FROM rent_protect_claims';
    const conds: string[] = [];
    const params: any[] = [];
    if (filter?.ownerId) { conds.push('owner_id = ?'); params.push(filter.ownerId); }
    if (filter?.tenantId) { conds.push('tenant_id = ?'); params.push(filter.tenantId); }
    if (filter?.guaranteeId) { conds.push('guarantee_id = ?'); params.push(filter.guaranteeId); }
    if (conds.length) q += ' WHERE ' + conds.join(' AND ');
    const rows = db.getSqlite().prepare(q + ' ORDER BY created_at DESC').all(...params) as any[];
    return rows.map(r => this.getClaimById(r.id)!);
  },

  findOpenClaim(guaranteeId: string, defaultId?: string) {
    const r = db.getSqlite().prepare(`
      SELECT * FROM rent_protect_claims
      WHERE guarantee_id = ? AND status NOT IN ('REJECTED', 'SETTLED')
        AND (? IS NULL OR default_id = ?)
      LIMIT 1
    `).get(guaranteeId, defaultId || null, defaultId || null) as any;
    return r ? this.getClaimById(r.id) : null;
  },

  updateClaim(id: string, updates: Partial<{
    status: string;
    approvedAmount: number;
    rejectedAmount: number;
    rejectionReason: string;
    additionalDocsRequested: string[] | null;
    evidenceUrls: string[];
    settlementAmount: number;
    settlementTxnId: string;
    settlementDate: string;
    escalatedAt: string;
    partnerRef: string;
  }>) {
    const existing = this.getClaimById(id);
    if (!existing) return null;
    const now = new Date().toISOString();
    db.getSqlite().prepare(`
      UPDATE rent_protect_claims SET
        status = ?, approved_amount = ?, rejected_amount = ?, rejection_reason = ?,
        additional_docs_requested = ?, evidence_urls_json = ?, settlement_amount = ?,
        settlement_txn_id = ?, settlement_date = ?, escalated_at = ?, partner_ref = ?, updated_at = ?
      WHERE id = ?
    `).run(
      updates.status ?? existing.status,
      updates.approvedAmount ?? existing.approvedAmount,
      updates.rejectedAmount ?? existing.rejectedAmount,
      updates.rejectionReason ?? existing.rejectionReason ?? null,
      updates.additionalDocsRequested !== undefined ? (updates.additionalDocsRequested ? JSON.stringify(updates.additionalDocsRequested) : null) : (existing.additionalDocsRequested ? JSON.stringify(existing.additionalDocsRequested) : null),
      updates.evidenceUrls ? JSON.stringify(updates.evidenceUrls) : JSON.stringify(existing.evidenceUrls),
      updates.settlementAmount ?? existing.settlementAmount ?? null,
      updates.settlementTxnId ?? existing.settlementTxnId ?? null,
      updates.settlementDate ?? existing.settlementDate ?? null,
      updates.escalatedAt ?? existing.escalatedAt ?? null,
      updates.partnerRef ?? existing.partnerRef ?? null,
      now,
      id
    );
    return this.getClaimById(id);
  },

  // Webhooks (persistent idempotency)
  hasWebhookEvent(eventId: string): boolean {
    const r = db.getSqlite().prepare('SELECT id FROM rent_protect_webhooks WHERE event_id = ? LIMIT 1').get(eventId);
    return Boolean(r);
  },

  recordWebhookEvent(eventId: string, provider: string, eventType: string, payloadHash: string) {
    const id = genId('rpwh');
    const now = new Date().toISOString();
    db.getSqlite().prepare(`
      INSERT INTO rent_protect_webhooks (id, event_id, provider, event_type, payload_hash, status, created_at)
      VALUES (?, ?, ?, ?, ?, 'PROCESSED', ?)
    `).run(id, eventId, provider, eventType, payloadHash, now);
    return id;
  }
};
