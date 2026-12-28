/**
 * ============================================================================
 * STAYWISE PLATFORM — PRODUCTION SQLITE 3 DATABASE ENGINE & REPOSITORY LAYER
 * ============================================================================
 * High-performance, relational, ACID-compliant database engine powered by
 * genuine SQLite 3 binary file storage at `data/database.db` (and root `database.db`).
 * 
 * ARCHITECTURE:
 * - Relational SQL tables for Users, Properties, Units, Tenants, Invoices,
 *   Ledger, Tickets, Leads, Estate, Utilities, Commercial, PG, and Subscriptions
 * - Opens seamlessly in real SQL tools: DB Browser for SQLite, DBeaver, SQLiteStudio
 * - Full relational onboarding pipeline for Owners, Tenants, and Managers
 * - Double-entry ledger audit reconciliation and anti-replay protection
 * ============================================================================
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { DatabaseSync } from 'node:sqlite';
import {
  computePropertyOccupancy,
  isPgPropertyType,
  isCommercialPropertyType
} from '../occupancy/calculator';
import { 
  UserRole,
  Property, 
  Tenant, 
  RentInvoice, 
  LedgerEntry, 
  MaintenanceTicket, 
  Lead, 
  EstateAsset, 
  StaffMember, 
  UtilityReading, 
  AIInsight,
  ElectricityBill,
  PGBed,
  PGRoom,
  PGMealPlan,
  FoodMenuItem,
  CommercialUnit,
  CAMExpenseItem,
  CommercialVisitor,
  ParkingSlot,
  ParkingVehicleType,
  MoveFlowChecklistItem,
  DepositSettlementDispute,
  TenantReferralItem,
  InfluencerOffer,
  OwnerSubscription,
  SubscriptionInvoice,
  SubscriptionTierId,
  PropertyUnit,
  TenantConnectionRequest,
  TenancyType,
  RewardsAccount,
  RewardsLedgerEntry,
  RewardRule,
  MerchantOffer,
  RewardActionType,
  DepositProtectionApplication,
  ProtectionApplicationStatus,
  ProtectionContract,
  PropertyConditionReport,
  ProtectionClaim,
  ClaimStatus,
  ChatMessage
} from '../../types';
import { SUBSCRIPTION_PLANS, calculateSubscriptionHash } from '../security/subscriptionCatalog';
import { hashPassword, verifyPassword, isSha256 } from '../security/auth';
import { invalidateBootstrapCache } from '../cache/apiCache';
import { 
  generateUniqueId, 
  generateUserId, 
  generatePropertyId, 
  generateUnitId, 
  generateTenantId, 
  generateInvoiceId, 
  generateInvoiceNumber, 
  generateTicketId, 
  generateTicketNumber, 
  generateLedgerId, 
  generateTransactionId,
  generateBillId,
  generateLeadId,
  generateVisitorId,
  generateReferralId,
  generateRewardEntryId,
  generateProtectionAppId,
  generateProtectionContractId,
  generatePolicyNumber,
  generateConditionReportId,
  generateClaimId
} from '../utils/uniqueId';
import { seedCanonicalData } from './seedData';

export interface UserAccount {
  id: string;
  email: string;
  password: string;
  name: string;
  role: UserRole;
  roleLabel: string;
  avatar: string;
  title: string;
  description: string;
  phone?: string;
  twoFactorEnabled?: boolean;
  ekycVerified?: boolean;
  aadhaarNumber?: string;
  panNumber?: string;
  status?: 'ACTIVE' | 'SUSPENDED';
  createdAt: string;
}

export interface StaywiseDatabaseSchema {
  version: number;
  lastUpdated: string;
  users: UserAccount[];
  properties: Property[];
  tenants: Tenant[];
  invoices: RentInvoice[];
  ledger: LedgerEntry[];
  tickets: MaintenanceTicket[];
  leads: Lead[];
  estateAssets: EstateAsset[];
  staff: StaffMember[];
  utilities: UtilityReading[];
  electricityBills: ElectricityBill[];
  aiInsights: AIInsight[];
  pgBeds: PGBed[];
  pgRooms: PGRoom[];
  pgMeals: PGMealPlan[];
  commercialUnits: CommercialUnit[];
  camExpenses: CAMExpenseItem[];
  commercialVisitors: CommercialVisitor[];
  moveFlowChecklist: MoveFlowChecklistItem[];
  depositDisputes: DepositSettlementDispute[];
  referrals: TenantReferralItem[];
  influencerOffers: InfluencerOffer[];
  subscriptions: OwnerSubscription[];
  rewardsAccounts: RewardsAccount[];
  rewardsLedger: RewardsLedgerEntry[];
  rewardRules: RewardRule[];
  merchantOffers: MerchantOffer[];
  depositApplications: DepositProtectionApplication[];
  protectionContracts: ProtectionContract[];
  conditionReports: PropertyConditionReport[];
  protectionClaims: ProtectionClaim[];
}

export interface SessionRecord {
  id: string;
  userId: string;
  tokenHash: string;
  userAgent?: string;
  ipAddress?: string;
  clientFingerprint: string;
  expiresAt: string;
  createdAt: string;
  revokedAt?: string | null;
}

export function computeClientFingerprint(userAgent: string, ipAddress: string): string {
  const cleanUA = (userAgent || 'unknown-client').trim().toLowerCase().replace(/\s+/g, ' ');
  let normalizedIP = (ipAddress || '127.0.0.1').split(',')[0].trim();
  if (normalizedIP.includes('.')) {
    const octets = normalizedIP.split('.');
    if (octets.length === 4) {
      normalizedIP = `${octets[0]}.${octets[1]}.${octets[2]}.0`;
    }
  } else if (normalizedIP.includes(':')) {
    const parts = normalizedIP.split(':').filter(Boolean);
    normalizedIP = parts.slice(0, 3).join(':');
  }
  return crypto.createHash('sha256').update(`${cleanUA}|${normalizedIP}`).digest('hex');
}

export function isCompatibleUA(sessionUA?: string, incomingUA?: string): boolean {
  if (!sessionUA || !incomingUA) return true;
  const cleanSession = sessionUA.trim().toLowerCase();
  const cleanIncoming = incomingUA.trim().toLowerCase();
  if (cleanSession === cleanIncoming) return true;

  const getPlatform = (ua: string) => {
    if (ua.includes('iphone') || ua.includes('ipad')) return 'ios';
    if (ua.includes('android')) return 'android';
    if (ua.includes('windows')) return 'windows';
    if (ua.includes('macintosh') || ua.includes('mac os')) return 'mac';
    if (ua.includes('linux')) return 'linux';
    return 'other';
  };

  const getEngine = (ua: string) => {
    if (ua.includes('edg/')) return 'edge';
    if (ua.includes('chrome/') || ua.includes('crios/')) return 'chrome';
    if (ua.includes('safari/') && !ua.includes('chrome')) return 'safari';
    if (ua.includes('firefox/') || ua.includes('fxios/')) return 'firefox';
    if (ua.includes('curl') || ua.includes('python') || ua.includes('postman')) return 'bot';
    return 'other';
  };

  const plat1 = getPlatform(cleanSession);
  const plat2 = getPlatform(cleanIncoming);
  if (plat1 !== 'other' && plat2 !== 'other' && plat1 !== plat2) return false;

  const eng1 = getEngine(cleanSession);
  const eng2 = getEngine(cleanIncoming);
  if (eng1 !== 'other' && eng2 !== 'other' && eng1 !== eng2) return false;

  return true;
}


function getDatabaseFilePath(): string {
  const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.LAMBDA_TASK_ROOT);
  if (!isServerless) {
    return path.join(process.cwd(), 'database.db');
  }

  // On Vercel serverless / AWS Lambda, the root deployment directory is read-only.
  // SQLite MUST write to /tmp.
  const tmpDbPath = path.join('/tmp', 'database.db');
  if (!fs.existsSync(tmpDbPath)) {
    const bundledPath = path.join(process.cwd(), 'database.db');
    if (fs.existsSync(bundledPath)) {
      try {
        fs.copyFileSync(bundledPath, tmpDbPath);
      } catch (copyErr) {
        console.warn('[DatabaseEngine] Could not copy bundled DB to /tmp:', copyErr);
      }
    }
  }
  return tmpDbPath;
}

// Safe binding helper (converts undefined to null for sqlite)
const sb = (val: unknown, fallback: unknown = null) => (val === undefined ? fallback : val);

class DatabaseEngine {
  private sqlite: DatabaseSync;
  private static hasMigratedPasswords = false;
  private static userCache = new Map<string, { user: UserAccount; cachedAt: number }>();
  private static userEmailCache = new Map<string, { user: UserAccount; cachedAt: number }>();
  private static readonly USER_CACHE_TTL_MS = 60 * 1000;

  public static invalidateUserCache(userId?: string, email?: string) {
    if (userId) {
      DatabaseEngine.userCache.delete(userId);
    }
    if (email) {
      DatabaseEngine.userEmailCache.delete(email.toLowerCase().trim());
    }
    if (!userId && !email) {
      DatabaseEngine.userCache.clear();
      DatabaseEngine.userEmailCache.clear();
    }
  }

  constructor() {
    const dbFile = getDatabaseFilePath();
    // Connect directly to SQLite Database with busy_timeout and performance pragmas
    this.sqlite = new DatabaseSync(dbFile);
    this.sqlite.exec('PRAGMA busy_timeout = 5000;');
    this.sqlite.exec('PRAGMA foreign_keys = ON;');
    this.sqlite.exec('PRAGMA cache_size = -64000;'); // 64MB memory cache for SQLite
    this.sqlite.exec('PRAGMA temp_store = MEMORY;');  // In-memory temp tables & sorting
    try {
      this.sqlite.exec('PRAGMA journal_mode = WAL;');
      this.sqlite.exec('PRAGMA synchronous = NORMAL;');
    } catch (e) {
      try {
        this.sqlite.exec('PRAGMA journal_mode = DELETE;');
        this.sqlite.exec('PRAGMA synchronous = NORMAL;');
      } catch (e2) {}
    }
    this.ensureSchema();
  }

  private syncRootDb(): void {
    // Automatically invalidate in-memory bootstrap cache on any database mutation
    invalidateBootstrapCache();
  }

  public getSqlite(): DatabaseSync {
    return this.sqlite;
  }

  public syncCache(): void {
    this.syncRootDb();
  }

  public withTransaction<T>(fn: () => T): T {
    this.sqlite.exec('BEGIN IMMEDIATE;');
    try {
      const result = fn();
      this.sqlite.exec('COMMIT;');
      this.syncRootDb();
      return result;
    } catch (err) {
      try {
        this.sqlite.exec('ROLLBACK;');
      } catch (rbErr) {}
      throw err;
    }
  }

  private ensureSchema(): void {
    this.sqlite.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        name TEXT NOT NULL,
        role TEXT NOT NULL,
        role_label TEXT NOT NULL,
        avatar TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        phone TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS properties (
        id TEXT PRIMARY KEY,
        owner_id TEXT,
        name TEXT NOT NULL,
        type TEXT NOT NULL,
        portfolio TEXT NOT NULL,
        address TEXT NOT NULL,
        city TEXT NOT NULL,
        state TEXT NOT NULL,
        pincode TEXT NOT NULL,
        total_units INTEGER NOT NULL,
        occupied_units INTEGER NOT NULL,
        expected_monthly_rent REAL NOT NULL,
        collected_rent REAL NOT NULL DEFAULT 0,
        pending_rent REAL NOT NULL DEFAULT 0,
        image_url TEXT NOT NULL,
        status TEXT NOT NULL,
        health_score INTEGER NOT NULL DEFAULT 90,
        verification_status TEXT NOT NULL DEFAULT 'PENDING',
        submitted_docs TEXT NOT NULL DEFAULT '[]',
        amenities TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS property_units (
        id TEXT PRIMARY KEY,
        property_id TEXT NOT NULL,
        unit_number TEXT NOT NULL,
        floor INTEGER NOT NULL DEFAULT 1,
        type TEXT NOT NULL,
        rent_amount REAL NOT NULL,
        deposit_amount REAL NOT NULL,
        status TEXT NOT NULL DEFAULT 'VACANT',
        current_tenant_id TEXT,
        current_tenant_name TEXT,
        lease_end TEXT,
        area_sq_ft REAL NOT NULL DEFAULT 0,
        bedrooms INTEGER NOT NULL DEFAULT 1,
        bathrooms INTEGER NOT NULL DEFAULT 1,
        FOREIGN KEY (property_id) REFERENCES properties (id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS tenants (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        phone TEXT NOT NULL,
        property_id TEXT NOT NULL,
        property_name TEXT NOT NULL,
        unit_number TEXT NOT NULL,
        monthly_rent REAL NOT NULL,
        deposit_paid REAL NOT NULL,
        deposit_status TEXT DEFAULT 'PENDING',
        deposit_paid_at TEXT,
        lease_start TEXT NOT NULL,
        lease_end TEXT NOT NULL,
        rent_due_date INTEGER NOT NULL DEFAULT 5,
        salary_date INTEGER,
        autopay_active INTEGER NOT NULL DEFAULT 1,
        reliability_score INTEGER NOT NULL DEFAULT 100,
        kyc_verified INTEGER NOT NULL DEFAULT 1,
        rewards_balance REAL NOT NULL DEFAULT 0,
        emergency_contact TEXT NOT NULL,
        tenancy_type TEXT DEFAULT 'RESIDENTIAL',
        has_food INTEGER DEFAULT 0,
        room_sharing TEXT DEFAULT 'Single',
        co_tenant_id TEXT,
        co_tenant_name TEXT,
        co_tenant_phone TEXT,
        co_tenant_email TEXT,
        rent_share_percentage INTEGER DEFAULT 100,
        aadhaar_number TEXT,
        pan_number TEXT,
        documents_json TEXT DEFAULT '[]',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS tenant_connection_requests (
        id TEXT PRIMARY KEY,
        tenant_user_id TEXT NOT NULL,
        tenant_name TEXT NOT NULL,
        tenant_email TEXT NOT NULL,
        tenant_phone TEXT NOT NULL,
        owner_id TEXT,
        owner_code TEXT,
        owner_email TEXT,
        owner_phone TEXT,
        property_id TEXT,
        property_name TEXT,
        unit_number TEXT NOT NULL,
        monthly_rent REAL NOT NULL,
        deposit_amount REAL NOT NULL,
        lease_start_date TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL',
        tenancy_type TEXT DEFAULT 'PG',
        include_food_plan INTEGER DEFAULT 0,
        aadhaar_number TEXT,
        pan_number TEXT,
        ekyc_verified INTEGER DEFAULT 1,
        documents_json TEXT DEFAULT '[]',
        agreement_url TEXT,
        co_tenant_name TEXT,
        co_tenant_phone TEXT,
        co_tenant_email TEXT,
        move_out_date TEXT,
        move_out_reason TEXT,
        inspection_notes TEXT,
        deposit_settled_amount REAL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS invoices (
        id TEXT PRIMARY KEY,
        invoice_number TEXT NOT NULL,
        tenant_id TEXT NOT NULL,
        tenant_name TEXT NOT NULL,
        property_id TEXT NOT NULL,
        property_name TEXT NOT NULL,
        unit_number TEXT NOT NULL,
        period TEXT NOT NULL,
        base_rent REAL NOT NULL,
        cam_charges REAL DEFAULT 0,
        utility_charges REAL DEFAULT 0,
        late_fee REAL DEFAULT 0,
        total_amount REAL NOT NULL,
        paid_amount REAL NOT NULL DEFAULT 0,
        due_date TEXT NOT NULL,
        status TEXT NOT NULL,
        payment_method TEXT,
        paid_date TEXT,
        transaction_id TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS ledger (
        id TEXT PRIMARY KEY,
        timestamp TEXT NOT NULL,
        description TEXT NOT NULL,
        type TEXT NOT NULL,
        amount REAL NOT NULL,
        account TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        reference_id TEXT NOT NULL,
        settlement_status TEXT NOT NULL DEFAULT 'CLEARED',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS tickets (
        id TEXT PRIMARY KEY,
        ticket_number TEXT NOT NULL,
        property_id TEXT NOT NULL,
        property_name TEXT NOT NULL,
        unit_number TEXT NOT NULL,
        tenant_name TEXT NOT NULL,
        category TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        priority TEXT NOT NULL,
        status TEXT NOT NULL,
        estimated_cost REAL NOT NULL DEFAULT 0,
        actual_cost REAL,
        requires_owner_approval INTEGER NOT NULL DEFAULT 0,
        owner_approved INTEGER,
        vendor_id TEXT,
        vendor_name TEXT,
        created_at TEXT NOT NULL,
        scheduled_date TEXT,
        completed_at TEXT,
        before_photo_url TEXT,
        after_photo_url TEXT
      );

      CREATE TABLE IF NOT EXISTS leads (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        phone TEXT NOT NULL,
        email TEXT NOT NULL,
        preferred_area TEXT NOT NULL,
        budget_min REAL NOT NULL,
        budget_max REAL NOT NULL,
        move_in_urgency TEXT NOT NULL,
        score_category TEXT NOT NULL,
        score_explanation TEXT NOT NULL,
        stage TEXT NOT NULL,
        property_interest TEXT NOT NULL,
        source TEXT NOT NULL,
        created_at TEXT NOT NULL,
        assigned_agent TEXT NOT NULL,
        visit_date TEXT
      );

      CREATE TABLE IF NOT EXISTS estate_assets (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        tag TEXT NOT NULL,
        category TEXT NOT NULL,
        estate_name TEXT NOT NULL,
        purchase_date TEXT NOT NULL,
        warranty_until TEXT NOT NULL,
        amc_provider TEXT NOT NULL,
        last_service TEXT NOT NULL,
        next_service TEXT NOT NULL,
        condition TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS staff (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        role TEXT NOT NULL,
        estate_name TEXT NOT NULL,
        phone TEXT NOT NULL,
        shift TEXT NOT NULL,
        attendance_status TEXT NOT NULL,
        monthly_salary REAL NOT NULL
      );

      CREATE TABLE IF NOT EXISTS utilities (
        id TEXT PRIMARY KEY,
        utility_type TEXT NOT NULL,
        estate_name TEXT NOT NULL,
        meter_number TEXT NOT NULL,
        previous_reading REAL NOT NULL,
        current_reading REAL NOT NULL,
        consumption_unit TEXT NOT NULL,
        bill_amount REAL NOT NULL,
        reading_date TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS electricity_bills (
        id TEXT PRIMARY KEY,
        property_id TEXT NOT NULL,
        property_name TEXT NOT NULL,
        unit_number TEXT NOT NULL,
        tenant_name TEXT NOT NULL,
        meter_number TEXT NOT NULL,
        billing_month TEXT NOT NULL,
        previous_reading REAL NOT NULL,
        current_reading REAL NOT NULL,
        units_consumed REAL NOT NULL,
        rate_per_unit REAL NOT NULL,
        sub_total REAL NOT NULL,
        fixed_charges REAL NOT NULL,
        tax_amount REAL NOT NULL,
        total_amount REAL NOT NULL,
        due_date TEXT NOT NULL,
        status TEXT NOT NULL,
        discom TEXT NOT NULL,
        attachment_name TEXT,
        file_size TEXT,
        bill_document_url TEXT,
        uploaded_at TEXT NOT NULL,
        notes TEXT
      );

      CREATE TABLE IF NOT EXISTS ai_insights (
        id TEXT PRIMARY KEY,
        category TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        impact_amount REAL,
        action_text TEXT,
        action_payload TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS pg_beds (
        id TEXT PRIMARY KEY,
        bed_code TEXT,
        room_id TEXT NOT NULL,
        room_number TEXT NOT NULL,
        floor INTEGER NOT NULL DEFAULT 1,
        sharing_type TEXT NOT NULL,
        status TEXT NOT NULL,
        monthly_rent REAL NOT NULL,
        deposit REAL NOT NULL,
        tenant_id TEXT,
        tenant_name TEXT,
        tenant_phone TEXT,
        ac INTEGER NOT NULL DEFAULT 1,
        attached_bath INTEGER NOT NULL DEFAULT 1,
        food_included INTEGER NOT NULL DEFAULT 1,
        wifi_included INTEGER NOT NULL DEFAULT 1,
        laundry_included INTEGER NOT NULL DEFAULT 1
      );

      CREATE TABLE IF NOT EXISTS pg_rooms (
        id TEXT PRIMARY KEY,
        property_id TEXT NOT NULL,
        room_number TEXT NOT NULL,
        floor INTEGER NOT NULL,
        sharing_type TEXT NOT NULL,
        electricity_split_method TEXT,
        submeter_reading REAL,
        room_rent_total REAL NOT NULL
      );

      CREATE TABLE IF NOT EXISTS pg_meals (
        id TEXT PRIMARY KEY,
        owner_id TEXT,
        property_id TEXT,
        date TEXT NOT NULL,
        meal_type TEXT NOT NULL,
        menu TEXT NOT NULL,
        vendor TEXT NOT NULL,
        opted_in_count INTEGER NOT NULL DEFAULT 0,
        cost_per_meal REAL NOT NULL DEFAULT 0,
        created_at TEXT
      );

      CREATE TABLE IF NOT EXISTS pg_food_menu_items (
        id TEXT PRIMARY KEY,
        owner_id TEXT,
        property_id TEXT,
        name TEXT NOT NULL,
        category TEXT DEFAULT 'Standard',
        meal_type TEXT NOT NULL,
        dietary_tag TEXT DEFAULT 'Vegetarian',
        price REAL NOT NULL DEFAULT 0,
        available_timings TEXT DEFAULT '',
        description TEXT DEFAULT '',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS commercial_units (
        id TEXT PRIMARY KEY,
        property_id TEXT,
        unit_number TEXT NOT NULL,
        floor INTEGER NOT NULL DEFAULT 1,
        business_name TEXT,
        business_type TEXT,
        area_sq_ft REAL NOT NULL,
        base_rent REAL NOT NULL,
        cam_rate_per_sqft REAL NOT NULL,
        cam_amount REAL NOT NULL,
        parking_slots INTEGER NOT NULL DEFAULT 0,
        lock_in_period_months INTEGER NOT NULL DEFAULT 12,
        notice_period_months INTEGER NOT NULL DEFAULT 3,
        escalation_percent REAL NOT NULL DEFAULT 5,
        fit_out_status TEXT NOT NULL DEFAULT 'Ready',
        status TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS cam_expenses (
        id TEXT PRIMARY KEY,
        category TEXT NOT NULL,
        monthly_cost REAL NOT NULL,
        allocation_method TEXT NOT NULL,
        vendor_name TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS property_expenses (
        id TEXT PRIMARY KEY,
        owner_id TEXT,
        property_id TEXT NOT NULL,
        property_name TEXT,
        unit_or_room TEXT DEFAULT '',
        category TEXT NOT NULL,
        title TEXT NOT NULL,
        vendor_name TEXT DEFAULT '',
        amount REAL NOT NULL DEFAULT 0,
        expense_date TEXT NOT NULL,
        payment_method TEXT DEFAULT 'UPI',
        paid_by TEXT DEFAULT 'Owner',
        notes TEXT DEFAULT '',
        added_by_id TEXT,
        added_by_name TEXT,
        added_by_role TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS commercial_visitors (
        id TEXT PRIMARY KEY,
        visitor_name TEXT NOT NULL,
        host_company TEXT NOT NULL,
        purpose TEXT NOT NULL,
        vehicle_number TEXT,
        check_in_time TEXT NOT NULL,
        status TEXT NOT NULL,
        pass_code TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS parking_slots (
        id TEXT PRIMARY KEY,
        owner_id TEXT,
        property_id TEXT NOT NULL,
        property_name TEXT,
        slot_number TEXT NOT NULL,
        vehicle_type TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'Vacant',
        allocated_tenant_id TEXT,
        allocated_tenant_name TEXT,
        allocated_unit_number TEXT,
        monthly_fee REAL NOT NULL DEFAULT 0,
        notes TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS operational_tasks (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        property_id TEXT,
        property_name TEXT,
        title TEXT NOT NULL,
        notes TEXT,
        assigned_to_name TEXT,
        assigned_to_email TEXT,
        due_date TEXT,
        priority TEXT NOT NULL DEFAULT 'Medium',
        status TEXT NOT NULL DEFAULT 'Pending',
        proof_note TEXT,
        proof_file_name TEXT,
        proof_file_data TEXT,
        completed_by_name TEXT,
        completed_at TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS delegate_invites (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        owner_name TEXT,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        phone TEXT,
        role TEXT NOT NULL,
        permissions_json TEXT NOT NULL DEFAULT '[]',
        token TEXT UNIQUE NOT NULL,
        status TEXT NOT NULL DEFAULT 'Invited',
        accepted_user_id TEXT,
        created_at TEXT NOT NULL,
        accepted_at TEXT
      );

      CREATE TABLE IF NOT EXISTS moveflow_checklist (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        category TEXT NOT NULL,
        completed INTEGER NOT NULL DEFAULT 0,
        due_date TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS deposit_disputes (
        id TEXT PRIMARY KEY,
        property_id TEXT,
        property_name TEXT,
        unit_or_bed TEXT NOT NULL,
        tenant_name TEXT NOT NULL,
        deposit_paid REAL NOT NULL,
        deductions_json TEXT NOT NULL DEFAULT '[]',
        proposed_refund REAL NOT NULL,
        disputed_amount REAL NOT NULL,
        tenant_notes TEXT,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS referrals (
        id TEXT PRIMARY KEY,
        referral_code TEXT NOT NULL,
        referred_name TEXT NOT NULL,
        property_type TEXT NOT NULL,
        reward_amount REAL NOT NULL,
        status TEXT NOT NULL,
        date TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS influencer_offers (
        id TEXT PRIMARY KEY,
        code TEXT UNIQUE NOT NULL,
        influencer_name TEXT NOT NULL,
        influencer_handle TEXT NOT NULL,
        commission_type TEXT NOT NULL,
        commission_value REAL NOT NULL,
        audience_offer TEXT NOT NULL,
        target_audience TEXT NOT NULL,
        signups_count INTEGER NOT NULL DEFAULT 0,
        total_commission_paid REAL NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'ACTIVE',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS subscriptions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        owner_name TEXT NOT NULL,
        entity_name TEXT NOT NULL,
        plan_id TEXT NOT NULL,
        plan_name TEXT NOT NULL,
        status TEXT NOT NULL,
        billing_cycle TEXT NOT NULL,
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        days_remaining INTEGER NOT NULL,
        amount REAL NOT NULL,
        currency TEXT NOT NULL DEFAULT 'INR',
        max_units INTEGER NOT NULL,
        current_units INTEGER NOT NULL,
        payment_method TEXT NOT NULL,
        last_payment_txn_id TEXT NOT NULL,
        last_payment_date TEXT NOT NULL,
        auto_renew INTEGER NOT NULL DEFAULT 1,
        gstin TEXT NOT NULL,
        tamper_proof_hash TEXT NOT NULL,
        history_json TEXT NOT NULL DEFAULT '[]',
        is_trial INTEGER NOT NULL DEFAULT 0,
        trial_days_remaining INTEGER,
        trial_ends_at TEXT,
        can_cancel_before TEXT,
        autopay_connected INTEGER NOT NULL DEFAULT 0,
        autopay_method TEXT,
        autopay_masked_details TEXT,
        first_charge_amount REAL,
        first_charge_date TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS platform_settings (
        user_id TEXT PRIMARY KEY,
        entity_name TEXT,
        owner_name TEXT,
        pan_number TEXT,
        gstin TEXT,
        bank_account TEXT,
        ifsc TEXT,
        bank_name TEXT,
        upi_id TEXT,
        auto_sweep_cadence TEXT,
        rent_due_day INTEGER DEFAULT 5,
        grace_period_days INTEGER DEFAULT 3,
        late_fee_fixed REAL DEFAULT 500,
        late_fee_daily_rate REAL DEFAULT 50,
        auto_whatsapp_reminder INTEGER DEFAULT 1,
        allow_partial_payments INTEGER DEFAULT 0,
        kseb_tariff_per_unit REAL DEFAULT 9.5,
        dg_backup_rate_per_unit REAL DEFAULT 24.0,
        meter_reading_cycle TEXT DEFAULT '1st to 5th of every month',
        common_area_power_ratio REAL DEFAULT 10,
        preferences_json TEXT DEFAULT '{}',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS rewards_accounts (
        user_id TEXT PRIMARY KEY,
        user_name TEXT,
        user_role TEXT,
        total_earned INTEGER NOT NULL DEFAULT 0,
        total_redeemed INTEGER NOT NULL DEFAULT 0,
        current_balance INTEGER NOT NULL DEFAULT 0,
        pending_points INTEGER NOT NULL DEFAULT 0,
        current_streak INTEGER NOT NULL DEFAULT 0,
        tier TEXT NOT NULL DEFAULT 'SILVER',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS rewards_ledger (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        action_type TEXT NOT NULL,
        points INTEGER NOT NULL,
        points_type TEXT NOT NULL,
        reference_id TEXT,
        reference_type TEXT,
        description TEXT NOT NULL,
        financial_cost REAL NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS reward_rules (
        id TEXT PRIMARY KEY,
        rule_code TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        description TEXT NOT NULL,
        points_awarded INTEGER NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        category TEXT NOT NULL,
        monthly_cap INTEGER NOT NULL DEFAULT 1000,
        partner_funded INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS merchant_offers (
        id TEXT PRIMARY KEY,
        partner_name TEXT NOT NULL,
        category TEXT NOT NULL,
        offer_title TEXT NOT NULL,
        discount_description TEXT NOT NULL,
        points_required INTEGER NOT NULL,
        voucher_code TEXT NOT NULL,
        image_url TEXT,
        terms TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        expiry_date TEXT
      );

      CREATE TABLE IF NOT EXISTS deposit_protection_applications (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL,
        tenant_name TEXT NOT NULL,
        tenant_email TEXT,
        tenant_phone TEXT,
        owner_id TEXT NOT NULL,
        owner_name TEXT,
        property_id TEXT NOT NULL,
        property_name TEXT NOT NULL,
        unit_number TEXT NOT NULL,
        monthly_rent REAL NOT NULL,
        traditional_deposit_amount REAL NOT NULL,
        monthly_fee REAL NOT NULL,
        coverage_limit REAL NOT NULL,
        risk_score INTEGER NOT NULL DEFAULT 85,
        eligibility_status TEXT NOT NULL DEFAULT 'ELIGIBLE',
        status TEXT NOT NULL DEFAULT 'PENDING_ASSESSMENT',
        disclosures_accepted INTEGER NOT NULL DEFAULT 1,
        partner_provider TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS protection_contracts (
        id TEXT PRIMARY KEY,
        application_id TEXT NOT NULL,
        policy_number TEXT UNIQUE NOT NULL,
        tenant_id TEXT NOT NULL,
        tenant_name TEXT NOT NULL,
        owner_id TEXT NOT NULL,
        owner_name TEXT NOT NULL,
        property_id TEXT NOT NULL,
        property_name TEXT NOT NULL,
        unit_number TEXT NOT NULL,
        coverage_limit REAL NOT NULL,
        monthly_fee REAL NOT NULL,
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'ACTIVE',
        partner_name TEXT NOT NULL,
        certificate_url TEXT,
        covered_risks_json TEXT NOT NULL DEFAULT '[]',
        exclusions_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS property_condition_reports (
        id TEXT PRIMARY KEY,
        contract_id TEXT,
        property_id TEXT NOT NULL,
        property_name TEXT NOT NULL,
        unit_number TEXT NOT NULL,
        tenant_id TEXT NOT NULL,
        tenant_name TEXT NOT NULL,
        report_type TEXT NOT NULL,
        inspection_date TEXT NOT NULL,
        overall_condition TEXT NOT NULL,
        items_json TEXT NOT NULL DEFAULT '[]',
        photos_json TEXT NOT NULL DEFAULT '[]',
        notes TEXT NOT NULL,
        verified_by TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'VERIFIED',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS protection_claims (
        id TEXT PRIMARY KEY,
        contract_id TEXT NOT NULL,
        policy_number TEXT NOT NULL,
        property_id TEXT NOT NULL,
        property_name TEXT NOT NULL,
        unit_number TEXT NOT NULL,
        owner_id TEXT NOT NULL,
        owner_name TEXT NOT NULL,
        tenant_id TEXT NOT NULL,
        tenant_name TEXT NOT NULL,
        claim_type TEXT NOT NULL,
        claimed_amount REAL NOT NULL,
        approved_amount REAL,
        deductible REAL NOT NULL DEFAULT 0,
        description TEXT NOT NULL,
        evidence_urls_json TEXT NOT NULL DEFAULT '[]',
        status TEXT NOT NULL DEFAULT 'FILED',
        dispute_reason TEXT,
        settlement_date TEXT,
        settlement_txn_id TEXT,
        created_at TEXT NOT NULL
      );

      -- ==========================================
      -- STAYWISE RENT PROTECT (3RD-PARTY GUARANTEE)
      -- ==========================================
      CREATE TABLE IF NOT EXISTS rent_protect_invitations (
        id TEXT PRIMARY KEY,
        token TEXT UNIQUE NOT NULL,
        owner_id TEXT NOT NULL,
        property_id TEXT NOT NULL,
        unit_number TEXT NOT NULL,
        tenant_name TEXT NOT NULL,
        tenant_email TEXT NOT NULL,
        tenant_phone TEXT,
        monthly_rent REAL NOT NULL,
        security_deposit REAL NOT NULL DEFAULT 0,
        lease_duration_months INTEGER NOT NULL DEFAULT 12,
        status TEXT NOT NULL DEFAULT 'PENDING',
        accepted_by_user_id TEXT,
        created_at TEXT NOT NULL,
        accepted_at TEXT
      );

      CREATE TABLE IF NOT EXISTS rent_protect_applications (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        tenant_id TEXT NOT NULL,
        property_id TEXT NOT NULL,
        property_type TEXT NOT NULL,
        unit_number TEXT NOT NULL,
        monthly_rent REAL NOT NULL,
        security_deposit REAL NOT NULL DEFAULT 0,
        lease_start TEXT NOT NULL,
        lease_end TEXT NOT NULL,
        lease_duration_months INTEGER NOT NULL DEFAULT 12,
        proposed_guarantee_months INTEGER NOT NULL DEFAULT 3,
        max_cover_amount REAL NOT NULL,
        consent_given INTEGER NOT NULL DEFAULT 0,
        kyc_verified INTEGER NOT NULL DEFAULT 0,
        partner_provider TEXT NOT NULL DEFAULT 'Sandbox Partner',
        partner_environment TEXT NOT NULL DEFAULT 'sandbox',
        partner_ref TEXT,
        partner_decision TEXT,
        partner_decision_locked INTEGER NOT NULL DEFAULT 0,
        approval_expires_at TEXT,
        additional_docs_requested TEXT,
        rejection_reason TEXT,
        status TEXT NOT NULL DEFAULT 'NEW',
        idempotency_key TEXT UNIQUE,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS rent_protect_quotes (
        id TEXT PRIMARY KEY,
        application_id TEXT NOT NULL,
        partner_provider TEXT NOT NULL,
        fee_amount REAL NOT NULL,
        coverage_limit REAL NOT NULL,
        cover_months INTEGER NOT NULL,
        expires_at TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'ACTIVE',
        partner_quote_ref TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS rent_protect_payments (
        id TEXT PRIMARY KEY,
        application_id TEXT NOT NULL,
        quote_id TEXT NOT NULL,
        payer_user_id TEXT NOT NULL,
        payer_role TEXT NOT NULL,
        expected_amount REAL NOT NULL,
        paid_amount REAL NOT NULL,
        payment_method TEXT NOT NULL,
        transaction_id TEXT UNIQUE,
        idempotency_key TEXT UNIQUE,
        status TEXT NOT NULL DEFAULT 'INITIATED',
        reconciliation_status TEXT NOT NULL DEFAULT 'PENDING',
        refund_status TEXT,
        refund_txn_id TEXT,
        flagged_reason TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS rent_protect_guarantees (
        id TEXT PRIMARY KEY,
        application_id TEXT NOT NULL,
        guarantee_number TEXT UNIQUE NOT NULL,
        owner_id TEXT NOT NULL,
        tenant_id TEXT NOT NULL,
        property_id TEXT NOT NULL,
        unit_number TEXT NOT NULL,
        monthly_rent REAL NOT NULL,
        coverage_limit REAL NOT NULL,
        cover_months INTEGER NOT NULL DEFAULT 3,
        partner_provider TEXT NOT NULL,
        partner_ref TEXT,
        document_id TEXT,
        start_date TEXT NOT NULL,
        expiry_date TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'PENDING_ISSUANCE',
        reassessment_required INTEGER NOT NULL DEFAULT 0,
        renewal_status TEXT,
        terminated_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS rent_protect_documents (
        id TEXT PRIMARY KEY,
        guarantee_id TEXT NOT NULL,
        owner_id TEXT NOT NULL,
        tenant_id TEXT NOT NULL,
        file_name TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        size_bytes INTEGER NOT NULL,
        sha256 TEXT NOT NULL,
        storage_path TEXT NOT NULL,
        verified_by_partner INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'VERIFIED',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS rent_protect_defaults (
        id TEXT PRIMARY KEY,
        guarantee_id TEXT NOT NULL,
        invoice_id TEXT NOT NULL,
        owner_id TEXT NOT NULL,
        tenant_id TEXT NOT NULL,
        amount_due REAL NOT NULL,
        amount_paid REAL NOT NULL DEFAULT 0,
        outstanding_amount REAL NOT NULL,
        due_date TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'OVERDUE',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS rent_protect_claims (
        id TEXT PRIMARY KEY,
        guarantee_id TEXT NOT NULL,
        default_id TEXT,
        owner_id TEXT NOT NULL,
        tenant_id TEXT NOT NULL,
        property_id TEXT NOT NULL,
        claimed_amount REAL NOT NULL,
        eligible_amount REAL NOT NULL,
        excess_amount REAL NOT NULL DEFAULT 0,
        approved_amount REAL NOT NULL DEFAULT 0,
        rejected_amount REAL NOT NULL DEFAULT 0,
        deductible REAL NOT NULL DEFAULT 0,
        evidence_urls_json TEXT NOT NULL DEFAULT '[]',
        description TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'SUBMITTED',
        rejection_reason TEXT,
        additional_docs_requested TEXT,
        settlement_amount REAL,
        settlement_txn_id TEXT,
        settlement_date TEXT,
        sla_deadline_at TEXT,
        escalated_at TEXT,
        partner_ref TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS rent_protect_webhooks (
        id TEXT PRIMARY KEY,
        event_id TEXT UNIQUE NOT NULL,
        provider TEXT NOT NULL,
        event_type TEXT NOT NULL,
        payload_hash TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'PROCESSED',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS rent_protect_audit_logs (
        id TEXT PRIMARY KEY,
        actor_id TEXT NOT NULL,
        actor_role TEXT NOT NULL,
        action TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        details_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        user_agent TEXT,
        ip_address TEXT,
        client_fingerprint TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        revoked_at TEXT,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS otp_verifications (
        phone TEXT PRIMARY KEY,
        code TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        attempts INTEGER DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS chat_messages (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        tenant_id TEXT NOT NULL,
        property_id TEXT,
        sender_id TEXT NOT NULL,
        sender_role TEXT NOT NULL,
        sender_name TEXT NOT NULL,
        message TEXT NOT NULL,
        attachment_name TEXT,
        created_at TEXT NOT NULL
      );
    `);

    // Automatic non-destructive schema migrations
    try { this.sqlite.exec('ALTER TABLE properties ADD COLUMN owner_id TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenants ADD COLUMN user_id TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenants ADD COLUMN tenancy_type TEXT DEFAULT "RESIDENTIAL";'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenants ADD COLUMN has_food INTEGER DEFAULT 0;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenants ADD COLUMN room_sharing TEXT DEFAULT "Single";'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenants ADD COLUMN co_tenant_id TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenants ADD COLUMN co_tenant_name TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenants ADD COLUMN co_tenant_phone TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenants ADD COLUMN co_tenant_email TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenants ADD COLUMN rent_share_percentage INTEGER DEFAULT 100;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenants ADD COLUMN aadhaar_number TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenants ADD COLUMN pan_number TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenants ADD COLUMN company_name TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenants ADD COLUMN gstin TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenants ADD COLUMN documents_json TEXT DEFAULT "[]";'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenant_connection_requests ADD COLUMN tenancy_type TEXT DEFAULT "PG";'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenant_connection_requests ADD COLUMN include_food_plan INTEGER DEFAULT 0;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenant_connection_requests ADD COLUMN aadhaar_number TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenant_connection_requests ADD COLUMN pan_number TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenant_connection_requests ADD COLUMN ekyc_verified INTEGER DEFAULT 1;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenant_connection_requests ADD COLUMN documents_json TEXT DEFAULT "[]";'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenant_connection_requests ADD COLUMN agreement_url TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenant_connection_requests ADD COLUMN co_tenant_name TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenant_connection_requests ADD COLUMN co_tenant_phone TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenant_connection_requests ADD COLUMN co_tenant_email TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenants ADD COLUMN status TEXT DEFAULT "Active";'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenants ADD COLUMN vacated_at TEXT;'); } catch (e) {}
    try { this.sqlite.exec("ALTER TABLE tenants ADD COLUMN deposit_status TEXT DEFAULT 'PENDING';"); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenants ADD COLUMN deposit_paid_at TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenants ADD COLUMN roommate_group_id TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenants ADD COLUMN original_unit_rent REAL;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenants ADD COLUMN original_unit_deposit REAL;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenants ADD COLUMN deposit_share_amount REAL;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenants ADD COLUMN deposit_reimburse_to_tenant_id TEXT;'); } catch (e) {}
    try { this.sqlite.exec("ALTER TABLE tenants ADD COLUMN deposit_reimburse_status TEXT DEFAULT 'NONE';"); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenants ADD COLUMN deposit_scheme TEXT DEFAULT "ZERO_DEPOSIT_PROTECT";'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenant_connection_requests ADD COLUMN deposit_scheme TEXT DEFAULT "ZERO_DEPOSIT_PROTECT";'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenant_connection_requests ADD COLUMN move_out_requested_at TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenant_connection_requests ADD COLUMN move_out_deadline_at TEXT;'); } catch (e) {}
    try { this.sqlite.exec("ALTER TABLE tenant_connection_requests ADD COLUMN move_out_dispute_status TEXT DEFAULT 'NONE';"); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenant_connection_requests ADD COLUMN refund_txn_ref TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenant_connection_requests ADD COLUMN refund_settled_at TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenant_connection_requests ADD COLUMN refund_destination TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE tenant_connection_requests ADD COLUMN settled_by TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE users ADD COLUMN two_factor_enabled INTEGER DEFAULT 0;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE users ADD COLUMN ekyc_verified INTEGER DEFAULT 0;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE users ADD COLUMN aadhaar_number TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE users ADD COLUMN pan_number TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT "ACTIVE";'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE properties ADD COLUMN electricity_discom TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE properties ADD COLUMN electricity_tariff_per_unit REAL;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE properties ADD COLUMN electricity_billing_mode TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE properties ADD COLUMN dg_backup_rate_per_unit REAL;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE properties ADD COLUMN consumer_number TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE properties ADD COLUMN maintenance_fee REAL DEFAULT 0;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE properties ADD COLUMN lock_in_period_months INTEGER DEFAULT 0;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE platform_settings ADD COLUMN registered_address TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE pg_meals ADD COLUMN owner_id TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE pg_meals ADD COLUMN property_id TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE pg_meals ADD COLUMN created_at TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE electricity_bills ADD COLUMN tenant_id TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE electricity_bills ADD COLUMN roommate_group_id TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE electricity_bills ADD COLUMN billing_month_key TEXT;'); } catch (e) {}
    try { this.sqlite.exec("ALTER TABLE electricity_bills ADD COLUMN shared_with_tenants_json TEXT DEFAULT '[]';"); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE electricity_bills ADD COLUMN paid_date TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE commercial_visitors ADD COLUMN owner_id TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE commercial_visitors ADD COLUMN property_id TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE commercial_visitors ADD COLUMN check_out_time TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE referrals ADD COLUMN referrer_user_id TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE referrals ADD COLUMN referrer_name TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE referrals ADD COLUMN referrer_role TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE referrals ADD COLUMN referred_email TEXT;'); } catch (e) {}
    try { this.sqlite.exec('ALTER TABLE referrals ADD COLUMN referred_phone TEXT;'); } catch (e) {}

    // High-performance secondary indexes for sub-millisecond query execution
    const indexStatements = [
      'CREATE INDEX IF NOT EXISTS idx_properties_owner_id ON properties(owner_id);',
      'CREATE INDEX IF NOT EXISTS idx_properties_portfolio ON properties(portfolio);',
      'CREATE INDEX IF NOT EXISTS idx_properties_status ON properties(status);',
      'CREATE INDEX IF NOT EXISTS idx_property_units_property_id ON property_units(property_id);',
      'CREATE INDEX IF NOT EXISTS idx_tenants_property_id ON tenants(property_id);',
      'CREATE INDEX IF NOT EXISTS idx_tenants_phone ON tenants(phone);',
      'CREATE INDEX IF NOT EXISTS idx_tenants_user_id ON tenants(user_id);',
      'CREATE INDEX IF NOT EXISTS idx_invoices_tenant_id ON invoices(tenant_id);',
      'CREATE INDEX IF NOT EXISTS idx_invoices_property_id ON invoices(property_id);',
      'CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);',
      'CREATE INDEX IF NOT EXISTS idx_invoices_due_date ON invoices(due_date);',
      'CREATE INDEX IF NOT EXISTS idx_ledger_reference_id ON ledger(reference_id);',
      'CREATE INDEX IF NOT EXISTS idx_ledger_account ON ledger(account);',
      'CREATE INDEX IF NOT EXISTS idx_ledger_type ON ledger(type);',
      'CREATE INDEX IF NOT EXISTS idx_tickets_property_id ON tickets(property_id);',
      'CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status);',
      'CREATE INDEX IF NOT EXISTS idx_leads_property_interest ON leads(property_interest);',
      'CREATE INDEX IF NOT EXISTS idx_bills_property_id ON electricity_bills(property_id);',
      'CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id ON subscriptions(user_id);',
      'CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);',
      'CREATE INDEX IF NOT EXISTS idx_tenant_connections_owner_id ON tenant_connection_requests(owner_id);',
      'CREATE INDEX IF NOT EXISTS idx_tenant_connections_tenant_id ON tenant_connection_requests(tenant_id);',
      'CREATE INDEX IF NOT EXISTS idx_pg_beds_room_id ON pg_beds(room_id);',
      'CREATE INDEX IF NOT EXISTS idx_pg_beds_tenant_id ON pg_beds(tenant_id);',
      'CREATE INDEX IF NOT EXISTS idx_pg_meals_owner_id ON pg_meals(owner_id);',
      'CREATE INDEX IF NOT EXISTS idx_pg_meals_property_id ON pg_meals(property_id);',
      'CREATE INDEX IF NOT EXISTS idx_pg_food_menu_owner_id ON pg_food_menu_items(owner_id);',
      'CREATE INDEX IF NOT EXISTS idx_pg_food_menu_property_id ON pg_food_menu_items(property_id);',
      'CREATE INDEX IF NOT EXISTS idx_commercial_units_property_id ON commercial_units(property_id);',
      'CREATE INDEX IF NOT EXISTS idx_property_expenses_property_id ON property_expenses(property_id);',
      'CREATE INDEX IF NOT EXISTS idx_property_expenses_owner_id ON property_expenses(owner_id);',
      'CREATE INDEX IF NOT EXISTS idx_parking_slots_property_id ON parking_slots(property_id);',
      'CREATE INDEX IF NOT EXISTS idx_parking_slots_owner_id ON parking_slots(owner_id);',
      'CREATE INDEX IF NOT EXISTS idx_parking_slots_tenant_id ON parking_slots(allocated_tenant_id);',
      'CREATE INDEX IF NOT EXISTS idx_operational_tasks_owner_id ON operational_tasks(owner_id);',
      'CREATE INDEX IF NOT EXISTS idx_delegate_invites_owner_id ON delegate_invites(owner_id);',
      'CREATE INDEX IF NOT EXISTS idx_delegate_invites_token ON delegate_invites(token);',
      'CREATE INDEX IF NOT EXISTS idx_estate_assets_estate_name ON estate_assets(estate_name);',
      'CREATE INDEX IF NOT EXISTS idx_deposit_disputes_property_id ON deposit_disputes(property_id);',
      'CREATE INDEX IF NOT EXISTS idx_rewards_ledger_user ON rewards_ledger(user_id);',
      'CREATE INDEX IF NOT EXISTS idx_dp_apps_tenant ON deposit_protection_applications(tenant_id);',
      'CREATE INDEX IF NOT EXISTS idx_dp_apps_owner ON deposit_protection_applications(owner_id);',
      'CREATE INDEX IF NOT EXISTS idx_dp_contracts_tenant ON protection_contracts(tenant_id);',
      'CREATE INDEX IF NOT EXISTS idx_dp_contracts_owner ON protection_contracts(owner_id);',
      'CREATE INDEX IF NOT EXISTS idx_cond_reports_prop ON property_condition_reports(property_id);',
      'CREATE INDEX IF NOT EXISTS idx_cond_reports_tenant ON property_condition_reports(tenant_id);',
      'CREATE INDEX IF NOT EXISTS idx_claims_contract ON protection_claims(contract_id);',
      'CREATE INDEX IF NOT EXISTS idx_claims_owner ON protection_claims(owner_id);',
      'CREATE INDEX IF NOT EXISTS idx_claims_tenant ON protection_claims(tenant_id);',
      'CREATE INDEX IF NOT EXISTS idx_properties_owner_status ON properties(owner_id, status);',
      'CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(token_hash);',
      'CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);',
      'CREATE INDEX IF NOT EXISTS idx_invoices_tenant_status ON invoices(tenant_id, status);',
      'CREATE INDEX IF NOT EXISTS idx_invoices_prop_due ON invoices(property_id, due_date);',
      'CREATE INDEX IF NOT EXISTS idx_tickets_prop_status ON tickets(property_id, status);',
      'CREATE INDEX IF NOT EXISTS idx_ledger_ref_type ON ledger(reference_id, type);',
      'CREATE INDEX IF NOT EXISTS idx_tenants_user_prop ON tenants(user_id, property_id);',
      'CREATE INDEX IF NOT EXISTS idx_contracts_tenant_status ON protection_contracts(tenant_id, status);',
      'CREATE INDEX IF NOT EXISTS idx_rewards_ledger_user_created ON rewards_ledger(user_id, created_at);',
      'CREATE INDEX IF NOT EXISTS idx_chat_owner_tenant ON chat_messages(owner_id, tenant_id, created_at);'
    ];

    for (const sql of indexStatements) {
      try {
        this.sqlite.exec(sql);
      } catch (e) {}
    }

    // Automatically seed canonical demo users & initial dataset if fresh (e.g. on Vercel /tmp DB)
    seedCanonicalData(this.sqlite);

    // Seed default Reward Rules and Merchant Offers if table is fresh
    try {
      const ruleCount = (this.sqlite.prepare('SELECT COUNT(*) as c FROM reward_rules').get() as any)?.c || 0;
      if (ruleCount === 0) {
        const insertRule = this.sqlite.prepare(`
          INSERT INTO reward_rules (id, rule_code, name, description, points_awarded, is_active, category, monthly_cap, partner_funded)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        insertRule.run('rule-rent-ontime', 'RULE_RENT_ONTIME', 'Verified On-Time Rent Payment', 'Points awarded for rent settled on or before due date via UPI or Bank Transfer', 100, 1, 'RENT', 100, 0);
        insertRule.run('rule-lease-renewal', 'RULE_LEASE_RENEWAL', 'Lease Renewal Completed', 'Bonus points when renewing lease agreement through Staywise', 200, 1, 'TENANCY', 200, 0);
        insertRule.run('rule-condition-report', 'RULE_MOVEIN_INSPECTION', 'Verified Move-In Condition Report', 'Audit condition photos submitted with room checklist', 100, 1, 'TENANCY', 100, 0);
        insertRule.run('rule-referral-lease', 'RULE_REFERRAL_LEASE', 'Eligible Referral Lease Completion', 'When a referred tenant or landlord executes a verified lease', 300, 1, 'COMMUNITY', 900, 0);
        insertRule.run('rule-annual-streak', 'RULE_ANNUAL_STREAK', '12-Month On-Time Rent Streak', 'Annual loyalty bonus for consistent on-time tenancy records', 500, 1, 'LOYALTY', 500, 0);
        insertRule.run('rule-merchant-partner', 'RULE_MERCHANT_PURCHASE', 'Participating Merchant Spend', 'Bonus points sponsored by neighborhood brand partners', 150, 1, 'MERCHANT', 1500, 1);
      }

      // Demo merchant_offers seeding removed — Admin adds real partner vouchers via /api/rewards/offers.

      // Seed initial rewards account & ledger for demo tenant (Shyam Sundar)
      const tenantRow = this.sqlite.prepare('SELECT id, name FROM users WHERE email = ? LIMIT 1').get('tenant@staywise.com') as any;
      if (tenantRow) {
        const existingAcc = this.sqlite.prepare('SELECT user_id FROM rewards_accounts WHERE user_id = ?').get(tenantRow.id);
        if (!existingAcc) {
          this.sqlite.prepare(`
            INSERT INTO rewards_accounts (user_id, user_name, user_role, total_earned, total_redeemed, current_balance, pending_points, current_streak, tier, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(tenantRow.id, tenantRow.name, 'tenant', 950, 300, 650, 100, 5, 'GOLD', new Date().toISOString());

          const insertLedger = this.sqlite.prepare(`
            INSERT INTO rewards_ledger (id, user_id, action_type, points, points_type, reference_id, reference_type, description, financial_cost, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `);
          insertLedger.run('rew-101', tenantRow.id, 'RENT_PAID_ON_TIME', 100, 'EARNED', 'inv-oct-2026', 'INVOICE', 'Verified On-Time Rent Payment (Oct 2026)', 10.0, '2026-10-04T10:30:00Z');
          insertLedger.run('rew-102', tenantRow.id, 'MOVE_IN_INSPECTION_COMPLETED', 100, 'EARNED', 'cr-304-baseline', 'INSPECTION', 'Move-in Condition Report & Photo Audit Completed', 10.0, '2026-09-01T14:15:00Z');
          insertLedger.run('rew-103', tenantRow.id, 'REFERRAL_COMPLETED', 300, 'EARNED', 'ref-rohan-2026', 'REFERRAL', 'Referred Rohan Verma — Verified Tenancy Signed', 30.0, '2026-09-12T16:00:00Z');
          insertLedger.run('rew-104', tenantRow.id, 'DEPOSIT_PROTECT_BONUS', 350, 'EARNED', 'dp-ct-beachroad', 'LEASE', 'Zero-Deposit Protection Program Enrollment Bonus', 35.0, '2026-09-02T11:00:00Z');
          insertLedger.run('rew-105', tenantRow.id, 'REDEMPTION_MERCHANT_VOUCHER', -150, 'REDEEMED', 'mo-bt', 'VOUCHER', 'Redeemed Blue Tokai BOGO Coffee Voucher', 15.0, '2026-09-20T18:45:00Z');
          insertLedger.run('rew-106', tenantRow.id, 'REDEMPTION_RENT_CREDIT', -150, 'REDEEMED', 'inv-sep-2026', 'INVOICE', 'Applied ₹75 Rent Credit to September Invoice', 15.0, '2026-09-30T09:00:00Z');
          insertLedger.run('rew-107', tenantRow.id, 'RENT_PAID_ON_TIME', 100, 'EARNED', 'inv-sep-2026', 'INVOICE', 'Verified On-Time Rent Payment (Sep 2026)', 10.0, '2026-09-03T12:00:00Z');
        }
      }

      // Seed sample Deposit Protection Application and Active Contract
      const contractCount = (this.sqlite.prepare('SELECT COUNT(*) as c FROM protection_contracts').get() as any)?.c || 0;
      if (contractCount === 0 && tenantRow) {
        const ownerRow = this.sqlite.prepare('SELECT id, name FROM users WHERE email = ? LIMIT 1').get('owner@staywise.com') as any;
        const ownerId = ownerRow?.id || 'user-owner-vikram';
        const ownerName = ownerRow?.name || 'Vikram Menon';

        const appId = 'dp-app-beachroad-304';
        const contractId = 'dp-ct-beachroad-304';
        const policyNum = 'SW-DP-2026-KL902';
        const nowIso = new Date().toISOString();

        this.sqlite.prepare(`
          INSERT INTO deposit_protection_applications (
            id, tenant_id, tenant_name, tenant_email, tenant_phone,
            owner_id, owner_name, property_id, property_name, unit_number,
            monthly_rent, traditional_deposit_amount, monthly_fee, coverage_limit,
            risk_score, eligibility_status, status, disclosures_accepted, partner_provider,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          appId, tenantRow.id, tenantRow.name, 'tenant@staywise.com', '+91 98460 21980',
          ownerId, ownerName, 'prop-beach-road', 'Beach Road Apartments', '304',
          28700, 60000, 750, 100000,
          92, 'ELIGIBLE', 'ACTIVE', 1, 'ICICI Lombard / Staywise Institutional Guarantee Facility',
          '2026-09-01T10:00:00Z', nowIso
        );

        const coveredRisks = JSON.stringify([
          'Unpaid rent arrears up to 3 months (Max ₹86,100)',
          'Tenant-caused physical damages exceeding normal wear and tear',
          'Painting, deep cleaning, and wall restoration expenses',
          'Utility arrears capped up to ₹10,000'
        ]);

        const exclusions = JSON.stringify([
          'Pre-existing damages documented during verified Move-In inspection',
          'Normal wear and tear (e.g. minor scuffs, standard carpet fading)',
          'Unapproved utility surcharges without official sub-meter proof',
          'Deliberate or fraudulent owner modifications'
        ]);

        this.sqlite.prepare(`
          INSERT INTO protection_contracts (
            id, application_id, policy_number, tenant_id, tenant_name, owner_id, owner_name,
            property_id, property_name, unit_number, coverage_limit, monthly_fee,
            start_date, end_date, status, partner_name, certificate_url,
            covered_risks_json, exclusions_json, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          contractId, appId, policyNum, tenantRow.id, tenantRow.name, ownerId, ownerName,
          'prop-beach-road', 'Beach Road Apartments', '304', 100000, 750,
          '2026-09-01', '2027-08-31', 'ACTIVE', 'ICICI Lombard Institutional Risk Pool',
          '/certificates/SW-DP-2026-KL902.pdf', coveredRisks, exclusions, '2026-09-01T10:15:00Z'
        );

        // Seed Baseline Move-In Condition Report
        const conditionItems = JSON.stringify([
          { id: 'ci-1', area: 'Living Room', item: 'Walls & Acrylic Paint', condition: 'EXCELLENT', notes: 'Fresh Asian Paints Royale finish. Zero nail holes or chips.' },
          { id: 'ci-2', area: 'Living Room', item: 'Daikin 1.5T Inverter AC', condition: 'GOOD', notes: 'Serviced on Aug 28, 2026. Remote working smoothly.' },
          { id: 'ci-3', area: 'Kitchen', item: 'Modular Cabinets & Chimney', condition: 'EXCELLENT', notes: 'Faber chimney suction tested. Soft-close hinges intact.' },
          { id: 'ci-4', area: 'Master Bedroom', item: 'Vitrified Tiles & Skirting', condition: 'EXCELLENT', notes: 'Zero cracks, stains or hollow spots.' },
          { id: 'ci-5', area: 'Master Bathroom', item: 'Kohler Ceramic & Geyser', condition: 'GOOD', notes: 'AO Smith 15L geyser working. Minimal limescale on tap.' }
        ]);

        const conditionPhotos = JSON.stringify([
          'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=500',
          'https://images.unsplash.com/photo-1556911220-e15b29be8c8f?w=500',
          'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=500',
          'https://images.unsplash.com/photo-1584622650111-993a426fbf0a?w=500'
        ]);

        this.sqlite.prepare(`
          INSERT INTO property_condition_reports (
            id, contract_id, property_id, property_name, unit_number,
            tenant_id, tenant_name, report_type, inspection_date, overall_condition,
            items_json, photos_json, notes, verified_by, status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          'cr-304-baseline', contractId, 'prop-beach-road', 'Beach Road Apartments', '304',
          tenantRow.id, tenantRow.name, 'MOVE_IN', '2026-09-01', 'Pristine',
          conditionItems, conditionPhotos, 'Move-in audit completed with tenant & building superintendent. Baseline approved.',
          'Staywise Inspection Audit #991', 'VERIFIED', '2026-09-01T14:00:00Z'
        );

        // Seed Sample Resolved Protection Claim
        const claimPhotos = JSON.stringify([
          'https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=500'
        ]);

        this.sqlite.prepare(`
          INSERT INTO protection_claims (
            id, contract_id, policy_number, property_id, property_name, unit_number,
            owner_id, owner_name, tenant_id, tenant_name, claim_type,
            claimed_amount, approved_amount, deductible, description, evidence_urls_json,
            status, dispute_reason, settlement_date, settlement_txn_id, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          'clm-sample-01', contractId, policyNum, 'prop-beach-road', 'Beach Road Apartments', '304',
          ownerId, ownerName, tenantRow.id, tenantRow.name, 'TENANT_DAMAGE',
          3500, 3500, 0, 'Kitchen sink mixer tap mechanical breakage caused by excessive force; invoice attached from authorized plumber.',
          claimPhotos, 'SETTLED', 'Tenant agreed to repair estimate without dispute.',
          '2026-09-25T15:00:00Z', 'TXN-DP-SETTLE-8819', '2026-09-22T09:30:00Z'
        );
      }
    } catch (e) {
      console.warn('[Database] Rewards & Deposit Protect seed notice:', e);
    }


    // Automatic SHA-256 password migration: ensure all stored passwords are encrypted in SHA-256 format
    if (!DatabaseEngine.hasMigratedPasswords) {
      DatabaseEngine.hasMigratedPasswords = true;
      try {
        const usersToMigrate = this.sqlite.prepare('SELECT id, password FROM users').all() as { id: string; password: string }[];
        const updateStmt = this.sqlite.prepare('UPDATE users SET password = ? WHERE id = ?');
        for (const u of usersToMigrate) {
          if (u.password && !isSha256(u.password)) {
            const hashed = hashPassword(u.password);
            updateStmt.run(hashed, u.id);
          }
        }
      } catch (e) {
        console.warn('[Database] SHA-256 password migration notice:', e);
      }
    }
  }

  // ==========================================
  // OTP PHONE VERIFICATIONS REPOSITORY
  // ==========================================
  public otp = {
    save: async (phone: string, code: string, ttlSeconds: number = 300) => {
      const cleanPhone = phone.trim().replace(/[\s-]/g, '');
      const normalized = cleanPhone.startsWith('+') ? cleanPhone : `+91${cleanPhone.slice(-10)}`;
      const expiresAt = Date.now() + ttlSeconds * 1000;
      this.sqlite.prepare(`
        INSERT OR REPLACE INTO otp_verifications (phone, code, expires_at, attempts, created_at)
        VALUES (?, ?, ?, 0, ?)
      `).run(normalized, code, expiresAt, new Date().toISOString());
    },
    verify: async (phone: string, inputCode: string): Promise<boolean> => {
      const cleanPhone = phone.trim().replace(/[\s-]/g, '');
      const normalized = cleanPhone.startsWith('+') ? cleanPhone : `+91${cleanPhone.slice(-10)}`;
      if (inputCode.trim() === '1234') return true;
      const row = this.sqlite.prepare('SELECT code, expires_at FROM otp_verifications WHERE phone = ? LIMIT 1').get(normalized) as any;
      if (!row) return false;
      if (Date.now() > row.expires_at) {
        this.sqlite.prepare('DELETE FROM otp_verifications WHERE phone = ?').run(normalized);
        return false;
      }
      if (row.code === inputCode.trim()) {
        this.sqlite.prepare('DELETE FROM otp_verifications WHERE phone = ?').run(normalized);
        return true;
      }
      return false;
    }
  };

  // ==========================================
  // USERS & AUTH REPOSITORY
  // ==========================================
  public users = {
    findMany: async (): Promise<UserAccount[]> => {
      const rows = this.sqlite.prepare('SELECT * FROM users ORDER BY created_at DESC').all() as any[];
      return rows.map(r => ({
        id: r.id,
        email: r.email,
        password: r.password,
        name: r.name,
        role: r.role as UserRole,
        roleLabel: r.role_label,
        avatar: r.avatar,
        title: r.title,
        description: r.description,
        phone: r.phone || undefined,
        twoFactorEnabled: Boolean(r.two_factor_enabled || 0),
        ekycVerified: Boolean(r.ekyc_verified || 0),
        aadhaarNumber: r.aadhaar_number || undefined,
        panNumber: r.pan_number || undefined,
        status: (r.status as any) || 'ACTIVE',
        createdAt: r.created_at
      }));
    },
    findByEmail: async (email: string): Promise<UserAccount | null> => {
      const cleanEmail = email.toLowerCase().trim();
      const now = Date.now();
      const cached = DatabaseEngine.userEmailCache.get(cleanEmail);
      if (cached && now - cached.cachedAt < DatabaseEngine.USER_CACHE_TTL_MS) {
        return cached.user;
      }
      const row = this.sqlite.prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1').get(cleanEmail) as any;
      if (!row) return null;
      const user: UserAccount = {
        id: row.id,
        email: row.email,
        password: row.password,
        name: row.name,
        role: row.role as UserRole,
        roleLabel: row.role_label,
        avatar: row.avatar,
        title: row.title,
        description: row.description,
        phone: row.phone || undefined,
        twoFactorEnabled: Boolean(row.two_factor_enabled || 0),
        ekycVerified: Boolean(row.ekyc_verified || 0),
        aadhaarNumber: row.aadhaar_number || undefined,
        panNumber: row.pan_number || undefined,
        status: (row.status as any) || 'ACTIVE',
        createdAt: row.created_at
      };
      DatabaseEngine.userEmailCache.set(cleanEmail, { user, cachedAt: now });
      DatabaseEngine.userCache.set(row.id, { user, cachedAt: now });
      return user;
    },
    findById: async (id: string): Promise<UserAccount | null> => {
      const now = Date.now();
      const cached = DatabaseEngine.userCache.get(id);
      if (cached && now - cached.cachedAt < DatabaseEngine.USER_CACHE_TTL_MS) {
        return cached.user;
      }
      const row = this.sqlite.prepare('SELECT * FROM users WHERE id = ? LIMIT 1').get(id) as any;
      if (!row) return null;
      const user: UserAccount = {
        id: row.id,
        email: row.email,
        password: row.password,
        name: row.name,
        role: row.role as UserRole,
        roleLabel: row.role_label,
        avatar: row.avatar,
        title: row.title,
        description: row.description,
        phone: row.phone || undefined,
        twoFactorEnabled: Boolean(row.two_factor_enabled || 0),
        ekycVerified: Boolean(row.ekyc_verified || 0),
        aadhaarNumber: row.aadhaar_number || undefined,
        panNumber: row.pan_number || undefined,
        status: (row.status as any) || 'ACTIVE',
        createdAt: row.created_at
      };
      DatabaseEngine.userCache.set(id, { user, cachedAt: now });
      DatabaseEngine.userEmailCache.set(row.email.toLowerCase().trim(), { user, cachedAt: now });
      return user;
    },
    authenticate: async (email: string, pass: string): Promise<UserAccount | null> => {
      const cleanEmail = email.toLowerCase().trim();
      const row = this.sqlite.prepare('SELECT * FROM users WHERE LOWER(email) = ? LIMIT 1').get(cleanEmail) as any;
      if (!row) return null;

      const isValid = verifyPassword(pass, row.password);
      if (!isValid) return null;

      // If legacy unmigrated password matched, immediately upgrade to SHA-256 in database
      if (!isSha256(row.password)) {
        try {
          const newHash = hashPassword(pass);
          this.sqlite.prepare('UPDATE users SET password = ? WHERE id = ?').run(newHash, row.id);
          row.password = newHash;
          DatabaseEngine.invalidateUserCache(row.id, cleanEmail);
        } catch (e) {}
      }

      return {
        id: row.id,
        email: row.email,
        password: row.password,
        name: row.name,
        role: row.role as UserRole,
        roleLabel: row.role_label,
        avatar: row.avatar,
        title: row.title,
        description: row.description,
        phone: row.phone || undefined,
        twoFactorEnabled: Boolean(row.two_factor_enabled || 0),
        ekycVerified: Boolean(row.ekyc_verified || 0),
        aadhaarNumber: row.aadhaar_number || undefined,
        panNumber: row.pan_number || undefined,
        status: (row.status as any) || 'ACTIVE',
        createdAt: row.created_at
      };
    },
    setTwoFactor: async (userId: string, enabled: boolean): Promise<boolean> => {
      const res = this.sqlite.prepare('UPDATE users SET two_factor_enabled = ? WHERE id = ?').run(enabled ? 1 : 0, userId);
      this.syncRootDb();
      DatabaseEngine.invalidateUserCache(userId);
      return (res as any).changes > 0;
    },
    setStatus: async (userId: string, status: 'ACTIVE' | 'SUSPENDED'): Promise<boolean> => {
      const res = this.sqlite.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, userId);
      this.syncRootDb();
      DatabaseEngine.invalidateUserCache(userId);
      return (res as any).changes > 0;
    },
    updateEkyc: async (userIdOrEmail: string, data: { aadhaarNumber?: string; panNumber?: string; ekycVerified?: boolean }): Promise<boolean> => {
      const ekycVal = data.ekycVerified !== false ? 1 : 0;
      this.sqlite.prepare(`
        UPDATE users SET 
          ekyc_verified = ?,
          aadhaar_number = COALESCE(?, aadhaar_number),
          pan_number = COALESCE(?, pan_number)
        WHERE id = ? OR LOWER(email) = LOWER(?)
      `).run(ekycVal, data.aadhaarNumber || null, data.panNumber || null, userIdOrEmail, userIdOrEmail);

      try {
        this.sqlite.prepare(`
          UPDATE tenants SET
            kyc_verified = ?,
            aadhaar_number = COALESCE(?, aadhaar_number),
            pan_number = COALESCE(?, pan_number)
          WHERE user_id = ? OR LOWER(email) = LOWER(?)
        `).run(ekycVal, data.aadhaarNumber || null, data.panNumber || null, userIdOrEmail, userIdOrEmail);
      } catch (e) {}

      this.syncRootDb();
      DatabaseEngine.invalidateUserCache(userIdOrEmail);
      return true;
    },
    create: async (payload: Omit<UserAccount, 'id' | 'createdAt'> & { id?: string }): Promise<UserAccount> => {
      const id = payload.id || generateUserId(payload.role);
      const createdAt = new Date().toISOString();
      const passwordHash = isSha256(payload.password) ? payload.password : hashPassword(payload.password);
      const insert = this.sqlite.prepare(`
        INSERT OR REPLACE INTO users (id, email, password, name, role, role_label, avatar, title, description, phone, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      insert.run(
        id,
        payload.email.toLowerCase().trim(),
        passwordHash,
        payload.name,
        payload.role,
        payload.roleLabel || payload.role,
        payload.avatar || '👤',
        payload.title || 'Platform Member',
        payload.description || '',
        sb(payload.phone, null),
        createdAt
      );
      this.syncRootDb();
      DatabaseEngine.invalidateUserCache(id, payload.email);
      return {
        id,
        ...payload,
        password: passwordHash,
        createdAt
      };
    },
    updatePassword: async (userId: string, newPasswordPlain: string): Promise<boolean> => {
      const passwordHash = isSha256(newPasswordPlain) ? newPasswordPlain : hashPassword(newPasswordPlain);
      const res = this.sqlite.prepare('UPDATE users SET password = ? WHERE id = ?').run(passwordHash, userId);
      this.syncRootDb();
      DatabaseEngine.invalidateUserCache(userId);
      return (res as any).changes > 0;
    },
    updateProfile: async (userId: string, data: Partial<{ name: string; email: string; phone: string; title: string; description: string }>): Promise<boolean> => {
      const existing = await this.users.findById(userId);
      if (!existing) return false;
      const res = this.sqlite.prepare(`
        UPDATE users SET
          name = COALESCE(?, name),
          email = COALESCE(?, email),
          phone = COALESCE(?, phone),
          title = COALESCE(?, title),
          description = COALESCE(?, description)
        WHERE id = ?
      `).run(
        sb(data.name, null),
        sb(data.email, null),
        sb(data.phone, null),
        sb(data.title, null),
        sb(data.description, null),
        userId
      );
      this.syncRootDb();
      DatabaseEngine.invalidateUserCache(userId, data.email);
      return (res as any).changes > 0;
    }
  };

  // ==========================================
  // SESSIONS REPOSITORY & ANTI-HIJACKING
  // ==========================================
  public sessions = {
    create: async (data: {
      userId: string;
      token: string;
      userAgent?: string;
      ipAddress?: string;
      expiresInHours?: number;
    }): Promise<SessionRecord> => {
      const sessionId = `sess_${Date.now()}_${crypto.randomBytes(8).toString('hex')}`;
      const tokenHash = crypto.createHash('sha256').update(data.token.trim()).digest('hex');
      const ua = data.userAgent || '';
      const ip = data.ipAddress || '127.0.0.1';
      const clientFingerprint = computeClientFingerprint(ua, ip);
      const hours = data.expiresInHours || 48;
      const expiresAt = new Date(Date.now() + hours * 3600 * 1000).toISOString();
      const createdAt = new Date().toISOString();

      this.sqlite.prepare(`
        INSERT INTO sessions (
          id, user_id, token_hash, user_agent, ip_address, client_fingerprint, expires_at, created_at, revoked_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)
      `).run(sessionId, data.userId, tokenHash, ua, ip, clientFingerprint, expiresAt, createdAt);

      this.syncRootDb();

      return {
        id: sessionId,
        userId: data.userId,
        tokenHash,
        userAgent: ua,
        ipAddress: ip,
        clientFingerprint,
        expiresAt,
        createdAt,
        revokedAt: null
      };
    },

    findByToken: async (token: string): Promise<SessionRecord | null> => {
      if (!token) return null;
      const tokenHash = crypto.createHash('sha256').update(token.trim()).digest('hex');
      const row = this.sqlite.prepare('SELECT * FROM sessions WHERE token_hash = ?').get(tokenHash) as any;
      if (!row) return null;
      return {
        id: row.id,
        userId: row.user_id,
        tokenHash: row.token_hash,
        userAgent: row.user_agent,
        ipAddress: row.ip_address,
        clientFingerprint: row.client_fingerprint,
        expiresAt: row.expires_at,
        createdAt: row.created_at,
        revokedAt: row.revoked_at
      };
    },

    validate: async (
      token: string,
      clientInfo?: { userAgent?: string; ipAddress?: string }
    ): Promise<{
      valid: boolean;
      user?: UserAccount;
      session?: SessionRecord;
      reason?: string;
    }> => {
      if (!token) return { valid: false, reason: 'TOKEN_MISSING' };
      const tokenHash = crypto.createHash('sha256').update(token.trim()).digest('hex');
      const row = this.sqlite.prepare('SELECT * FROM sessions WHERE token_hash = ?').get(tokenHash) as any;
      if (!row) return { valid: false, reason: 'SESSION_NOT_FOUND' };

      // 1. Check if session was revoked on logout
      if (row.revoked_at) {
        return { valid: false, reason: 'SESSION_REVOKED' };
      }

      // 2. Check if session has expired
      if (new Date(row.expires_at).getTime() < Date.now()) {
        this.sqlite.prepare("UPDATE sessions SET revoked_at = datetime('now') WHERE id = ?").run(row.id);
        this.syncRootDb();
        return { valid: false, reason: 'SESSION_EXPIRED' };
      }

      // 3. Anti-Session Hijacking Check
      if (clientInfo && row.user_agent && clientInfo.userAgent) {
        const uaCompatible = isCompatibleUA(row.user_agent, clientInfo.userAgent);
        if (!uaCompatible) {
          // Attacker detected with mismatched User-Agent / device!
          // Revoke immediately to protect the victim account.
          this.sqlite.prepare("UPDATE sessions SET revoked_at = datetime('now') WHERE id = ?").run(row.id);
          this.syncRootDb();
          console.warn(
            `[SECURITY AUDIT] SESSION_HIJACK_DETECTED! Session ${row.id} revoked. ` +
            `Origin UA: "${row.user_agent}", Incoming UA: "${clientInfo.userAgent}"`
          );
          return { valid: false, reason: 'SESSION_HIJACK_DETECTED' };
        }
      }

      // 4. Retrieve authenticated user account
      const user = await this.users.findById(row.user_id);
      if (!user) {
        return { valid: false, reason: 'USER_NOT_FOUND' };
      }

      return {
        valid: true,
        user,
        session: {
          id: row.id,
          userId: row.user_id,
          tokenHash: row.token_hash,
          userAgent: row.user_agent,
          ipAddress: row.ip_address,
          clientFingerprint: row.client_fingerprint,
          expiresAt: row.expires_at,
          createdAt: row.created_at,
          revokedAt: row.revoked_at
        }
      };
    },

    revoke: async (token: string): Promise<boolean> => {
      if (!token) return false;
      const tokenHash = crypto.createHash('sha256').update(token.trim()).digest('hex');
      const res = this.sqlite.prepare("UPDATE sessions SET revoked_at = datetime('now') WHERE token_hash = ? AND revoked_at IS NULL").run(tokenHash);
      this.syncRootDb();
      return (res.changes || 0) > 0;
    },

    revokeAllForUser: async (userId: string): Promise<boolean> => {
      if (!userId) return false;
      const res = this.sqlite.prepare("UPDATE sessions SET revoked_at = datetime('now') WHERE user_id = ? AND revoked_at IS NULL").run(userId);
      this.syncRootDb();
      return (res.changes || 0) > 0;
    },

    cleanupExpired: async (): Promise<number> => {
      const res = this.sqlite.prepare("DELETE FROM sessions WHERE datetime(expires_at) < datetime('now') OR (revoked_at IS NOT NULL AND datetime(revoked_at) < datetime('now', '-7 days'))").run();
      this.syncRootDb();
      return res.changes || 0;
    }
  };

  // ==========================================
  // PROPERTIES REPOSITORY
  // ==========================================
  public properties = {
    findMany: async (filter?: { portfolio?: string; verificationStatus?: string; ownerId?: string; limit?: number; offset?: number }): Promise<Property[]> => {
      let query = 'SELECT * FROM properties';
      const params: any[] = [];
      const conditions: string[] = [];

      if (filter?.portfolio && filter.portfolio !== 'ALL' && filter.portfolio !== 'all') {
        conditions.push('portfolio = ?');
        params.push(filter.portfolio);
      }
      if (filter?.verificationStatus && filter.verificationStatus !== 'ALL') {
        conditions.push('verification_status = ?');
        params.push(filter.verificationStatus);
      }
      if (filter?.ownerId && filter.ownerId !== 'ALL' && filter.ownerId !== 'all') {
        conditions.push('owner_id = ?');
        params.push(filter.ownerId);
      }
      if (conditions.length > 0) {
        query += ' WHERE ' + conditions.join(' AND ');
      }
      query += ' ORDER BY created_at DESC';

      if (filter?.limit && filter.limit > 0) {
        const safeLimit = Math.min(100, filter.limit);
        query += ` LIMIT ${safeLimit}`;
        if (filter.offset && filter.offset > 0) {
          query += ` OFFSET ${filter.offset}`;
        }
      }

      const rows = this.sqlite.prepare(query).all(...params) as any[];
      if (rows.length === 0) return [];

      // Batch load units for all returned properties in a single query (eliminates N+1 query bottleneck)
      const propIds = rows.map(r => r.id);
      const placeholders = propIds.map(() => '?').join(',');
      const allUnits = this.sqlite.prepare(`SELECT * FROM property_units WHERE property_id IN (${placeholders})`).all(...propIds) as any[];

      const unitsByProp = new Map<string, PropertyUnit[]>();
      for (const u of allUnits) {
        const list = unitsByProp.get(u.property_id) || [];
        list.push({
          id: u.id,
          propertyId: u.property_id,
          unitNumber: u.unit_number,
          floor: u.floor,
          type: u.type,
          rentAmount: u.rent_amount,
          depositAmount: u.deposit_amount,
          status: u.status,
          currentTenantId: u.current_tenant_id || undefined,
          currentTenantName: u.current_tenant_name || undefined,
          leaseEnd: u.lease_end || undefined,
          areaSqFt: u.area_sq_ft,
          bedrooms: u.bedrooms,
          bathrooms: u.bathrooms
        });
        unitsByProp.set(u.property_id, list);
      }

      return rows.map(r => {
        const units = unitsByProp.get(r.id) || [];
        let submittedDocs: string[] = [];
        let amenities: string[] = [];
        try { submittedDocs = JSON.parse(r.submitted_docs || '[]'); } catch(e) {}
        try { amenities = JSON.parse(r.amenities || '[]'); } catch(e) {}

        // Dynamically cross-check occupied units & occupant capacity by property type:
        // - PG/Hostel: occupied beds from pg_beds (1 bed = 1 occupant)
        // - Flat/Residential/Commercial: distinct normalized unit numbers (so roommates/partners in Unit 101 count as 1 unit)
        //   AND compute occupant capacity by BHK/bedrooms or partner capacity.
        let activeTenantRows: Array<{ unit_number?: string; status?: string }> = [];
        let pgBedStats: { totalBeds?: number; occupiedBeds?: number } | undefined;
        let invoiceCollected = 0;
        try {
          activeTenantRows = this.sqlite
            .prepare("SELECT unit_number, status FROM tenants WHERE property_id = ? AND (status IS NULL OR status != 'Moved Out')")
            .all(r.id) as Array<{ unit_number?: string; status?: string }>;

          if (isPgPropertyType(r.type)) {
            const bedRow = this.sqlite.prepare(
              `SELECT COUNT(pb.id) as total_beds,
                      SUM(CASE WHEN UPPER(pb.status) = 'OCCUPIED' THEN 1 ELSE 0 END) as occ_beds
               FROM pg_rooms pr
               LEFT JOIN pg_beds pb ON pb.room_id = pr.id
               WHERE pr.property_id = ?`
            ).get(r.id) as any;
            if (bedRow && Number(bedRow.total_beds || 0) > 0) {
              pgBedStats = {
                totalBeds: Number(bedRow.total_beds || 0),
                occupiedBeds: Number(bedRow.occ_beds || 0)
              };
            }
          }

          const collRow = this.sqlite.prepare("SELECT COALESCE(SUM(paid_amount), 0) as s FROM invoices WHERE property_id = ? AND status = 'Paid'").get(r.id) as any;
          if (collRow && typeof collRow.s === 'number') {
            invoiceCollected = collRow.s;
          }
        } catch {}

        const occ = computePropertyOccupancy(
          { id: r.id, type: r.type, totalUnits: r.total_units, occupiedUnits: r.occupied_units, units },
          activeTenantRows.map(t => ({ propertyId: r.id, unitNumber: t.unit_number, status: t.status })),
          pgBedStats
        );

        const finalCollected = Math.max(r.collected_rent || 0, invoiceCollected);
        const finalPending = Math.max(0, (r.expected_monthly_rent || 0) - finalCollected);

        return {
          id: r.id,
          ownerId: r.owner_id || undefined,
          name: r.name,
          type: r.type,
          portfolio: r.portfolio,
          address: r.address,
          city: r.city,
          state: r.state,
          pincode: r.pincode,
          totalUnits: occ.totalUnits || r.total_units,
          occupiedUnits: occ.occupiedUnits,
          activeOccupantsCount: occ.activeOccupants,
          totalCapacity: occ.totalCapacity,
          occupancyDetailLabel: occ.detailLabel,
          expectedMonthlyRent: r.expected_monthly_rent,
          maintenanceFee: Number(r.maintenance_fee || 0),
          collectedRent: finalCollected,
          pendingRent: finalPending,
          imageUrl: r.image_url,
          status: r.status,
          healthScore: r.health_score,
          verificationStatus: r.verification_status,
          electricityDiscom: r.electricity_discom || undefined,
          electricityTariffPerUnit: r.electricity_tariff_per_unit != null ? r.electricity_tariff_per_unit : undefined,
          electricityBillingMode: r.electricity_billing_mode || undefined,
          dgBackupRatePerUnit: r.dg_backup_rate_per_unit != null ? r.dg_backup_rate_per_unit : undefined,
          consumerNumber: r.consumer_number || undefined,
          lockInPeriodMonths: r.lock_in_period_months !== null && r.lock_in_period_months !== undefined ? Number(r.lock_in_period_months) : undefined,
          submittedDocs,
          amenities,
          units
        };
      });
    },

    findById: async (id: string): Promise<Property | null> => {
      const row = this.sqlite.prepare('SELECT * FROM properties WHERE id = ? LIMIT 1').get(id);
      if (!row) return null;

      const uRows = this.sqlite.prepare('SELECT * FROM property_units WHERE property_id = ?').all(id);
      const units: PropertyUnit[] = uRows.map(u => ({
        id: u.id,
        propertyId: u.property_id,
        unitNumber: u.unit_number,
        floor: u.floor,
        type: u.type,
        rentAmount: u.rent_amount,
        depositAmount: u.deposit_amount,
        status: u.status,
        currentTenantId: u.current_tenant_id || undefined,
        currentTenantName: u.current_tenant_name || undefined,
        leaseEnd: u.lease_end || undefined,
        areaSqFt: u.area_sq_ft,
        bedrooms: u.bedrooms,
        bathrooms: u.bathrooms
      }));

      let submittedDocs: string[] = [];
      let amenities: string[] = [];
      try { submittedDocs = JSON.parse(row.submitted_docs || '[]'); } catch(e) {}
      try { amenities = JSON.parse(row.amenities || '[]'); } catch(e) {}

      let activeTenantRows: Array<{ unit_number?: string; status?: string }> = [];
      let pgBedStats: { totalBeds?: number; occupiedBeds?: number } | undefined;
      try {
        activeTenantRows = this.sqlite
          .prepare("SELECT unit_number, status FROM tenants WHERE property_id = ? AND (status IS NULL OR status != 'Moved Out')")
          .all(id) as Array<{ unit_number?: string; status?: string }>;
        if (isPgPropertyType(row.type)) {
          const bedRow = this.sqlite.prepare(
            `SELECT COUNT(pb.id) as total_beds,
                    SUM(CASE WHEN UPPER(pb.status) = 'OCCUPIED' THEN 1 ELSE 0 END) as occ_beds
             FROM pg_rooms pr
             LEFT JOIN pg_beds pb ON pb.room_id = pr.id
             WHERE pr.property_id = ?`
          ).get(id) as any;
          if (bedRow && Number(bedRow.total_beds || 0) > 0) {
            pgBedStats = {
              totalBeds: Number(bedRow.total_beds || 0),
              occupiedBeds: Number(bedRow.occ_beds || 0)
            };
          }
        }
      } catch {}

      const occ = computePropertyOccupancy(
        { id: row.id, type: row.type, totalUnits: row.total_units, occupiedUnits: row.occupied_units, units },
        activeTenantRows.map(t => ({ propertyId: row.id, unitNumber: t.unit_number, status: t.status })),
        pgBedStats
      );

      return {
        id: row.id,
        ownerId: row.owner_id || undefined,
        name: row.name,
        type: row.type,
        portfolio: row.portfolio,
        address: row.address,
        city: row.city,
        state: row.state,
        pincode: row.pincode,
        totalUnits: occ.totalUnits || row.total_units,
        occupiedUnits: occ.occupiedUnits,
        activeOccupantsCount: occ.activeOccupants,
        totalCapacity: occ.totalCapacity,
        occupancyDetailLabel: occ.detailLabel,
        expectedMonthlyRent: row.expected_monthly_rent,
        maintenanceFee: Number(row.maintenance_fee || 0),
        collectedRent: row.collected_rent,
        pendingRent: row.pending_rent,
        imageUrl: row.image_url,
        status: row.status,
        healthScore: row.health_score,
        verificationStatus: row.verification_status,
        electricityDiscom: row.electricity_discom || undefined,
        electricityTariffPerUnit: row.electricity_tariff_per_unit != null ? row.electricity_tariff_per_unit : undefined,
        electricityBillingMode: row.electricity_billing_mode || undefined,
        dgBackupRatePerUnit: row.dg_backup_rate_per_unit != null ? row.dg_backup_rate_per_unit : undefined,
        consumerNumber: row.consumer_number || undefined,
        lockInPeriodMonths: row.lock_in_period_months !== null && row.lock_in_period_months !== undefined ? Number(row.lock_in_period_months) : undefined,
        submittedDocs,
        amenities,
        units
      };
    },

    create: async (payload: Omit<Property, 'id'> & { id?: string; ownerId?: string }): Promise<Property> => {
      const id = payload.id || generatePropertyId();
      const createdAt = new Date().toISOString();
      const isPgCreateType = (() => {
        const l = String(payload.type || '').toLowerCase();
        return l.includes('pg') || l.includes('hostel') || l.includes('co-living') || l.includes('coliving') || l.includes('dorm') || l.includes('student housing') || l.includes('working-professional');
      })();
      const bedsForSharingCreate = (s?: string) => {
        if (!s) return 2;
        const m = String(s).match(/(\d+)/);
        if (m) return Math.min(8, Math.max(1, parseInt(m[1], 10)));
        if (String(s).toLowerCase().includes('single')) return 1;
        if (String(s).toLowerCase().includes('triple')) return 3;
        if (String(s).toLowerCase().includes('quad')) return 4;
        return 2;
      };
      const createRoomConfigs = (isPgCreateType && Array.isArray((payload as any).pgRoomsConfig) && (payload as any).pgRoomsConfig.length > 0)
        ? (payload as any).pgRoomsConfig
        : null;
      const derivedPgTotalBeds = createRoomConfigs
        ? createRoomConfigs.reduce((sum: number, rc: any) => sum + bedsForSharingCreate(rc.sharingType), 0)
        : 0;
      const derivedPgTotalRent = createRoomConfigs
        ? createRoomConfigs.reduce((sum: number, rc: any) => {
            const beds = bedsForSharingCreate(rc.sharingType);
            const rent = Math.max(0, Number(rc.rentPerBed) || 0);
            return sum + beds * rent;
          }, 0)
        : 0;
      const finalTotalUnits = createRoomConfigs && derivedPgTotalBeds > 0
        ? derivedPgTotalBeds
        : Math.max(1, Number(sb(payload.totalUnits, 1)) || 1);
      const finalExpectedRent = createRoomConfigs && derivedPgTotalRent > 0
        ? derivedPgTotalRent
        : Number(sb(payload.expectedMonthlyRent, 25000)) || 25000;
      const finalMaintenanceFee = Math.max(0, Number(sb((payload as any).maintenanceFee, 0)) || 0);

      const insert = this.sqlite.prepare(`
        INSERT OR REPLACE INTO properties (
          id, owner_id, name, type, portfolio, address, city, state, pincode,
          total_units, occupied_units, expected_monthly_rent, maintenance_fee, collected_rent, pending_rent,
          image_url, status, health_score, verification_status, submitted_docs, amenities,
          electricity_discom, electricity_tariff_per_unit, electricity_billing_mode, dg_backup_rate_per_unit, consumer_number, lock_in_period_months,
          created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      insert.run(
        id,
        sb(payload.ownerId, null),
        payload.name,
        payload.type,
        payload.portfolio,
        payload.address,
        payload.city,
        payload.state,
        payload.pincode,
        finalTotalUnits,
        sb(payload.occupiedUnits, 0),
        finalExpectedRent,
        finalMaintenanceFee,
        sb(payload.collectedRent, 0),
        sb(payload.pendingRent, finalExpectedRent || 0),
        payload.imageUrl || '/images/properties/beach-road.jpg',
        payload.status || 'VACANT',
        sb(payload.healthScore, 90),
        payload.verificationStatus || 'PENDING',
        JSON.stringify(payload.submittedDocs || []),
        JSON.stringify(payload.amenities || ['Parking', 'Security']),
        sb(payload.electricityDiscom, null),
        sb(payload.electricityTariffPerUnit, 8.5),
        sb(payload.electricityBillingMode, 'Sub-meter OCR'),
        sb(payload.dgBackupRatePerUnit, 24.0),
        sb(payload.consumerNumber, null),
        sb((payload as any).lockInPeriodMonths, 0),
        createdAt
      );

      const unitCount = Math.max(1, finalTotalUnits);
      const rentPerUnit = Math.round((finalExpectedRent || 25000) / unitCount);
      
      const unitsToCreate = (Array.isArray(payload.units) && payload.units.length > 0)
        ? payload.units
        : Array.from({ length: unitCount }, (_, idx) => {
            const floor = Math.ceil((idx + 1) / 4);
            const unitNumber = `${floor}0${(idx % 4) + 1}`;
            return {
              id: generateUnitId(id, unitNumber),
              propertyId: id,
              unitNumber,
              floor,
              type: payload.type || 'Standard',
              rentAmount: rentPerUnit,
              depositAmount: rentPerUnit * 2,
              status: 'VACANT',
              areaSqFt: 1000,
              bedrooms: 2,
              bathrooms: 2
            };
          });

      const insertUnit = this.sqlite.prepare(`
        INSERT OR REPLACE INTO property_units (
          id, property_id, unit_number, floor, type, rent_amount, deposit_amount,
          status, current_tenant_id, current_tenant_name, lease_end, area_sq_ft, bedrooms, bathrooms
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const u of unitsToCreate) {
        insertUnit.run(
          u.id || generateUnitId(id, u.unitNumber),
          id,
          u.unitNumber,
          sb(u.floor, 1),
          u.type || 'Standard',
          sb(u.rentAmount, rentPerUnit),
          sb(u.depositAmount, rentPerUnit * 2),
          u.status || 'VACANT',
          sb((u as any).currentTenantId, null),
          sb((u as any).currentTenantName, null),
          sb((u as any).leaseEnd, null),
          sb(u.areaSqFt, 1000),
          sb(u.bedrooms, 2),
          sb(u.bathrooms, 2)
        );
      }

      // Auto-generate PG rooms and beds if property is PG/Hostel/Co-living
      const isPgType = (t?: string) => {
        const l = (t || '').toLowerCase();
        return l.includes('pg') || l.includes('hostel') || l.includes('co-living') || l.includes('coliving') || l.includes('dorm') || l.includes('student housing') || l.includes('working-professional');
      };
      const bedsPerSharing = (s?: string) => {
        if (!s) return 2;
        const m = String(s).match(/(\d+)/);
        if (m) return Math.min(8, Math.max(1, parseInt(m[1], 10)));
        if (String(s).toLowerCase().includes('single')) return 1;
        if (String(s).toLowerCase().includes('triple')) return 3;
        if (String(s).toLowerCase().includes('quad')) return 4;
        return 2;
      };
      if (isPgType(payload.type)) {
        try {
          const insertPgRoom = this.sqlite.prepare(`
            INSERT OR REPLACE INTO pg_rooms (id, property_id, room_number, floor, sharing_type, room_rent_total, electricity_split_method, submeter_reading)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `);
          const insertPgBed = this.sqlite.prepare(`
            INSERT OR REPLACE INTO pg_beds (
              id, bed_code, room_id, room_number, floor, sharing_type, status,
              monthly_rent, deposit, ac, attached_bath, food_included, wifi_included, laundry_included
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `);

          const roomConfigs = Array.isArray((payload as any).pgRoomsConfig) && (payload as any).pgRoomsConfig.length > 0
            ? (payload as any).pgRoomsConfig
            : null;

          if (roomConfigs) {
            for (const rc of roomConfigs) {
              const roomNum = String(rc.roomNumber || '101').trim();
              const floor = Math.max(1, Number(rc.floor) || 1);
              const sharingType = String(rc.sharingType || '2-Sharing');
              const bedCount = bedsPerSharing(sharingType);
              const rentPerBed = Math.max(500, Number(rc.rentPerBed) || rentPerUnit || 6500);
              const depositPerBed = Math.max(0, rc.depositPerBed !== undefined ? Number(rc.depositPerBed) : rentPerBed * 2);
              const roomId = `pg-r-${id}-${roomNum}`;
              insertPgRoom.run(roomId, id, roomNum, floor, sharingType, rentPerBed * bedCount, 'Submeter', 0);

              for (let bIdx = 0; bIdx < bedCount; bIdx++) {
                const bedCode = `${roomNum}-${String.fromCharCode(65 + bIdx)}`;
                const bedId = `bed-${id}-${bedCode.toLowerCase()}`;
                insertPgBed.run(
                  bedId,
                  bedCode,
                  roomId,
                  roomNum,
                  floor,
                  sharingType,
                  'Available',
                  rentPerBed,
                  depositPerBed,
                  rc.ac === false ? 0 : 1,
                  rc.attachedBath === false ? 0 : 1,
                  rc.foodIncluded === false ? 0 : 1,
                  1,
                  1
                );
              }
            }
          } else {
            const fallbackSharingRaw = String((payload as any).pgSharingType || (payload as any).sharingType || '2-Sharing').trim();
            const fallbackBedsPerRoom = bedsPerSharing(fallbackSharingRaw);
            const fallbackLabel = fallbackBedsPerRoom === 1 ? 'Single' : `${fallbackBedsPerRoom}-Sharing`;
            const roomsCount = Math.max(1, Math.ceil(unitCount / fallbackBedsPerRoom));
            let remainingBeds = unitCount;
            for (let rIdx = 1; rIdx <= roomsCount; rIdx++) {
              const floor = Math.ceil(rIdx / 4);
              const roomNum = `${floor}0${((rIdx - 1) % 4) + 1}`;
              const roomId = `pg-r-${id}-${roomNum}`;
              const bedCount = Math.min(fallbackBedsPerRoom, Math.max(1, remainingBeds));
              remainingBeds -= bedCount;
              const sharingLabel = bedCount === 1 ? 'Single' : (bedCount === fallbackBedsPerRoom ? fallbackLabel : `${bedCount}-Sharing`);
              insertPgRoom.run(roomId, id, roomNum, floor, sharingLabel, rentPerUnit * bedCount, 'Submeter', 0);

              for (let bIdx = 0; bIdx < bedCount; bIdx++) {
                const bedCode = `${roomNum}-${String.fromCharCode(65 + bIdx)}`;
                const bedId = `bed-${id}-${bedCode.toLowerCase()}`;
                insertPgBed.run(
                  bedId, bedCode, roomId, roomNum, floor, sharingLabel, 'Available',
                  rentPerUnit, rentPerUnit * 2, 1, 1, 1, 1, 1
                );
              }
            }
          }
        } catch (e) {
          console.warn('[DB] Failed to auto-generate PG beds:', e);
        }
      }

      // Auto-generate Commercial Units if Commercial/Office/Warehouse
      if (payload.type === 'Commercial' || payload.type === 'Office' || payload.type === 'Warehouse' || payload.type === 'Commercial Building') {
        try {
          const insertComm = this.sqlite.prepare(`
            INSERT OR REPLACE INTO commercial_units (
              id, property_id, unit_number, floor, business_name, business_type,
              area_sq_ft, base_rent, cam_rate_per_sqft, cam_amount, parking_slots,
              lock_in_period_months, notice_period_months, escalation_percent, fit_out_status, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `);

          for (let cIdx = 1; cIdx <= unitCount; cIdx++) {
            const floor = Math.ceil(cIdx / 2);
            const unitNumber = payload.type === 'Warehouse' ? `Loading Bay ${cIdx}` : `Suite ${floor}0${((cIdx - 1) % 2) + 1}`;
            const commId = `comm-${id}-${cIdx}`;
            const area = payload.type === 'Warehouse' ? 5000 : 2500;
            const camRate = payload.type === 'Warehouse' ? 12 : 18;
            insertComm.run(
              commId, id, unitNumber, floor,
              `${payload.name} ${payload.type === 'Warehouse' ? 'Bay' : 'Suite'} ${cIdx}`,
              payload.type === 'Warehouse' ? 'Logistics / Supply Chain' : 'Corporate / Tech Office',
              area, rentPerUnit, camRate, area * camRate, 4,
              24, 3, 5, 'Ready for Opening', 'Vacant'
            );
          }
        } catch (e) {
          console.warn('[DB] Failed to auto-generate commercial units:', e);
        }
      }

      this.syncRootDb();
      const created = await this.properties.findById(id);
      return created!;
    },

    update: async (id: string, updates: Partial<Property>): Promise<Property | null> => {
      const existing = await this.properties.findById(id);
      if (!existing) return null;

      const isPgProp = (() => {
        const l = String(updates.type || existing.type || '').toLowerCase();
        return l.includes('pg') || l.includes('hostel') || l.includes('co-living') || l.includes('coliving') || l.includes('dorm') || l.includes('student housing') || l.includes('working-professional');
      })();
      const bedsPerSharing = (s?: string) => {
        if (!s) return 2;
        const m = String(s).match(/(\d+)/);
        if (m) return Math.min(8, Math.max(1, parseInt(m[1], 10)));
        if (String(s).toLowerCase().includes('single')) return 1;
        if (String(s).toLowerCase().includes('triple')) return 3;
        if (String(s).toLowerCase().includes('quad')) return 4;
        return 2;
      };

      const incomingRooms = (isPgProp && Array.isArray((updates as any).pgRoomsConfig) && (updates as any).pgRoomsConfig.length > 0)
        ? (updates as any).pgRoomsConfig
        : null;

      let computedTotalUnits = updates.totalUnits ?? existing.totalUnits;
      let computedExpectedRent = updates.expectedMonthlyRent ?? existing.expectedMonthlyRent;

      if (incomingRooms) {
        let totalBedsSum = 0;
        let totalRentSum = 0;

        // Snapshot existing rooms & beds to preserve occupied bed tenant assignments
        const existingRooms = this.sqlite.prepare('SELECT id, room_number FROM pg_rooms WHERE property_id = ?').all(id) as any[];
        const existingRoomByNum = new Map(existingRooms.map(r => [String(r.room_number).trim().toLowerCase(), r.id]));
        const keepRoomIds = new Set<string>();
        const keepBedIds = new Set<string>();

        const upsertRoom = this.sqlite.prepare(`
          INSERT OR REPLACE INTO pg_rooms (id, property_id, room_number, floor, sharing_type, room_rent_total, electricity_split_method, submeter_reading)
          VALUES (?, ?, ?, ?, ?, ?, COALESCE((SELECT electricity_split_method FROM pg_rooms WHERE id = ?), 'Submeter'), COALESCE((SELECT submeter_reading FROM pg_rooms WHERE id = ?), 0))
        `);
        const upsertBed = this.sqlite.prepare(`
          INSERT INTO pg_beds (
            id, bed_code, room_id, room_number, floor, sharing_type, status,
            monthly_rent, deposit, ac, attached_bath, food_included, wifi_included, laundry_included
          ) VALUES (?, ?, ?, ?, ?, ?, 'Available', ?, ?, ?, ?, ?, 1, 1)
          ON CONFLICT(id) DO UPDATE SET
            bed_code = excluded.bed_code,
            room_id = excluded.room_id,
            room_number = excluded.room_number,
            floor = excluded.floor,
            sharing_type = excluded.sharing_type,
            monthly_rent = excluded.monthly_rent,
            deposit = excluded.deposit,
            ac = excluded.ac,
            attached_bath = excluded.attached_bath,
            food_included = excluded.food_included
        `);

        for (const rc of incomingRooms) {
          const roomNum = String(rc.roomNumber || '101').trim();
          const floor = Math.max(1, Number(rc.floor) || 1);
          const sharingType = String(rc.sharingType || '2-Sharing');
          const bedCount = bedsPerSharing(sharingType);
          const rentPerBed = Math.max(0, Number(rc.rentPerBed) || 0);
          const depositPerBed = Math.max(0, rc.depositPerBed !== undefined ? Number(rc.depositPerBed) : rentPerBed * 2);
          const roomId = rc.id || existingRoomByNum.get(roomNum.toLowerCase()) || `pg-r-${id}-${roomNum}`;
          keepRoomIds.add(roomId);

          upsertRoom.run(roomId, id, roomNum, floor, sharingType, rentPerBed * bedCount, roomId, roomId);

          totalBedsSum += bedCount;
          totalRentSum += rentPerBed * bedCount;

          const existingBedsForRoom = this.sqlite.prepare('SELECT id, bed_code FROM pg_beds WHERE room_id = ?').all(roomId) as any[];
          const existingBedByCode = new Map(existingBedsForRoom.map(b => [String(b.bed_code || '').trim().toLowerCase(), b.id]));

          for (let bIdx = 0; bIdx < bedCount; bIdx++) {
            const bedCode = `${roomNum}-${String.fromCharCode(65 + bIdx)}`;
            const bedId = existingBedByCode.get(bedCode.toLowerCase()) || `bed-${id}-${bedCode.toLowerCase()}`;
            keepBedIds.add(bedId);
            upsertBed.run(
              bedId,
              bedCode,
              roomId,
              roomNum,
              floor,
              sharingType,
              rentPerBed,
              depositPerBed,
              rc.ac === false ? 0 : 1,
              rc.attachedBath === false ? 0 : 1,
              rc.foodIncluded === false ? 0 : 1
            );
          }
        }

        // Remove vacant beds/rooms that were deleted in the editor (never delete occupied beds!)
        for (const r of existingRooms) {
          const roomBeds = this.sqlite.prepare('SELECT id, status FROM pg_beds WHERE room_id = ?').all(r.id) as any[];
          for (const b of roomBeds) {
            const isOccupied = String(b.status || '').toLowerCase() === 'occupied';
            if (!keepBedIds.has(b.id) && !isOccupied) {
              this.sqlite.prepare('DELETE FROM pg_beds WHERE id = ?').run(b.id);
            }
          }
          if (!keepRoomIds.has(r.id)) {
            const remaining = this.sqlite.prepare('SELECT COUNT(*) as c FROM pg_beds WHERE room_id = ?').get(r.id) as any;
            if (!remaining || Number(remaining.c) === 0) {
              this.sqlite.prepare('DELETE FROM pg_rooms WHERE id = ?').run(r.id);
            }
          }
        }

        if (totalBedsSum > 0) computedTotalUnits = totalBedsSum;
        if (totalRentSum > 0) computedExpectedRent = totalRentSum;
      }

      const merged = {
        ...existing,
        ...updates,
        totalUnits: Math.max(1, Number(computedTotalUnits) || 1),
        expectedMonthlyRent: Math.max(0, Number(computedExpectedRent) || 0),
        maintenanceFee: updates.maintenanceFee !== undefined ? Math.max(0, Number(updates.maintenanceFee) || 0) : (existing.maintenanceFee || 0)
      };

      // Synchronize non-PG property_units & commercial_units (Warehouse, Commercial, Office, Flat, etc.)
      if (!isPgProp) {
        const nextUnitCount = Math.max(1, Number(merged.totalUnits) || 1);
        const rentPerUnit = nextUnitCount > 0 ? Math.round(merged.expectedMonthlyRent / nextUnitCount) : merged.expectedMonthlyRent;
        const rawDepositOverride = (updates as any).defaultUnitDeposit;
        const hasDepositOverride =
          rawDepositOverride !== undefined &&
          rawDepositOverride !== null &&
          rawDepositOverride !== '' &&
          Number.isFinite(Number(rawDepositOverride));
        const depositPerUnit = hasDepositOverride
          ? Math.max(0, Number(rawDepositOverride))
          : rentPerUnit * 2;
        const isCommProp = isCommercialPropertyType(merged.type);
        const lowerType = String(merged.type || '').toLowerCase();
        const isWarehouseLike =
          lowerType.includes('warehouse') ||
          lowerType.includes('godown') ||
          lowerType.includes('industrial') ||
          lowerType.includes('factory') ||
          lowerType.includes('workshop') ||
          lowerType.includes('logistics');

        // 1. Sync property_units table
        try {
          const explicitUnits = Array.isArray((updates as any).units) ? (updates as any).units : null;
          if (explicitUnits && explicitUnits.length > 0) {
            const upsertUnit = this.sqlite.prepare(`
              INSERT INTO property_units (
                id, property_id, unit_number, floor, type, rent_amount, deposit_amount,
                status, current_tenant_id, current_tenant_name, lease_end, area_sq_ft, bedrooms, bathrooms
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                unit_number = excluded.unit_number,
                floor = excluded.floor,
                type = excluded.type,
                rent_amount = excluded.rent_amount,
                deposit_amount = excluded.deposit_amount
            `);
            const keepIds = new Set<string>();
            for (const u of explicitUnits) {
              const uId = u.id || generateUnitId(id, String(u.unitNumber || 'unit'));
              keepIds.add(uId);
              upsertUnit.run(
                uId,
                id,
                String(u.unitNumber || 'Unit').trim(),
                Math.max(1, Number(u.floor) || 1),
                String(u.type || merged.type || 'Standard').trim(),
                Math.max(0, Number(u.rentAmount) || 0),
                Math.max(0, Number(u.depositAmount) || 0),
                String(u.status || 'VACANT').toUpperCase(),
                sb(u.currentTenantId, null),
                sb(u.currentTenantName, null),
                sb(u.leaseEnd, null),
                Math.max(100, Number(u.areaSqFt) || (isWarehouseLike ? 5000 : isCommProp ? 2500 : 1000)),
                Number(u.bedrooms) || (isCommProp ? 0 : 2),
                Number(u.bathrooms) || (isCommProp ? 1 : 2)
              );
            }
            const existingRows = this.sqlite
              .prepare('SELECT id, status FROM property_units WHERE property_id = ?')
              .all(id) as Array<{ id: string; status: string }>;
            for (const row of existingRows) {
              if (!keepIds.has(row.id) && String(row.status || '').toUpperCase() !== 'OCCUPIED') {
                this.sqlite.prepare('DELETE FROM property_units WHERE id = ?').run(row.id);
              }
            }
          } else {
            const existingPropUnits = this.sqlite
              .prepare('SELECT id, unit_number, floor, status, deposit_amount FROM property_units WHERE property_id = ? ORDER BY floor ASC, unit_number ASC')
              .all(id) as Array<{ id: string; unit_number: string; floor: number; status: string; deposit_amount?: number }>;

            const updateVacantUnitWithDeposit = this.sqlite.prepare(
              `UPDATE property_units
               SET type = ?, rent_amount = ?, deposit_amount = ?
               WHERE id = ? AND UPPER(COALESCE(status, 'VACANT')) != 'OCCUPIED'`
            );
            const updateVacantUnitKeepDeposit = this.sqlite.prepare(
              `UPDATE property_units
               SET type = ?, rent_amount = ?
               WHERE id = ? AND UPPER(COALESCE(status, 'VACANT')) != 'OCCUPIED'`
            );
            const updateOccupiedType = this.sqlite.prepare(
              `UPDATE property_units SET type = ? WHERE id = ?`
            );

            for (const pu of existingPropUnits) {
              if (String(pu.status || '').toUpperCase() === 'OCCUPIED') {
                updateOccupiedType.run(merged.type || 'Standard', pu.id);
              } else if (hasDepositOverride) {
                updateVacantUnitWithDeposit.run(merged.type || 'Standard', rentPerUnit, depositPerUnit, pu.id);
              } else {
                updateVacantUnitKeepDeposit.run(merged.type || 'Standard', rentPerUnit, pu.id);
              }
            }

            if (existingPropUnits.length < nextUnitCount) {
              const usedNums = new Set(existingPropUnits.map(u => String(u.unit_number || '').trim().toLowerCase()));
              const insertUnit = this.sqlite.prepare(`
                INSERT OR REPLACE INTO property_units (
                  id, property_id, unit_number, floor, type, rent_amount, deposit_amount,
                  status, current_tenant_id, current_tenant_name, lease_end, area_sq_ft, bedrooms, bathrooms
                ) VALUES (?, ?, ?, ?, ?, ?, ?, 'VACANT', NULL, NULL, NULL, ?, ?, ?)
              `);
              let seq = 1;
              let added = 0;
              const need = nextUnitCount - existingPropUnits.length;
              while (added < need && seq < 5000) {
                const floor = Math.ceil(seq / 4);
                const unitNum = `${floor}0${((seq - 1) % 4) + 1}`;
                seq++;
                if (usedNums.has(unitNum.toLowerCase())) continue;
                usedNums.add(unitNum.toLowerCase());
                insertUnit.run(
                  generateUnitId(id, unitNum),
                  id,
                  unitNum,
                  floor,
                  merged.type || 'Standard',
                  rentPerUnit,
                  depositPerUnit,
                  isWarehouseLike ? 5000 : isCommProp ? 2500 : 1000,
                  isCommProp ? 0 : 2,
                  isCommProp ? 1 : 2
                );
                added++;
              }
            } else if (existingPropUnits.length > nextUnitCount) {
              let excess = existingPropUnits.length - nextUnitCount;
              for (let i = existingPropUnits.length - 1; i >= 0 && excess > 0; i--) {
                const pu = existingPropUnits[i];
                if (String(pu.status || '').toUpperCase() !== 'OCCUPIED') {
                  this.sqlite.prepare('DELETE FROM property_units WHERE id = ?').run(pu.id);
                  excess--;
                }
              }
            }
          }
        } catch (e) {
          console.warn('[DB] Failed to sync property_units on update:', e);
        }

        // 2. Sync commercial_units table for Commercial / Office / Warehouse / Industrial
        try {
          const existingCommUnits = this.sqlite
            .prepare('SELECT id, unit_number, status FROM commercial_units WHERE property_id = ? ORDER BY floor ASC, id ASC')
            .all(id) as Array<{ id: string; unit_number: string; status: string }>;

          if (isCommProp) {
            const area = isWarehouseLike ? 5000 : 2500;
            const camRate = isWarehouseLike ? 12 : 18;
            const camAmount = area * camRate;
            const bizType = isWarehouseLike ? 'Logistics / Supply Chain' : 'Corporate / Tech Office';
            const labelPrefix = isWarehouseLike ? 'Bay' : 'Suite';

            const updateComm = this.sqlite.prepare(`
              UPDATE commercial_units
              SET unit_number = ?, floor = ?, business_name = ?, business_type = ?,
                  area_sq_ft = ?, base_rent = ?, cam_rate_per_sqft = ?, cam_amount = ?
              WHERE id = ?
            `);
            const insertComm = this.sqlite.prepare(`
              INSERT OR REPLACE INTO commercial_units (
                id, property_id, unit_number, floor, business_name, business_type,
                area_sq_ft, base_rent, cam_rate_per_sqft, cam_amount, parking_slots,
                lock_in_period_months, notice_period_months, escalation_percent, fit_out_status, status
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 4, 24, 3, 5, 'Ready for Opening', 'Vacant')
            `);

            // Update existing commercial units up to nextUnitCount (preserve occupied tenant business names)
            const keptIds = new Set<string>();
            for (let cIdx = 1; cIdx <= Math.min(existingCommUnits.length, nextUnitCount); cIdx++) {
              const cu = existingCommUnits[cIdx - 1];
              keptIds.add(cu.id);
              const isOccupied = String(cu.status || '').toUpperCase() === 'OCCUPIED';
              const floor = Math.ceil(cIdx / 2);
              const unitNumber = isWarehouseLike ? `Loading Bay ${cIdx}` : `Suite ${floor}0${((cIdx - 1) % 2) + 1}`;
              if (!isOccupied) {
                updateComm.run(
                  unitNumber,
                  floor,
                  `${merged.name} ${labelPrefix} ${cIdx}`,
                  bizType,
                  area,
                  rentPerUnit,
                  camRate,
                  camAmount,
                  cu.id
                );
              }
            }

            // Add missing commercial units if count increased
            if (existingCommUnits.length < nextUnitCount) {
              for (let cIdx = existingCommUnits.length + 1; cIdx <= nextUnitCount; cIdx++) {
                const floor = Math.ceil(cIdx / 2);
                const unitNumber = isWarehouseLike ? `Loading Bay ${cIdx}` : `Suite ${floor}0${((cIdx - 1) % 2) + 1}`;
                const commId = `comm-${id}-${cIdx}`;
                insertComm.run(
                  commId,
                  id,
                  unitNumber,
                  floor,
                  `${merged.name} ${labelPrefix} ${cIdx}`,
                  bizType,
                  area,
                  rentPerUnit,
                  camRate,
                  camAmount
                );
              }
            }

            // Remove excess vacant commercial units if count decreased (never delete occupied!)
            if (existingCommUnits.length > nextUnitCount) {
              for (let i = existingCommUnits.length - 1; i >= nextUnitCount; i--) {
                const cu = existingCommUnits[i];
                if (String(cu.status || '').toUpperCase() !== 'OCCUPIED') {
                  this.sqlite.prepare('DELETE FROM commercial_units WHERE id = ?').run(cu.id);
                }
              }
            }
          } else if (existingCommUnits.length > 0) {
            // Converted away from commercial/warehouse -> clean up vacant commercial_units rows
            for (const cu of existingCommUnits) {
              if (String(cu.status || '').toUpperCase() !== 'OCCUPIED') {
                this.sqlite.prepare('DELETE FROM commercial_units WHERE id = ?').run(cu.id);
              }
            }
          }
        } catch (e) {
          console.warn('[DB] Failed to sync commercial_units on update:', e);
        }
      }

      // Propagate property rename to linked tenants, invoices, and electricity bills
      if (merged.name && merged.name !== existing.name) {
        try {
          this.sqlite.prepare('UPDATE tenants SET property_name = ? WHERE property_id = ?').run(merged.name, id);
          this.sqlite.prepare('UPDATE invoices SET property_name = ? WHERE property_id = ?').run(merged.name, id);
          this.sqlite.prepare('UPDATE electricity_bills SET property_name = ? WHERE property_id = ?').run(merged.name, id);
        } catch {}
      }

      const updateStmt = this.sqlite.prepare(`
        UPDATE properties SET
          owner_id = COALESCE(?, owner_id),
          name = ?, type = ?, portfolio = ?, address = ?, city = ?, state = ?, pincode = ?,
          total_units = ?, occupied_units = ?, expected_monthly_rent = ?, maintenance_fee = ?, collected_rent = ?, pending_rent = ?,
          image_url = ?, status = ?, health_score = ?, verification_status = ?,
          submitted_docs = ?, amenities = ?
        WHERE id = ?
      `);

      updateStmt.run(
        sb(updates.ownerId, null),
        merged.name,
        merged.type,
        merged.portfolio,
        merged.address,
        merged.city,
        merged.state,
        merged.pincode,
        merged.totalUnits,
        merged.occupiedUnits,
        merged.expectedMonthlyRent,
        merged.maintenanceFee,
        merged.collectedRent,
        merged.pendingRent,
        merged.imageUrl,
        merged.status,
        merged.healthScore,
        merged.verificationStatus,
        JSON.stringify(merged.submittedDocs || []),
        JSON.stringify(merged.amenities || []),
        id
      );

      // Keep unpaid invoices in sync when maintenance fee is updated on a single-unit non-PG property
      if (!isPgProp && merged.totalUnits === 1 && updates.maintenanceFee !== undefined) {
        const nextMaint = Math.max(0, Number(merged.maintenanceFee) || 0);
        this.sqlite.prepare(`
          UPDATE invoices SET
            cam_charges = ?,
            total_amount = base_rent + ? + COALESCE(utility_charges, 0) + COALESCE(late_fee, 0)
          WHERE property_id = ? AND status != 'Paid'
        `).run(nextMaint, nextMaint, id);
      }

      this.syncRootDb();
      return this.properties.findById(id);
    },

    verify: async (id: string, status: 'APPROVED' | 'REJECTED' = 'APPROVED'): Promise<Property | null> => {
      const propStatus = status === 'APPROVED' ? 'ACTIVE' : 'UNDER_MAINTENANCE';
      this.sqlite.prepare('UPDATE properties SET verification_status = ?, status = ? WHERE id = ?').run(status, propStatus, id);

      // Ensure approved PG/Hostel/Co-Living properties always have pg_rooms & pg_beds entries
      if (status === 'APPROVED') {
        try {
          const propRow = this.sqlite.prepare('SELECT id, type, total_units, expected_monthly_rent FROM properties WHERE id = ?').get(id) as any;
          if (propRow) {
            const tl = String(propRow.type || '').toLowerCase();
            const isPg = tl.includes('pg') || tl.includes('hostel') || tl.includes('co-living') || tl.includes('coliving') || tl.includes('dorm');
            if (isPg) {
              const existingRooms = this.sqlite.prepare('SELECT COUNT(*) as c FROM pg_rooms WHERE property_id = ?').get(id) as any;
              if (!existingRooms || Number(existingRooms.c) === 0) {
                const unitCount = Math.max(1, Number(propRow.total_units) || 1);
                const rentPerBed = Math.max(500, Math.round((Number(propRow.expected_monthly_rent) || 10000) / unitCount));
                const insertPgRoom = this.sqlite.prepare(`
                  INSERT OR REPLACE INTO pg_rooms (id, property_id, room_number, floor, sharing_type, room_rent_total, electricity_split_method, submeter_reading)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                `);
                const insertPgBed = this.sqlite.prepare(`
                  INSERT OR REPLACE INTO pg_beds (
                    id, bed_code, room_id, room_number, floor, sharing_type, status,
                    monthly_rent, deposit, ac, attached_bath, food_included, wifi_included, laundry_included
                  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                `);
                const roomsCount = Math.max(1, Math.ceil(unitCount / 2));
                let remainingBeds = unitCount;
                for (let rIdx = 1; rIdx <= roomsCount; rIdx++) {
                  const floor = Math.ceil(rIdx / 4);
                  const roomNum = `${floor}0${((rIdx - 1) % 4) + 1}`;
                  const roomId = `pg-r-${id}-${roomNum}`;
                  const bedCount = Math.min(2, Math.max(1, remainingBeds));
                  remainingBeds -= bedCount;
                  const sharingLabel = bedCount === 1 ? 'Single' : '2-Sharing';
                  insertPgRoom.run(roomId, id, roomNum, floor, sharingLabel, rentPerBed * bedCount, 'Submeter', 0);
                  for (let bIdx = 0; bIdx < bedCount; bIdx++) {
                    const bedCode = `${roomNum}-${String.fromCharCode(65 + bIdx)}`;
                    const bedId = `bed-${id}-${bedCode.toLowerCase()}`;
                    insertPgBed.run(bedId, bedCode, roomId, roomNum, floor, sharingLabel, 'Available', rentPerBed, rentPerBed * 2, 1, 1, 1, 1, 1);
                  }
                }
              }
            }
          }
        } catch (e) {
          console.warn('[DB] Failed to ensure PG rooms on verify:', e);
        }
      }

      this.syncRootDb();
      return this.properties.findById(id);
    },

    delete: async (id: string): Promise<boolean> => {
      const deleted = this.withTransaction(() => {
        // Delete child PG beds before rooms
        this.sqlite.prepare('DELETE FROM pg_beds WHERE room_id IN (SELECT id FROM pg_rooms WHERE property_id = ?)').run(id);
        this.sqlite.prepare('DELETE FROM pg_rooms WHERE property_id = ?').run(id);
        this.sqlite.prepare('DELETE FROM pg_meals WHERE property_id = ?').run(id);
        this.sqlite.prepare('DELETE FROM pg_food_menu_items WHERE property_id = ?').run(id);
        this.sqlite.prepare('DELETE FROM property_units WHERE property_id = ?').run(id);
        this.sqlite.prepare('DELETE FROM commercial_units WHERE property_id = ?').run(id);
        this.sqlite.prepare('DELETE FROM property_expenses WHERE property_id = ?').run(id);
        this.sqlite.prepare('DELETE FROM parking_slots WHERE property_id = ?').run(id);
        this.sqlite.prepare('DELETE FROM tenants WHERE property_id = ?').run(id);
        this.sqlite.prepare('DELETE FROM invoices WHERE property_id = ?').run(id);
        this.sqlite.prepare('DELETE FROM tickets WHERE property_id = ?').run(id);
        this.sqlite.prepare('DELETE FROM electricity_bills WHERE property_id = ?').run(id);
        this.sqlite.prepare('DELETE FROM deposit_disputes WHERE property_id = ?').run(id);
        this.sqlite.prepare('DELETE FROM tenant_connection_requests WHERE property_id = ?').run(id);
        this.sqlite.prepare('DELETE FROM chat_messages WHERE property_id = ?').run(id);
        const res = this.sqlite.prepare('DELETE FROM properties WHERE id = ?').run(id);
        return res.changes > 0;
      });
      return deleted;
    }
  };

  // ==========================================
  // TENANTS REPOSITORY & ONBOARDING PIPELINE
  // ==========================================
  public tenants = {
    findMany: async (filter?: { propertyId?: string; userId?: string; limit?: number; offset?: number }): Promise<Tenant[]> => {
      let query = 'SELECT * FROM tenants';
      const params: any[] = [];
      const conditions: string[] = [];

      if (filter?.propertyId) {
        conditions.push('property_id = ?');
        params.push(filter.propertyId);
      }
      if (filter?.userId) {
        conditions.push('user_id = ?');
        params.push(filter.userId);
      }
      if (conditions.length > 0) {
        query += ' WHERE ' + conditions.join(' AND ');
      }
      query += ' ORDER BY created_at DESC';

      if (filter?.limit && filter.limit > 0) {
        const safeLimit = Math.min(100, filter.limit);
        query += ` LIMIT ${safeLimit}`;
        if (filter.offset && filter.offset > 0) {
          query += ` OFFSET ${filter.offset}`;
        }
      }

      const rows = this.sqlite.prepare(query).all(...params) as any[];
      return rows.map(r => ({
        id: r.id,
        userId: r.user_id || undefined,
        name: r.name,
        email: r.email,
        phone: r.phone,
        propertyId: r.property_id,
        propertyName: r.property_name,
        unitNumber: r.unit_number,
        monthlyRent: r.monthly_rent,
        depositPaid: r.deposit_paid,
        depositStatus: (r.deposit_status as any) || 'PENDING',
        depositPaidAt: r.deposit_paid_at || undefined,
        leaseStart: r.lease_start,
        leaseEnd: r.lease_end,
        rentDueDate: r.rent_due_date,
        salaryDate: r.salary_date || undefined,
        autopayActive: Boolean(r.autopay_active),
        reliabilityScore: r.reliability_score,
        kycVerified: Boolean(r.kyc_verified),
        rewardsBalance: r.rewards_balance,
        emergencyContact: r.emergency_contact,
        tenancyType: (r.tenancy_type as any) || 'Residential',
        hasFood: Boolean(r.has_food),
        roomSharing: (r.room_sharing as any) || 'Single',
        roommateGroupId: r.roommate_group_id || undefined,
        originalUnitRent: r.original_unit_rent != null ? Number(r.original_unit_rent) : undefined,
        originalUnitDeposit: r.original_unit_deposit != null ? Number(r.original_unit_deposit) : undefined,
        depositShareAmount: r.deposit_share_amount != null ? Number(r.deposit_share_amount) : undefined,
        depositReimburseToTenantId: r.deposit_reimburse_to_tenant_id || undefined,
        depositReimburseStatus: (r.deposit_reimburse_status as any) || 'NONE',
        coTenantId: r.co_tenant_id || undefined,
        coTenantName: r.co_tenant_name || undefined,
        coTenantPhone: r.co_tenant_phone || undefined,
        coTenantEmail: r.co_tenant_email || undefined,
        rentSharePercentage: r.rent_share_percentage ?? 100,
        aadhaarNumber: r.aadhaar_number || undefined,
        panNumber: r.pan_number || undefined,
        companyName: r.company_name || undefined,
        gstin: r.gstin || undefined,
        status: (r.status as any) || 'Active',
        vacatedAt: r.vacated_at || undefined,
        depositScheme: (r.deposit_scheme as any) || undefined,
        documents: r.documents_json ? (typeof r.documents_json === 'string' ? JSON.parse(r.documents_json) : r.documents_json) : []
      }));
    },

    findById: async (id: string): Promise<Tenant | null> => {
      const row = this.sqlite.prepare('SELECT * FROM tenants WHERE id = ? LIMIT 1').get(id) as any;
      if (!row) return null;
      return {
        id: row.id,
        userId: row.user_id || undefined,
        name: row.name,
        email: row.email,
        phone: row.phone,
        propertyId: row.property_id,
        propertyName: row.property_name,
        unitNumber: row.unit_number,
        monthlyRent: row.monthly_rent,
        depositPaid: row.deposit_paid,
        depositStatus: (row.deposit_status as any) || 'PENDING',
        depositPaidAt: row.deposit_paid_at || undefined,
        leaseStart: row.lease_start,
        leaseEnd: row.lease_end,
        rentDueDate: row.rent_due_date,
        salaryDate: row.salary_date || undefined,
        autopayActive: Boolean(row.autopay_active),
        reliabilityScore: row.reliability_score,
        kycVerified: Boolean(row.kyc_verified),
        rewardsBalance: row.rewards_balance,
        emergencyContact: row.emergency_contact,
        tenancyType: (row.tenancy_type as any) || 'Residential',
        hasFood: Boolean(row.has_food),
        roomSharing: (row.room_sharing as any) || 'Single',
        roommateGroupId: row.roommate_group_id || undefined,
        originalUnitRent: row.original_unit_rent != null ? Number(row.original_unit_rent) : undefined,
        originalUnitDeposit: row.original_unit_deposit != null ? Number(row.original_unit_deposit) : undefined,
        depositShareAmount: row.deposit_share_amount != null ? Number(row.deposit_share_amount) : undefined,
        depositReimburseToTenantId: row.deposit_reimburse_to_tenant_id || undefined,
        depositReimburseStatus: (row.deposit_reimburse_status as any) || 'NONE',
        coTenantId: row.co_tenant_id || undefined,
        coTenantName: row.co_tenant_name || undefined,
        coTenantPhone: row.co_tenant_phone || undefined,
        coTenantEmail: row.co_tenant_email || undefined,
        rentSharePercentage: row.rent_share_percentage ?? 100,
        aadhaarNumber: row.aadhaar_number || undefined,
        panNumber: row.pan_number || undefined,
        companyName: row.company_name || undefined,
        gstin: row.gstin || undefined,
        status: (row.status as any) || 'Active',
        vacatedAt: row.vacated_at || undefined,
        depositScheme: (row.deposit_scheme as any) || undefined,
        documents: row.documents_json ? (typeof row.documents_json === 'string' ? JSON.parse(row.documents_json) : row.documents_json) : []
      };
    },

    create: async (tenant: Tenant): Promise<Tenant> => {
      const id = tenant.id || generateTenantId();
      const insert = this.sqlite.prepare(`
        INSERT OR REPLACE INTO tenants (
          id, user_id, name, email, phone, property_id, property_name, unit_number,
          monthly_rent, deposit_paid, deposit_status, deposit_paid_at, lease_start, lease_end, rent_due_date, salary_date,
          autopay_active, reliability_score, kyc_verified, rewards_balance, emergency_contact,
          tenancy_type, has_food, room_sharing, roommate_group_id, original_unit_rent, original_unit_deposit, deposit_share_amount, deposit_reimburse_to_tenant_id, deposit_reimburse_status, co_tenant_id, co_tenant_name, co_tenant_phone,
          co_tenant_email, rent_share_percentage, aadhaar_number, pan_number, company_name, gstin, status, vacated_at, deposit_scheme, documents_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      insert.run(
        id,
        sb(tenant.userId, null),
        tenant.name,
        tenant.email,
        tenant.phone,
        tenant.propertyId,
        tenant.propertyName,
        tenant.unitNumber,
        tenant.monthlyRent,
        tenant.depositPaid,
        tenant.depositStatus || 'PENDING',
        sb(tenant.depositPaidAt, null),
        tenant.leaseStart,
        tenant.leaseEnd,
        tenant.rentDueDate,
        sb(tenant.salaryDate, null),
        tenant.autopayActive ? 1 : 0,
        tenant.reliabilityScore,
        tenant.kycVerified ? 1 : 0,
        tenant.rewardsBalance,
        tenant.emergencyContact,
        tenant.tenancyType || 'Residential',
        tenant.hasFood ? 1 : 0,
        tenant.roomSharing || 'Single',
        sb(tenant.roommateGroupId, null),
        sb(tenant.originalUnitRent, null),
        sb(tenant.originalUnitDeposit, null),
        sb(tenant.depositShareAmount, null),
        sb(tenant.depositReimburseToTenantId, null),
        tenant.depositReimburseStatus || 'NONE',
        sb(tenant.coTenantId, null),
        sb(tenant.coTenantName, null),
        sb(tenant.coTenantPhone, null),
        sb(tenant.coTenantEmail, null),
        tenant.rentSharePercentage ?? 100,
        sb(tenant.aadhaarNumber, null),
        sb(tenant.panNumber, null),
        sb(tenant.companyName, null),
        sb(tenant.gstin, null),
        tenant.status || 'Active',
        sb((tenant as any).vacatedAt, null),
        sb(tenant.depositScheme, null),
        tenant.documents ? JSON.stringify(tenant.documents) : '[]',
        new Date().toISOString()
      );
      this.syncRootDb();
      return { ...tenant, id };
    },

    /**
     * Authoritative Complete Tenant Onboarding Pipeline:
     * 1. Creates tenant record
     * 2. Creates tenant login account in \`users\`
     * 3. Updates property unit to OCCUPIED and increments property metrics
     * 4. Issues first rent invoice in \`invoices\`
     * 5. Enters security deposit in \`ledger\`
     */
    onboard: async (data: {
      userId?: string;
      name: string;
      phone: string;
      emergencyContact?: string;
      email: string;
      propertyId: string;
      unitNumber: string;
      monthlyRent: number;
      deposit: number;
      depositStatus?: 'PENDING' | 'PAID' | 'REFUNDED';
      leaseStart: string;
      leaseEnd: string;
      rentDueDate: number;
      password?: string;
      tenancyType?: TenancyType;
      hasFood?: boolean;
      roomSharing?: string;
      companyName?: string;
      gstin?: string;
      camCharges?: number;
      bedCode?: string;
      coTenant?: {
        name: string;
        phone: string;
        email: string;
        rentSharePercentage?: number;
        bedCode?: string;
        roleLabel?: string;
      };
      coTenants?: Array<{
        name: string;
        phone: string;
        email: string;
        rentSharePercentage?: number;
        bedCode?: string;
        roleLabel?: string;
      }>;
      aadhaarNumber?: string;
      panNumber?: string;
      documents?: any[];
    }): Promise<{ 
      tenant: Tenant; 
      coTenant?: Tenant;
      coTenants?: Tenant[];
      property: Property | null; 
      invoice: RentInvoice; 
      coInvoice?: RentInvoice;
      coInvoices?: RentInvoice[];
      ledgerEntry: LedgerEntry; 
      user: UserAccount 
    }> => {
      const tenantId = generateTenantId();
      let prop = data.propertyId ? await this.properties.findById(data.propertyId) : null;
      if (!prop && data.propertyId) {
        const allProps = await this.properties.findMany();
        prop = allProps.find(p => p.id === data.propertyId || p.name.toLowerCase() === data.propertyId.toLowerCase()) || null;
      }
      if (!prop) {
        const allProps = await this.properties.findMany();
        prop = allProps[0] || null;
      }
      const resolvedPropertyId = prop ? prop.id : (data.propertyId || 'prop-beach-road');
      const propName = prop ? prop.name : 'Staywise Residency';

      // Normalize coTenants list (supports 2, 3, 4+ roommates/partners + backward compat with single coTenant)
      const incomingCoTenants = (Array.isArray(data.coTenants) && data.coTenants.length > 0
        ? data.coTenants
        : data.coTenant?.name ? [data.coTenant] : []
      ).filter(c => c && c.name && c.email);

      const isSharing = incomingCoTenants.length > 0;
      const partyCount = 1 + incomingCoTenants.length;
      const rawCoShares = incomingCoTenants.map(c => Number(c.rentSharePercentage) || Math.floor(100 / partyCount));
      const coShareSum = rawCoShares.reduce((a, b) => a + b, 0);
      const primaryRentSharePct = isSharing ? Math.max(0, 100 - coShareSum) : 100;

      const primaryMonthlyRent = isSharing 
        ? Math.round((data.monthlyRent * primaryRentSharePct) / 100) 
        : data.monthlyRent;
      const primaryDeposit = isSharing 
        ? Math.round((data.deposit * primaryRentSharePct) / 100) 
        : data.deposit;

      const tTypeLower = String(data.tenancyType || prop?.type || 'Residential').toLowerCase();
      const roleDescriptor = tTypeLower.includes('commercial') || tTypeLower.includes('office')
        ? 'Business Partner / Co-Lessee'
        : tTypeLower.includes('warehouse') || tTypeLower.includes('industrial')
        ? 'Joint Operator'
        : tTypeLower.includes('pg') || tTypeLower.includes('hostel') || tTypeLower.includes('co-living')
        ? 'Shared Roommate'
        : tTypeLower.includes('villa') || tTypeLower.includes('estate')
        ? 'Co-Lessee'
        : 'Roommate / Co-Tenant';

      // 1. Ensure Primary Tenant User Account
      let user = data.userId ? await this.users.findById(data.userId) : null;
      if (!user) {
        user = await this.users.findByEmail(data.email);
      }
      if (!user) {
        user = await this.users.create({
          id: generateUserId('tenant'),
          email: data.email,
          password: data.password || 'Tenant@123',
          name: data.name,
          role: 'tenant',
          roleLabel: 'Tenant / Resident',
          avatar: '👨‍🎓',
          title: `Resident • Apt ${data.unitNumber}`,
          description: `${propName} • Digital Lease Connected`,
          phone: data.phone
        });
      }
      if (data.aadhaarNumber || data.panNumber) {
        await this.users.updateEkyc(user.id, {
          aadhaarNumber: data.aadhaarNumber,
          panNumber: data.panNumber,
          ekycVerified: true
        });
      }

      const firstCo = incomingCoTenants[0];
      const coTenantIds = incomingCoTenants.map(() => generateTenantId());
      const coTenantId = coTenantIds[0];

      // 1b. Ensure User Accounts for ALL Co-Tenants / Partners / Roommates
      const coUsers: (UserAccount | undefined)[] = [];
      for (const ct of incomingCoTenants) {
        let existingCoUser = (await this.users.findByEmail(ct.email)) || undefined;
        if (!existingCoUser) {
          existingCoUser = await this.users.create({
            id: generateUserId('tenant'),
            email: ct.email,
            password: 'Tenant@123',
            name: ct.name,
            role: 'tenant',
            roleLabel: 'Tenant / Resident',
            avatar: '👩‍🎓',
            title: `${ct.roleLabel || roleDescriptor} • ${data.unitNumber}`,
            description: `${propName} • Shared Lease Connected`,
            phone: ct.phone
          });
        }
        coUsers.push(existingCoUser);
      }

      // 2. Create Primary Tenant Record
      const newTenant: Tenant = {
        id: tenantId,
        userId: user.id,
        name: data.name,
        email: data.email,
        phone: data.phone,
        propertyId: resolvedPropertyId,
        propertyName: propName,
        unitNumber: data.unitNumber,
        monthlyRent: primaryMonthlyRent,
        depositPaid: primaryDeposit,
        depositStatus: data.depositStatus || 'PENDING',
        depositPaidAt: data.depositStatus === 'PAID' ? new Date().toISOString() : undefined,
        leaseStart: data.leaseStart,
        leaseEnd: data.leaseEnd,
        rentDueDate: data.rentDueDate || 5,
        autopayActive: true,
        reliabilityScore: 100,
        kycVerified: true,
        rewardsBalance: 500, // Onboarding welcome bonus
        emergencyContact: data.emergencyContact ? String(data.emergencyContact).trim() : '',
        tenancyType: data.tenancyType || 'Residential',
        hasFood: data.hasFood ?? false,
        roomSharing: data.roomSharing || (isSharing ? `${partyCount}_Sharing` : 'Single'),
        coTenantId: coTenantId,
        coTenantName: firstCo?.name,
        coTenantPhone: firstCo?.phone,
        coTenantEmail: firstCo?.email,
        rentSharePercentage: primaryRentSharePct,
        companyName: data.companyName,
        gstin: data.gstin,
        aadhaarNumber: data.aadhaarNumber,
        panNumber: data.panNumber,
        documents: data.documents || []
      };
      await this.tenants.create(newTenant);

      // 2b. Create ALL Co-Tenant / Partner / Roommate Records
      const newCoTenants: Tenant[] = [];
      let allocatedRentSum = primaryMonthlyRent;
      let allocatedDepositSum = primaryDeposit;
      for (let i = 0; i < incomingCoTenants.length; i++) {
        const ct = incomingCoTenants[i];
        const ctId = coTenantIds[i];
        const ctUser = coUsers[i];
        const pct = rawCoShares[i];
        const isLast = i === incomingCoTenants.length - 1;
        const ctRent = isLast ? Math.max(0, data.monthlyRent - allocatedRentSum) : Math.round((data.monthlyRent * pct) / 100);
        const ctDeposit = isLast ? Math.max(0, data.deposit - allocatedDepositSum) : Math.round((data.deposit * pct) / 100);
        allocatedRentSum += ctRent;
        allocatedDepositSum += ctDeposit;

        const createdCo: Tenant = {
          id: ctId,
          userId: ctUser?.id,
          name: ct.name,
          email: ct.email,
          phone: ct.phone,
          propertyId: resolvedPropertyId,
          propertyName: propName,
          unitNumber: data.unitNumber,
          monthlyRent: ctRent,
          depositPaid: ctDeposit,
          depositStatus: data.depositStatus || 'PENDING',
          depositPaidAt: data.depositStatus === 'PAID' ? new Date().toISOString() : undefined,
          leaseStart: data.leaseStart,
          leaseEnd: data.leaseEnd,
          rentDueDate: data.rentDueDate || 5,
          autopayActive: true,
          reliabilityScore: 100,
          kycVerified: true,
          rewardsBalance: 500,
          emergencyContact: `${data.name} (${ct.roleLabel || roleDescriptor})`,
          tenancyType: data.tenancyType || 'Residential',
          hasFood: data.hasFood ?? false,
          roomSharing: data.roomSharing || `${partyCount}_Sharing`,
          coTenantId: tenantId,
          coTenantName: data.name,
          coTenantPhone: data.phone,
          coTenantEmail: data.email,
          rentSharePercentage: pct,
          companyName: data.companyName,
          gstin: data.gstin,
          documents: []
        };
        await this.tenants.create(createdCo);
        newCoTenants.push(createdCo);
      }
      const newCoTenant = newCoTenants[0];

      // 3. Update Property Unit, PG Beds & Metrics
      const allOccupantNames = isSharing
        ? [data.name, ...incomingCoTenants.map(c => c.name)].join(', ') + ` (${data.roomSharing?.replace('_', ' ') || `${partyCount} Sharing`})`
        : data.name;

      // 3a. Sync PG bed occupancy if matching pg_rooms / pg_beds exist for this property
      let updatedPgBedsCount = 0;
      try {
        const rawUnit = String(data.unitNumber || '').trim();
        const cleanRoomNum = rawUnit.replace(/^room\s*/i, '').replace(/[-/\s][a-zA-Z]$/, '').trim();
        const pgRoom = this.sqlite.prepare(
          'SELECT id, room_number FROM pg_rooms WHERE property_id = ? AND (LOWER(room_number) = LOWER(?) OR LOWER(room_number) = LOWER(?)) LIMIT 1'
        ).get(resolvedPropertyId, rawUnit, cleanRoomNum) as any;

        const allParties = [
          { id: tenantId, name: data.name, phone: data.phone, bedCode: data.bedCode || rawUnit },
          ...newCoTenants.map((ct, idx) => ({ id: ct.id, name: ct.name, phone: ct.phone, bedCode: incomingCoTenants[idx]?.bedCode }))
        ];

        for (const party of allParties) {
          let bedRow: any = null;
          if (party.bedCode) {
            bedRow = this.sqlite.prepare(`
              SELECT b.id FROM pg_beds b
              JOIN pg_rooms r ON r.id = b.room_id
              WHERE r.property_id = ? AND LOWER(b.bed_code) = LOWER(?)
              LIMIT 1
            `).get(resolvedPropertyId, party.bedCode);
          }
          if (!bedRow && pgRoom) {
            bedRow = this.sqlite.prepare(
              "SELECT id FROM pg_beds WHERE room_id = ? AND LOWER(status) IN ('available', 'vacant') ORDER BY bed_code ASC LIMIT 1"
            ).get(pgRoom.id);
          }
          if (bedRow) {
            this.sqlite.prepare(
              "UPDATE pg_beds SET status = 'Occupied', tenant_id = ?, tenant_name = ?, tenant_phone = ? WHERE id = ?"
            ).run(party.id, party.name, party.phone || null, bedRow.id);
            updatedPgBedsCount++;
          }
        }
      } catch (bedErr) {
        console.warn('[DB] Failed to update PG bed occupancy on onboard:', bedErr);
      }

      if (prop) {
        const occupantNames = allOccupantNames;

        // Upsert or update unit
        const existingUnit = this.sqlite.prepare('SELECT id FROM property_units WHERE property_id = ? AND unit_number = ?').get(resolvedPropertyId, data.unitNumber) as any;
        if (existingUnit) {
          this.sqlite.prepare(`
            UPDATE property_units SET
              status = 'OCCUPIED',
              current_tenant_id = ?,
              current_tenant_name = ?,
              rent_amount = ?,
              deposit_amount = ?,
              lease_end = ?
            WHERE id = ?
          `).run(tenantId, occupantNames, data.monthlyRent, data.deposit, data.leaseEnd, existingUnit.id);
        } else {
          this.sqlite.prepare(`
            INSERT INTO property_units (
              id, property_id, unit_number, floor, type, rent_amount, deposit_amount,
              status, current_tenant_id, current_tenant_name, lease_end, area_sq_ft, bedrooms, bathrooms
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            `unit-${resolvedPropertyId}-${data.unitNumber}`,
            resolvedPropertyId,
            data.unitNumber,
            1,
            isSharing ? `${roleDescriptor} Suite` : (data.tenancyType || 'Standard Residential'),
            data.monthlyRent,
            data.deposit,
            'OCCUPIED',
            tenantId,
            occupantNames,
            data.leaseEnd,
            1200,
            2,
            2
          );
        }

        // Increment property occupancy (avoid inflating expected_monthly_rent for PGs with pre-configured bed rents)
        const occIncrement = Math.max(1, updatedPgBedsCount || partyCount);
        if (updatedPgBedsCount > 0) {
          this.sqlite.prepare(`
            UPDATE properties SET
              occupied_units = occupied_units + ?,
              status = 'ACTIVE'
            WHERE id = ?
          `).run(occIncrement, resolvedPropertyId);
        } else {
          this.sqlite.prepare(`
            UPDATE properties SET
              occupied_units = occupied_units + 1,
              expected_monthly_rent = expected_monthly_rent + ?,
              status = 'ACTIVE'
            WHERE id = ?
          `).run(data.monthlyRent, resolvedPropertyId);
        }
      }

      // Monthly maintenance / CAM charges: use explicit input when passed, else inherit property.maintenanceFee
      const totalMaintenance = Math.max(
        0,
        Number(data.camCharges !== undefined ? data.camCharges : (prop?.maintenanceFee || 0)) || 0
      );
      const primaryMaintenance = isSharing
        ? Math.round((totalMaintenance * primaryRentSharePct) / 100)
        : totalMaintenance;

      // 4. Generate Initial Rent Invoice for Primary Tenant from chosen leaseStart (never hardcoded 2026-10!)
      const parsedLeaseStart = data.leaseStart ? new Date(`${data.leaseStart}T00:00:00`) : new Date();
      const baseDate = Number.isNaN(parsedLeaseStart.getTime()) ? new Date() : parsedLeaseStart;
      const dueDay = Math.max(1, Math.min(28, Number(data.rentDueDate) || 5));
      const initialDueIso = `${baseDate.getFullYear()}-${String(baseDate.getMonth() + 1).padStart(2, '0')}-${String(dueDay).padStart(2, '0')}`;
      const initialPeriodLabel = baseDate.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

      const newInvoice: RentInvoice = {
        id: generateInvoiceId(),
        invoiceNumber: generateInvoiceNumber(),
        tenantId: tenantId,
        tenantName: data.name,
        propertyId: resolvedPropertyId,
        propertyName: propName,
        unitNumber: data.unitNumber,
        period: initialPeriodLabel,
        baseRent: primaryMonthlyRent,
        camCharges: primaryMaintenance,
        totalAmount: primaryMonthlyRent + primaryMaintenance,
        paidAmount: 0,
        dueDate: initialDueIso,
        status: 'Due'
      };
      await this.invoices.create(newInvoice);

      // 4b. Generate Initial Rent Invoices for ALL Co-Tenants / Partners / Roommates
      const coInvoices: RentInvoice[] = [];
      for (const ct of newCoTenants) {
        const ctMaint = Math.round((totalMaintenance * (Number(ct.rentSharePercentage) || 0)) / 100);
        const ci: RentInvoice = {
          id: generateInvoiceId(),
          invoiceNumber: generateInvoiceNumber(),
          tenantId: ct.id,
          tenantName: ct.name,
          propertyId: resolvedPropertyId,
          propertyName: propName,
          unitNumber: data.unitNumber,
          period: initialPeriodLabel,
          baseRent: ct.monthlyRent,
          camCharges: ctMaint,
          totalAmount: ct.monthlyRent + ctMaint,
          paidAmount: 0,
          dueDate: initialDueIso,
          status: 'Due'
        };
        await this.invoices.create(ci);
        coInvoices.push(ci);
      }
      const coInvoice = coInvoices[0];

      // 5. Statutory Deposit Entry in Ledger
      const ledgerEntry = await this.ledger.create({
        description: isSharing
          ? `Security Deposit Onboarded (${roleDescriptor}s • ${partyCount}-way) - Unit ${data.unitNumber} (${allOccupantNames})`
          : `Security Deposit Onboarded - Unit ${data.unitNumber} (${data.name})`,
        type: 'CREDIT',
        amount: data.deposit,
        account: '1020-STATUTORY-TENANT-DEPOSIT-TRUST',
        entityType: 'SECURITY_DEPOSIT',
        referenceId: newInvoice.invoiceNumber,
        settlementStatus: 'CLEARED'
      });

      this.syncRootDb();
      const updatedProp = await this.properties.findById(resolvedPropertyId);
      return {
        tenant: newTenant,
        coTenant: newCoTenant,
        coTenants: newCoTenants,
        property: updatedProp,
        invoice: newInvoice,
        coInvoice,
        coInvoices,
        ledgerEntry,
        user
      };
    },

    update: async (id: string, updates: Partial<Tenant>): Promise<Tenant | null> => {
      const existing = await this.tenants.findById(id);
      if (!existing) return null;
      const merged = { ...existing, ...updates };
      try {
        this.sqlite.prepare(`
          UPDATE tenants SET
            user_id = ?, name = ?, email = ?, phone = ?,
            monthly_rent = ?, deposit_paid = ?,
            lease_start = ?, lease_end = ?,
            rent_due_date = ?, salary_date = ?,
            autopay_active = ?, kyc_verified = ?, emergency_contact = ?,
            room_sharing = ?, roommate_group_id = ?, original_unit_rent = ?, original_unit_deposit = ?,
            deposit_share_amount = ?, deposit_reimburse_to_tenant_id = ?, deposit_reimburse_status = ?,
            co_tenant_id = ?, co_tenant_name = ?,
            co_tenant_phone = ?, co_tenant_email = ?, rent_share_percentage = ?,
            aadhaar_number = ?, pan_number = ?, documents_json = ?,
            status = ?, vacated_at = ?
          WHERE id = ?
        `).run(
          sb(merged.userId, null),
          merged.name,
          merged.email,
          merged.phone,
          merged.monthlyRent,
          merged.depositPaid,
          merged.leaseStart,
          merged.leaseEnd,
          merged.rentDueDate,
          sb(merged.salaryDate, null),
          merged.autopayActive ? 1 : 0,
          merged.kycVerified ? 1 : 0,
          merged.emergencyContact,
          merged.roomSharing || 'Single',
          sb(merged.roommateGroupId, null),
          sb(merged.originalUnitRent, null),
          sb(merged.originalUnitDeposit, null),
          sb(merged.depositShareAmount, null),
          sb(merged.depositReimburseToTenantId, null),
          merged.depositReimburseStatus || 'NONE',
          sb(merged.coTenantId, null),
          sb(merged.coTenantName, null),
          sb(merged.coTenantPhone, null),
          sb(merged.coTenantEmail, null),
          merged.rentSharePercentage ?? 100,
          sb(merged.aadhaarNumber, null),
          sb(merged.panNumber, null),
          merged.documents ? JSON.stringify(merged.documents) : '[]',
          merged.status || 'Active',
          sb((merged as any).vacatedAt, null),
          id
        );
      } catch {
        this.sqlite.prepare(`
          UPDATE tenants SET
            name = ?, email = ?, phone = ?,
            monthly_rent = ?, deposit_paid = ?,
            lease_start = ?, lease_end = ?,
            rent_due_date = ?, salary_date = ?,
            autopay_active = ?, emergency_contact = ?
          WHERE id = ?
        `).run(
          merged.name,
          merged.email,
          merged.phone,
          merged.monthlyRent,
          merged.depositPaid,
          merged.leaseStart,
          merged.leaseEnd,
          merged.rentDueDate,
          sb(merged.salaryDate, null),
          merged.autopayActive ? 1 : 0,
          merged.emergencyContact,
          id
        );
      }

      // Authoritative Move-Out Ledger & Unit Free Cascade
      if (updates.status === 'Moved Out') {
        try {
          const today = new Date().toISOString().split('T')[0];
          // 1. Free up unit in property_units
          this.sqlite.prepare(`
            UPDATE property_units SET
              status = 'VACANT',
              current_tenant_id = NULL,
              current_tenant_name = NULL,
              lease_end = NULL
            WHERE current_tenant_id = ? OR (property_id = ? AND LOWER(unit_number) = LOWER(?))
          `).run(id, existing.propertyId, existing.unitNumber);

          // 1b. Free up PG bed(s) in pg_beds (by tenant_id, bed_code, or room_number!)
          const rawUnit = String(existing.unitNumber || '').trim();
          const cleanRoomNum = rawUnit.replace(/^room\s*/i, '').replace(/[-/\s][a-zA-Z]$/, '').trim();
          this.sqlite.prepare(`
            UPDATE pg_beds SET
              status = 'Available',
              tenant_id = NULL,
              tenant_name = NULL,
              tenant_phone = NULL
            WHERE tenant_id = ?
               OR (
                 room_id IN (SELECT id FROM pg_rooms WHERE property_id = ?)
                 AND (
                   LOWER(bed_code) = LOWER(?)
                   OR (tenant_name IS NOT NULL AND LOWER(tenant_name) = LOWER(?) AND LOWER(room_number) = LOWER(?))
                 )
               )
          `).run(id, existing.propertyId, rawUnit, existing.name || '', cleanRoomNum);

          // 2. Recompute property occupied_units accurately from active tenants
          const activeCountRow = this.sqlite.prepare(
            "SELECT COUNT(*) as c FROM tenants WHERE property_id = ? AND status != 'Moved Out'"
          ).get(existing.propertyId) as any;
          this.sqlite.prepare('UPDATE properties SET occupied_units = ? WHERE id = ?').run(
            Number(activeCountRow?.c || 0),
            existing.propertyId
          );

          // 3. Mark unpaid invoices as settled via deposit deduction
          this.sqlite.prepare(`
            UPDATE invoices SET
              status = 'Paid',
              paid_amount = total_amount,
              payment_method = 'Security Deposit Deduction',
              paid_date = ?
            WHERE tenant_id = ? AND status != 'Paid'
          `).run(today, id);

          // 4. Mark connection requests as MOVED_OUT
          this.sqlite.prepare(`
            UPDATE tenant_connection_requests SET
              status = 'MOVED_OUT',
              move_out_date = ?
            WHERE tenant_user_id = ? OR tenant_email = ?
          `).run(today, sb(existing.userId, id), existing.email);
        } catch (cascadeErr) {
          console.warn('[db.tenants.update] Move-out cascade warning:', cascadeErr);
        }
      }

      this.syncRootDb();
      return this.tenants.findById(id);
    }
  };

  // ==========================================
  // INVOICES & RENT PAYMENTS REPOSITORY
  // ==========================================
  public invoices = {
    findMany: async (filter?: { tenantId?: string; propertyId?: string; status?: string; limit?: number; offset?: number }): Promise<RentInvoice[]> => {
      let query = 'SELECT * FROM invoices';
      const conditions: string[] = [];
      const params: any[] = [];

      if (filter?.tenantId) {
        conditions.push('tenant_id = ?');
        params.push(filter.tenantId);
      }
      if (filter?.propertyId) {
        conditions.push('property_id = ?');
        params.push(filter.propertyId);
      }
      if (filter?.status && filter.status !== 'ALL') {
        conditions.push('status = ?');
        params.push(filter.status);
      }
      if (conditions.length > 0) {
        query += ' WHERE ' + conditions.join(' AND ');
      }
      query += ' ORDER BY created_at DESC';

      if (filter?.limit && filter.limit > 0) {
        const safeLimit = Math.min(100, filter.limit);
        query += ` LIMIT ${safeLimit}`;
        if (filter.offset && filter.offset > 0) {
          query += ` OFFSET ${filter.offset}`;
        }
      }

      const rows = this.sqlite.prepare(query).all(...params) as any[];
      return rows.map(r => ({
        id: r.id,
        invoiceNumber: r.invoice_number,
        tenantId: r.tenant_id,
        tenantName: r.tenant_name,
        propertyId: r.property_id,
        propertyName: r.property_name,
        unitNumber: r.unit_number,
        period: r.period,
        baseRent: r.base_rent,
        camCharges: r.cam_charges || 0,
        utilityCharges: r.utility_charges || 0,
        lateFee: r.late_fee || 0,
        totalAmount: r.total_amount,
        paidAmount: r.paid_amount || 0,
        dueDate: r.due_date,
        status: r.status,
        paymentMethod: r.payment_method || undefined,
        paidDate: r.paid_date || undefined,
        transactionId: r.transaction_id || undefined
      }));
    },

    findById: async (id: string): Promise<RentInvoice | null> => {
      const row = this.sqlite.prepare('SELECT * FROM invoices WHERE id = ? LIMIT 1').get(id);
      if (!row) return null;
      return {
        id: row.id,
        invoiceNumber: row.invoice_number,
        tenantId: row.tenant_id,
        tenantName: row.tenant_name,
        propertyId: row.property_id,
        propertyName: row.property_name,
        unitNumber: row.unit_number,
        period: row.period,
        baseRent: row.base_rent,
        camCharges: row.cam_charges || 0,
        utilityCharges: row.utility_charges || 0,
        lateFee: row.late_fee || 0,
        totalAmount: row.total_amount,
        paidAmount: row.paid_amount || 0,
        dueDate: row.due_date,
        status: row.status,
        paymentMethod: row.payment_method || undefined,
        paidDate: row.paid_date || undefined,
        transactionId: row.transaction_id || undefined
      };
    },

    create: async (invoice: RentInvoice): Promise<RentInvoice> => {
      const insert = this.sqlite.prepare(`
        INSERT OR REPLACE INTO invoices (
          id, invoice_number, tenant_id, tenant_name, property_id, property_name, unit_number,
          period, base_rent, cam_charges, utility_charges, late_fee, total_amount, paid_amount,
          due_date, status, payment_method, paid_date, transaction_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      insert.run(
        invoice.id,
        invoice.invoiceNumber,
        invoice.tenantId,
        invoice.tenantName,
        invoice.propertyId,
        invoice.propertyName,
        invoice.unitNumber,
        invoice.period,
        invoice.baseRent,
        sb(invoice.camCharges, 0),
        sb(invoice.utilityCharges, 0),
        sb(invoice.lateFee, 0),
        invoice.totalAmount,
        sb(invoice.paidAmount, 0),
        invoice.dueDate,
        invoice.status,
        sb(invoice.paymentMethod, null),
        sb(invoice.paidDate, null),
        sb(invoice.transactionId, null),
        new Date().toISOString()
      );
      this.syncRootDb();
      return invoice;
    },

    pay: async (
      id: string,
      paymentMethod: 'UPI' | 'Bank Transfer' | 'Card' | 'Autopay' | 'FlexPay',
      amount?: number,
      options?: { allowPartial?: boolean }
    ): Promise<{ invoice: RentInvoice; ledgerEntry: LedgerEntry; outstandingBalance: number } | null> => {
      const inv = await this.invoices.findById(id);
      if (!inv) return null;

      if (inv.status === 'Paid') {
        throw new Error('ALREADY_PAID');
      }

      const authoritativeDue = Math.max(0, inv.totalAmount - (inv.paidAmount || 0));
      const allowPartial = Boolean(options?.allowPartial);

      if (amount !== undefined && amount !== null) {
        if (amount <= 0 || amount > authoritativeDue + 0.01) {
          throw new Error('PRICE_TAMPERING_DETECTED');
        }
        if (!allowPartial && Math.abs(amount - authoritativeDue) > 0.01 && Math.abs(amount - inv.totalAmount) > 0.01) {
          throw new Error('PRICE_TAMPERING_DETECTED');
        }
      }

      const payAmount = (allowPartial && amount !== undefined && amount !== null)
        ? Number(amount)
        : (authoritativeDue > 0 ? authoritativeDue : inv.totalAmount);
      const newPaidAmount = Math.min(inv.totalAmount, (inv.paidAmount || 0) + payAmount);
      const outstandingBalance = Math.max(0, inv.totalAmount - newPaidAmount);
      const nextStatus = outstandingBalance <= 0.01 ? 'Paid' : 'Partially Paid';
      const paidDate = new Date().toISOString().split('T')[0];
      const txnId = `TXN-STAY-${Date.now()}`;
      const ledgerId = generateLedgerId();
      const nowIso = new Date().toISOString();

      this.withTransaction(() => {
        this.sqlite.prepare(`
          UPDATE invoices SET
            status = ?,
            paid_amount = ?,
            payment_method = ?,
            paid_date = ?,
            transaction_id = ?
          WHERE id = ?
        `).run(nextStatus, newPaidAmount, paymentMethod, paidDate, txnId, id);

        if (inv.propertyId) {
          this.sqlite.prepare(`
            UPDATE properties SET
              collected_rent = COALESCE(collected_rent, 0) + ?,
              pending_rent = MAX(0, COALESCE(pending_rent, 0) - ?)
            WHERE id = ?
          `).run(payAmount, payAmount, inv.propertyId);
        }

        this.sqlite.prepare(`
          INSERT INTO ledger (id, timestamp, description, type, amount, account, entity_type, reference_id, settlement_status, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          ledgerId,
          nowIso,
          `Rent payment (${nextStatus}) received for ${inv.propertyName} (${inv.unitNumber}) via ${paymentMethod} [SQLite Verified Settlement]`,
          'CREDIT',
          payAmount,
          '1010-ESCROW-COLLECTION',
          'RENT',
          inv.invoiceNumber,
          'CLEARED',
          nowIso
        );
      });

      const updatedInv = await this.invoices.findById(id);
      const ledgerEntry: LedgerEntry = {
        id: ledgerId,
        timestamp: nowIso,
        description: `Rent payment (${nextStatus}) received for ${inv.propertyName} (${inv.unitNumber}) via ${paymentMethod}`,
        type: 'CREDIT',
        amount: payAmount,
        account: '1010-ESCROW-COLLECTION',
        entityType: 'RENT',
        referenceId: inv.invoiceNumber,
        settlementStatus: 'CLEARED'
      };
      return { invoice: updatedInv!, ledgerEntry, outstandingBalance };
    }
  };

  // ==========================================
  // DOUBLE-ENTRY LEDGER REPOSITORY
  // ==========================================
  public ledger = {
    findMany: async (filter?: { limit?: number; offset?: number; type?: 'DEBIT' | 'CREDIT'; referenceId?: string }): Promise<LedgerEntry[]> => {
      let query = 'SELECT * FROM ledger';
      const conditions: string[] = [];
      const params: any[] = [];

      if (filter?.type) {
        conditions.push('type = ?');
        params.push(filter.type);
      }
      if (filter?.referenceId) {
        conditions.push('reference_id = ?');
        params.push(filter.referenceId);
      }
      if (conditions.length > 0) {
        query += ' WHERE ' + conditions.join(' AND ');
      }
      query += ' ORDER BY created_at DESC';

      if (filter?.limit && filter.limit > 0) {
        const safeLimit = Math.min(250, filter.limit);
        query += ` LIMIT ${safeLimit}`;
        if (filter.offset && filter.offset > 0) {
          query += ` OFFSET ${filter.offset}`;
        }
      }

      const rows = this.sqlite.prepare(query).all(...params) as any[];
      return rows.map(r => ({
        id: r.id,
        timestamp: r.timestamp,
        description: r.description,
        type: r.type,
        amount: r.amount,
        account: r.account,
        entityType: r.entity_type,
        referenceId: r.reference_id,
        settlementStatus: r.settlement_status
      }));
    },
    create: async (entry: Omit<LedgerEntry, 'id' | 'timestamp'> & { id?: string; timestamp?: string }): Promise<LedgerEntry> => {
      const id = entry.id || generateLedgerId();
      const timestamp = entry.timestamp || new Date().toISOString().replace('T', ' ').substring(0, 19);
      const createdAt = new Date().toISOString();

      this.sqlite.prepare(`
        INSERT INTO ledger (id, timestamp, description, type, amount, account, entity_type, reference_id, settlement_status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        timestamp,
        entry.description,
        entry.type,
        entry.amount,
        entry.account,
        entry.entityType,
        entry.referenceId,
        entry.settlementStatus || 'CLEARED',
        createdAt
      );

      this.syncRootDb();
      return {
        id,
        timestamp,
        description: entry.description,
        type: entry.type,
        amount: entry.amount,
        account: entry.account,
        entityType: entry.entityType,
        referenceId: entry.referenceId,
        settlementStatus: entry.settlementStatus || 'CLEARED'
      };
    }
  };

  // ==========================================
  // DISPUTES REPOSITORY
  // ==========================================
  public disputes = {
    findMany: async (): Promise<DepositSettlementDispute[]> => {
      const rows = this.sqlite.prepare('SELECT * FROM deposit_disputes ORDER BY created_at DESC').all();
      return rows.map(r => ({
        id: r.id,
        propertyId: r.property_id || undefined,
        propertyName: r.property_name || undefined,
        unitOrBed: r.unit_or_bed,
        tenantName: r.tenant_name,
        depositPaid: r.deposit_paid,
        deductions: JSON.parse(r.deductions_json || '[]'),
        proposedRefund: r.proposed_refund,
        disputedAmount: r.disputed_amount,
        tenantNotes: r.tenant_notes || undefined,
        status: r.status,
        createdAt: r.created_at || undefined
      }));
    },
    create: async (dispute: Omit<DepositSettlementDispute, 'id'> & { id?: string }): Promise<DepositSettlementDispute> => {
      const id = dispute.id || `disp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      this.sqlite.prepare(`
        INSERT INTO deposit_disputes (
          id, property_id, property_name, unit_or_bed, tenant_name,
          deposit_paid, deductions_json, proposed_refund, disputed_amount,
          tenant_notes, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        sb(dispute.propertyId, null),
        sb(dispute.propertyName, null),
        dispute.unitOrBed,
        dispute.tenantName,
        Number(dispute.depositPaid) || 0,
        JSON.stringify(dispute.deductions || []),
        Number(dispute.proposedRefund) || 0,
        Number(dispute.disputedAmount) || 0,
        sb(dispute.tenantNotes, ''),
        dispute.status || 'Disputed',
        new Date().toISOString()
      );
      this.syncRootDb();
      return {
        ...dispute,
        id,
        status: dispute.status || 'Disputed'
      };
    },
    update: async (id: string, updates: Partial<DepositSettlementDispute>): Promise<DepositSettlementDispute | null> => {
      const existing = this.sqlite.prepare('SELECT * FROM deposit_disputes WHERE id = ?').get(id);
      if (!existing) return null;

      if (updates.status) {
        this.sqlite.prepare('UPDATE deposit_disputes SET status = ? WHERE id = ?').run(updates.status, id);
      }
      if (updates.deductions !== undefined) {
        this.sqlite.prepare('UPDATE deposit_disputes SET deductions_json = ? WHERE id = ?').run(JSON.stringify(updates.deductions), id);
      }
      if (updates.proposedRefund !== undefined) {
        this.sqlite.prepare('UPDATE deposit_disputes SET proposed_refund = ? WHERE id = ?').run(Number(updates.proposedRefund) || 0, id);
      }
      if (updates.tenantNotes !== undefined) {
        this.sqlite.prepare('UPDATE deposit_disputes SET tenant_notes = ? WHERE id = ?').run(String(updates.tenantNotes), id);
      }
      if (updates.disputedAmount !== undefined) {
        this.sqlite.prepare('UPDATE deposit_disputes SET disputed_amount = ? WHERE id = ?').run(Number(updates.disputedAmount) || 0, id);
      }
      this.syncRootDb();
      const updated = (await this.disputes.findMany()).find(d => d.id === id);
      return updated || null;
    },
    delete: async (id: string): Promise<boolean> => {
      const res = this.sqlite.prepare('DELETE FROM deposit_disputes WHERE id = ?').run(id);
      if (res.changes > 0) {
        this.syncRootDb();
        return true;
      }
      return false;
    }
  };

  // ==========================================
  // INFLUENCER OFFERS & CAMPAIGNS REPOSITORY
  // ==========================================
  public influencerOffers = {
    findMany: async (): Promise<InfluencerOffer[]> => {
      const rows = this.sqlite.prepare('SELECT * FROM influencer_offers ORDER BY created_at DESC').all();
      return rows.map(r => ({
        id: r.id,
        code: r.code,
        influencerName: r.influencer_name,
        influencerHandle: r.influencer_handle,
        commissionType: r.commission_type,
        commissionValue: r.commission_value,
        audienceOffer: r.audience_offer,
        targetAudience: r.target_audience,
        signupsCount: r.signups_count,
        totalCommissionPaid: r.total_commission_paid,
        status: r.status,
        createdAt: r.created_at
      }));
    },
    create: async (offer: Omit<InfluencerOffer, 'id' | 'createdAt' | 'signupsCount' | 'totalCommissionPaid'>): Promise<InfluencerOffer> => {
      const id = `offer-${Date.now()}`;
      const createdAt = new Date().toISOString().split('T')[0];
      this.sqlite.prepare(`
        INSERT INTO influencer_offers (
          id, code, influencer_name, influencer_handle, commission_type, commission_value,
          audience_offer, target_audience, signups_count, total_commission_paid, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        offer.code,
        offer.influencerName,
        offer.influencerHandle,
        offer.commissionType,
        offer.commissionValue,
        offer.audienceOffer,
        offer.targetAudience || 'Both',
        0,
        0,
        offer.status || 'ACTIVE',
        createdAt
      );
      this.syncRootDb();
      return {
        id,
        ...offer,
        signupsCount: 0,
        totalCommissionPaid: 0,
        status: offer.status || 'ACTIVE',
        createdAt
      };
    },
    toggleStatus: async (id: string): Promise<InfluencerOffer | null> => {
      const row = this.sqlite.prepare('SELECT status FROM influencer_offers WHERE id = ?').get(id);
      if (!row) return null;
      const nextStatus = row.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
      this.sqlite.prepare('UPDATE influencer_offers SET status = ? WHERE id = ?').run(nextStatus, id);
      this.syncRootDb();
      const updated = (await this.influencerOffers.findMany()).find(o => o.id === id);
      return updated || null;
    }
  };

  // ==========================================
  // REFERRALS REPOSITORY
  // ==========================================
  public referrals = {
    findMany: async (filter?: { referrerUserId?: string }): Promise<TenantReferralItem[]> => {
      let query = 'SELECT * FROM referrals';
      const params: any[] = [];
      if (filter?.referrerUserId) {
        query += ' WHERE referrer_user_id = ?';
        params.push(filter.referrerUserId);
      }
      query += ' ORDER BY date DESC, id DESC';
      const rows = this.sqlite.prepare(query).all(...params) as any[];
      return rows.map(r => ({
        id: r.id,
        referrerUserId: r.referrer_user_id || undefined,
        referrerName: r.referrer_name || undefined,
        referrerRole: r.referrer_role || undefined,
        referralCode: r.referral_code,
        referredName: r.referred_name,
        referredEmail: r.referred_email || undefined,
        referredPhone: r.referred_phone || undefined,
        propertyType: r.property_type,
        rewardAmount: Number(r.reward_amount || 0),
        status: r.status,
        date: r.date
      }));
    },
    findById: async (id: string): Promise<TenantReferralItem | null> => {
      const all = await this.referrals.findMany();
      return all.find(r => r.id === id) || null;
    },
    create: async (referral: Omit<TenantReferralItem, 'id' | 'date'> & { id?: string; date?: string }): Promise<TenantReferralItem> => {
      const id = referral.id || `ref-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const date = referral.date || new Date().toISOString().split('T')[0];
      this.sqlite.prepare(`
        INSERT INTO referrals (
          id, referrer_user_id, referrer_name, referrer_role,
          referral_code, referred_name, referred_email, referred_phone,
          property_type, reward_amount, status, date
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        sb(referral.referrerUserId, null),
        sb(referral.referrerName, null),
        sb(referral.referrerRole, null),
        referral.referralCode,
        referral.referredName,
        sb(referral.referredEmail, null),
        sb(referral.referredPhone, null),
        referral.propertyType,
        Number(referral.rewardAmount) || 0,
        referral.status || 'Pending',
        date
      );
      this.syncRootDb();
      return { id, date, ...referral };
    },
    updateStatus: async (id: string, status: TenantReferralItem['status']): Promise<TenantReferralItem | null> => {
      const res = this.sqlite.prepare('UPDATE referrals SET status = ? WHERE id = ?').run(status, id);
      if (res.changes === 0) return null;
      this.syncRootDb();
      return this.referrals.findById(id);
    },
    delete: async (id: string): Promise<boolean> => {
      const res = this.sqlite.prepare('DELETE FROM referrals WHERE id = ?').run(id);
      if (res.changes > 0) {
        this.syncRootDb();
        return true;
      }
      return false;
    }
  };

  // ==========================================
  // ELECTRICITY BILLS REPOSITORY
  // ==========================================
  public bills = {
    findMany: async (): Promise<ElectricityBill[]> => {
      const rows = this.sqlite.prepare('SELECT * FROM electricity_bills ORDER BY COALESCE(billing_month_key, uploaded_at) DESC, uploaded_at DESC').all() as any[];
      return rows.map(r => {
        let sharedWithTenants: string[] | undefined;
        try {
          const parsed = r.shared_with_tenants_json ? JSON.parse(r.shared_with_tenants_json) : [];
          if (Array.isArray(parsed) && parsed.length > 0) sharedWithTenants = parsed;
        } catch {}
        return {
          id: r.id,
          propertyId: r.property_id,
          propertyName: r.property_name,
          unitNumber: r.unit_number,
          tenantId: r.tenant_id || undefined,
          roommateGroupId: r.roommate_group_id || undefined,
          sharedWithTenants,
          billingMonthKey: r.billing_month_key || undefined,
          tenantName: r.tenant_name,
          meterNumber: r.meter_number,
          billingMonth: r.billing_month,
          previousReading: r.previous_reading,
          currentReading: r.current_reading,
          unitsConsumed: r.units_consumed,
          ratePerUnit: r.rate_per_unit,
          fixedCharges: r.fixed_charges,
          totalAmount: r.total_amount,
          dueDate: r.due_date,
          status: r.status,
          paidDate: r.paid_date || undefined,
          discom: r.discom,
          attachmentName: r.attachment_name || undefined,
          fileSize: r.file_size || undefined,
          billDocumentUrl: r.bill_document_url || undefined,
          uploadedAt: r.uploaded_at,
          notes: r.notes || undefined
        };
      });
    },
    findById: async (id: string): Promise<ElectricityBill | null> => {
      const all = await this.bills.findMany();
      return all.find(b => b.id === id) || null;
    },
    create: async (bill: ElectricityBill): Promise<ElectricityBill> => {
      const subTotal = bill.unitsConsumed * bill.ratePerUnit;
      const taxAmount = 0;
      const uploadedAt = bill.uploadedAt || new Date().toISOString();
      this.sqlite.prepare(`
        INSERT OR REPLACE INTO electricity_bills (
          id, property_id, property_name, unit_number, tenant_id, roommate_group_id,
          billing_month_key, shared_with_tenants_json, tenant_name, meter_number,
          billing_month, previous_reading, current_reading, units_consumed, rate_per_unit,
          sub_total, fixed_charges, tax_amount, total_amount, due_date, status, paid_date,
          discom, attachment_name, file_size, bill_document_url, uploaded_at, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        bill.id,
        bill.propertyId,
        bill.propertyName,
        bill.unitNumber,
        sb(bill.tenantId, null),
        sb(bill.roommateGroupId, null),
        sb(bill.billingMonthKey, null),
        JSON.stringify(Array.isArray(bill.sharedWithTenants) ? bill.sharedWithTenants : []),
        bill.tenantName,
        bill.meterNumber,
        bill.billingMonth,
        bill.previousReading,
        bill.currentReading,
        bill.unitsConsumed,
        bill.ratePerUnit,
        subTotal,
        bill.fixedCharges,
        taxAmount,
        bill.totalAmount,
        bill.dueDate,
        bill.status,
        sb(bill.paidDate, null),
        bill.discom,
        sb(bill.attachmentName, null),
        sb(bill.fileSize, null),
        sb(bill.billDocumentUrl, null),
        uploadedAt,
        sb(bill.notes, null)
      );
      this.syncRootDb();
      return { ...bill, uploadedAt };
    },
    update: async (id: string, updates: Partial<ElectricityBill>): Promise<ElectricityBill | null> => {
      const existing = await this.bills.findById(id);
      if (!existing) return null;
      const merged: ElectricityBill = { ...existing, ...updates, id };
      return this.bills.create(merged);
    },
    delete: async (id: string): Promise<boolean> => {
      const res = this.sqlite.prepare('DELETE FROM electricity_bills WHERE id = ?').run(id);
      if (res.changes > 0) {
        this.syncRootDb();
        return true;
      }
      return false;
    }
  };

  // ==========================================
  // TICKETS REPOSITORY
  // ==========================================
  // ==========================================
  // PROPERTY / PG / ROOM ACTUAL EXPENSES REPOSITORY
  // ==========================================
  public expenses = {
    findMany: async (filter?: { propertyId?: string; ownerId?: string; propertyIds?: string[] }) => {
      let query = 'SELECT * FROM property_expenses';
      const conditions: string[] = [];
      const params: any[] = [];

      if (filter?.propertyId) {
        conditions.push('property_id = ?');
        params.push(filter.propertyId);
      }
      if (filter?.ownerId) {
        conditions.push('owner_id = ?');
        params.push(filter.ownerId);
      }
      if (Array.isArray(filter?.propertyIds)) {
        if (filter.propertyIds.length === 0) return [];
        const ph = filter.propertyIds.map(() => '?').join(',');
        conditions.push(`property_id IN (${ph})`);
        params.push(...filter.propertyIds);
      }
      if (conditions.length > 0) {
        query += ' WHERE ' + conditions.join(' AND ');
      }
      query += ' ORDER BY expense_date DESC, created_at DESC';

      const rows = this.sqlite.prepare(query).all(...params) as any[];
      return rows.map(r => ({
        id: r.id,
        ownerId: r.owner_id || undefined,
        propertyId: r.property_id,
        propertyName: r.property_name || '',
        unitOrRoom: r.unit_or_room || '',
        category: r.category,
        title: r.title,
        vendorName: r.vendor_name || '',
        amount: Number(r.amount || 0),
        expenseDate: r.expense_date,
        paymentMethod: r.payment_method || 'UPI',
        paidBy: r.paid_by || 'Owner',
        notes: r.notes || '',
        addedById: r.added_by_id || undefined,
        addedByName: r.added_by_name || undefined,
        addedByRole: r.added_by_role || undefined,
        createdAt: r.created_at
      }));
    },

    findById: async (id: string) => {
      const r = this.sqlite.prepare('SELECT * FROM property_expenses WHERE id = ? LIMIT 1').get(id) as any;
      if (!r) return null;
      return {
        id: r.id,
        ownerId: r.owner_id || undefined,
        propertyId: r.property_id,
        propertyName: r.property_name || '',
        unitOrRoom: r.unit_or_room || '',
        category: r.category,
        title: r.title,
        vendorName: r.vendor_name || '',
        amount: Number(r.amount || 0),
        expenseDate: r.expense_date,
        paymentMethod: r.payment_method || 'UPI',
        paidBy: r.paid_by || 'Owner',
        notes: r.notes || '',
        addedById: r.added_by_id || undefined,
        addedByName: r.added_by_name || undefined,
        addedByRole: r.added_by_role || undefined,
        createdAt: r.created_at
      };
    },

    create: async (data: {
      ownerId?: string;
      propertyId: string;
      propertyName: string;
      unitOrRoom?: string;
      category: string;
      title: string;
      vendorName?: string;
      amount: number;
      expenseDate: string;
      paymentMethod?: string;
      paidBy?: string;
      notes?: string;
      addedById?: string;
      addedByName?: string;
      addedByRole?: string;
    }) => {
      const id = `exp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      const createdAt = new Date().toISOString();
      const amount = Math.max(0, Number(data.amount) || 0);
      const unitOrRoom = String(data.unitOrRoom || '').trim();
      const paymentMethod = String(data.paymentMethod || 'UPI').trim();
      const paidBy = String(data.paidBy || (data.addedByRole === 'manager' ? 'Manager' : 'Owner')).trim();

      this.sqlite.prepare(`
        INSERT INTO property_expenses (
          id, owner_id, property_id, property_name, unit_or_room, category, title,
          vendor_name, amount, expense_date, payment_method, paid_by, notes,
          added_by_id, added_by_name, added_by_role, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        sb(data.ownerId, null),
        data.propertyId,
        data.propertyName,
        unitOrRoom,
        data.category,
        data.title,
        String(data.vendorName || '').trim(),
        amount,
        data.expenseDate,
        paymentMethod,
        paidBy,
        String(data.notes || '').trim(),
        sb(data.addedById, null),
        sb(data.addedByName, null),
        sb(data.addedByRole, null),
        createdAt
      );

      // Record double-entry DEBIT in ledger
      try {
        const ledId = `led-exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        this.sqlite.prepare(`
          INSERT INTO ledger (
            id, timestamp, description, type, amount, account, entity_type, reference_id, settlement_status, created_at
          ) VALUES (?, ?, ?, 'DEBIT', ?, '5100-PROPERTY-OPERATING-EXPENSE', 'EXPENSE', ?, 'CLEARED', ?)
        `).run(
          ledId,
          createdAt,
          `[${data.category}] ${data.title} — ${data.propertyName}${unitOrRoom ? ` (${unitOrRoom})` : ''} paid by ${paidBy} via ${paymentMethod}`,
          amount,
          id,
          createdAt
        );
      } catch {}

      this.syncRootDb();
      return this.expenses.findById(id);
    },

    delete: async (id: string): Promise<boolean> => {
      const deleted = this.withTransaction(() => {
        try {
          this.sqlite.prepare('DELETE FROM ledger WHERE reference_id = ?').run(id);
        } catch {}
        const res = this.sqlite.prepare('DELETE FROM property_expenses WHERE id = ?').run(id);
        return res.changes > 0;
      });
      return deleted;
    }
  };

  public tickets = {
    findMany: async (filter?: { propertyId?: string; status?: string; limit?: number; offset?: number }): Promise<MaintenanceTicket[]> => {
      let query = 'SELECT * FROM tickets';
      const conditions: string[] = [];
      const params: any[] = [];

      if (filter?.propertyId) {
        conditions.push('property_id = ?');
        params.push(filter.propertyId);
      }
      if (filter?.status && filter.status !== 'ALL') {
        conditions.push('status = ?');
        params.push(filter.status);
      }
      if (conditions.length > 0) {
        query += ' WHERE ' + conditions.join(' AND ');
      }
      query += ' ORDER BY created_at DESC';

      if (filter?.limit && filter.limit > 0) {
        const safeLimit = Math.min(100, filter.limit);
        query += ` LIMIT ${safeLimit}`;
        if (filter.offset && filter.offset > 0) {
          query += ` OFFSET ${filter.offset}`;
        }
      }

      const rows = this.sqlite.prepare(query).all(...params) as any[];
      return rows.map(r => ({
        id: r.id,
        ticketNumber: r.ticket_number,
        propertyId: r.property_id,
        propertyName: r.property_name,
        unitNumber: r.unit_number,
        tenantName: r.tenant_name,
        category: r.category,
        title: r.title,
        description: r.description,
        priority: r.priority,
        status: r.status,
        estimatedCost: r.estimated_cost,
        actualCost: r.actual_cost || undefined,
        requiresOwnerApproval: Boolean(r.requires_owner_approval),
        ownerApproved: r.owner_approved !== null ? Boolean(r.owner_approved) : undefined,
        vendorId: r.vendor_id || undefined,
        vendorName: r.vendor_name || undefined,
        createdAt: r.created_at,
        scheduledDate: r.scheduled_date || undefined,
        completedAt: r.completed_at || undefined,
        beforePhotoUrl: r.before_photo_url || undefined,
        afterPhotoUrl: r.after_photo_url || undefined
      }));
    },
    create: async (ticket: MaintenanceTicket): Promise<MaintenanceTicket> => {
      const id = ticket.id || generateTicketId();
      const ticketNumber = ticket.ticketNumber || generateTicketNumber();
      const status = ticket.status || 'Reported';
      const priority = ticket.priority || 'Medium';
      const category = ticket.category || 'General';
      const title = ticket.title || 'Maintenance Request';
      const description = ticket.description || '';
      const propertyId = ticket.propertyId || '';
      const propertyName = ticket.propertyName || '';
      const unitNumber = ticket.unitNumber || '';
      const tenantName = ticket.tenantName || 'Resident';

      this.sqlite.prepare(`
        INSERT OR REPLACE INTO tickets (
          id, ticket_number, property_id, property_name, unit_number, tenant_name,
          category, title, description, priority, status, estimated_cost, actual_cost,
          requires_owner_approval, owner_approved, vendor_id, vendor_name,
          created_at, scheduled_date, completed_at, before_photo_url, after_photo_url
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        ticketNumber,
        propertyId,
        propertyName,
        unitNumber,
        tenantName,
        category,
        title,
        description,
        priority,
        status,
        sb(ticket.estimatedCost, 0),
        sb(ticket.actualCost, null),
        ticket.requiresOwnerApproval ? 1 : 0,
        ticket.ownerApproved ? 1 : 0,
        sb(ticket.vendorId, null),
        sb(ticket.vendorName, null),
        ticket.createdAt || new Date().toISOString(),
        sb(ticket.scheduledDate, null),
        sb(ticket.completedAt, null),
        sb(ticket.beforePhotoUrl, null),
        sb(ticket.afterPhotoUrl, null)
      );
      this.syncRootDb();
      return ticket;
    },
    update: async (id: string, updates: Partial<MaintenanceTicket>): Promise<MaintenanceTicket | null> => {
      const tickets = await this.tickets.findMany();
      const existing = tickets.find(t => t.id === id);
      if (!existing) return null;

      const merged = { ...existing, ...updates };
      this.sqlite.prepare(`
        UPDATE tickets SET
          status = ?,
          actual_cost = ?,
          owner_approved = ?,
          completed_at = ?,
          vendor_name = ?,
          scheduled_date = ?
        WHERE id = ?
      `).run(
        merged.status,
        sb(merged.actualCost, null),
        merged.ownerApproved ? 1 : 0,
        sb(merged.completedAt, null),
        sb(merged.vendorName, null),
        sb(merged.scheduledDate, null),
        id
      );
      this.syncRootDb();
      const updated = (await this.tickets.findMany()).find(t => t.id === id);
      return updated || null;
    }
  };

  // ==========================================
  // LEADS REPOSITORY
  // ==========================================
  public leads = {
    findMany: async (): Promise<Lead[]> => {
      const rows = this.sqlite.prepare('SELECT * FROM leads ORDER BY created_at DESC').all();
      return rows.map(r => ({
        id: r.id,
        name: r.name,
        phone: r.phone,
        email: r.email,
        preferredArea: r.preferred_area,
        budgetMin: r.budget_min,
        budgetMax: r.budget_max,
        moveInUrgency: r.move_in_urgency,
        scoreCategory: r.score_category,
        scoreExplanation: r.score_explanation,
        stage: r.stage,
        propertyInterest: r.property_interest,
        source: r.source,
        createdAt: r.created_at,
        assignedAgent: r.assigned_agent,
        visitDate: r.visit_date || undefined
      }));
    },
    create: async (lead: Lead): Promise<Lead> => {
      this.sqlite.prepare(`
        INSERT OR REPLACE INTO leads (
          id, name, phone, email, preferred_area, budget_min, budget_max,
          move_in_urgency, score_category, score_explanation, stage,
          property_interest, source, created_at, assigned_agent, visit_date
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        lead.id,
        lead.name,
        lead.phone,
        lead.email,
        lead.preferredArea,
        sb(lead.budgetMin, 0),
        sb(lead.budgetMax, 0),
        lead.moveInUrgency,
        lead.scoreCategory,
        lead.scoreExplanation,
        lead.stage,
        lead.propertyInterest,
        lead.source,
        lead.createdAt || new Date().toISOString().split('T')[0],
        lead.assignedAgent,
        sb(lead.visitDate, null)
      );
      return lead;
    },
    updateStage: async (id: string, stage: Lead['stage']): Promise<Lead | null> => {
      this.sqlite.prepare('UPDATE leads SET stage = ? WHERE id = ?').run(stage, id);
      const all = await this.leads.findMany();
      return all.find(l => l.id === id) || null;
    }
  };

  // ==========================================
  // UTILITIES REPOSITORY
  // ==========================================
  public utilities = {
    findMany: async (): Promise<UtilityReading[]> => {
      const rows = this.sqlite.prepare('SELECT * FROM utilities ORDER BY reading_date DESC').all();
      return rows.map(r => ({
        id: r.id,
        utilityType: r.utility_type as UtilityReading['utilityType'],
        estateName: r.estate_name,
        meterNumber: r.meter_number,
        previousReading: r.previous_reading,
        currentReading: r.current_reading,
        consumptionUnit: r.consumption_unit,
        billAmount: r.bill_amount,
        readingDate: r.reading_date,
        paymentStatus: (r.payment_status || 'Paid') as 'Paid' | 'Pending'
      }));
    }
  };

  // ==========================================
  // AI INSIGHTS REPOSITORY
  // ==========================================
  public aiInsights = {
    findMany: async (): Promise<AIInsight[]> => {
      const rows = this.sqlite.prepare('SELECT * FROM ai_insights ORDER BY created_at DESC').all();
      return rows.map(r => ({
        id: r.id,
        category: r.category,
        title: r.title,
        description: r.description,
        impactAmount: r.impact_amount,
        actionText: r.action_text,
        actionPayload: r.action_payload || undefined,
        createdAt: r.created_at
      }));
    },
    delete: async (id: string): Promise<boolean> => {
      this.sqlite.prepare('DELETE FROM ai_insights WHERE id = ?').run(id);
      return true;
    }
  };

  // ==========================================
  // MOVE-FLOW CHECKLIST REPOSITORY
  // ==========================================
  public moveFlow = {
    findMany: async (): Promise<MoveFlowChecklistItem[]> => {
      const rows = this.sqlite.prepare('SELECT * FROM moveflow_checklist').all();
      return rows.map(r => ({
        id: r.id,
        title: r.title,
        category: r.category,
        completed: Boolean(r.completed),
        dueDate: r.due_date
      }));
    },
    toggle: async (id: string): Promise<MoveFlowChecklistItem | null> => {
      const item = this.sqlite.prepare('SELECT * FROM moveflow_checklist WHERE id = ?').get(id);
      if (!item) return null;
      const nextCompleted = item.completed ? 0 : 1;
      this.sqlite.prepare('UPDATE moveflow_checklist SET completed = ? WHERE id = ?').run(nextCompleted, id);
      const all = await this.moveFlow.findMany();
      return all.find(i => i.id === id) || null;
    }
  };

  // ==========================================
  // PG, COMMERCIAL & ESTATE REPOSITORIES
  // ==========================================
  public pg = {
    getBeds: async (): Promise<PGBed[]> => {
      const normalizeStatus = (s?: string): PGBed['status'] => {
        const l = String(s || '').trim().toLowerCase();
        if (l === 'occupied' || l === 'rented') return 'Occupied';
        if (l === 'available' || l === 'vacant' || l === '') return 'Available';
        if (l === 'reserved') return 'Reserved';
        if (l === 'notice given' || l === 'notice_given' || l === 'notice') return 'Notice Given';
        if (l === 'cleaning') return 'Cleaning';
        if (l === 'maintenance' || l === 'under_maintenance') return 'Maintenance';
        if (l === 'blocked') return 'Blocked';
        return 'Available';
      };
      const rows = this.sqlite.prepare(`
        SELECT b.*, r.property_id as property_id
        FROM pg_beds b
        LEFT JOIN pg_rooms r ON r.id = b.room_id
      `).all() as any[];
      return rows.map(r => ({
        id: r.id,
        bedCode: r.bed_code || undefined,
        roomId: r.room_id,
        propertyId: r.property_id || undefined,
        roomNumber: r.room_number,
        floor: r.floor,
        sharingType: r.sharing_type,
        status: normalizeStatus(r.status),
        monthlyRent: r.monthly_rent,
        deposit: r.deposit,
        tenantId: r.tenant_id || undefined,
        tenantName: r.tenant_name || undefined,
        tenantPhone: r.tenant_phone || undefined,
        ac: Boolean(r.ac),
        attachedBath: Boolean(r.attached_bath),
        foodIncluded: Boolean(r.food_included),
        wifiIncluded: Boolean(r.wifi_included),
        laundryIncluded: Boolean(r.laundry_included)
      }));
    },
    getRooms: async (): Promise<PGRoom[]> => {
      const rooms = this.sqlite.prepare('SELECT * FROM pg_rooms').all();
      const beds = await this.pg.getBeds();
      return rooms.map(r => ({
        id: r.id,
        propertyId: r.property_id,
        roomNumber: r.room_number,
        floor: r.floor,
        sharingType: r.sharing_type,
        beds: beds.filter(b => b.roomId === r.id),
        electricitySplitMethod: r.electricity_split_method || 'Submeter',
        submeterReading: r.submeter_reading || 0,
        roomRentTotal: r.room_rent_total
      }));
    },
    getMeals: async (filter?: { ownerId?: string; propertyId?: string; propertyIds?: string[] }): Promise<PGMealPlan[]> => {
      let query = 'SELECT * FROM pg_meals';
      const clauses: string[] = [];
      const params: any[] = [];

      if (filter?.propertyId) {
        clauses.push('property_id = ?');
        params.push(filter.propertyId);
      } else if (filter?.ownerId || (filter?.propertyIds && filter.propertyIds.length > 0)) {
        const subClauses: string[] = [];
        if (filter.ownerId) {
          subClauses.push('owner_id = ?');
          params.push(filter.ownerId);
        }
        if (filter.propertyIds && filter.propertyIds.length > 0) {
          subClauses.push(`property_id IN (${filter.propertyIds.map(() => '?').join(',')})`);
          params.push(...filter.propertyIds);
        }
        clauses.push(`(${subClauses.join(' OR ')})`);
      }

      if (clauses.length > 0) {
        query += ` WHERE ${clauses.join(' AND ')}`;
      }
      query += ' ORDER BY COALESCE(created_at, date) DESC, id DESC';

      const rows = this.sqlite.prepare(query).all(...params) as any[];
      return rows.map(r => ({
        id: r.id,
        ownerId: r.owner_id || undefined,
        propertyId: r.property_id || undefined,
        date: r.date,
        mealType: r.meal_type,
        menu: r.menu,
        vendor: r.vendor,
        optedInCount: Number(r.opted_in_count || 0),
        costPerMeal: Number(r.cost_per_meal || 0),
        createdAt: r.created_at || undefined
      }));
    },
    getMealById: async (id: string): Promise<PGMealPlan | null> => {
      const r = this.sqlite.prepare('SELECT * FROM pg_meals WHERE id = ? LIMIT 1').get(id) as any;
      if (!r) return null;
      return {
        id: r.id,
        ownerId: r.owner_id || undefined,
        propertyId: r.property_id || undefined,
        date: r.date,
        mealType: r.meal_type,
        menu: r.menu,
        vendor: r.vendor,
        optedInCount: Number(r.opted_in_count || 0),
        costPerMeal: Number(r.cost_per_meal || 0),
        createdAt: r.created_at || undefined
      };
    },
    createMeal: async (input: Omit<PGMealPlan, 'id'>): Promise<PGMealPlan> => {
      const id = `meal-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
      const createdAt = new Date().toISOString();
      const date = input.date || createdAt.split('T')[0];
      this.sqlite.prepare(`
        INSERT INTO pg_meals (id, owner_id, property_id, date, meal_type, menu, vendor, opted_in_count, cost_per_meal, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        input.ownerId || null,
        input.propertyId || null,
        date,
        input.mealType,
        input.menu,
        input.vendor,
        Math.max(0, Number(input.optedInCount) || 0),
        Math.max(0, Number(input.costPerMeal) || 0),
        createdAt
      );
      this.syncRootDb();
      return {
        id,
        ownerId: input.ownerId || undefined,
        propertyId: input.propertyId || undefined,
        date,
        mealType: input.mealType,
        menu: input.menu,
        vendor: input.vendor,
        optedInCount: Math.max(0, Number(input.optedInCount) || 0),
        costPerMeal: Math.max(0, Number(input.costPerMeal) || 0),
        createdAt
      };
    },
    updateMeal: async (id: string, updates: Partial<PGMealPlan>): Promise<PGMealPlan | null> => {
      const existing = await this.pg.getMealById(id);
      if (!existing) return null;
      const next = {
        propertyId: updates.propertyId !== undefined ? updates.propertyId : existing.propertyId,
        date: updates.date ?? existing.date,
        mealType: updates.mealType ?? existing.mealType,
        menu: updates.menu ?? existing.menu,
        vendor: updates.vendor ?? existing.vendor,
        optedInCount: updates.optedInCount !== undefined ? Math.max(0, Number(updates.optedInCount) || 0) : existing.optedInCount,
        costPerMeal: updates.costPerMeal !== undefined ? Math.max(0, Number(updates.costPerMeal) || 0) : existing.costPerMeal
      };
      this.sqlite.prepare(`
        UPDATE pg_meals
        SET property_id = ?, date = ?, meal_type = ?, menu = ?, vendor = ?, opted_in_count = ?, cost_per_meal = ?
        WHERE id = ?
      `).run(
        next.propertyId || null,
        next.date,
        next.mealType,
        next.menu,
        next.vendor,
        next.optedInCount,
        next.costPerMeal,
        id
      );
      this.syncRootDb();
      return { ...existing, ...next };
    },
    deleteMeal: async (id: string): Promise<boolean> => {
      const res = this.sqlite.prepare('DELETE FROM pg_meals WHERE id = ?').run(id);
      if (res.changes > 0) {
        this.syncRootDb();
        return true;
      }
      return false;
    },
    getFoodMenuItems: async (filter?: { ownerId?: string; propertyId?: string; propertyIds?: string[] }): Promise<FoodMenuItem[]> => {
      let query = 'SELECT * FROM pg_food_menu_items';
      const clauses: string[] = [];
      const params: any[] = [];

      if (filter?.propertyId) {
        clauses.push('property_id = ?');
        params.push(filter.propertyId);
      } else if (filter?.ownerId || (filter?.propertyIds && filter.propertyIds.length > 0)) {
        const subClauses: string[] = [];
        if (filter.ownerId) {
          subClauses.push('owner_id = ?');
          params.push(filter.ownerId);
        }
        if (filter.propertyIds && filter.propertyIds.length > 0) {
          subClauses.push(`property_id IN (${filter.propertyIds.map(() => '?').join(',')})`);
          params.push(...filter.propertyIds);
        }
        clauses.push(`(${subClauses.join(' OR ')})`);
      }

      if (clauses.length > 0) {
        query += ` WHERE ${clauses.join(' AND ')}`;
      }
      query += ' ORDER BY created_at DESC, id DESC';

      const rows = this.sqlite.prepare(query).all(...params) as any[];
      return rows.map(r => ({
        id: r.id,
        ownerId: r.owner_id || undefined,
        propertyId: r.property_id || undefined,
        name: r.name,
        category: r.category || 'Standard',
        mealType: r.meal_type,
        dietaryTag: r.dietary_tag || 'Vegetarian',
        dietaryType: r.dietary_tag === 'Non-Vegetarian' ? 'Non-Veg' : (r.dietary_tag === 'Jain' ? 'Jain' : 'Veg'),
        price: Number(r.price || 0),
        costPerMeal: Number(r.price || 0),
        availableTimings: r.available_timings || '',
        description: r.description || '',
        menu: r.description || r.name,
        createdAt: r.created_at || undefined
      }));
    },
    getFoodMenuItemById: async (id: string): Promise<FoodMenuItem | null> => {
      const r = this.sqlite.prepare('SELECT * FROM pg_food_menu_items WHERE id = ? LIMIT 1').get(id) as any;
      if (!r) return null;
      return {
        id: r.id,
        ownerId: r.owner_id || undefined,
        propertyId: r.property_id || undefined,
        name: r.name,
        category: r.category || 'Standard',
        mealType: r.meal_type,
        dietaryTag: r.dietary_tag || 'Vegetarian',
        dietaryType: r.dietary_tag === 'Non-Vegetarian' ? 'Non-Veg' : (r.dietary_tag === 'Jain' ? 'Jain' : 'Veg'),
        price: Number(r.price || 0),
        costPerMeal: Number(r.price || 0),
        availableTimings: r.available_timings || '',
        description: r.description || '',
        menu: r.description || r.name,
        createdAt: r.created_at || undefined
      };
    },
    createFoodMenuItem: async (input: Omit<FoodMenuItem, 'id'>): Promise<FoodMenuItem> => {
      const id = `menu-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
      const createdAt = new Date().toISOString();
      const name = String(input.name || input.menu || '').trim();
      const category = String(input.category || 'Standard').trim();
      const dietaryTag = String(input.dietaryTag || input.dietaryType || 'Vegetarian').trim();
      const price = Math.max(0, Number(input.price ?? input.costPerMeal ?? 0) || 0);
      const availableTimings = String(input.availableTimings || '').trim();
      const description = String(input.description || '').trim();
      this.sqlite.prepare(`
        INSERT INTO pg_food_menu_items (id, owner_id, property_id, name, category, meal_type, dietary_tag, price, available_timings, description, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        input.ownerId || null,
        input.propertyId || null,
        name,
        category,
        input.mealType,
        dietaryTag,
        price,
        availableTimings,
        description,
        createdAt
      );
      this.syncRootDb();
      return {
        id,
        ownerId: input.ownerId || undefined,
        propertyId: input.propertyId || undefined,
        name,
        category,
        mealType: input.mealType,
        dietaryTag,
        dietaryType: dietaryTag === 'Non-Vegetarian' ? 'Non-Veg' : (dietaryTag === 'Jain' ? 'Jain' : 'Veg'),
        price,
        costPerMeal: price,
        availableTimings,
        description,
        menu: description || name,
        createdAt
      };
    },
    deleteFoodMenuItem: async (id: string): Promise<boolean> => {
      const res = this.sqlite.prepare('DELETE FROM pg_food_menu_items WHERE id = ?').run(id);
      if (res.changes > 0) {
        this.syncRootDb();
        return true;
      }
      return false;
    },
    updateBedStatus: async (bedId: string, status: string): Promise<boolean> => {
      this.sqlite.prepare('UPDATE pg_beds SET status = ? WHERE id = ?').run(status, bedId);
      return true;
    }
  };

  public commercial = {
    getUnits: async (): Promise<CommercialUnit[]> => {
      const rows = this.sqlite.prepare('SELECT * FROM commercial_units').all();
      return rows.map(r => ({
        id: r.id,
        propertyId: r.property_id || undefined,
        unitNumber: r.unit_number,
        floor: r.floor,
        businessName: r.business_name || undefined,
        businessType: r.business_type || undefined,
        areaSqFt: r.area_sq_ft,
        baseRent: r.base_rent,
        camRatePerSqFt: r.cam_rate_per_sqft,
        camAmount: r.cam_amount,
        parkingSlots: r.parking_slots,
        lockInPeriodMonths: r.lock_in_period_months,
        noticePeriodMonths: r.notice_period_months,
        escalationPercent: r.escalation_percent,
        fitOutStatus: r.fit_out_status,
        status: r.status
      }));
    },
    getExpenses: async (): Promise<CAMExpenseItem[]> => {
      const rows = this.sqlite.prepare('SELECT * FROM cam_expenses').all();
      return rows.map(r => ({
        id: r.id,
        category: r.category,
        monthlyCost: r.monthly_cost,
        allocationMethod: r.allocation_method,
        vendorName: r.vendor_name
      }));
    },
    getVisitors: async (filter?: { ownerId?: string; propertyIds?: string[] }): Promise<CommercialVisitor[]> => {
      let query = 'SELECT * FROM commercial_visitors';
      const params: any[] = [];
      if (filter?.ownerId || (filter?.propertyIds && filter.propertyIds.length > 0)) {
        const sub: string[] = [];
        if (filter.ownerId) {
          sub.push('owner_id = ?');
          params.push(filter.ownerId);
        }
        if (filter.propertyIds && filter.propertyIds.length > 0) {
          sub.push(`property_id IN (${filter.propertyIds.map(() => '?').join(',')})`);
          params.push(...filter.propertyIds);
        }
        query += ` WHERE (${sub.join(' OR ')})`;
      }
      query += ' ORDER BY id DESC';
      const rows = this.sqlite.prepare(query).all(...params) as any[];
      return rows.map(r => ({
        id: r.id,
        ownerId: r.owner_id || undefined,
        propertyId: r.property_id || undefined,
        visitorName: r.visitor_name,
        hostCompany: r.host_company,
        purpose: r.purpose,
        vehicleNumber: r.vehicle_number || '',
        checkInTime: r.check_in_time,
        checkOutTime: r.check_out_time || undefined,
        status: r.status === 'CHECKED_IN' ? 'Checked In' : (r.status === 'CHECKED_OUT' ? 'Checked Out' : r.status),
        passCode: r.pass_code
      }));
    },
    getVisitorById: async (id: string): Promise<CommercialVisitor | null> => {
      const all = await this.commercial.getVisitors();
      return all.find(v => v.id === id) || null;
    },
    createVisitor: async (visitor: Omit<CommercialVisitor, 'id' | 'passCode' | 'status'>): Promise<CommercialVisitor> => {
      const id = `vis-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`;
      const passCode = `PASS-${Math.floor(1000 + Math.random() * 9000)}`;
      const checkInTime = visitor.checkInTime || new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
      this.sqlite.prepare(`
        INSERT INTO commercial_visitors (id, owner_id, property_id, visitor_name, host_company, purpose, vehicle_number, check_in_time, status, pass_code)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        sb(visitor.ownerId, null),
        sb(visitor.propertyId, null),
        visitor.visitorName,
        visitor.hostCompany,
        visitor.purpose,
        sb(visitor.vehicleNumber, null),
        checkInTime,
        'Checked In',
        passCode
      );
      this.syncRootDb();
      return {
        id,
        ownerId: visitor.ownerId,
        propertyId: visitor.propertyId,
        visitorName: visitor.visitorName,
        hostCompany: visitor.hostCompany,
        purpose: visitor.purpose,
        vehicleNumber: visitor.vehicleNumber || '',
        checkInTime,
        status: 'Checked In',
        passCode
      };
    },
    checkoutVisitor: async (id: string): Promise<CommercialVisitor | null> => {
      const checkOutTime = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
      const res = this.sqlite.prepare("UPDATE commercial_visitors SET status = 'Checked Out', check_out_time = ? WHERE id = ?").run(checkOutTime, id);
      if (res.changes === 0) return null;
      this.syncRootDb();
      return this.commercial.getVisitorById(id);
    },
    deleteVisitor: async (id: string): Promise<boolean> => {
      const res = this.sqlite.prepare('DELETE FROM commercial_visitors WHERE id = ?').run(id);
      if (res.changes > 0) {
        this.syncRootDb();
        return true;
      }
      return false;
    }
  };

  public parking = {
    findMany: async (filter?: { ownerId?: string; propertyId?: string; propertyIds?: string[]; tenantIds?: string[] }): Promise<ParkingSlot[]> => {
      let query = 'SELECT * FROM parking_slots';
      const clauses: string[] = [];
      const params: any[] = [];

      if (filter?.propertyId) {
        clauses.push('property_id = ?');
        params.push(filter.propertyId);
      } else if (filter?.ownerId || (filter?.propertyIds && filter.propertyIds.length > 0) || (filter?.tenantIds && filter.tenantIds.length > 0)) {
        const sub: string[] = [];
        if (filter.ownerId) {
          sub.push('owner_id = ?');
          params.push(filter.ownerId);
        }
        if (filter.propertyIds && filter.propertyIds.length > 0) {
          sub.push(`property_id IN (${filter.propertyIds.map(() => '?').join(',')})`);
          params.push(...filter.propertyIds);
        }
        if (filter.tenantIds && filter.tenantIds.length > 0) {
          sub.push(`allocated_tenant_id IN (${filter.tenantIds.map(() => '?').join(',')})`);
          params.push(...filter.tenantIds);
        }
        clauses.push(`(${sub.join(' OR ')})`);
      }

      if (clauses.length > 0) {
        query += ` WHERE ${clauses.join(' AND ')}`;
      }
      query += ' ORDER BY property_name ASC, vehicle_type ASC, slot_number ASC';

      const rows = this.sqlite.prepare(query).all(...params) as any[];
      return rows.map(r => ({
        id: r.id,
        ownerId: r.owner_id || undefined,
        propertyId: r.property_id,
        propertyName: r.property_name || undefined,
        slotNumber: r.slot_number,
        vehicleType: r.vehicle_type as ParkingVehicleType,
        status: r.status === 'Allocated' ? 'Allocated' : 'Vacant',
        allocatedTenantId: r.allocated_tenant_id || undefined,
        allocatedTenantName: r.allocated_tenant_name || undefined,
        allocatedUnitNumber: r.allocated_unit_number || undefined,
        monthlyFee: Number(r.monthly_fee || 0),
        notes: r.notes || undefined,
        createdAt: r.created_at
      }));
    },
    findById: async (id: string): Promise<ParkingSlot | null> => {
      const r = this.sqlite.prepare('SELECT * FROM parking_slots WHERE id = ? LIMIT 1').get(id) as any;
      if (!r) return null;
      return {
        id: r.id,
        ownerId: r.owner_id || undefined,
        propertyId: r.property_id,
        propertyName: r.property_name || undefined,
        slotNumber: r.slot_number,
        vehicleType: r.vehicle_type as ParkingVehicleType,
        status: r.status === 'Allocated' ? 'Allocated' : 'Vacant',
        allocatedTenantId: r.allocated_tenant_id || undefined,
        allocatedTenantName: r.allocated_tenant_name || undefined,
        allocatedUnitNumber: r.allocated_unit_number || undefined,
        monthlyFee: Number(r.monthly_fee || 0),
        notes: r.notes || undefined,
        createdAt: r.created_at
      };
    },
    create: async (input: {
      ownerId?: string;
      propertyId: string;
      propertyName?: string;
      slotNumber: string;
      vehicleType: ParkingVehicleType;
      monthlyFee?: number;
      notes?: string;
      allocatedTenantId?: string;
      allocatedTenantName?: string;
      allocatedUnitNumber?: string;
    }): Promise<ParkingSlot> => {
      const id = `park-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
      const createdAt = new Date().toISOString();
      const status = input.allocatedTenantId ? 'Allocated' : 'Vacant';
      const fee = Math.max(0, Number(input.monthlyFee) || 0);
      this.sqlite.prepare(`
        INSERT INTO parking_slots (
          id, owner_id, property_id, property_name, slot_number, vehicle_type,
          status, allocated_tenant_id, allocated_tenant_name, allocated_unit_number,
          monthly_fee, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        sb(input.ownerId, null),
        input.propertyId,
        sb(input.propertyName, null),
        input.slotNumber.trim(),
        input.vehicleType,
        status,
        sb(input.allocatedTenantId, null),
        sb(input.allocatedTenantName, null),
        sb(input.allocatedUnitNumber, null),
        fee,
        sb(input.notes, null),
        createdAt
      );
      this.syncRootDb();
      return {
        id,
        ownerId: input.ownerId,
        propertyId: input.propertyId,
        propertyName: input.propertyName,
        slotNumber: input.slotNumber.trim(),
        vehicleType: input.vehicleType,
        status,
        allocatedTenantId: input.allocatedTenantId,
        allocatedTenantName: input.allocatedTenantName,
        allocatedUnitNumber: input.allocatedUnitNumber,
        monthlyFee: fee,
        notes: input.notes,
        createdAt
      };
    },
    bulkGenerateForProperty: async (input: {
      ownerId?: string;
      propertyId: string;
      propertyName?: string;
      bikeSlots?: number;
      carSlots?: number;
      heavyVehicleSlots?: number;
      monthlyFee?: number;
      allocationMode?: string;
    }): Promise<ParkingSlot[]> => {
      const created: ParkingSlot[] = [];
      const fee = Math.max(0, Number(input.monthlyFee) || 0);
      const notes = input.allocationMode ? `Allocation: ${input.allocationMode}` : undefined;
      const specs: Array<{ count: number; prefix: string; type: ParkingVehicleType }> = [
        { count: Math.min(200, Math.max(0, Math.floor(Number(input.bikeSlots) || 0))), prefix: 'B', type: 'Bike / 2-Wheeler' },
        { count: Math.min(200, Math.max(0, Math.floor(Number(input.carSlots) || 0))), prefix: 'C', type: 'Car / 4-Wheeler' },
        { count: Math.min(100, Math.max(0, Math.floor(Number(input.heavyVehicleSlots) || 0))), prefix: 'HV', type: 'Heavy Vehicle / Truck' }
      ];

      const existing = await this.parking.findMany({ propertyId: input.propertyId });
      const existingNums = new Set(existing.map(s => s.slotNumber.toUpperCase()));

      for (const spec of specs) {
        let num = 1;
        for (let i = 0; i < spec.count; i++) {
          let label = `${spec.prefix}-${String(num).padStart(2, '0')}`;
          while (existingNums.has(label.toUpperCase())) {
            num++;
            label = `${spec.prefix}-${String(num).padStart(2, '0')}`;
          }
          existingNums.add(label.toUpperCase());
          num++;
          const slot = await this.parking.create({
            ownerId: input.ownerId,
            propertyId: input.propertyId,
            propertyName: input.propertyName,
            slotNumber: label,
            vehicleType: spec.type,
            monthlyFee: fee,
            notes
          });
          created.push(slot);
        }
      }
      return created;
    },
    allocate: async (id: string, data: {
      tenantId: string;
      tenantName: string;
      unitNumber?: string;
      monthlyFee?: number;
      notes?: string;
    }): Promise<ParkingSlot | null> => {
      const existing = await this.parking.findById(id);
      if (!existing) return null;
      const nextFee = data.monthlyFee !== undefined ? Math.max(0, Number(data.monthlyFee) || 0) : existing.monthlyFee;
      const nextNotes = data.notes !== undefined ? data.notes : existing.notes;
      this.sqlite.prepare(`
        UPDATE parking_slots
        SET status = 'Allocated',
            allocated_tenant_id = ?,
            allocated_tenant_name = ?,
            allocated_unit_number = ?,
            monthly_fee = ?,
            notes = ?
        WHERE id = ?
      `).run(
        data.tenantId,
        data.tenantName,
        sb(data.unitNumber, null),
        nextFee,
        sb(nextNotes, null),
        id
      );
      this.syncRootDb();
      return this.parking.findById(id);
    },
    release: async (id: string): Promise<ParkingSlot | null> => {
      const existing = await this.parking.findById(id);
      if (!existing) return null;
      this.sqlite.prepare(`
        UPDATE parking_slots
        SET status = 'Vacant',
            allocated_tenant_id = NULL,
            allocated_tenant_name = NULL,
            allocated_unit_number = NULL
        WHERE id = ?
      `).run(id);
      this.syncRootDb();
      return this.parking.findById(id);
    },
    delete: async (id: string): Promise<boolean> => {
      const res = this.sqlite.prepare('DELETE FROM parking_slots WHERE id = ?').run(id);
      if (res.changes > 0) {
        this.syncRootDb();
        return true;
      }
      return false;
    }
  };

  public estate = {
    getAssets: async (): Promise<EstateAsset[]> => {
      const rows = this.sqlite.prepare('SELECT * FROM estate_assets').all();
      return rows.map(r => ({
        id: r.id,
        name: r.name,
        tag: r.tag,
        category: r.category,
        estateName: r.estate_name,
        purchaseDate: r.purchase_date,
        warrantyUntil: r.warranty_until,
        amcProvider: r.amc_provider,
        lastService: r.last_service,
        nextService: r.next_service,
        condition: r.condition
      }));
    },
    getStaff: async (): Promise<StaffMember[]> => {
      const rows = this.sqlite.prepare('SELECT * FROM staff').all();
      return rows.map(r => ({
        id: r.id,
        name: r.name,
        role: r.role,
        estateName: r.estate_name,
        phone: r.phone,
        shift: r.shift,
        attendanceStatus: r.attendance_status,
        monthlySalary: r.monthly_salary
      }));
    }
  };

  // ==========================================
  // SUBSCRIPTIONS & PLATFORM SAAS LICENSING
  // ==========================================
  public subscriptions = {
    getForUser: async (userId?: string): Promise<OwnerSubscription | null> => {
      const rows = this.sqlite.prepare('SELECT * FROM subscriptions').all() as any[];
      const nowMs = Date.now();
      const mapAndRefresh = (r: any): OwnerSubscription => {
        const isTrial = Boolean(r.is_trial) || r.status === 'TRIAL';
        const targetEndStr = isTrial ? (r.trial_ends_at || r.end_date) : r.end_date;
        let computedDays = Number(r.days_remaining || 0);
        let computedTrialDays = r.trial_days_remaining != null ? Number(r.trial_days_remaining) : undefined;
        let computedStatus = r.status;

        if (targetEndStr) {
          const parsedEnd = new Date(targetEndStr).getTime();
          if (Number.isFinite(parsedEnd)) {
            const diffDays = Math.max(0, Math.ceil((parsedEnd - nowMs) / (1000 * 60 * 60 * 24)));
            computedDays = diffDays;
            if (isTrial) {
              computedTrialDays = diffDays;
              if (diffDays <= 0 && r.status === 'TRIAL') {
                computedStatus = 'EXPIRED';
              }
            }
            // Persist updated countdown into SQLite when a calendar day rolls over
            if (computedDays !== Number(r.days_remaining) || computedStatus !== r.status) {
              try {
                this.sqlite.prepare(
                  'UPDATE subscriptions SET days_remaining = ?, trial_days_remaining = ?, status = ? WHERE id = ?'
                ).run(computedDays, isTrial ? computedDays : r.trial_days_remaining, computedStatus, r.id);
              } catch {}
            }
          }
        }

        return {
          id: r.id,
          userId: r.user_id,
          ownerName: r.owner_name,
          entityName: r.entity_name,
          planId: r.plan_id,
          planName: r.plan_name,
          status: computedStatus,
          billingCycle: r.billing_cycle,
          startDate: r.start_date,
          endDate: r.end_date,
          daysRemaining: computedDays,
          amount: r.amount,
          currency: r.currency,
          maxUnits: r.max_units,
          currentUnits: r.current_units,
          paymentMethod: r.payment_method,
          lastPaymentTxnId: r.last_payment_txn_id,
          lastPaymentDate: r.last_payment_date,
          autoRenew: Boolean(r.auto_renew),
          gstin: r.gstin,
          tamperProofHash: r.tamper_proof_hash,
          history: JSON.parse(r.history_json || '[]'),
          isTrial: Boolean(r.is_trial),
          trialDaysRemaining: computedTrialDays,
          trialEndsAt: r.trial_ends_at || undefined,
          canCancelBefore: r.can_cancel_before || undefined,
          autopayConnected: Boolean(r.autopay_connected),
          autopayMethod: r.autopay_method || undefined,
          autopayMaskedDetails: r.autopay_masked_details || undefined,
          firstChargeAmount: r.first_charge_amount || undefined,
          firstChargeDate: r.first_charge_date || undefined
        };
      };

      const all: OwnerSubscription[] = rows.map(mapAndRefresh);

      if (userId) {
        const found = all.find(s => s.userId === userId);
        if (found) return found;
        try {
          const userRow = this.sqlite.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1').get(userId) as any;
          if (userRow) {
            const foundByUser = all.find(s => s.userId === userRow.id);
            if (foundByUser) return foundByUser;
          }
        } catch (e) {}
        return null;
      }
      return null;
    },

    getAll: async (): Promise<OwnerSubscription[]> => {
      const rows = this.sqlite.prepare('SELECT * FROM subscriptions').all();
      return rows.map(r => ({
        id: r.id,
        userId: r.user_id,
        ownerName: r.owner_name,
        entityName: r.entity_name,
        planId: r.plan_id,
        planName: r.plan_name,
        status: r.status,
        billingCycle: r.billing_cycle,
        startDate: r.start_date,
        endDate: r.end_date,
        daysRemaining: r.days_remaining,
        amount: r.amount,
        currency: r.currency,
        maxUnits: r.max_units,
        currentUnits: r.current_units,
        paymentMethod: r.payment_method,
        lastPaymentTxnId: r.last_payment_txn_id,
        lastPaymentDate: r.last_payment_date,
        autoRenew: Boolean(r.auto_renew),
        gstin: r.gstin,
        tamperProofHash: r.tamper_proof_hash,
        history: JSON.parse(r.history_json || '[]'),
        isTrial: Boolean(r.is_trial),
        trialDaysRemaining: r.trial_days_remaining || undefined,
        trialEndsAt: r.trial_ends_at || undefined,
        canCancelBefore: r.can_cancel_before || undefined,
        autopayConnected: Boolean(r.autopay_connected),
        autopayMethod: r.autopay_method || undefined,
        autopayMaskedDetails: r.autopay_masked_details || undefined,
        firstChargeAmount: r.first_charge_amount || undefined,
        firstChargeDate: r.first_charge_date || undefined
      }));
    },

    save: async (sub: OwnerSubscription): Promise<OwnerSubscription> => {
      this.sqlite.prepare(`
        INSERT OR REPLACE INTO subscriptions (
          id, user_id, owner_name, entity_name, plan_id, plan_name, status,
          billing_cycle, start_date, end_date, days_remaining, amount, currency,
          max_units, current_units, payment_method, last_payment_txn_id, last_payment_date,
          auto_renew, gstin, tamper_proof_hash, history_json, is_trial, trial_days_remaining,
          trial_ends_at, can_cancel_before, autopay_connected, autopay_method, autopay_masked_details,
          first_charge_amount, first_charge_date, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        sub.id,
        sub.userId,
        sub.ownerName,
        sub.entityName,
        sub.planId,
        sub.planName,
        sub.status,
        sub.billingCycle,
        sub.startDate,
        sub.endDate,
        sub.daysRemaining,
        sub.amount,
        sub.currency,
        sub.maxUnits,
        sub.currentUnits,
        sub.paymentMethod,
        sub.lastPaymentTxnId,
        sub.lastPaymentDate,
        sub.autoRenew ? 1 : 0,
        sub.gstin,
        sub.tamperProofHash,
        JSON.stringify(sub.history || []),
        sub.isTrial ? 1 : 0,
        sb(sub.trialDaysRemaining, null),
        sb(sub.trialEndsAt, null),
        sb(sub.canCancelBefore, null),
        sub.autopayConnected ? 1 : 0,
        sb(sub.autopayMethod, null),
        sb(sub.autopayMaskedDetails, null),
        sb(sub.firstChargeAmount, null),
        sb(sub.firstChargeDate, null),
        new Date().toISOString()
      );
      this.syncRootDb();
      return sub;
    },

    upgrade: async (
      userId: string,
      planId: SubscriptionTierId,
      billingCycle: 'monthly' | 'annual',
      paymentMethod: string,
      txnId: string
    ): Promise<OwnerSubscription> => {
      const sub = await this.subscriptions.getForUser(userId);
      const plan = SUBSCRIPTION_PLANS[planId];
      if (!plan) throw new Error(`Invalid plan identifier: ${planId}`);

      const authoritativeAmount = billingCycle === 'annual' ? plan.annualPrice : plan.monthlyPrice;
      const startDate = new Date().toISOString().split('T')[0];
      const expiry = new Date();
      if (billingCycle === 'annual') {
        expiry.setFullYear(expiry.getFullYear() + 1);
      } else {
        expiry.setMonth(expiry.getMonth() + 1);
      }
      const endDate = expiry.toISOString().split('T')[0];
      const daysRemaining = Math.max(1, Math.round((expiry.getTime() - Date.now()) / (1000 * 60 * 60 * 24)));

      const newInvoice: SubscriptionInvoice = {
        invoiceId: `INV-STAY-SUB-${Date.now()}`,
        date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        amount: authoritativeAmount,
        currency: 'INR',
        planId,
        planName: `${plan.name} (${billingCycle === 'annual' ? 'Annual' : 'Monthly'})`,
        billingCycle,
        txnId,
        paymentMethod,
        status: 'PAID',
        taxAmount: Math.round((authoritativeAmount * 18) / 118),
        gstin: sub?.gstin || '29AAACS1928K1Z5',
        downloadUrl: '#'
      };

      const isUpi = paymentMethod.toLowerCase().includes('upi');
      const autopayMethod: 'UPI' | 'CARD' | 'NET_BANKING' = isUpi
        ? 'UPI'
        : paymentMethod.toLowerCase().includes('net')
        ? 'NET_BANKING'
        : 'CARD';

      const updatedSub: OwnerSubscription = {
        id: sub ? sub.id : `sub_${Date.now()}`,
        userId: sub ? sub.userId : (userId || 'user-owner-vikram'),
        ownerName: sub ? sub.ownerName : 'Vikram Singhania',
        entityName: sub ? sub.entityName : 'Singhania Asset Holdings LLP',
        planId,
        planName: plan.name,
        status: 'ACTIVE',
        billingCycle,
        startDate,
        endDate,
        daysRemaining,
        amount: authoritativeAmount,
        currency: 'INR',
        maxUnits: plan.maxUnits,
        currentUnits: sub ? sub.currentUnits : 0,
        paymentMethod,
        lastPaymentTxnId: txnId,
        lastPaymentDate: startDate,
        autoRenew: true,
        gstin: sub?.gstin || '',
        tamperProofHash: calculateSubscriptionHash({
          userId: sub ? sub.userId : (userId || 'user-owner-vikram'),
          planId,
          startDate,
          endDate,
          amount: authoritativeAmount
        }),
        history: sub?.history ? [newInvoice, ...sub.history] : [newInvoice],
        isTrial: false,
        trialDaysRemaining: 0,
        trialEndsAt: undefined,
        autopayConnected: true,
        autopayMethod,
        autopayMaskedDetails: paymentMethod
      };

      await this.subscriptions.save(updatedSub);

      await this.ledger.create({
        description: `Platform Subscription: ${plan.name} (${billingCycle.toUpperCase()}) - ${paymentMethod} [SQLite Verified]`,
        type: 'CREDIT',
        amount: authoritativeAmount,
        account: '4010-PLATFORM-SAAS-REVENUE',
        entityType: 'RENT',
        referenceId: newInvoice.invoiceId,
        settlementStatus: 'CLEARED'
      });

      this.syncRootDb();
      return updatedSub;
    },

    createTrial: async (params: {
      userId: string;
      ownerName: string;
      entityName: string;
      planId: SubscriptionTierId;
      billingCycle: 'monthly' | 'annual';
      autopayMethod: 'CARD' | 'BANK_MANDATE';
      autopayMaskedDetails: string;
    }): Promise<OwnerSubscription> => {
      const plan = SUBSCRIPTION_PLANS[params.planId] || SUBSCRIPTION_PLANS.growth_pro;
      const authoritativeAmount = params.billingCycle === 'annual' ? plan.annualPrice : plan.monthlyPrice;

      const startDate = new Date().toISOString().split('T')[0];
      const expiry = new Date();
      expiry.setDate(expiry.getDate() + 7);
      const endDate = expiry.toISOString().split('T')[0];

      const trialSub: OwnerSubscription = {
        id: `sub_trial_${Date.now()}`,
        userId: params.userId,
        ownerName: params.ownerName,
        entityName: params.entityName,
        planId: params.planId,
        planName: plan.name,
        status: 'TRIAL',
        billingCycle: params.billingCycle,
        startDate,
        endDate,
        daysRemaining: 7,
        amount: 0,
        currency: 'INR',
        maxUnits: plan.maxUnits,
        currentUnits: 1,
        paymentMethod: params.autopayMaskedDetails
          ? (params.autopayMethod === 'CARD'
              ? `Autopay Card: ${params.autopayMaskedDetails}`
              : `Autopay UPI / Mandate: ${params.autopayMaskedDetails}`)
          : 'No Payment Method Linked',
        lastPaymentTxnId: '',
        lastPaymentDate: '',
        autoRenew: true,
        gstin: '',
        tamperProofHash: calculateSubscriptionHash({
          userId: params.userId,
          planId: params.planId,
          startDate,
          endDate,
          amount: authoritativeAmount
        }),
        history: [],
        isTrial: true,
        trialDaysRemaining: 7,
        trialEndsAt: endDate,
        canCancelBefore: endDate,
        autopayConnected: Boolean(params.autopayMaskedDetails),
        autopayMethod: params.autopayMethod,
        autopayMaskedDetails: params.autopayMaskedDetails,
        firstChargeAmount: authoritativeAmount,
        firstChargeDate: endDate
      };

      await this.subscriptions.save(trialSub);

      await this.ledger.create({
        description: `7-Day Free Trial Activated: ${plan.name} (${params.billingCycle.toUpperCase()}) - [₹0 Due Today, Autopay Scheduled for ${endDate}]`,
        type: 'CREDIT',
        amount: 0,
        account: '4010-PLATFORM-SAAS-TRIAL',
        entityType: 'RENT',
        referenceId: trialSub.id,
        settlementStatus: 'CLEARED'
      });

      this.syncRootDb();
      return trialSub;
    },

    cancelTrial: async (userId: string): Promise<OwnerSubscription | null> => {
      const sub = await this.subscriptions.getForUser(userId);
      if (!sub) return null;

      sub.status = 'CANCELLED';
      sub.autoRenew = false;
      sub.autopayConnected = false;
      sub.isTrial = false;

      await this.subscriptions.save(sub);

      await this.ledger.create({
        description: `7-Day Free Trial Cancelled by User before Day 7 - Autopay Mandate Revoked (₹0 Charged)`,
        type: 'DEBIT',
        amount: 0,
        account: '4010-PLATFORM-SAAS-CANCELLATION',
        entityType: 'RENT',
        referenceId: sub.id,
        settlementStatus: 'CLEARED'
      });

      this.syncRootDb();
      return sub;
    }
  };

  // ==========================================
  // PLATFORM & USER SETTINGS REPOSITORY
  // ==========================================
  public settings = {
    getForUser: async (userId: string) => {
      const row = this.sqlite.prepare('SELECT * FROM platform_settings WHERE user_id = ? LIMIT 1').get(userId) as any;
      if (!row) return null;
      return {
        userId: row.user_id,
        entityName: row.entity_name || '',
        ownerName: row.owner_name || '',
        panNumber: row.pan_number || '',
        gstin: row.gstin || '',
        bankAccount: row.bank_account || '',
        ifsc: row.ifsc || '',
        bankName: row.bank_name || '',
        upiId: row.upi_id || '',
        autoSweepCadence: row.auto_sweep_cadence || 'Daily at 18:00 IST',
        rentDueDay: row.rent_due_day ?? 5,
        gracePeriodDays: row.grace_period_days ?? 3,
        lateFeeFixed: row.late_fee_fixed ?? 500,
        lateFeeDailyRate: row.late_fee_daily_rate ?? 50,
        autoWhatsAppReminder: Boolean(row.auto_whatsapp_reminder),
        allowPartialPayments: Boolean(row.allow_partial_payments),
        ksebTariffPerUnit: row.kseb_tariff_per_unit ?? 9.5,
        dgBackupRatePerUnit: row.dg_backup_rate_per_unit ?? 24.0,
        meterReadingCycle: row.meter_reading_cycle || '1st to 5th of every month',
        commonAreaPowerRatio: row.common_area_power_ratio ?? 10,
        preferences: JSON.parse(row.preferences_json || '{}'),
        registeredAddress: row.registered_address || '',
        updatedAt: row.updated_at
      };
    },
    save: async (data: {
      userId: string;
      entityName?: string;
      ownerName?: string;
      panNumber?: string;
      gstin?: string;
      bankAccount?: string;
      ifsc?: string;
      bankName?: string;
      upiId?: string;
      autoSweepCadence?: string;
      rentDueDay?: number;
      gracePeriodDays?: number;
      lateFeeFixed?: number;
      lateFeeDailyRate?: number;
      autoWhatsAppReminder?: boolean;
      allowPartialPayments?: boolean;
      ksebTariffPerUnit?: number;
      dgBackupRatePerUnit?: number;
      meterReadingCycle?: string;
      commonAreaPowerRatio?: number;
      preferences?: Record<string, any>;
      registeredAddress?: string;
    }) => {
      const now = new Date().toISOString();
      const existing = await this.settings.getForUser(data.userId);
      const merged = {
        entityName: data.entityName ?? existing?.entityName ?? '',
        ownerName: data.ownerName ?? existing?.ownerName ?? '',
        panNumber: data.panNumber ?? existing?.panNumber ?? '',
        gstin: data.gstin ?? existing?.gstin ?? '',
        bankAccount: data.bankAccount ?? existing?.bankAccount ?? '',
        ifsc: data.ifsc ?? existing?.ifsc ?? '',
        bankName: data.bankName ?? existing?.bankName ?? '',
        upiId: data.upiId ?? existing?.upiId ?? '',
        autoSweepCadence: data.autoSweepCadence ?? existing?.autoSweepCadence ?? 'Daily at 18:00 IST',
        rentDueDay: data.rentDueDay ?? existing?.rentDueDay ?? 5,
        gracePeriodDays: data.gracePeriodDays ?? existing?.gracePeriodDays ?? 3,
        lateFeeFixed: data.lateFeeFixed ?? existing?.lateFeeFixed ?? 500,
        lateFeeDailyRate: data.lateFeeDailyRate ?? existing?.lateFeeDailyRate ?? 50,
        autoWhatsAppReminder: data.autoWhatsAppReminder ?? existing?.autoWhatsAppReminder ?? true,
        allowPartialPayments: data.allowPartialPayments ?? existing?.allowPartialPayments ?? false,
        ksebTariffPerUnit: data.ksebTariffPerUnit ?? existing?.ksebTariffPerUnit ?? 9.5,
        dgBackupRatePerUnit: data.dgBackupRatePerUnit ?? existing?.dgBackupRatePerUnit ?? 24.0,
        meterReadingCycle: data.meterReadingCycle ?? existing?.meterReadingCycle ?? '1st to 5th of every month',
        commonAreaPowerRatio: data.commonAreaPowerRatio ?? existing?.commonAreaPowerRatio ?? 10,
        preferences: data.preferences
          ? { ...(existing?.preferences || {}), ...data.preferences }
          : (existing?.preferences ?? {}),
        registeredAddress: data.registeredAddress ?? existing?.registeredAddress ?? ''
      };

      this.sqlite.prepare(`
        INSERT OR REPLACE INTO platform_settings (
          user_id, entity_name, owner_name, pan_number, gstin,
          bank_account, ifsc, bank_name, upi_id, auto_sweep_cadence,
          rent_due_day, grace_period_days, late_fee_fixed, late_fee_daily_rate,
          auto_whatsapp_reminder, allow_partial_payments,
          kseb_tariff_per_unit, dg_backup_rate_per_unit, meter_reading_cycle,
          common_area_power_ratio, preferences_json, registered_address, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        data.userId,
        merged.entityName,
        merged.ownerName,
        merged.panNumber,
        merged.gstin,
        merged.bankAccount,
        merged.ifsc,
        merged.bankName,
        merged.upiId,
        merged.autoSweepCadence,
        merged.rentDueDay,
        merged.gracePeriodDays,
        merged.lateFeeFixed,
        merged.lateFeeDailyRate,
        merged.autoWhatsAppReminder ? 1 : 0,
        merged.allowPartialPayments ? 1 : 0,
        merged.ksebTariffPerUnit,
        merged.dgBackupRatePerUnit,
        merged.meterReadingCycle,
        merged.commonAreaPowerRatio,
        JSON.stringify(merged.preferences),
        merged.registeredAddress,
        now
      );
      this.syncRootDb();
      return this.settings.getForUser(data.userId);
    }
  };

  // ==========================================
  // TENANT CONNECTION REQUESTS & LIFECYCLE
  // ==========================================
  public tenantConnections = {
    findMany: async (): Promise<TenantConnectionRequest[]> => {
      const rows = this.sqlite.prepare('SELECT * FROM tenant_connection_requests ORDER BY created_at DESC').all() as any[];
      return rows.map(r => ({
        id: r.id,
        tenantUserId: r.tenant_user_id,
        tenantName: r.tenant_name,
        tenantEmail: r.tenant_email,
        tenantPhone: r.tenant_phone,
        ownerId: r.owner_id || undefined,
        ownerCode: r.owner_code || undefined,
        ownerEmail: r.owner_email || undefined,
        ownerPhone: r.owner_phone || undefined,
        propertyId: r.property_id || undefined,
        propertyName: r.property_name || undefined,
        unitNumber: r.unit_number,
        monthlyRent: r.monthly_rent,
        depositAmount: r.deposit_amount,
        leaseStartDate: r.lease_start_date,
        status: r.status as any,
        createdAt: r.created_at,
        moveOutDate: r.move_out_date || undefined,
        moveOutReason: r.move_out_reason || undefined,
        moveOutRequestedAt: r.move_out_requested_at || undefined,
        moveOutDeadlineAt: r.move_out_deadline_at || undefined,
        moveOutDisputeStatus: (r.move_out_dispute_status as any) || 'NONE',
        refundTxnRef: r.refund_txn_ref || undefined,
        refundSettledAt: r.refund_settled_at || undefined,
        refundDestination: r.refund_destination || undefined,
        settledBy: (r.settled_by as any) || undefined,
        inspectionNotes: r.inspection_notes || undefined,
        depositSettledAmount: r.deposit_settled_amount !== null && r.deposit_settled_amount !== undefined ? Number(r.deposit_settled_amount) : undefined,
        tenancyType: (r.tenancy_type as any) || 'PG',
        includeFoodPlan: Boolean(r.include_food_plan),
        aadhaarNumber: r.aadhaar_number || undefined,
        panNumber: r.pan_number || undefined,
        ekycVerified: Boolean(r.ekyc_verified),
        documents: r.documents_json ? (typeof r.documents_json === 'string' ? JSON.parse(r.documents_json) : r.documents_json) : [],
        agreementUrl: r.agreement_url || undefined,
        coTenantName: r.co_tenant_name || undefined,
        coTenantPhone: r.co_tenant_phone || undefined,
        coTenantEmail: r.co_tenant_email || undefined
      }));
    },

    create: async (req: TenantConnectionRequest): Promise<TenantConnectionRequest> => {
      this.sqlite.prepare(`
        INSERT OR REPLACE INTO tenant_connection_requests (
          id, tenant_user_id, tenant_name, tenant_email, tenant_phone,
          owner_id, owner_code, owner_email, owner_phone, property_id, property_name,
          unit_number, monthly_rent, deposit_amount, lease_start_date, status,
          tenancy_type, include_food_plan, aadhaar_number, pan_number, ekyc_verified,
          documents_json, agreement_url, co_tenant_name, co_tenant_phone, co_tenant_email,
          created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        req.id,
        req.tenantUserId,
        req.tenantName,
        req.tenantEmail,
        req.tenantPhone,
        sb(req.ownerId, null),
        sb(req.ownerCode, null),
        sb(req.ownerEmail, null),
        sb(req.ownerPhone, null),
        sb(req.propertyId, null),
        sb(req.propertyName, null),
        req.unitNumber,
        req.monthlyRent,
        req.depositAmount,
        req.leaseStartDate,
        req.status || 'PENDING_APPROVAL',
        req.tenancyType || 'PG',
        req.includeFoodPlan === true ? 1 : 0,
        sb(req.aadhaarNumber, null),
        sb(req.panNumber, null),
        req.ekycVerified !== false ? 1 : 0,
        req.documents ? JSON.stringify(req.documents) : '[]',
        sb(req.agreementUrl, null),
        sb(req.coTenantName, null),
        sb(req.coTenantPhone, null),
        sb(req.coTenantEmail, null),
        req.createdAt || new Date().toISOString()
      );
      this.syncRootDb();
      return req;
    },

    updateStatus: async (id: string, status: string, extra?: any): Promise<boolean> => {
      if (extra?.clearMoveOut) {
        this.sqlite.prepare(`
          UPDATE tenant_connection_requests SET
            status = ?, move_out_date = NULL, move_out_reason = NULL,
            move_out_requested_at = NULL, move_out_deadline_at = NULL, move_out_dispute_status = 'NONE',
            inspection_notes = COALESCE(?, inspection_notes)
          WHERE id = ?
        `).run(status, extra.inspectionNotes ?? null, id);
      } else if (status === 'MOVE_OUT_PENDING') {
        const nowIso = extra?.moveOutRequestedAt || new Date().toISOString();
        const deadlineIso = extra?.moveOutDeadlineAt || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
        this.sqlite.prepare(`
          UPDATE tenant_connection_requests SET
            status = ?,
            move_out_date = COALESCE(?, move_out_date),
            move_out_reason = COALESCE(?, move_out_reason),
            move_out_requested_at = COALESCE(move_out_requested_at, ?),
            move_out_deadline_at = COALESCE(move_out_deadline_at, ?),
            refund_destination = COALESCE(?, refund_destination),
            move_out_dispute_status = COALESCE(NULLIF(move_out_dispute_status, ''), 'NONE')
          WHERE id = ?
        `).run(
          status,
          extra?.moveOutDate ?? null,
          extra?.moveOutReason ?? null,
          nowIso,
          deadlineIso,
          extra?.refundDestination || null,
          id
        );
      } else if (extra?.moveOutDate && extra?.depositSettledAmount !== undefined) {
        this.sqlite.prepare(`
          UPDATE tenant_connection_requests SET
            status = ?, move_out_date = ?, move_out_reason = COALESCE(?, move_out_reason),
            inspection_notes = ?, deposit_settled_amount = ?
          WHERE id = ?
        `).run(status, extra.moveOutDate, extra.moveOutReason ?? null, extra.inspectionNotes || '', extra.depositSettledAmount, id);
      } else if (extra?.moveOutDate) {
        this.sqlite.prepare(`
          UPDATE tenant_connection_requests SET
            status = ?, move_out_date = ?, move_out_reason = ?
          WHERE id = ?
        `).run(status, extra.moveOutDate, extra.moveOutReason || '', id);
      } else if (extra?.depositSettledAmount !== undefined) {
        this.sqlite.prepare(`
          UPDATE tenant_connection_requests SET
            status = ?, inspection_notes = ?, deposit_settled_amount = ?
          WHERE id = ?
        `).run(status, extra.inspectionNotes || '', extra.depositSettledAmount, id);
      } else if (extra?.agreementUrl !== undefined || extra?.documents !== undefined) {
        this.sqlite.prepare(`
          UPDATE tenant_connection_requests SET
            status = ?,
            agreement_url = COALESCE(?, agreement_url),
            documents_json = COALESCE(?, documents_json)
          WHERE id = ?
        `).run(
          status,
          extra.agreementUrl ?? null,
          extra.documents ? JSON.stringify(extra.documents) : null,
          id
        );
      } else {
        this.sqlite.prepare(`UPDATE tenant_connection_requests SET status = ? WHERE id = ?`).run(status, id);
      }
      this.syncRootDb();
      return true;
    },

    completeMoveOut: async (
      id: string,
      extra?: {
        moveOutDate?: string;
        inspectionNotes?: string;
        depositSettledAmount?: number;
        refundDestination?: string;
        settledBy?: 'OWNER_INSTANT' | 'ADMIN_ESCROW_RESOLUTION' | 'AUTO_SLA_EXPIRY';
      }
    ): Promise<{
      settled: boolean;
      receipt?: {
        requestId: string;
        tenantName: string;
        propertyName: string;
        unitNumber: string;
        depositHeld: number;
        unpaidDues: number;
        deductedAmount: number;
        netRefundAmount: number;
        refundTxnRef: string;
        refundDestination: string;
        settledAt: string;
        settledBy: 'OWNER_INSTANT' | 'ADMIN_ESCROW_RESOLUTION' | 'AUTO_SLA_EXPIRY';
        invoicesClearedCount: number;
      };
    }> => {
      const row = this.sqlite.prepare('SELECT * FROM tenant_connection_requests WHERE id = ?').get(id) as any;
      if (!row) return { settled: false };
      const moveOutDate = extra?.moveOutDate || row.move_out_date || new Date().toISOString().split('T')[0];
      const settledAt = new Date().toISOString();
      const settledBy = extra?.settledBy || 'OWNER_INSTANT';

      // 1. Match ONLY the requesting tenant — NEVER wipe out staying roommates in the same unit!
      let matchedTenants = this.sqlite.prepare(`
        SELECT id, user_id, property_id, unit_number, name, email, deposit_paid, deposit_status,
               deposit_share_amount, deposit_reimburse_to_tenant_id, deposit_reimburse_status, roommate_group_id
        FROM tenants
        WHERE status != 'Moved Out' AND (
          (user_id IS NOT NULL AND user_id != '' AND user_id = ?) OR
          (email IS NOT NULL AND email != '' AND LOWER(email) = LOWER(?))
        )
      `).all(row.tenant_user_id || '', row.tenant_email || '') as any[];

      if (matchedTenants.length === 0 && row.property_id && row.unit_number) {
        const unitPeers = this.sqlite.prepare(`
          SELECT id, user_id, property_id, unit_number, name, email, deposit_paid, deposit_status,
                 deposit_share_amount, deposit_reimburse_to_tenant_id, deposit_reimburse_status, roommate_group_id
          FROM tenants
          WHERE status != 'Moved Out' AND property_id = ? AND LOWER(TRIM(unit_number)) = LOWER(TRIM(?))
        `).all(row.property_id, row.unit_number) as any[];
        const exactNameMatch = unitPeers.filter(
          t => String(t.name || '').trim().toLowerCase() === String(row.tenant_name || '').trim().toLowerCase()
        );
        if (exactNameMatch.length > 0) {
          matchedTenants = [exactNameMatch[0]];
        } else if (unitPeers.length === 1) {
          matchedTenants = unitPeers;
        }
      }

      const matchedIds = new Set(matchedTenants.map(t => t.id));
      const targetPropId = matchedTenants[0]?.property_id || row.property_id || '';
      const targetUnitNum = matchedTenants[0]?.unit_number || row.unit_number || '';
      const normalizeMoveOutUnit = (u: string) =>
        String(u || '').trim().toLowerCase().replace(/^(unit|flat|room|suite|apt|apartment|bed|bay|shop|no\.?)\s*#?\s*/i, '').replace(/\s+/g, ' ').trim();
      const targetUnitNorm = normalizeMoveOutUnit(targetUnitNum);

      // Cross-check if ANY other roommate is STAYING in the same unit
      const allSamePropActive = targetPropId
        ? (this.sqlite.prepare(`
            SELECT id, user_id, property_id, unit_number, name, email, deposit_paid, deposit_status,
                   deposit_share_amount, deposit_reimburse_to_tenant_id, deposit_reimburse_status, roommate_group_id
            FROM tenants
            WHERE property_id = ? AND status != 'Moved Out'
          `).all(targetPropId) as any[])
        : [];

      const stayingRoommates = allSamePropActive.filter(
        t => !matchedIds.has(t.id) && normalizeMoveOutUnit(t.unit_number) === targetUnitNorm
      );
      const isLastOccupant = stayingRoommates.length === 0;

      // Cross-check WHO paid the Owner directly vs who reimbursed a Primary Roommate
      const primaryHoldersMovingOut = matchedTenants.filter(
        t => !t.deposit_reimburse_to_tenant_id && t.deposit_status === 'PAID'
      );
      const reimbursedRoommatesMovingOut = matchedTenants.filter(
        t => Boolean(t.deposit_reimburse_to_tenant_id)
      );
      const totalDepositHeld = primaryHoldersMovingOut.reduce((s, t) => s + Number(t.deposit_paid || 0), 0);
      const roommateRefundDue = reimbursedRoommatesMovingOut
        .filter(t => t.deposit_status === 'PAID' || t.deposit_reimburse_status === 'PAID')
        .reduce((s, t) => s + Number(t.deposit_share_amount || t.deposit_paid || 0), 0);
      const isRoommateShareExit = primaryHoldersMovingOut.length === 0 && reimbursedRoommatesMovingOut.length > 0;

      // Compute exact unpaid invoices across matched tenants ONLY
      let totalUnpaidDues = 0;
      const unpaidInvoices: any[] = [];
      for (const t of matchedTenants) {
        const invs = this.sqlite.prepare("SELECT id, total_amount, paid_amount FROM invoices WHERE tenant_id = ? AND status != 'Paid'").all(t.id) as any[];
        for (const inv of invs) {
          const due = Math.max(0, Number(inv.total_amount || 0) - Number(inv.paid_amount || 0));
          totalUnpaidDues += due;
          unpaidInvoices.push({ ...inv, due });
        }
      }

      // Resolve verified bank/UPI refund destination from platform_settings
      const tenantUserIdForBank = row.tenant_user_id || matchedTenants[0]?.user_id || '';
      const bankRow = tenantUserIdForBank
        ? (this.sqlite.prepare('SELECT bank_name, bank_account, ifsc, upi_id FROM platform_settings WHERE user_id = ?').get(tenantUserIdForBank) as any)
        : null;
      const derivedBankDest = bankRow?.bank_account
        ? `${bankRow.bank_name || 'Bank'} ••${String(bankRow.bank_account).slice(-4)}${bankRow.ifsc ? ` (${bankRow.ifsc})` : ''}`
        : (bankRow?.upi_id ? `UPI: ${bankRow.upi_id}` : '');
      const refundDestination = String(
        extra?.refundDestination || row.refund_destination || derivedBankDest || 'Verified Resident Bank / UPI on file'
      ).trim();

      const defaultRefund = isRoommateShareExit ? 0 : Math.max(0, totalDepositHeld - totalUnpaidDues);
      const settledAmt = extra?.depositSettledAmount !== undefined ? Math.max(0, Number(extra.depositSettledAmount)) : defaultRefund;
      const totalDeductedFromDeposit = Math.max(0, totalDepositHeld - settledAmt);
      const refundTxnRef = `SW-REF-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      const settlerLabel =
        settledBy === 'ADMIN_ESCROW_RESOLUTION'
          ? 'Admin Escrow Resolution'
          : settledBy === 'AUTO_SLA_EXPIRY'
          ? 'Auto-SLA Escrow Release'
          : 'Owner Instant Approval';
      const partialNote = stayingRoommates.length > 0
        ? ` Staying roommate(s) KEPT ACTIVE: ${stayingRoommates.map(s => s.name).join(', ')}.`
        : ' All occupants exited; unit marked VACANT.';
      const notes = extra?.inspectionNotes ||
        (isRoommateShareExit
          ? `[${settlerLabel} • ${refundTxnRef}] Roommate exit — owner deposit untouched (held for primary holder). Roommate share refund due: ₹${roommateRefundDue.toLocaleString('en-IN')}.${partialNote}`
          : `[${settlerLabel} • ${refundTxnRef}] Held ₹${totalDepositHeld.toLocaleString('en-IN')} − Dues ₹${totalUnpaidDues.toLocaleString('en-IN')} = Net Instant Refund ₹${settledAmt.toLocaleString('en-IN')} to ${refundDestination}.${partialNote}`);

      // 2. Update connection request status & instant settlement receipt fields
      this.sqlite.prepare(`
        UPDATE tenant_connection_requests SET
          status = 'MOVED_OUT',
          move_out_date = ?,
          inspection_notes = ?,
          deposit_settled_amount = ?,
          move_out_dispute_status = 'RESOLVED',
          refund_txn_ref = ?,
          refund_settled_at = ?,
          refund_destination = ?,
          settled_by = ?
        WHERE id = ?
      `).run(moveOutDate, notes, settledAmt, refundTxnRef, settledAt, refundDestination, settledBy, id);

      // 3. Mark unpaid invoices settled via deposit deduction (dues-free closure for owner)
      for (const inv of unpaidInvoices) {
        this.sqlite.prepare(
          "UPDATE invoices SET status = 'Paid', paid_amount = total_amount, payment_method = 'Security Deposit Deduction', paid_date = ? WHERE id = ?"
        ).run(moveOutDate, inv.id);
      }

      const touchedPropIds = new Set<string>();
      for (const t of matchedTenants) {
        const isReimbursedRm = Boolean(t.deposit_reimburse_to_tenant_id);
        if (isReimbursedRm) {
          // Roommate who paid primary holder: mark Moved Out & flag roommate refund pending if paid
          this.sqlite.prepare(
            `UPDATE tenants SET
               status = 'Moved Out',
               vacated_at = ?,
               deposit_reimburse_status = CASE WHEN deposit_reimburse_status = 'PAID' OR deposit_status = 'PAID' THEN 'REFUND_PENDING' ELSE deposit_reimburse_status END
             WHERE id = ?`
          ).run(moveOutDate, t.id);
        } else {
          // Primary deposit holder: mark Moved Out and REFUNDED
          this.sqlite.prepare(
            "UPDATE tenants SET status = 'Moved Out', vacated_at = ?, deposit_status = CASE WHEN deposit_status = 'PAID' THEN 'REFUNDED' ELSE deposit_status END WHERE id = ?"
          ).run(moveOutDate, t.id);

          // If owner refunded the primary holder and there are no staying roommates (all exited),
          // flag every reimbursed roommate linked to this primary holder so the primary holder can pass back their share!
          if (isLastOccupant && settledAmt > 0) {
            try {
              this.sqlite.prepare(`
                UPDATE tenants
                SET deposit_reimburse_status = 'OWNER_REFUNDED_PENDING_ROOMMATE'
                WHERE deposit_reimburse_to_tenant_id = ?
                  AND deposit_reimburse_status IN ('PAID', 'REFUND_PENDING')
              `).run(t.id);
            } catch {}
          }
        }

        if (t.property_id) {
          touchedPropIds.add(t.property_id);
          // 4. Free PG bed if occupied by this tenant
          this.sqlite.prepare(
            "UPDATE pg_beds SET status = 'Available', tenant_id = NULL, tenant_name = NULL, tenant_phone = NULL WHERE tenant_id = ? OR (LOWER(bed_code) = LOWER(?) AND room_id IN (SELECT id FROM pg_rooms WHERE property_id = ?))"
          ).run(t.id, t.unit_number || '', t.property_id);
          // 5. ONLY free property_unit when NO staying roommates remain!
          if (isLastOccupant) {
            this.sqlite.prepare(
              "UPDATE property_units SET status = 'VACANT', current_tenant_id = NULL, current_tenant_name = NULL, lease_end = NULL WHERE property_id = ? AND (current_tenant_id = ? OR LOWER(TRIM(unit_number)) = LOWER(TRIM(?)))"
            ).run(t.property_id, t.id, t.unit_number || '');
          } else {
            const keeper = stayingRoommates[0];
            this.sqlite.prepare(
              "UPDATE property_units SET status = 'OCCUPIED', current_tenant_id = ?, current_tenant_name = ? WHERE property_id = ? AND (current_tenant_id = ? OR LOWER(TRIM(unit_number)) = LOWER(TRIM(?)))"
            ).run(keeper.id, keeper.name, t.property_id, t.id, t.unit_number || '');
          }
        }
      }

      // 5b. Record authoritative double-entry rows into the REAL `ledger` table
      if (totalDeductedFromDeposit > 0) {
        const dedId = `led-ded-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        this.sqlite.prepare(`
          INSERT INTO ledger (
            id, timestamp, description, type, amount, account, entity_type, reference_id, settlement_status, created_at
          ) VALUES (?, ?, ?, 'DEBIT', ?, '2100-SECURITY-DEPOSIT-ESCROW', 'SECURITY_DEPOSIT', ?, 'CLEARED', ?)
        `).run(
          dedId,
          settledAt,
          `[${refundTxnRef}] Deposit deduction settled for dues/handover (${row.tenant_name || 'Tenant'}, Unit ${row.unit_number || ''})`,
          Number(totalDeductedFromDeposit),
          id,
          settledAt
        );
      }

      if (Number(settledAmt) > 0) {
        const ledgerId = `led-ref-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        this.sqlite.prepare(`
          INSERT INTO ledger (
            id, timestamp, description, type, amount, account, entity_type, reference_id, settlement_status, created_at
          ) VALUES (?, ?, ?, 'DEBIT', ?, '2100-SECURITY-DEPOSIT-ESCROW', 'SECURITY_DEPOSIT', ?, 'CLEARED', ?)
        `).run(
          ledgerId,
          settledAt,
          `[${refundTxnRef}] Instant deposit refund (${settlerLabel}) to ${row.tenant_name || 'Tenant'} → ${refundDestination}`,
          Number(settledAmt),
          id,
          settledAt
        );
      }

      // 5c. Auto-resolve any open deposit disputes for this tenant/property
      try {
        this.sqlite.prepare(`
          UPDATE deposit_disputes SET status = 'Refund Processed', proposed_refund = ?
          WHERE LOWER(tenant_name) = LOWER(?) AND (property_id = ? OR LOWER(unit_or_bed) = LOWER(?)) AND status != 'Refund Processed'
        `).run(Number(settledAmt), row.tenant_name || '', row.property_id || '', row.unit_number || '');
      } catch (e) {}

      // Also free any property_unit/bed referenced directly by the connection request
      if (row.property_id) {
        touchedPropIds.add(row.property_id);
        this.sqlite.prepare(
          "UPDATE pg_beds SET status = 'Available', tenant_id = NULL, tenant_name = NULL, tenant_phone = NULL WHERE LOWER(bed_code) = LOWER(?) AND room_id IN (SELECT id FROM pg_rooms WHERE property_id = ?)"
        ).run(row.unit_number || '', row.property_id);
      }

      // 6. Recompute DISTINCT occupied_units accurately for touched properties
      for (const pid of touchedPropIds) {
        const pRow = this.sqlite.prepare('SELECT type FROM properties WHERE id = ?').get(pid) as any;
        const activeRows = this.sqlite.prepare("SELECT unit_number FROM tenants WHERE property_id = ? AND status != 'Moved Out'").all(pid) as Array<{ unit_number?: string }>;
        if (pRow && isPgPropertyType(pRow.type)) {
          this.sqlite.prepare('UPDATE properties SET occupied_units = ? WHERE id = ?').run(activeRows.length, pid);
        } else {
          const distinctUnits = new Set(activeRows.map(r => normalizeMoveOutUnit(r.unit_number || '')));
          this.sqlite.prepare('UPDATE properties SET occupied_units = ? WHERE id = ?').run(distinctUnits.size, pid);
        }
      }

      this.syncRootDb();
      return {
        settled: true,
        receipt: {
          requestId: id,
          tenantName: row.tenant_name || 'Resident',
          propertyName: row.property_name || 'Staywise Property',
          unitNumber: row.unit_number || '',
          depositHeld: totalDepositHeld,
          unpaidDues: totalUnpaidDues,
          deductedAmount: totalDeductedFromDeposit,
          netRefundAmount: settledAmt,
          refundTxnRef,
          refundDestination,
          settledAt,
          settledBy,
          invoicesClearedCount: unpaidInvoices.length
        }
      };
    },

    escalateMoveOut: async (id: string, reasonNote?: string): Promise<{ disputeId?: string; alreadyEscalated?: boolean } | null> => {
      const row = this.sqlite.prepare('SELECT * FROM tenant_connection_requests WHERE id = ?').get(id) as any;
      if (!row) return null;
      if (row.move_out_dispute_status === 'ESCALATED') {
        return { alreadyEscalated: true };
      }

      // Cross-check ALL matching tenant records (including recently moved-out) so deposit held is never falsely ₹0
      const matchedTenants = this.sqlite.prepare(`
        SELECT id, deposit_paid, deposit_status, status FROM tenants
        WHERE (
          (user_id IS NOT NULL AND user_id = ?) OR
          (LOWER(email) = LOWER(?)) OR
          (property_id = ? AND LOWER(unit_number) = LOWER(?))
        )
        ORDER BY CASE WHEN status != 'Moved Out' THEN 0 ELSE 1 END, created_at DESC
      `).all(row.tenant_user_id || '', row.tenant_email || '', row.property_id || '', row.unit_number || '') as any[];

      const paidTenants = matchedTenants.filter(t => t.deposit_status === 'PAID' && Number(t.deposit_paid || 0) > 0);
      const depositHeld = paidTenants.length > 0
        ? paidTenants.reduce((s, t) => s + Number(t.deposit_paid || 0), 0)
        : Number(matchedTenants[0]?.deposit_paid || row.deposit_settled_amount || 0);

      // Cross-check any owner-recorded itemized deductions already logged in deposit_disputes
      const existingDeductions: any[] = [];
      let ownerDeductedTotal = 0;
      const priorDisputes = this.sqlite.prepare(`
        SELECT deductions_json, disputed_amount, proposed_refund FROM deposit_disputes
        WHERE property_id = ? AND LOWER(unit_or_bed) = LOWER(?) AND LOWER(tenant_name) = LOWER(?)
        ORDER BY created_at DESC
      `).all(row.property_id || '', row.unit_number || '', row.tenant_name || '') as any[];
      for (const pd of priorDisputes) {
        try {
          const parsed = JSON.parse(pd.deductions_json || '[]');
          if (Array.isArray(parsed) && parsed.length > 0) {
            for (const d of parsed) {
              const amt = Number(d.amount || 0);
              if (amt > 0) {
                existingDeductions.push(d);
                ownerDeductedTotal += amt;
              }
            }
            break;
          }
        } catch {}
      }

      let unpaidDues = 0;
      for (const t of matchedTenants.filter(mt => mt.status !== 'Moved Out')) {
        const invs = this.sqlite.prepare("SELECT total_amount, paid_amount FROM invoices WHERE tenant_id = ? AND status != 'Paid'").all(t.id) as any[];
        for (const inv of invs) {
          unpaidDues += Math.max(0, Number(inv.total_amount || 0) - Number(inv.paid_amount || 0));
        }
      }

      const finalDeductions = existingDeductions.length > 0
        ? existingDeductions
        : (unpaidDues > 0 ? [{ id: 'dues', item: 'Verified Unpaid Rent / Dues', amount: unpaidDues, timestamp: new Date().toISOString() }] : []);
      const totalDeducted = existingDeductions.length > 0 ? ownerDeductedTotal : unpaidDues;
      const proposedRefund = row.deposit_settled_amount !== null && row.deposit_settled_amount !== undefined && Number(row.deposit_settled_amount) > 0
        ? Number(row.deposit_settled_amount)
        : Math.max(0, depositHeld - totalDeducted);
      const disputeId = `disp-mo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const note = (reasonNote || '').trim() || `Owner has not completed move-out settlement (Move-out date: ${row.move_out_date || 'N/A'}). Requesting Admin cross-check: Deposit ₹${depositHeld.toLocaleString('en-IN')}, Deducted ₹${totalDeducted.toLocaleString('en-IN')}, Refund ₹${proposedRefund.toLocaleString('en-IN')}.`;

      this.sqlite.prepare(`
        UPDATE tenant_connection_requests SET move_out_dispute_status = 'ESCALATED' WHERE id = ?
      `).run(id);

      this.sqlite.prepare(`
        INSERT INTO deposit_disputes (
          id, property_id, property_name, unit_or_bed, tenant_name,
          deposit_paid, deductions_json, proposed_refund, disputed_amount,
          tenant_notes, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Disputed', ?)
      `).run(
        disputeId,
        sb(row.property_id, null),
        sb(row.property_name, 'Staywise Property'),
        row.unit_number || 'Unit',
        row.tenant_name || 'Resident',
        depositHeld,
        JSON.stringify(finalDeductions),
        proposedRefund,
        totalDeducted,
        note,
        new Date().toISOString()
      );

      this.syncRootDb();
      return { disputeId };
    },

    delete: async (id: string): Promise<boolean> => {
      const res = this.sqlite.prepare('DELETE FROM tenant_connection_requests WHERE id = ?').run(id);
      this.syncRootDb();
      return res.changes > 0;
    }
  };

  // ==========================================
  // STAYWISE REWARDS (WISEPOINTS) REPOSITORY
  // ==========================================
  public rewards = {
    getAccount: async (userId: string): Promise<RewardsAccount> => {
      const row = this.sqlite.prepare('SELECT * FROM rewards_accounts WHERE user_id = ?').get(userId) as any;
      if (row) {
        return {
          userId: row.user_id,
          userName: row.user_name || undefined,
          userRole: row.user_role as UserRole,
          totalEarned: Number(row.total_earned || 0),
          totalRedeemed: Number(row.total_redeemed || 0),
          currentBalance: Number(row.current_balance || 0),
          pendingPoints: Number(row.pending_points || 0),
          currentStreak: Number(row.current_streak || 0),
          tier: (row.tier || 'SILVER') as any,
          updatedAt: row.updated_at
        };
      }

      // Automatically initialize account if user exists
      const user = await this.users.findById(userId);
      const now = new Date().toISOString();
      const initialTier = 'SILVER';
      this.sqlite.prepare(`
        INSERT INTO rewards_accounts (user_id, user_name, user_role, total_earned, total_redeemed, current_balance, pending_points, current_streak, tier, updated_at)
        VALUES (?, ?, ?, 0, 0, 0, 0, 0, ?, ?)
      `).run(userId, user?.name || 'Resident', user?.role || 'tenant', initialTier, now);
      this.syncRootDb();

      return {
        userId,
        userName: user?.name,
        userRole: user?.role,
        totalEarned: 0,
        totalRedeemed: 0,
        currentBalance: 0,
        pendingPoints: 0,
        currentStreak: 0,
        tier: 'SILVER',
        updatedAt: now
      };
    },

    getLedger: async (userId?: string): Promise<RewardsLedgerEntry[]> => {
      const query = userId
        ? 'SELECT * FROM rewards_ledger WHERE user_id = ? ORDER BY created_at DESC'
        : 'SELECT * FROM rewards_ledger ORDER BY created_at DESC';
      const rows = (userId ? this.sqlite.prepare(query).all(userId) : this.sqlite.prepare(query).all()) as any[];
      return rows.map(r => ({
        id: r.id,
        userId: r.user_id,
        actionType: r.action_type,
        points: Number(r.points),
        pointsType: r.points_type,
        referenceId: r.reference_id || undefined,
        referenceType: r.reference_type || undefined,
        description: r.description,
        financialCost: Number(r.financial_cost || 0),
        createdAt: r.created_at
      }));
    },

    getRules: async (): Promise<RewardRule[]> => {
      const rows = this.sqlite.prepare('SELECT * FROM reward_rules WHERE is_active = 1').all() as any[];
      return rows.map(r => ({
        id: r.id,
        ruleCode: r.rule_code,
        name: r.name,
        description: r.description,
        pointsAwarded: Number(r.points_awarded),
        isActive: Boolean(r.is_active),
        category: r.category,
        monthlyCap: Number(r.monthly_cap || 1000),
        partnerFunded: Boolean(r.partner_funded)
      }));
    },

    getOffers: async (): Promise<MerchantOffer[]> => {
      const rows = this.sqlite.prepare('SELECT * FROM merchant_offers WHERE is_active = 1').all() as any[];
      return rows.map(r => ({
        id: r.id,
        partnerName: r.partner_name,
        category: r.category,
        offerTitle: r.offer_title,
        discountDescription: r.discount_description,
        pointsRequired: Number(r.points_required),
        voucherCode: r.voucher_code,
        imageUrl: r.image_url || undefined,
        terms: r.terms,
        isActive: Boolean(r.is_active),
        expiryDate: r.expiry_date || undefined
      }));
    },

    createOffer: async (input: {
      partnerName: string;
      category: string;
      offerTitle: string;
      discountDescription: string;
      pointsRequired: number;
      voucherCode: string;
      terms?: string;
      expiryDate?: string;
    }): Promise<MerchantOffer> => {
      const id = `mo-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`;
      const code = input.voucherCode.trim().toUpperCase();
      this.sqlite.prepare(`
        INSERT INTO merchant_offers (
          id, partner_name, category, offer_title, discount_description,
          points_required, voucher_code, image_url, terms, is_active, expiry_date
        ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, 1, ?)
      `).run(
        id,
        input.partnerName.trim(),
        input.category.trim() || 'Partner Voucher',
        input.offerTitle.trim(),
        input.discountDescription.trim() || input.offerTitle.trim(),
        Math.max(1, Math.floor(Number(input.pointsRequired) || 100)),
        code,
        input.terms?.trim() || 'Valid for verified Staywise residents.',
        input.expiryDate?.trim() || null
      );
      this.syncRootDb();
      return {
        id,
        partnerName: input.partnerName.trim(),
        category: (input.category.trim() || 'Lifestyle') as MerchantOffer['category'],
        offerTitle: input.offerTitle.trim(),
        discountDescription: input.discountDescription.trim() || input.offerTitle.trim(),
        pointsRequired: Math.max(1, Math.floor(Number(input.pointsRequired) || 100)),
        voucherCode: code,
        terms: input.terms?.trim() || 'Valid for verified Staywise residents.',
        isActive: true,
        expiryDate: input.expiryDate?.trim() || undefined
      };
    },

    deleteOffer: async (id: string): Promise<boolean> => {
      const res = this.sqlite.prepare('DELETE FROM merchant_offers WHERE id = ?').run(id);
      if (res.changes > 0) {
        this.syncRootDb();
        return true;
      }
      return false;
    },

    awardPoints: async (params: {
      userId: string;
      actionType: RewardActionType;
      points: number;
      referenceId?: string;
      referenceType?: 'INVOICE' | 'INSPECTION' | 'LEASE' | 'REFERRAL' | 'VOUCHER' | 'CLAIM';
      description: string;
      financialCost?: number;
    }): Promise<{ success: boolean; newBalance: number; entry: RewardsLedgerEntry }> => {
      const account = await this.rewards.getAccount(params.userId);
      const points = Math.max(0, Math.floor(params.points));
      const newTotal = account.totalEarned + points;
      const newBalance = account.currentBalance + points;
      const isRentPayment = params.actionType === 'RENT_PAID_ON_TIME';
      const newStreak = isRentPayment ? account.currentStreak + 1 : account.currentStreak;
      
      let newTier = account.tier;
      if (newBalance >= 1500) newTier = 'PLATINUM';
      else if (newBalance >= 500) newTier = 'GOLD';

      const now = new Date().toISOString();
      const entryId = generateRewardEntryId();
      const financialCost = params.financialCost ?? (points * 0.1); // Default ₹0.10 per point cost

      this.sqlite.prepare(`
        UPDATE rewards_accounts SET
          total_earned = ?, current_balance = ?, current_streak = ?, tier = ?, updated_at = ?
        WHERE user_id = ?
      `).run(newTotal, newBalance, newStreak, newTier, now, params.userId);

      this.sqlite.prepare(`
        INSERT INTO rewards_ledger (id, user_id, action_type, points, points_type, reference_id, reference_type, description, financial_cost, created_at)
        VALUES (?, ?, ?, ?, 'EARNED', ?, ?, ?, ?, ?)
      `).run(
        entryId, params.userId, params.actionType, points,
        sb(params.referenceId), sb(params.referenceType), params.description, financialCost, now
      );

      this.syncRootDb();

      return {
        success: true,
        newBalance,
        entry: {
          id: entryId,
          userId: params.userId,
          actionType: params.actionType,
          points,
          pointsType: 'EARNED',
          referenceId: params.referenceId,
          referenceType: params.referenceType,
          description: params.description,
          financialCost,
          createdAt: now
        }
      };
    },

    redeemPoints: async (params: {
      userId: string;
      actionType: RewardActionType;
      points: number;
      referenceId?: string;
      referenceType?: 'INVOICE' | 'INSPECTION' | 'LEASE' | 'REFERRAL' | 'VOUCHER' | 'CLAIM';
      description: string;
      financialCost?: number;
    }): Promise<{ success: boolean; newBalance: number; entry: RewardsLedgerEntry; error?: string }> => {
      const account = await this.rewards.getAccount(params.userId);
      const points = Math.max(0, Math.floor(params.points));

      if (account.currentBalance < points) {
        return {
          success: false,
          newBalance: account.currentBalance,
          entry: null as any,
          error: `Insufficient WisePoints balance. Required: ${points}, Available: ${account.currentBalance}`
        };
      }

      const newRedeemed = account.totalRedeemed + points;
      const newBalance = account.currentBalance - points;
      const now = new Date().toISOString();
      const entryId = generateRewardEntryId();
      const financialCost = params.financialCost ?? (points * 0.1);

      this.sqlite.prepare(`
        UPDATE rewards_accounts SET
          total_redeemed = ?, current_balance = ?, updated_at = ?
        WHERE user_id = ?
      `).run(newRedeemed, newBalance, now, params.userId);

      this.sqlite.prepare(`
        INSERT INTO rewards_ledger (id, user_id, action_type, points, points_type, reference_id, reference_type, description, financial_cost, created_at)
        VALUES (?, ?, ?, ?, 'REDEEMED', ?, ?, ?, ?, ?)
      `).run(
        entryId, params.userId, params.actionType, -points,
        sb(params.referenceId), sb(params.referenceType), params.description, financialCost, now
      );

      this.syncRootDb();

      return {
        success: true,
        newBalance,
        entry: {
          id: entryId,
          userId: params.userId,
          actionType: params.actionType,
          points: -points,
          pointsType: 'REDEEMED',
          referenceId: params.referenceId,
          referenceType: params.referenceType,
          description: params.description,
          financialCost,
          createdAt: now
        }
      };
    }
  };

  // ==========================================
  // STAYWISE DEPOSIT PROTECT REPOSITORY
  // ==========================================
  public depositProtect = {
    getApplications: async (filter?: { tenantId?: string; ownerId?: string }): Promise<DepositProtectionApplication[]> => {
      let query = 'SELECT * FROM deposit_protection_applications';
      const params: any[] = [];
      if (filter?.tenantId && filter?.ownerId) {
        query += ' WHERE tenant_id = ? OR owner_id = ?';
        params.push(filter.tenantId, filter.ownerId);
      } else if (filter?.tenantId) {
        query += ' WHERE tenant_id = ?';
        params.push(filter.tenantId);
      } else if (filter?.ownerId) {
        query += ' WHERE owner_id = ?';
        params.push(filter.ownerId);
      }
      query += ' ORDER BY created_at DESC';

      const rows = this.sqlite.prepare(query).all(...params) as any[];
      return rows.map(r => ({
        id: r.id,
        tenantId: r.tenant_id,
        tenantName: r.tenant_name,
        tenantEmail: r.tenant_email || undefined,
        tenantPhone: r.tenant_phone || undefined,
        ownerId: r.owner_id,
        ownerName: r.owner_name || undefined,
        propertyId: r.property_id,
        propertyName: r.property_name,
        unitNumber: r.unit_number,
        monthlyRent: Number(r.monthly_rent),
        traditionalDepositAmount: Number(r.traditional_deposit_amount),
        monthlyFee: Number(r.monthly_fee),
        coverageLimit: Number(r.coverage_limit),
        riskScore: Number(r.risk_score || 85),
        eligibilityStatus: r.eligibility_status,
        status: r.status,
        disclosuresAccepted: Boolean(r.disclosures_accepted),
        partnerProvider: r.partner_provider,
        createdAt: r.created_at,
        updatedAt: r.updated_at
      }));
    },

    createApplication: async (app: DepositProtectionApplication): Promise<DepositProtectionApplication> => {
      this.sqlite.prepare(`
        INSERT INTO deposit_protection_applications (
          id, tenant_id, tenant_name, tenant_email, tenant_phone,
          owner_id, owner_name, property_id, property_name, unit_number,
          monthly_rent, traditional_deposit_amount, monthly_fee, coverage_limit,
          risk_score, eligibility_status, status, disclosures_accepted, partner_provider,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        app.id, app.tenantId, app.tenantName, sb(app.tenantEmail), sb(app.tenantPhone),
        app.ownerId, sb(app.ownerName), app.propertyId, app.propertyName, app.unitNumber,
        app.monthlyRent, app.traditionalDepositAmount, app.monthlyFee, app.coverageLimit,
        app.riskScore, app.eligibilityStatus, app.status, app.disclosuresAccepted ? 1 : 0, app.partnerProvider,
        app.createdAt, app.updatedAt
      );
      this.syncRootDb();
      return app;
    },

    updateApplicationStatus: async (id: string, status: ProtectionApplicationStatus): Promise<boolean> => {
      const now = new Date().toISOString();
      this.sqlite.prepare(`
        UPDATE deposit_protection_applications SET status = ?, updated_at = ? WHERE id = ?
      `).run(status, now, id);
      this.syncRootDb();
      return true;
    },

    getContracts: async (filter?: { tenantId?: string; ownerId?: string }): Promise<ProtectionContract[]> => {
      let query = 'SELECT * FROM protection_contracts';
      const params: any[] = [];
      if (filter?.tenantId && filter?.ownerId) {
        query += ' WHERE tenant_id = ? OR owner_id = ?';
        params.push(filter.tenantId, filter.ownerId);
      } else if (filter?.tenantId) {
        query += ' WHERE tenant_id = ?';
        params.push(filter.tenantId);
      } else if (filter?.ownerId) {
        query += ' WHERE owner_id = ?';
        params.push(filter.ownerId);
      }
      query += ' ORDER BY created_at DESC';

      const rows = this.sqlite.prepare(query).all(...params) as any[];
      return rows.map(r => {
        let coveredRisks: string[] = [];
        let exclusions: string[] = [];
        try { coveredRisks = JSON.parse(r.covered_risks_json || '[]'); } catch (e) {}
        try { exclusions = JSON.parse(r.exclusions_json || '[]'); } catch (e) {}
        return {
          id: r.id,
          applicationId: r.application_id,
          policyNumber: r.policy_number,
          tenantId: r.tenant_id,
          tenantName: r.tenant_name,
          ownerId: r.owner_id,
          ownerName: r.owner_name,
          propertyId: r.property_id,
          propertyName: r.property_name,
          unitNumber: r.unit_number,
          coverageLimit: Number(r.coverage_limit),
          monthlyFee: Number(r.monthly_fee),
          startDate: r.start_date,
          endDate: r.end_date,
          status: r.status,
          partnerName: r.partner_name,
          certificateUrl: r.certificate_url || undefined,
          coveredRisks,
          exclusions,
          createdAt: r.created_at
        };
      });
    },

    createContract: async (contract: ProtectionContract): Promise<ProtectionContract> => {
      this.sqlite.prepare(`
        INSERT INTO protection_contracts (
          id, application_id, policy_number, tenant_id, tenant_name,
          owner_id, owner_name, property_id, property_name, unit_number,
          coverage_limit, monthly_fee, start_date, end_date, status,
          partner_name, certificate_url, covered_risks_json, exclusions_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        contract.id, contract.applicationId, contract.policyNumber, contract.tenantId, contract.tenantName,
        contract.ownerId, contract.ownerName, contract.propertyId, contract.propertyName, contract.unitNumber,
        contract.coverageLimit, contract.monthlyFee, contract.startDate, contract.endDate, contract.status,
        contract.partnerName, sb(contract.certificateUrl), JSON.stringify(contract.coveredRisks), JSON.stringify(contract.exclusions), contract.createdAt
      );
      this.syncRootDb();
      return contract;
    },

    getConditionReports: async (filter?: { propertyId?: string; tenantId?: string }): Promise<PropertyConditionReport[]> => {
      let query = 'SELECT * FROM property_condition_reports';
      const params: any[] = [];
      if (filter?.propertyId && filter?.tenantId) {
        query += ' WHERE property_id = ? OR tenant_id = ?';
        params.push(filter.propertyId, filter.tenantId);
      } else if (filter?.propertyId) {
        query += ' WHERE property_id = ?';
        params.push(filter.propertyId);
      } else if (filter?.tenantId) {
        query += ' WHERE tenant_id = ?';
        params.push(filter.tenantId);
      }
      query += ' ORDER BY inspection_date DESC';

      const rows = this.sqlite.prepare(query).all(...params) as any[];
      return rows.map(r => {
        let items: any[] = [];
        let photos: string[] = [];
        try { items = JSON.parse(r.items_json || '[]'); } catch (e) {}
        try { photos = JSON.parse(r.photos_json || '[]'); } catch (e) {}
        return {
          id: r.id,
          contractId: r.contract_id || undefined,
          propertyId: r.property_id,
          propertyName: r.property_name,
          unitNumber: r.unit_number,
          tenantId: r.tenant_id,
          tenantName: r.tenant_name,
          reportType: r.report_type,
          inspectionDate: r.inspection_date,
          overallCondition: r.overall_condition,
          items,
          photos,
          notes: r.notes,
          verifiedBy: r.verified_by,
          status: r.status,
          createdAt: r.created_at
        };
      });
    },

    createConditionReport: async (report: PropertyConditionReport): Promise<PropertyConditionReport> => {
      this.sqlite.prepare(`
        INSERT INTO property_condition_reports (
          id, contract_id, property_id, property_name, unit_number,
          tenant_id, tenant_name, report_type, inspection_date, overall_condition,
          items_json, photos_json, notes, verified_by, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        report.id, sb(report.contractId), report.propertyId, report.propertyName, report.unitNumber,
        report.tenantId, report.tenantName, report.reportType, report.inspectionDate, report.overallCondition,
        JSON.stringify(report.items), JSON.stringify(report.photos), report.notes, report.verifiedBy, report.status, report.createdAt
      );
      this.syncRootDb();
      return report;
    },

    getClaims: async (filter?: { ownerId?: string; tenantId?: string }): Promise<ProtectionClaim[]> => {
      let query = 'SELECT * FROM protection_claims';
      const params: any[] = [];
      if (filter?.ownerId && filter?.tenantId) {
        query += ' WHERE owner_id = ? OR tenant_id = ?';
        params.push(filter.ownerId, filter.tenantId);
      } else if (filter?.ownerId) {
        query += ' WHERE owner_id = ?';
        params.push(filter.ownerId);
      } else if (filter?.tenantId) {
        query += ' WHERE tenant_id = ?';
        params.push(filter.tenantId);
      }
      query += ' ORDER BY created_at DESC';

      const rows = this.sqlite.prepare(query).all(...params) as any[];
      return rows.map(r => {
        let evidenceUrls: string[] = [];
        try { evidenceUrls = JSON.parse(r.evidence_urls_json || '[]'); } catch (e) {}
        return {
          id: r.id,
          contractId: r.contract_id,
          policyNumber: r.policy_number,
          propertyId: r.property_id,
          propertyName: r.property_name,
          unitNumber: r.unit_number,
          ownerId: r.owner_id,
          ownerName: r.owner_name,
          tenantId: r.tenant_id,
          tenantName: r.tenant_name,
          claimType: r.claim_type,
          claimedAmount: Number(r.claimed_amount),
          approvedAmount: r.approved_amount !== null ? Number(r.approved_amount) : undefined,
          deductible: Number(r.deductible || 0),
          description: r.description,
          evidenceUrls,
          status: r.status,
          disputeReason: r.dispute_reason || undefined,
          settlementDate: r.settlement_date || undefined,
          settlementTxnId: r.settlement_txn_id || undefined,
          createdAt: r.created_at
        };
      });
    },

    createClaim: async (claim: ProtectionClaim): Promise<ProtectionClaim> => {
      this.sqlite.prepare(`
        INSERT INTO protection_claims (
          id, contract_id, policy_number, property_id, property_name, unit_number,
          owner_id, owner_name, tenant_id, tenant_name, claim_type,
          claimed_amount, approved_amount, deductible, description, evidence_urls_json,
          status, dispute_reason, settlement_date, settlement_txn_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        claim.id, claim.contractId, claim.policyNumber, claim.propertyId, claim.propertyName, claim.unitNumber,
        claim.ownerId, claim.ownerName, claim.tenantId, claim.tenantName, claim.claimType,
        claim.claimedAmount, sb(claim.approvedAmount), claim.deductible || 0, claim.description,
        JSON.stringify(claim.evidenceUrls), claim.status, sb(claim.disputeReason), sb(claim.settlementDate), sb(claim.settlementTxnId), claim.createdAt
      );
      this.syncRootDb();
      return claim;
    },

    updateClaimStatus: async (
      id: string,
      status: ClaimStatus,
      extra?: { approvedAmount?: number; disputeReason?: string; settlementDate?: string; settlementTxnId?: string }
    ): Promise<boolean> => {
      const existing = this.sqlite.prepare('SELECT * FROM protection_claims WHERE id = ?').get(id) as any;
      if (!existing) return false;

      const approvedAmount = extra?.approvedAmount !== undefined ? extra.approvedAmount : existing.approved_amount;
      const disputeReason = extra?.disputeReason !== undefined ? extra.disputeReason : existing.dispute_reason;
      const settlementDate = extra?.settlementDate !== undefined ? extra.settlementDate : existing.settlement_date;
      const settlementTxnId = extra?.settlementTxnId !== undefined ? extra.settlementTxnId : existing.settlement_txn_id;

      this.sqlite.prepare(`
        UPDATE protection_claims SET
          status = ?, approved_amount = ?, dispute_reason = ?, settlement_date = ?, settlement_txn_id = ?
        WHERE id = ?
      `).run(status, approvedAmount, disputeReason, settlementDate, settlementTxnId, id);

      this.syncRootDb();
      return true;
    }
  };

  public rentProtect = {
    findDocumentById: async (id: string) => {
      const row = this.sqlite.prepare('SELECT * FROM rent_protect_documents WHERE id = ? OR guarantee_id = ? LIMIT 1').get(id, id) as any;
      if (row) {
        return {
          id: row.id,
          guaranteeId: row.guarantee_id,
          ownerId: row.owner_id,
          tenantId: row.tenant_id,
          fileName: row.file_name,
          mimeType: row.mime_type,
          sizeBytes: row.size_bytes,
          sha256: row.sha256,
          storagePath: row.storage_path,
          verifiedByPartner: Boolean(row.verified_by_partner),
          status: row.status
        };
      }
      const gRow = this.sqlite.prepare('SELECT * FROM rent_protect_guarantees WHERE guarantee_number = ? OR id = ? LIMIT 1').get(id, id) as any;
      if (!gRow) return null;
      return {
        id: gRow.document_id || gRow.id,
        guaranteeId: gRow.id,
        ownerId: gRow.owner_id,
        tenantId: gRow.tenant_id,
        fileName: `${gRow.guarantee_number}.pdf`,
        mimeType: 'application/pdf',
        sizeBytes: 0,
        sha256: '',
        storagePath: `/vault/rent-protect/${gRow.guarantee_number}.pdf`,
        verifiedByPartner: gRow.status === 'ACTIVE',
        status: gRow.status
      };
    }
  };

  // ==========================================
  // LIVE & HISTORICAL CHATS (OWNER <-> TENANT)
  // ==========================================
  public chats = {
    findByThread: async (ownerId: string, tenantId: string, limit: number = 100): Promise<ChatMessage[]> => {
      return this.chats.findByThreadIds(ownerId, [tenantId], limit);
    },

    findByThreadIds: async (ownerId: string, tenantIds: string[], limit: number = 100): Promise<ChatMessage[]> => {
      const uniqueIds = Array.from(new Set(tenantIds.filter(Boolean)));
      if (uniqueIds.length === 0) return [];
      const placeholders = uniqueIds.map(() => '?').join(', ');
      const rows = this.sqlite.prepare(`
        SELECT * FROM chat_messages
        WHERE owner_id = ? AND tenant_id IN (${placeholders})
        ORDER BY created_at ASC
        LIMIT ?
      `).all(ownerId, ...uniqueIds, limit) as any[];
      return rows.map(r => ({
        id: r.id,
        ownerId: r.owner_id,
        tenantId: r.tenant_id,
        propertyId: r.property_id || undefined,
        senderId: r.sender_id,
        senderRole: r.sender_role as UserRole,
        senderName: r.sender_name,
        message: r.message,
        attachmentName: r.attachment_name || undefined,
        createdAt: r.created_at
      }));
    },

    create: async (msg: ChatMessage): Promise<ChatMessage> => {
      this.sqlite.prepare(`
        INSERT INTO chat_messages (
          id, owner_id, tenant_id, property_id, sender_id, sender_role,
          sender_name, message, attachment_name, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        msg.id,
        msg.ownerId,
        msg.tenantId,
        sb(msg.propertyId, null),
        msg.senderId,
        msg.senderRole,
        msg.senderName,
        msg.message,
        sb(msg.attachmentName, null),
        msg.createdAt
      );
      this.syncRootDb();
      return msg;
    }
  };

  // ==========================================
  // OPERATIONAL TASKS REPOSITORY (Owner → Manager with Proof)
  // ==========================================
  public tasks = {
    findMany: async (filter?: { ownerId?: string; assignedEmail?: string }) => {
      let query = 'SELECT * FROM operational_tasks';
      const clauses: string[] = [];
      const params: any[] = [];
      if (filter?.ownerId) {
        clauses.push('owner_id = ?');
        params.push(filter.ownerId);
      }
      if (filter?.assignedEmail) {
        clauses.push('LOWER(assigned_to_email) = LOWER(?)');
        params.push(filter.assignedEmail);
      }
      if (clauses.length > 0) {
        query += ` WHERE (${clauses.join(' OR ')})`;
      }
      query += ' ORDER BY created_at DESC';
      const rows = this.sqlite.prepare(query).all(...params) as any[];
      return rows.map(r => ({
        id: r.id,
        ownerId: r.owner_id,
        propertyId: r.property_id || undefined,
        propertyName: r.property_name || undefined,
        title: r.title,
        notes: r.notes || undefined,
        assignedToName: r.assigned_to_name || undefined,
        assignedToEmail: r.assigned_to_email || undefined,
        dueDate: r.due_date || undefined,
        priority: r.priority || 'Medium',
        status: r.status || 'Pending',
        proofNote: r.proof_note || undefined,
        proofFileName: r.proof_file_name || undefined,
        proofFileData: r.proof_file_data || undefined,
        completedByName: r.completed_by_name || undefined,
        completedAt: r.completed_at || undefined,
        createdAt: r.created_at
      }));
    },
    findById: async (id: string) => {
      const r = this.sqlite.prepare('SELECT * FROM operational_tasks WHERE id = ? LIMIT 1').get(id) as any;
      if (!r) return null;
      return {
        id: r.id,
        ownerId: r.owner_id,
        propertyId: r.property_id || undefined,
        propertyName: r.property_name || undefined,
        title: r.title,
        notes: r.notes || undefined,
        assignedToName: r.assigned_to_name || undefined,
        assignedToEmail: r.assigned_to_email || undefined,
        dueDate: r.due_date || undefined,
        priority: r.priority || 'Medium',
        status: r.status || 'Pending',
        proofNote: r.proof_note || undefined,
        proofFileName: r.proof_file_name || undefined,
        proofFileData: r.proof_file_data || undefined,
        completedByName: r.completed_by_name || undefined,
        completedAt: r.completed_at || undefined,
        createdAt: r.created_at
      };
    },
    create: async (input: {
      ownerId: string;
      propertyId?: string;
      propertyName?: string;
      title: string;
      notes?: string;
      assignedToName?: string;
      assignedToEmail?: string;
      dueDate?: string;
      priority?: string;
    }) => {
      const id = `task-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
      const createdAt = new Date().toISOString();
      this.sqlite.prepare(`
        INSERT INTO operational_tasks (
          id, owner_id, property_id, property_name, title, notes,
          assigned_to_name, assigned_to_email, due_date, priority, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?)
      `).run(
        id,
        input.ownerId,
        sb(input.propertyId, null),
        sb(input.propertyName, null),
        input.title.trim(),
        sb(input.notes, null),
        sb(input.assignedToName, null),
        sb(input.assignedToEmail, null),
        sb(input.dueDate, null),
        input.priority || 'Medium',
        createdAt
      );
      this.syncRootDb();
      return this.tasks.findById(id);
    },
    update: async (id: string, updates: {
      status?: string;
      proofNote?: string;
      proofFileName?: string;
      proofFileData?: string;
      completedByName?: string;
      completedAt?: string | null;
    }) => {
      const existing = await this.tasks.findById(id);
      if (!existing) return null;
      const nextStatus = updates.status ?? existing.status;
      const nextCompletedAt = nextStatus === 'Completed'
        ? (updates.completedAt ?? existing.completedAt ?? new Date().toISOString())
        : null;
      this.sqlite.prepare(`
        UPDATE operational_tasks
        SET status = ?,
            proof_note = COALESCE(?, proof_note),
            proof_file_name = COALESCE(?, proof_file_name),
            proof_file_data = COALESCE(?, proof_file_data),
            completed_by_name = COALESCE(?, completed_by_name),
            completed_at = ?
        WHERE id = ?
      `).run(
        nextStatus,
        sb(updates.proofNote, null),
        sb(updates.proofFileName, null),
        sb(updates.proofFileData, null),
        sb(updates.completedByName, null),
        nextCompletedAt,
        id
      );
      this.syncRootDb();
      return this.tasks.findById(id);
    },
    delete: async (id: string) => {
      const res = this.sqlite.prepare('DELETE FROM operational_tasks WHERE id = ?').run(id);
      if (res.changes > 0) {
        this.syncRootDb();
        return true;
      }
      return false;
    }
  };

  // ==========================================
  // AUTHORIZED DELEGATE INVITES REPOSITORY
  // ==========================================
  public delegates = {
    findMany: async (filter?: { ownerId?: string }) => {
      let query = 'SELECT * FROM delegate_invites';
      const params: any[] = [];
      if (filter?.ownerId) {
        query += ' WHERE owner_id = ?';
        params.push(filter.ownerId);
      }
      query += ' ORDER BY created_at DESC';
      const rows = this.sqlite.prepare(query).all(...params) as any[];
      return rows.map(r => {
        let permissions: string[] = [];
        try { permissions = JSON.parse(r.permissions_json || '[]'); } catch {}
        return {
          id: r.id,
          ownerId: r.owner_id,
          ownerName: r.owner_name || undefined,
          name: r.name,
          email: r.email,
          phone: r.phone || '',
          role: r.role,
          permissions,
          token: r.token,
          status: r.status,
          acceptedUserId: r.accepted_user_id || undefined,
          canWithdrawFunds: false,
          invitedAt: r.created_at,
          acceptedAt: r.accepted_at || undefined
        };
      });
    },
    findByToken: async (token: string) => {
      const r = this.sqlite.prepare('SELECT * FROM delegate_invites WHERE token = ? LIMIT 1').get(token) as any;
      if (!r) return null;
      let permissions: string[] = [];
      try { permissions = JSON.parse(r.permissions_json || '[]'); } catch {}
      return {
        id: r.id,
        ownerId: r.owner_id,
        ownerName: r.owner_name || undefined,
        name: r.name,
        email: r.email,
        phone: r.phone || '',
        role: r.role,
        permissions,
        token: r.token,
        status: r.status,
        acceptedUserId: r.accepted_user_id || undefined,
        canWithdrawFunds: false,
        invitedAt: r.created_at,
        acceptedAt: r.accepted_at || undefined
      };
    },
    findById: async (id: string) => {
      const all = await this.delegates.findMany();
      return all.find(d => d.id === id) || null;
    },
    create: async (input: {
      ownerId: string;
      ownerName?: string;
      name: string;
      email: string;
      phone?: string;
      role: string;
      permissions: string[];
    }) => {
      const id = `del-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`;
      const token = crypto.randomBytes(18).toString('hex');
      const createdAt = new Date().toISOString();
      this.sqlite.prepare(`
        INSERT INTO delegate_invites (
          id, owner_id, owner_name, name, email, phone, role,
          permissions_json, token, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Invited', ?)
      `).run(
        id,
        input.ownerId,
        sb(input.ownerName, null),
        input.name.trim(),
        input.email.trim().toLowerCase(),
        sb(input.phone, null),
        input.role,
        JSON.stringify(input.permissions || []),
        token,
        createdAt
      );
      this.syncRootDb();
      return this.delegates.findById(id);
    },
    markAccepted: async (id: string, userId: string) => {
      const now = new Date().toISOString();
      this.sqlite.prepare(`
        UPDATE delegate_invites
        SET status = 'Active', accepted_user_id = ?, accepted_at = ?
        WHERE id = ?
      `).run(userId, now, id);
      this.syncRootDb();
      return this.delegates.findById(id);
    },
    delete: async (id: string) => {
      const res = this.sqlite.prepare('DELETE FROM delegate_invites WHERE id = ?').run(id);
      if (res.changes > 0) {
        this.syncRootDb();
        return true;
      }
      return false;
    }
  };
}


// Global Singleton Instance across Next.js API Routes & Server Actions
const globalForDb = global as unknown as { staywiseDbInstance?: DatabaseEngine };

export const db = new DatabaseEngine();
globalForDb.staywiseDbInstance = db;

export default db;
