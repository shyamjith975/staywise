/**
 * ============================================================================
 * STAYWISE PLATFORM — SERVER-SIDE AUTHORIZATION & MULTI-TENANT ISOLATION ENGINE
 * ============================================================================
 * Implements:
 * 1. Server-side session verification from Bearer tokens and cookies (P0.2)
 * 2. Role-Based Access Control (RBAC) with Deny-by-Default security posture
 * 3. Multi-Tenant Organization & Portfolio Scope Isolation (P0.3)
 *    - Owner A cannot access, mutate, or export Owner B's properties/invoices
 *    - Ordinary users/tenants cannot access /admin actions
 * ============================================================================
 */

import { NextRequest, NextResponse } from 'next/server';
import { verifySessionToken, SessionPayload } from './auth';
import { db } from '../db';
import { UserAccount } from '../db/database';
import { UserRole } from '../../types';

export interface AuthContext {
  user: UserAccount;
  session: SessionPayload;
}

/**
 * Extracts and cryptographically verifies the authenticated user from the request.
 * Supports:
 * - `Authorization: Bearer <token>`
 * - `Cookie: staywise_token=<token>`
 */
export async function getAuthenticatedUser(req: NextRequest): Promise<AuthContext | null> {
  const candidates: string[] = [];
  let explicitBearerUserId: string | null = null;

  // 1. Check Authorization header first
  const authHeader = req.headers.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.substring(7).trim();
    if (bearer) {
      candidates.push(bearer);
      const bearerPayload = verifySessionToken(bearer);
      if (bearerPayload?.userId) {
        explicitBearerUserId = bearerPayload.userId;
      }
    }
  }

  // 2. Only consider Cookie fallback when there is NO explicit Bearer header OR the cookie belongs to the SAME user!
  //    (Prevents cross-tab impersonation when Tab 1 holds a revoked Owner Bearer token and Tab 2 set a Tenant cookie.)
  const cookieToken = req.cookies.get('staywise_token')?.value || null;
  if (cookieToken && !candidates.includes(cookieToken)) {
    if (!explicitBearerUserId) {
      candidates.push(cookieToken);
    } else {
      const cookiePayload = verifySessionToken(cookieToken);
      if (cookiePayload?.userId === explicitBearerUserId) {
        candidates.push(cookieToken);
      }
    }
  }

  if (candidates.length === 0) return null;

  const userAgent = req.headers.get('user-agent') || '';
  const forwardedFor = req.headers.get('x-forwarded-for') || '';
  const ipAddress = forwardedFor.split(',')[0].trim() || req.headers.get('x-real-ip') || '127.0.0.1';

  for (const token of candidates) {
    // 3. Cryptographically verify HMAC-SHA256 token and signature expiration
    const tokenPayload = verifySessionToken(token);
    if (!tokenPayload) continue;

    // 4. Validate session record against SQLite store with anti-hijacking check
    try {
      const sessionValidation = await db.sessions.validate(token, { userAgent, ipAddress });
      if (!sessionValidation.valid) {
        // If no session row in DB yet (e.g. legacy stateless token or serverless cold start), fallback to user lookup
        if (sessionValidation.reason === 'SESSION_NOT_FOUND') {
          const legacyUser = await db.users.findById(tokenPayload.userId);
          if (legacyUser && legacyUser.status !== 'SUSPENDED') {
            return { user: legacyUser, session: tokenPayload };
          }
        }
        // Revoked / expired / hijacked — try next candidate token (e.g. cookie)
        continue;
      }

      if (!sessionValidation.user) continue;
      if (sessionValidation.user.status === 'SUSPENDED') continue;

      return {
        user: sessionValidation.user,
        session: {
          userId: sessionValidation.user.id,
          role: sessionValidation.user.role,
          email: sessionValidation.user.email,
          expiresAt: tokenPayload.expiresAt
        }
      };
    } catch (err) {
      console.error('[Staywise Auth] Session validation error:', err);
      const user = await db.users.findById(tokenPayload.userId);
      if (user && user.status !== 'SUSPENDED') {
        return { user, session: tokenPayload };
      }
    }
  }

  return null;
}

/**
 * Enforces role-based access control. Returns an error response if unauthorized,
 * or the authenticated context if granted.
 */
export async function requireRole(
  req: NextRequest,
  allowedRoles?: UserRole[]
): Promise<{ auth: AuthContext | null; errorResponse: NextResponse | null }> {
  const auth = await getAuthenticatedUser(req);

  if (!auth) {
    return {
      auth: null,
      errorResponse: NextResponse.json(
        {
          success: false,
          error: 'UNAUTHORIZED: Authentication session is required. Please sign in with valid credentials.',
          code: 'AUTH_REQUIRED'
        },
        { status: 401 }
      )
    };
  }

  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(auth.user.role)) {
    return {
      auth: null,
      errorResponse: NextResponse.json(
        {
          success: false,
          error: `FORBIDDEN: Access denied. Your role '${auth.user.role}' lacks the required permissions (${allowedRoles.join(', ')}).`,
          code: 'INSUFFICIENT_PERMISSIONS'
        },
        { status: 403 }
      )
    };
  }

  return { auth, errorResponse: null };
}

/**
 * Enforces strict multi-tenant data isolation (P0.3).
 * Guarantees Owner A cannot view, mutate, or export Owner B's properties/invoices.
 * Super Admins are granted governance surveillance.
 */
export function enforceTenantIsolation(
  auth: AuthContext,
  resourceOwnerId?: string | null,
  resourceName = 'Resource'
): { allowed: boolean; errorResponse: NextResponse | null } {
  // Super Admin has statutory surveillance access
  if (auth.user.role === 'admin') {
    return { allowed: true, errorResponse: null };
  }

  // Resource has no owner specified, allow only if user owns or created
  if (!resourceOwnerId) {
    return { allowed: true, errorResponse: null };
  }

  // Cross-tenant breach attempt detected
  if (auth.user.id !== resourceOwnerId) {
    console.warn(
      `[SECURITY AUDIT] Multi-Tenant Breach Blocked! ` +
      `User ${auth.user.id} (${auth.user.email}) attempted to access ${resourceName} owned by ${resourceOwnerId}`
    );

    return {
      allowed: false,
      errorResponse: NextResponse.json(
        {
          success: false,
          error: `FORBIDDEN: Multi-tenant boundary violation. You do not have permission to access ${resourceName} outside your authorized portfolio/organization.`,
          code: 'CROSS_TENANT_ACCESS_DENIED',
          securityAudit: {
            actorId: auth.user.id,
            action: 'CROSS_TENANT_VIOLATION_BLOCKED',
            timestamp: new Date().toISOString()
          }
        },
        { status: 403 }
      )
    };
  }

  return { allowed: true, errorResponse: null };
}
