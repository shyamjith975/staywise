import { db } from '../db';

export function normalizeAadhaar(raw?: string | null): string {
  return String(raw || '').replace(/\D/g, '').trim();
}

export function normalizePan(raw?: string | null): string {
  return String(raw || '').trim().toUpperCase();
}

export function isPgCategory(rawType?: string | null): boolean {
  const l = String(rawType || '').trim().toLowerCase();
  return (
    l.includes('pg') ||
    l.includes('hostel') ||
    l.includes('co-living') ||
    l.includes('coliving') ||
    l.includes('dorm') ||
    l.includes('student housing') ||
    l.includes('working-professional')
  );
}

/**
 * Cross-checks Aadhaar (12 digits) and PAN (10 chars) against ALL records in:
 * - users
 * - tenants
 * - tenant_connection_requests (pending/approved)
 * Excludes records belonging to the same user/email/tenantId.
 */
export async function checkKycDuplicates(
  aadhaarInput?: string | null,
  panInput?: string | null,
  exclude?: { userId?: string; email?: string; tenantId?: string }
): Promise<{ duplicate: boolean; field?: 'aadhaar' | 'pan'; message?: string }> {
  const cleanAadhaar = normalizeAadhaar(aadhaarInput);
  const cleanPan = normalizePan(panInput);
  const exUserId = exclude?.userId?.trim() || '';
  const exEmail = exclude?.email?.trim().toLowerCase() || '';
  const exTenantId = exclude?.tenantId?.trim() || '';

  const isSameUser = (uId?: string | null, uEmail?: string | null, tId?: string | null) => {
    if (exTenantId && tId && tId === exTenantId) return true;
    if (exUserId && uId && uId === exUserId) return true;
    if (exEmail && uEmail && uEmail.trim().toLowerCase() === exEmail) return true;
    return false;
  };

  if (cleanAadhaar) {
    const [users, tenants, conns] = await Promise.all([
      db.users.findMany(),
      db.tenants.findMany(),
      db.tenantConnections.findMany()
    ]);

    const dupUser = users.find(
      u => !isSameUser(u.id, u.email) && normalizeAadhaar(u.aadhaarNumber) === cleanAadhaar
    );
    if (dupUser) {
      return {
        duplicate: true,
        field: 'aadhaar',
        message: 'DUPLICATE_KYC: This Aadhaar number is already registered with another account in the database.'
      };
    }

    const dupTenant = tenants.find(
      t => !isSameUser(t.userId, t.email, t.id) && normalizeAadhaar(t.aadhaarNumber) === cleanAadhaar
    );
    if (dupTenant) {
      return {
        duplicate: true,
        field: 'aadhaar',
        message: 'DUPLICATE_KYC: This Aadhaar number is already registered to another tenant in the database.'
      };
    }

    const dupConn = conns.find(
      r =>
        (r.status === 'PENDING_APPROVAL' || r.status === 'APPROVED' || r.status === 'MOVE_OUT_PENDING') &&
        !isSameUser(r.tenantUserId, r.tenantEmail) &&
        normalizeAadhaar(r.aadhaarNumber) === cleanAadhaar
    );
    if (dupConn) {
      return {
        duplicate: true,
        field: 'aadhaar',
        message: 'DUPLICATE_KYC: This Aadhaar number is already used in another active connection request.'
      };
    }
  }

  if (cleanPan) {
    const [users, tenants, conns] = await Promise.all([
      db.users.findMany(),
      db.tenants.findMany(),
      db.tenantConnections.findMany()
    ]);

    const dupUser = users.find(
      u => !isSameUser(u.id, u.email) && normalizePan(u.panNumber) === cleanPan
    );
    if (dupUser) {
      return {
        duplicate: true,
        field: 'pan',
        message: 'DUPLICATE_KYC: This PAN number is already registered with another account in the database.'
      };
    }

    const dupTenant = tenants.find(
      t => !isSameUser(t.userId, t.email, t.id) && normalizePan(t.panNumber) === cleanPan
    );
    if (dupTenant) {
      return {
        duplicate: true,
        field: 'pan',
        message: 'DUPLICATE_KYC: This PAN number is already registered to another tenant in the database.'
      };
    }

    const dupConn = conns.find(
      r =>
        (r.status === 'PENDING_APPROVAL' || r.status === 'APPROVED' || r.status === 'MOVE_OUT_PENDING') &&
        !isSameUser(r.tenantUserId, r.tenantEmail) &&
        normalizePan(r.panNumber) === cleanPan
    );
    if (dupConn) {
      return {
        duplicate: true,
        field: 'pan',
        message: 'DUPLICATE_KYC: This PAN number is already used in another active connection request.'
      };
    }
  }

  return { duplicate: false };
}
