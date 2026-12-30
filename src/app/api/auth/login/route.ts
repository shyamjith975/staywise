import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { validateLoginPayload } from '../../../../lib/validation';
import { 
  createSessionToken, 
  checkLoginLockout, 
  recordLoginFailure, 
  recordLoginSuccess 
} from '../../../../lib/security/auth';
import { secureJsonResponse } from '../../../../lib/security/mitmProtection';

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.json();

    // 1. Rigorous input validation & sanitization
    const validation = validateLoginPayload(rawBody);
    if (!validation.isValid) {
      return NextResponse.json(
        { 
          success: false, 
          error: validation.errors[0]?.message || 'Invalid login payload',
          validationErrors: validation.errors
        },
        { status: 400 }
      );
    }

    const { email, password, role } = validation.sanitizedData!;

    // 2. Progressive Brute-Force Account Lockout Check (P0.2)
    if (email) {
      const lockout = checkLoginLockout(email);
      if (lockout.isLocked) {
        return NextResponse.json(
          {
            success: false,
            error: `ACCOUNT_LOCKED: Too many consecutive failed login attempts. Account is locked for ${lockout.remainingMinutes} minutes to protect your assets. Please retry later or request a password reset.`,
            code: 'ACCOUNT_LOCKED',
            remainingMinutes: lockout.remainingMinutes
          },
          { status: 429 }
        );
      }
    }

    // 3. Authenticate
    let user = null;
    if (email && password) {
      user = await db.users.authenticate(email, password);
      if (!user) {
        const fail = recordLoginFailure(email);
        const warning = fail.isLocked
          ? 'Account has now been locked for 15 minutes due to 5 failed attempts.'
          : `${fail.remainingAttempts} attempts remaining before temporary account lockout.`;

        return NextResponse.json(
          { 
            success: false, 
            error: `Invalid email or password. ${warning}`,
            attemptsRemaining: fail.remainingAttempts,
            isLocked: fail.isLocked
          },
          { status: 401 }
        );
      }

      // Reset failed attempt counter on success
      recordLoginSuccess(email);

      // Strictly enforce selected login role tab (Owner tab = owners only, Tenant tab = tenants only)
      if (role && user.role !== role) {
        const roleLabels: Record<string, string> = {
          owner: 'Owner',
          tenant: 'Tenant',
          manager: 'Manager',
          vendor: 'Vendor',
          admin: 'Admin',
          estate_manager: 'Estate OS'
        };
        const actualLabel = roleLabels[user.role] || user.role;
        const selectedLabel = roleLabels[role] || role;
        return NextResponse.json(
          {
            success: false,
            code: 'ROLE_MISMATCH',
            error: `This account is registered as a ${actualLabel}, not a ${selectedLabel}. Please switch to the ${actualLabel} tab to sign in.`
          },
          { status: 403 }
        );
      }
    } else if (role) {
      // Role-based demo switcher: strictly map to canonical demo accounts
      // In strict production mode, unauthenticated demo switching is disallowed
      if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_LOGIN !== 'true') {
        return NextResponse.json(
          { success: false, error: 'Password authentication is strictly required in production.' },
          { status: 403 }
        );
      }

      const CANONICAL_DEMO_EMAILS: Record<string, string> = {
        owner: 'owner@staywise.com',
        tenant: 'tenant@staywise.com',
        manager: 'manager@staywise.com',
        vendor: 'vendor@staywise.com',
        admin: 'admin@staywise.com',
        estate_manager: 'estate@staywise.com'
      };
      const canonicalEmail = CANONICAL_DEMO_EMAILS[role];
      if (canonicalEmail) {
        user = await db.users.findByEmail(canonicalEmail);
      }
      if (!user) {
        const allUsers = await db.users.findMany();
        user = allUsers.find(u => u.role === role) || null;
      }
    }

    if (!user) {
      return NextResponse.json(
        { success: false, error: 'User account not found' },
        { status: 404 }
      );
    }

    if (user.role === 'estate_manager') {
      return NextResponse.json(
        {
          success: false,
          code: 'PHASE_2_DISABLED',
          error: 'Estate OS login is temporarily disabled and will be available in Phase 2.'
        },
        { status: 403 }
      );
    }

    if (user.status === 'SUSPENDED') {
      return NextResponse.json(
        { success: false, error: 'ACCOUNT_SUSPENDED: This account has been suspended by an administrator.', code: 'ACCOUNT_SUSPENDED' },
        { status: 403 }
      );
    }

    // 4. Generate HMAC-SHA256 authenticated session token
    const session = createSessionToken(user.id, user.role, user.email);

    // 5. Persist authoritative session in SQLite database with client fingerprinting
    const userAgent = req.headers.get('user-agent') || '';
    const forwardedFor = req.headers.get('x-forwarded-for') || '';
    const ipAddress = forwardedFor.split(',')[0].trim() || req.headers.get('x-real-ip') || '127.0.0.1';

    try {
      await db.sessions.create({
        userId: user.id,
        token: session.token,
        userAgent,
        ipAddress,
        expiresInHours: 48
      });
    } catch (sessionErr) {
      console.warn('[Staywise Auth] Session persistence warning:', sessionErr);
    }

    // 6. Construct response with HTTP-only session cookie & SHA-256 MITM protection
    const response = secureJsonResponse({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        roleLabel: user.roleLabel,
        avatar: user.avatar,
        title: user.title,
        description: user.description,
        twoFactorEnabled: user.twoFactorEnabled || false
      },
      token: session.token,
      expiresAt: session.expiresAt
    });

    const isHttps = req.nextUrl.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https';
    response.cookies.set({
      name: 'staywise_token',
      value: session.token,
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      path: '/',
      maxAge: 48 * 60 * 60 // 48 hours
    });

    return response;
  } catch (error) {
    console.error('[API /api/auth/login] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error during authentication' },
      { status: 500 }
    );
  }
}
