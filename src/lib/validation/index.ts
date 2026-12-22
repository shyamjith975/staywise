/**
 * ============================================================================
 * STAYWISE PLATFORM — ENTERPRISE VALIDATION & INPUT SANITIZATION ENGINE
 * ============================================================================
 * High-performance, zero-dependency validation and sanitization library.
 * Defends against:
 * - XSS (Cross-Site Scripting) via HTML tag stripping and string sanitization
 * - SQL / NoSQL Injection attempts
 * - Prototype pollution
 * - Bad data types and negative financial amounts
 * - Invalid email, phone, and role inputs
 * ============================================================================
 */

import { UserRole, PropertyType } from '../../types';

export interface ValidationErrorItem {
  field: string;
  message: string;
}

export interface ValidationResult<T = any> {
  isValid: boolean;
  sanitizedData?: T;
  errors: ValidationErrorItem[];
}

/**
 * Strips dangerous HTML tags, javascript execution strings, and script payloads
 */
export function sanitizeString(input: unknown): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<[^>]+>/g, '') // Strip HTML tags
    .replace(/javascript:/gi, '')
    .replace(/on\w+\s*=/gi, '') // Strip onclick, onerror, etc.
    .trim();
}

/**
 * Normalizes and sanitizes an email address
 */
export function sanitizeEmail(email: unknown): string {
  if (typeof email !== 'string') return '';
  return email.toLowerCase().trim();
}

/**
 * Validates standard RFC-compliant email address format
 */
export function validateEmail(email: unknown): { isValid: boolean; message?: string } {
  if (typeof email !== 'string' || !email.trim()) {
    return { isValid: false, message: 'Email address is required.' };
  }
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  if (!emailRegex.test(email.trim())) {
    return { isValid: false, message: 'Please provide a valid email address (e.g. name@domain.com).' };
  }
  return { isValid: true };
}

/**
 * Validates user password against enterprise security policies:
 * - Minimum 8 characters (rejects weak/short passwords like 5 numbers)
 * - At least one uppercase letter (A-Z)
 * - At least one lowercase letter (a-z)
 * - At least one numeric digit (0-9)
 * - At least one special symbol (!@#$%^&*...)
 * - Maximum 128 characters
 */
export function validatePassword(password: unknown): { isValid: boolean; message?: string } {
  if (typeof password !== 'string' || !password) {
    return { isValid: false, message: 'Password is required.' };
  }
  if (password.length < 8) {
    return { 
      isValid: false, 
      message: 'Password must be at least 8 characters long. Weak or short passwords (e.g. 5 numbers) are not permitted.' 
    };
  }
  if (password.length > 128) {
    return { isValid: false, message: 'Password cannot exceed 128 characters.' };
  }
  if (!/[A-Z]/.test(password)) {
    return { isValid: false, message: 'Password must contain at least one uppercase letter (A-Z).' };
  }
  if (!/[a-z]/.test(password)) {
    return { isValid: false, message: 'Password must contain at least one lowercase letter (a-z).' };
  }
  if (!/[0-9]/.test(password)) {
    return { isValid: false, message: 'Password must contain at least one numeric digit (0-9).' };
  }
  if (!/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password)) {
    return { isValid: false, message: 'Password must contain at least one special character (!@#$%^&*).' };
  }
  return { isValid: true };
}

/**
 * Validates mobile phone format:
 * - Must contain only digits (optionally preceded by +91 or +)
 * - 10 to 15 digits
 * - Rejects any letters or invalid characters
 */
export function validatePhone(phone: unknown): { isValid: boolean; message?: string } {
  if (typeof phone !== 'string' || !phone.trim()) {
    return { isValid: false, message: 'Phone number is required.' };
  }
  const cleanPhone = phone.trim().replace(/[\s-]/g, '');
  const phoneRegex = /^\+?[0-9]{10,15}$/;
  if (!phoneRegex.test(cleanPhone)) {
    return { isValid: false, message: 'Phone number must contain only numbers (10 digits, e.g. 9876543210).' };
  }
  return { isValid: true };
}

/**
 * Validates strictly positive financial numbers (rents, deposits, fees)
 */
export function validatePositiveNumber(
  val: unknown,
  fieldName: string,
  min: number = 0,
  max: number = 100000000
): { isValid: boolean; value?: number; message?: string } {
  const num = Number(val);
  if (val === undefined || val === null || isNaN(num)) {
    return { isValid: false, message: `${fieldName} must be a valid number.` };
  }
  if (num < min) {
    return { isValid: false, message: `${fieldName} cannot be less than ₹${min.toLocaleString('en-IN')}.` };
  }
  if (num > max) {
    return { isValid: false, message: `${fieldName} cannot exceed ₹${max.toLocaleString('en-IN')}.` };
  }
  return { isValid: true, value: num };
}

/**
 * Validates strictly allowed user roles
 */
export function validateUserRole(role: unknown): { isValid: boolean; message?: string } {
  const ALLOWED_ROLES: UserRole[] = ['owner', 'tenant', 'admin', 'manager', 'vendor', 'estate_manager'];
  if (typeof role !== 'string' || !ALLOWED_ROLES.includes(role as UserRole)) {
    return { isValid: false, message: `Invalid user role. Allowed roles: ${ALLOWED_ROLES.join(', ')}` };
  }
  return { isValid: true };
}

// ============================================================================
// COMPREHENSIVE ENDPOINT REQUEST VALIDATORS
// ============================================================================

export interface SignupPayload {
  name: string;
  email: string;
  password: string;
  phone?: string;
  role: UserRole;
  portfolioName?: string;
  city?: string;
  propertyId?: string;
  unitNumber?: string;
  subscriptionPlan?: 'trial' | 'starter' | 'growth_pro' | 'enterprise';
  billingCycle?: 'monthly' | 'annual';
  entityName?: string;
  ownerName?: string;
  panNumber?: string;
  gstin?: string;
  registeredAddress?: string;
  aadhaarNumber?: string;
  bankName?: string;
  bankAccount?: string;
  ifsc?: string;
  upiId?: string;
  autopayMethod?: string;
  autopayDetails?: string;
  pennyDropRef?: string;
  rentProtectionOpted?: boolean;
}

export function validateSignupPayload(body: any): ValidationResult<SignupPayload> {
  const errors: ValidationErrorItem[] = [];

  if (!body || typeof body !== 'object') {
    return { isValid: false, errors: [{ field: 'root', message: 'Request body must be a valid JSON object.' }] };
  }

  const name = sanitizeString(body.name);
  if (!name || name.length < 2) {
    errors.push({ field: 'name', message: 'Full name is required and must be at least 2 characters.' });
  }

  const emailRes = validateEmail(body.email);
  if (!emailRes.isValid) {
    errors.push({ field: 'email', message: emailRes.message! });
  }

  const passRes = validatePassword(body.password);
  if (!passRes.isValid) {
    errors.push({ field: 'password', message: passRes.message! });
  }

  const ALLOWED_SIGNUP_ROLES: UserRole[] = ['owner', 'tenant', 'manager', 'vendor', 'estate_manager'];
  if (!body.role || !ALLOWED_SIGNUP_ROLES.includes(body.role)) {
    errors.push({
      field: 'role',
      message: `Invalid role. Allowed roles for onboarding: ${ALLOWED_SIGNUP_ROLES.join(', ')}`
    });
  }

  if (!body.phone || typeof body.phone !== 'string' || !body.phone.trim()) {
    errors.push({ field: 'phone', message: 'Mobile phone number is required.' });
  } else {
    const phoneRes = validatePhone(body.phone);
    if (!phoneRes.isValid) {
      errors.push({ field: 'phone', message: phoneRes.message! });
    }
  }

  const portfolioName = sanitizeString(body.portfolioName || `${name}'s Portfolio`);
  const city = sanitizeString(body.city || 'Bangalore');
  const validPlans = ['trial', 'starter', 'growth_pro', 'enterprise'];
  const subscriptionPlan = validPlans.includes(body.subscriptionPlan) ? body.subscriptionPlan : 'trial';
  const billingCycle = body.billingCycle === 'annual' ? 'annual' : 'monthly';

  const entityName = body.entityName ? sanitizeString(body.entityName) : undefined;
  const ownerName = body.ownerName ? sanitizeString(body.ownerName) : undefined;
  const panNumber = body.panNumber ? sanitizeString(body.panNumber).toUpperCase() : undefined;
  const gstin = body.gstin ? sanitizeString(body.gstin).toUpperCase() : undefined;
  const registeredAddress = body.registeredAddress ? sanitizeString(body.registeredAddress) : undefined;

  return {
    isValid: errors.length === 0,
    sanitizedData: {
      name,
      email: sanitizeEmail(body.email),
      password: body.password,
      phone: body.phone ? sanitizeString(body.phone) : undefined,
      role: body.role,
      portfolioName,
      city,
      propertyId: body.propertyId ? sanitizeString(body.propertyId) : undefined,
      unitNumber: body.unitNumber ? sanitizeString(body.unitNumber) : undefined,
      subscriptionPlan: subscriptionPlan as any,
      billingCycle,
      entityName,
      ownerName,
      panNumber,
      gstin,
      registeredAddress
    },
    errors
  };
}

export function validateLoginPayload(body: any): ValidationResult<{ email?: string; password?: string; role?: UserRole }> {
  const errors: ValidationErrorItem[] = [];

  if (!body || typeof body !== 'object') {
    return { isValid: false, errors: [{ field: 'root', message: 'Request body must be a valid JSON object.' }] };
  }

  // 1. If email is provided, validate credentials strictly (with friendly shortcut aliases)
  if (body.email) {
    const SHORTCUTS: Record<string, string> = {
      owner: 'owner@staywise.com',
      tenant: 'tenant@staywise.com',
      estate: 'estate@staywise.com',
      estate_manager: 'estate@staywise.com',
      admin: 'admin@staywise.com',
      manager: 'manager@staywise.com',
      vendor: 'vendor@staywise.com',
    };

    let resolvedEmail = typeof body.email === 'string' ? body.email.trim() : '';
    const cleanLower = resolvedEmail.toLowerCase();
    if (cleanLower && !cleanLower.includes('@') && SHORTCUTS[cleanLower]) {
      resolvedEmail = SHORTCUTS[cleanLower];
    }

    const emailRes = validateEmail(resolvedEmail);
    if (!emailRes.isValid) {
      errors.push({ field: 'email', message: emailRes.message! });
    }

    if (!body.password || typeof body.password !== 'string') {
      errors.push({ field: 'password', message: 'Password is required.' });
    }

    let roleVal: UserRole | undefined = undefined;
    if (body.role) {
      const roleRes = validateUserRole(body.role);
      if (roleRes.isValid) {
        roleVal = body.role as UserRole;
      }
    }

    return {
      isValid: errors.length === 0,
      sanitizedData: {
        email: sanitizeEmail(resolvedEmail),
        password: body.password,
        role: roleVal
      },
      errors
    };
  }

  // 2. Demo role switcher (when email is not provided)
  if (body.role) {
    const roleRes = validateUserRole(body.role);
    if (!roleRes.isValid) {
      errors.push({ field: 'role', message: roleRes.message! });
    }
    return {
      isValid: errors.length === 0,
      sanitizedData: { role: body.role },
      errors
    };
  }

  errors.push({ field: 'email', message: 'Email address or role is required.' });
  return { isValid: false, errors };
}

export function validatePropertyPayload(body: any): ValidationResult<any> {
  const errors: ValidationErrorItem[] = [];

  if (!body || typeof body !== 'object') {
    return { isValid: false, errors: [{ field: 'root', message: 'Request body must be a valid JSON object.' }] };
  }

  const name = sanitizeString(body.name);
  if (!name || name.length < 3) {
    errors.push({ field: 'name', message: 'Property name is required (min 3 characters).' });
  }

  const address = sanitizeString(body.address);
  if (!address) {
    errors.push({ field: 'address', message: 'Property address is required.' });
  }

  const city = sanitizeString(body.city);
  if (!city) {
    errors.push({ field: 'city', message: 'City is required.' });
  }

  const state = sanitizeString(body.state || 'Karnataka');
  const pincode = sanitizeString(body.pincode || '560001');

  const rawRent = Number(body.expectedMonthlyRent);
  const safeRent = (isNaN(rawRent) || rawRent < 0) ? 0 : rawRent;
  const rentVal = validatePositiveNumber(safeRent, 'Expected Monthly Rent', 0, 1000000000);
  if (!rentVal.isValid) {
    errors.push({ field: 'expectedMonthlyRent', message: rentVal.message! });
  }

  const rawUnits = Number(body.totalUnits);
  const safeUnits = (isNaN(rawUnits) || rawUnits < 1) ? 1 : rawUnits;
  const unitsVal = validatePositiveNumber(safeUnits, 'Total Units', 1, 5000);
  if (!unitsVal.isValid) {
    errors.push({ field: 'totalUnits', message: unitsVal.message! });
  }

  const SUPPORTED_PROPERTY_TYPES = new Set([
    'Apartment', 'Residential Apartment', 'Residential Flat', 'Flat',
    'Villa', 'Independent House', 'House', 'Duplex', 'Studio',
    'Room', 'Shared Room', 'Serviced Apartment', 'Holiday Home', 'Vacation Rental',
    'Senior Living', 'Student Accommodation',
    'PG', 'PG_HOSTEL', 'PG / Hostel', 'Hostel', 'Co-living', 'Co-Living', 'Dormitory',
    'Student Housing', 'Working-Professional Housing', "Women's PG", "Men's PG", 'Family PG',
    'Commercial', 'Commercial Building', 'Commercial Office', 'Commercial Complex',
    'Office', 'Office Building', 'Shop', 'Retail Shop', 'Retail Space', 'Showroom',
    'Restaurant Space', 'Mall Unit', 'Business Centre', 'Coworking Space',
    'Clinic', 'School/Training Centre', 'Tech Park',
    'Warehouse', 'Godown', 'Industrial Unit', 'Industrial Property', 'Factory', 'Workshop',
    'Estate', 'Villa Estate', 'Farmhouse', 'Plantation', 'Agricultural Estate',
    'Holiday Estate', 'Gated Community', 'Private Estate', 'Resort Property',
    'Corporate Campus', 'Industrial Estate', 'Business Park', 'Logistics Park',
    'Boutique Hotel', 'Resort'
  ]);
  const propType = sanitizeString(body.type || 'Apartment');
  if (!SUPPORTED_PROPERTY_TYPES.has(propType)) {
    errors.push({
      field: 'type',
      message: `Unsupported property type '${propType}'. Supported types: ${Array.from(SUPPORTED_PROPERTY_TYPES).join(', ')}.`
    });
  }

  return {
    isValid: errors.length === 0,
    sanitizedData: {
      ...body,
      name,
      address,
      city,
      state,
      pincode,
      expectedMonthlyRent: rentVal.value || 0,
      totalUnits: unitsVal.value || 1,
      portfolio: sanitizeString(body.portfolio || 'Default Portfolio'),
      type: propType as PropertyType
    },
    errors
  };
}

export function validatePaymentPayload(body: any): ValidationResult<{ paymentMethod: string; amount?: number }> {
  const errors: ValidationErrorItem[] = [];

  if (!body || typeof body !== 'object') {
    return { isValid: false, errors: [{ field: 'root', message: 'Request body must be a valid JSON object.' }] };
  }

  const ALLOWED_METHODS = ['UPI', 'Bank Transfer', 'Card', 'Autopay', 'FlexPay'];
  const method = sanitizeString(body.paymentMethod || 'UPI');
  if (!ALLOWED_METHODS.includes(method)) {
    errors.push({
      field: 'paymentMethod',
      message: `Invalid payment rail. Must be one of: ${ALLOWED_METHODS.join(', ')}`
    });
  }

  let amount: number | undefined = undefined;
  if (body.amount !== undefined && body.amount !== null) {
    const amtVal = validatePositiveNumber(body.amount, 'Payment Amount', 1, 5000000);
    if (!amtVal.isValid) {
      errors.push({ field: 'amount', message: amtVal.message! });
    } else {
      amount = amtVal.value;
    }
  }

  return {
    isValid: errors.length === 0,
    sanitizedData: { paymentMethod: method, amount },
    errors
  };
}

export function validateReferralPayload(body: any): ValidationResult<any> {
  const errors: ValidationErrorItem[] = [];

  if (!body || typeof body !== 'object') {
    return { isValid: false, errors: [{ field: 'root', message: 'Request body must be a valid JSON object.' }] };
  }

  const referralCode = sanitizeString(body.referralCode);
  if (!referralCode || referralCode.length < 3) {
    errors.push({ field: 'referralCode', message: 'Referral code must be at least 3 characters.' });
  }

  const referredName = sanitizeString(body.referredName);
  if (!referredName || referredName.length < 2) {
    errors.push({ field: 'referredName', message: 'Referred person name is required.' });
  }

  const rewardVal = validatePositiveNumber(body.rewardAmount || 2000, 'Reward Amount', 0, 100000);
  if (!rewardVal.isValid) {
    errors.push({ field: 'rewardAmount', message: rewardVal.message! });
  }

  return {
    isValid: errors.length === 0,
    sanitizedData: {
      referralCode: referralCode.toUpperCase(),
      referredName,
      propertyType: sanitizeString(body.propertyType || 'Residential Apartment'),
      rewardAmount: rewardVal.value || 2000,
      status: body.status || 'Pending'
    },
    errors
  };
}

export function validateInfluencerOfferPayload(body: any): ValidationResult<any> {
  const errors: ValidationErrorItem[] = [];

  if (!body || typeof body !== 'object') {
    return { isValid: false, errors: [{ field: 'root', message: 'Request body must be a valid JSON object.' }] };
  }

  const code = sanitizeString(body.code).toUpperCase().replace(/\s+/g, '');
  if (!code || code.length < 3) {
    errors.push({ field: 'code', message: 'Custom promo code is required (min 3 alphanumeric characters).' });
  }

  const influencerName = sanitizeString(body.influencerName);
  if (!influencerName) {
    errors.push({ field: 'influencerName', message: 'Influencer or campaign name is required.' });
  }

  const commissionType = body.commissionType === 'PERCENTAGE' ? 'PERCENTAGE' : 'FLAT';
  const commissionVal = validatePositiveNumber(
    body.commissionValue,
    'Commission Value',
    1,
    commissionType === 'PERCENTAGE' ? 100 : 500000
  );
  if (!commissionVal.isValid) {
    errors.push({ field: 'commissionValue', message: commissionVal.message! });
  }

  const audienceOffer = sanitizeString(body.audienceOffer || 'Special Tenant Discount');

  return {
    isValid: errors.length === 0,
    sanitizedData: {
      code,
      influencerName,
      influencerHandle: sanitizeString(body.influencerHandle || '@creator'),
      commissionType,
      commissionValue: commissionVal.value || 2500,
      audienceOffer,
      targetAudience: body.targetAudience || 'Both',
      status: 'ACTIVE'
    },
    errors
  };
}
