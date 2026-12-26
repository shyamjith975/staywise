import crypto from 'crypto';

export type PartnerEnvironment = 'sandbox' | 'production';

export type PartnerSimulationDirective =
  | 'APPROVE'
  | 'REJECT'
  | 'MORE_DOCS'
  | 'PENDING'
  | 'TIMEOUT'
  | 'MALFORMED'
  | 'UNKNOWN_STATUS'
  | 'EXPIRED_APPROVAL'
  | 'UNAVAILABLE'
  | 'ISSUANCE_FAIL'
  | 'INVALID_DOCUMENT'
  | 'NO_DOCUMENT';

export interface PropertyEligibilityRule {
  category: 'RESIDENTIAL' | 'COMMERCIAL' | 'PG';
  eligible: boolean;
  maxMonthlyRent: number;
  allowOccupiedUnit: boolean;
  requiresKyc: boolean;
  coverMonths: number;
  notes: string;
}

const PROPERTY_RULES: Record<string, PropertyEligibilityRule> = {
  // Residential
  Apartment: { category: 'RESIDENTIAL', eligible: true, maxMonthlyRent: 250000, allowOccupiedUnit: false, requiresKyc: true, coverMonths: 3, notes: 'Standard residential eligibility' },
  'Residential Apartment': { category: 'RESIDENTIAL', eligible: true, maxMonthlyRent: 250000, allowOccupiedUnit: false, requiresKyc: true, coverMonths: 3, notes: 'Standard residential eligibility' },
  'Residential Flat': { category: 'RESIDENTIAL', eligible: true, maxMonthlyRent: 250000, allowOccupiedUnit: false, requiresKyc: true, coverMonths: 3, notes: 'Standard residential eligibility' },
  Flat: { category: 'RESIDENTIAL', eligible: true, maxMonthlyRent: 250000, allowOccupiedUnit: false, requiresKyc: true, coverMonths: 3, notes: 'Standard residential eligibility' },
  Villa: { category: 'RESIDENTIAL', eligible: true, maxMonthlyRent: 300000, allowOccupiedUnit: false, requiresKyc: true, coverMonths: 3, notes: 'Villa residential eligibility' },
  'Independent House': { category: 'RESIDENTIAL', eligible: true, maxMonthlyRent: 250000, allowOccupiedUnit: false, requiresKyc: true, coverMonths: 3, notes: 'House eligibility' },
  House: { category: 'RESIDENTIAL', eligible: true, maxMonthlyRent: 250000, allowOccupiedUnit: false, requiresKyc: true, coverMonths: 3, notes: 'House eligibility' },
  Duplex: { category: 'RESIDENTIAL', eligible: true, maxMonthlyRent: 250000, allowOccupiedUnit: false, requiresKyc: true, coverMonths: 3, notes: 'Duplex eligibility' },
  Studio: { category: 'RESIDENTIAL', eligible: true, maxMonthlyRent: 150000, allowOccupiedUnit: false, requiresKyc: true, coverMonths: 3, notes: 'Studio eligibility' },
  // Commercial
  Commercial: { category: 'COMMERCIAL', eligible: true, maxMonthlyRent: 500000, allowOccupiedUnit: true, requiresKyc: true, coverMonths: 3, notes: 'Commercial lease eligible up to ₹5L/mo; existing occupied commercial leases allowed with partner check' },
  'Commercial Office': { category: 'COMMERCIAL', eligible: true, maxMonthlyRent: 500000, allowOccupiedUnit: true, requiresKyc: true, coverMonths: 3, notes: 'Commercial office eligible' },
  'Retail Shop': { category: 'COMMERCIAL', eligible: true, maxMonthlyRent: 300000, allowOccupiedUnit: true, requiresKyc: true, coverMonths: 3, notes: 'Retail shop eligible' },
  'Tech Park': { category: 'COMMERCIAL', eligible: true, maxMonthlyRent: 1000000, allowOccupiedUnit: true, requiresKyc: true, coverMonths: 3, notes: 'Tech park commercial eligible' },
  // PG
  PG: { category: 'PG', eligible: true, maxMonthlyRent: 75000, allowOccupiedUnit: false, requiresKyc: true, coverMonths: 3, notes: 'PG / co-living eligible up to ₹75,000/bed/mo' },
  PG_HOSTEL: { category: 'PG', eligible: true, maxMonthlyRent: 75000, allowOccupiedUnit: false, requiresKyc: true, coverMonths: 3, notes: 'PG / Hostel eligible' },
  'PG / Hostel': { category: 'PG', eligible: true, maxMonthlyRent: 75000, allowOccupiedUnit: false, requiresKyc: true, coverMonths: 3, notes: 'PG / Hostel eligible' },
  Hostel: { category: 'PG', eligible: true, maxMonthlyRent: 75000, allowOccupiedUnit: false, requiresKyc: true, coverMonths: 3, notes: 'Hostel eligible' },
  'Co-Living': { category: 'PG', eligible: true, maxMonthlyRent: 100000, allowOccupiedUnit: false, requiresKyc: true, coverMonths: 3, notes: 'Co-living eligible' },
};

export function getPartnerEnvironmentConfig() {
  const mode: PartnerEnvironment =
    process.env.RENT_PROTECT_PARTNER_MODE === 'production' ? 'production' : 'sandbox';
  const partnerName = process.env.RENT_PROTECT_PARTNER_NAME || 'Eqaro Sandbox Partner';
  const webhookSecret =
    process.env.RENT_PROTECT_WEBHOOK_SECRET ||
    process.env.PAYMENT_WEBHOOK_SECRET ||
    'staywise_rp_partner_whsec_sandbox_2026';
  const apiBaseUrl =
    mode === 'production'
      ? process.env.RENT_PROTECT_PARTNER_PROD_URL || ''
      : process.env.RENT_PROTECT_PARTNER_SANDBOX_URL || 'https://sandbox-partner.staywise.internal';
  return { mode, partnerName, webhookSecret, apiBaseUrl };
}

export function checkPartnerPropertyEligibility(propertyType: string, monthlyRent: number, isUnitOccupied: boolean, allowOccupiedOverride = false) {
  const rule = PROPERTY_RULES[propertyType];
  if (!rule || !rule.eligible) {
    return {
      eligible: false,
      code: 'UNSUPPORTED_PROPERTY_TYPE',
      reason: `Property type '${propertyType}' is not supported by the rental guarantee partner.`
    };
  }
  if (!Number.isFinite(monthlyRent) || monthlyRent <= 0) {
    return {
      eligible: false,
      code: 'INVALID_RENT_AMOUNT',
      reason: 'Monthly rent must be greater than ₹0.'
    };
  }
  if (monthlyRent > rule.maxMonthlyRent) {
    return {
      eligible: false,
      code: 'RENT_EXCEEDS_PROVIDER_LIMIT',
      reason: `Monthly rent ₹${monthlyRent.toLocaleString('en-IN')} exceeds partner limit of ₹${rule.maxMonthlyRent.toLocaleString('en-IN')} for ${rule.category}.`,
      maxMonthlyRent: rule.maxMonthlyRent
    };
  }
  if (isUnitOccupied && !rule.allowOccupiedUnit && !allowOccupiedOverride) {
    return {
      eligible: false,
      code: 'UNIT_OCCUPIED_INELIGIBLE',
      reason: `Occupied units in ${rule.category} properties require vacant handover or partner renewal override.`
    };
  }
  return {
    eligible: true,
    rule
  };
}

export interface PartnerAssessmentResult {
  ok: boolean;
  retryable: boolean;
  status:
    | 'APPROVED'
    | 'REJECTED'
    | 'ADDITIONAL_DOCS_REQUIRED'
    | 'PENDING'
    | 'PENDING_MANUAL_REVIEW'
    | 'APPROVAL_EXPIRED'
    | 'PARTNER_ERROR';
  partnerRef?: string;
  quoteFee?: number;
  coverageLimit?: number;
  coverMonths?: number;
  approvalExpiresAt?: string;
  quoteExpiresAt?: string;
  additionalDocsRequested?: string[];
  rejectionReason?: string;
  rawStatus?: string;
  error?: string;
}

const KNOWN_PARTNER_STATUSES = new Set([
  'APPROVED',
  'REJECTED',
  'ADDITIONAL_DOCS_REQUIRED',
  'PENDING'
]);

export function parsePartnerAssessmentResponse(rawPayload: unknown): PartnerAssessmentResult {
  if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) {
    return {
      ok: false,
      retryable: false,
      status: 'PARTNER_ERROR',
      error: 'MALFORMED_PARTNER_RESPONSE: Response is not a valid JSON object.'
    };
  }
  const p = rawPayload as Record<string, any>;
  if (typeof p.status !== 'string' || typeof p.partnerRef !== 'string') {
    return {
      ok: false,
      retryable: false,
      status: 'PARTNER_ERROR',
      error: 'MALFORMED_PARTNER_RESPONSE: Missing mandatory partnerRef or status string.'
    };
  }

  // Fail-closed on unknown status (RP-037): never assume approval!
  if (!KNOWN_PARTNER_STATUSES.has(p.status)) {
    return {
      ok: true,
      retryable: false,
      status: 'PENDING_MANUAL_REVIEW',
      partnerRef: p.partnerRef,
      rawStatus: p.status,
      error: `UNKNOWN_PARTNER_STATUS: Unrecognized partner status '${p.status}' quarantined for manual review.`
    };
  }

  if (p.status === 'APPROVED') {
    if (p.approvalExpiresAt && String(p.approvalExpiresAt) < new Date().toISOString()) {
      return {
        ok: true,
        retryable: false,
        status: 'APPROVAL_EXPIRED',
        partnerRef: p.partnerRef,
        approvalExpiresAt: p.approvalExpiresAt,
        error: 'PARTNER_APPROVAL_EXPIRED: Partner approval timestamp is already expired.'
      };
    }
    return {
      ok: true,
      retryable: false,
      status: 'APPROVED',
      partnerRef: p.partnerRef,
      quoteFee: Number(p.quoteFee || 0),
      coverageLimit: Number(p.coverageLimit || 0),
      coverMonths: Number(p.coverMonths || 3),
      approvalExpiresAt: p.approvalExpiresAt,
      quoteExpiresAt: p.quoteExpiresAt
    };
  }

  if (p.status === 'REJECTED') {
    return {
      ok: true,
      retryable: false,
      status: 'REJECTED',
      partnerRef: p.partnerRef,
      rejectionReason: p.rejectionReason || 'Tenant risk profile did not meet partner underwriting criteria.'
    };
  }

  if (p.status === 'ADDITIONAL_DOCS_REQUIRED') {
    return {
      ok: true,
      retryable: false,
      status: 'ADDITIONAL_DOCS_REQUIRED',
      partnerRef: p.partnerRef,
      additionalDocsRequested: Array.isArray(p.additionalDocsRequested)
        ? p.additionalDocsRequested
        : ['3_MONTH_BANK_STATEMENT', 'EMPLOYMENT_PROOF']
    };
  }

  return {
    ok: true,
    retryable: false,
    status: 'PENDING',
    partnerRef: p.partnerRef
  };
}

export async function requestPartnerAssessment(params: {
  applicationId: string;
  monthlyRent: number;
  coverMonths?: number;
  simulation?: PartnerSimulationDirective;
  quoteTtlSeconds?: number;
}): Promise<PartnerAssessmentResult> {
  const directive = params.simulation || 'APPROVE';
  const coverMonths = params.coverMonths || 3;
  const coverageLimit = params.monthlyRent * coverMonths;
  const quoteFee = Math.round(params.monthlyRent * 0.035); // e.g. ₹700 for ₹20,000 rent
  const partnerRef = `EQ-APP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  if (directive === 'TIMEOUT' || directive === 'UNAVAILABLE') {
    return {
      ok: false,
      retryable: true,
      status: 'PARTNER_ERROR',
      error: directive === 'TIMEOUT'
        ? 'PARTNER_API_TIMEOUT: Guarantee partner underwriting endpoint timed out.'
        : 'PARTNER_API_UNAVAILABLE: Guarantee partner service temporarily unavailable (503).'
    };
  }

  if (directive === 'MALFORMED') {
    return parsePartnerAssessmentResponse('<<<not-json-garbage>>>');
  }

  if (directive === 'UNKNOWN_STATUS') {
    return parsePartnerAssessmentResponse({ partnerRef, status: 'PROVISIONALLY_OK_MAYBE' });
  }

  if (directive === 'EXPIRED_APPROVAL') {
    return parsePartnerAssessmentResponse({
      partnerRef,
      status: 'APPROVED',
      approvalExpiresAt: '2024-01-01T00:00:00.000Z'
    });
  }

  if (directive === 'REJECT') {
    return parsePartnerAssessmentResponse({
      partnerRef,
      status: 'REJECTED',
      rejectionReason: 'Credit/income ratio below partner underwriting threshold.'
    });
  }

  if (directive === 'MORE_DOCS') {
    return parsePartnerAssessmentResponse({
      partnerRef,
      status: 'ADDITIONAL_DOCS_REQUIRED',
      additionalDocsRequested: ['3_MONTH_BANK_STATEMENT', 'SALARY_SLIP_OR_ITR']
    });
  }

  if (directive === 'PENDING') {
    return parsePartnerAssessmentResponse({
      partnerRef,
      status: 'PENDING'
    });
  }

  const quoteTtlMs = (params.quoteTtlSeconds ?? 86400) * 1000;
  const approvalExpiresAt = new Date(Date.now() + 7 * 86400 * 1000).toISOString();
  const quoteExpiresAt = new Date(Date.now() + quoteTtlMs).toISOString();

  return parsePartnerAssessmentResponse({
    partnerRef,
    status: 'APPROVED',
    quoteFee,
    coverageLimit,
    coverMonths,
    approvalExpiresAt,
    quoteExpiresAt
  });
}

export interface PartnerIssuanceResult {
  ok: boolean;
  status: 'ACTIVE' | 'PENDING_ISSUANCE' | 'INVALID_DOCUMENT';
  guaranteeNumber?: string;
  partnerRef?: string;
  document?: {
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    sha256: string;
    storagePath: string;
  };
  error?: string;
}

const ALLOWED_DOC_MIME_TYPES = new Set(['application/pdf']);

export async function requestPartnerIssuance(params: {
  applicationId: string;
  guaranteeId: string;
  simulation?: PartnerSimulationDirective;
}): Promise<PartnerIssuanceResult> {
  const directive = params.simulation;

  if (directive === 'ISSUANCE_FAIL' || directive === 'UNAVAILABLE') {
    return {
      ok: false,
      status: 'PENDING_ISSUANCE',
      error: 'PARTNER_ISSUANCE_FAILED: Guarantee partner failed to confirm issuance after payment.'
    };
  }

  if (directive === 'NO_DOCUMENT') {
    return {
      ok: false,
      status: 'PENDING_ISSUANCE',
      error: 'DOCUMENT_NOT_ISSUED: Partner returned issuance pending without certificate document.'
    };
  }

  const guaranteeNumber = `SW-RP-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const partnerRef = `EQ-POL-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  const docMime = directive === 'INVALID_DOCUMENT' ? 'application/x-msdownload' : 'application/pdf';
  const docSize = directive === 'INVALID_DOCUMENT' ? 0 : 148290;

  if (!ALLOWED_DOC_MIME_TYPES.has(docMime) || docSize <= 0) {
    return {
      ok: false,
      status: 'INVALID_DOCUMENT',
      guaranteeNumber,
      partnerRef,
      error: `INVALID_GUARANTEE_DOCUMENT: Rejected document MIME '${docMime}' or zero-byte payload.`
    };
  }

  const sha256 = crypto
    .createHash('sha256')
    .update(`${params.applicationId}:${guaranteeNumber}:${partnerRef}`)
    .digest('hex');

  return {
    ok: true,
    status: 'ACTIVE',
    guaranteeNumber,
    partnerRef,
    document: {
      fileName: `${guaranteeNumber}.pdf`,
      mimeType: docMime,
      sizeBytes: docSize,
      sha256,
      storagePath: `/vault/rent-protect/${guaranteeNumber}.pdf`
    }
  };
}

export function verifyPartnerWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
  if (!signatureHeader) return false;
  const { webhookSecret } = getPartnerEnvironmentConfig();
  const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody, 'utf8').digest('hex');
  const bufReceived = Buffer.from(signatureHeader.trim(), 'hex');
  const bufExpected = Buffer.from(expected, 'hex');
  if (bufReceived.length !== bufExpected.length) return false;
  return crypto.timingSafeEqual(bufReceived, bufExpected);
}
