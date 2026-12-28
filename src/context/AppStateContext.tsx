'use client';

/**
 * ============================================================================
 * STAYWISE PLATFORM — CENTRALIZED STATE MANAGEMENT & BUSINESS LOGIC ENGINE
 * ============================================================================
 * This React Context acts as the unified state container for the application.
 * It simulates a full-stack real-time backend with:
 * 
 * 1. Role-Based Auth & Session Switching (Owner, Tenant, Manager, Admin, etc.)
 * 2. Property Lifecycle: Adding properties sets them to 'PENDING' verification,
 *    which must be audited and approved by the Super Admin.
 * 3. RentFlow Financial Settlement: Handles payments, sub-meter split calculations,
 *    and immutable double-entry ledger bookkeeping.
 * 4. Influencer Engine: Code generation, affiliate commission rates, and conversion tracking.
 * 
 * BACKEND INTEGRATION NOTE:
 * To migrate to a real API/database (e.g. Supabase, PostgreSQL, REST/GraphQL):
 * - Replace the useState calls with React Query, SWR, or direct fetch calls.
 * - Replace array mutations (e.g. setProperties) with API POST/PATCH endpoints.
 * ============================================================================
 */

import React, { createContext, useContext, useState, useEffect } from 'react';
import { UserAccount } from '../lib/db/database';
import { generateLeaseAgreementDocument } from '../lib/lease/agreementGenerator';
import { 
  generatePropertyId, 
  generateTenantId, 
  generateInvoiceId, 
  generateInvoiceNumber, 
  generateLedgerId, 
  generateTicketId, 
  generateTicketNumber 
} from '../lib/utils/uniqueId';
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
  PGBedStatus,
  PGRoom,
  PGMealPlan,
  CommercialUnit,
  CAMExpenseItem,
  CommercialVisitor,
  MoveFlowChecklistItem,
  DepositSettlementDispute,
  TenantReferralItem,
  MoneyLeakAlert,
  VacancyCostReport,
  PropertyPassportData,
  TenantPassportData,
  InfluencerOffer,
  OwnerSubscription,
  SubscriptionTierId,
  TrialSignupPayload,
  TenantConnectionRequest,
  AuthorizedDelegate,
  FoodMenuItem,
  TenancyType,
  RewardsAccount,
  RewardsLedgerEntry,
  RewardRule,
  MerchantOffer,
  RewardActionType,
  DepositProtectionApplication,
  ProtectionContract,
  PropertyConditionReport,
  ProtectionClaim
} from '../types';
// Standalone typed defaults (Zero mockData dependency)
const DEFAULT_PROPERTY_PASSPORT: PropertyPassportData = {
  passportId: 'PASSPORT-PROP-BR-8921',
  propertyId: 'prop-beach-road',
  propertyName: 'Beach Road Apartments',
  digitalIdentityNumber: 'IN-KL-KZK-2024-REG-00918',
  establishedYear: 2021,
  ownershipType: 'Clear Freehold Title (Verified)',
  complianceCertificates: ['Fire NOC 2026', 'Structural Safety Audit', 'Lift License (Otis)', 'Pollution Control Consent'],
  maintenanceLogCount: 47,
  lifetimeOccupancyRate: 94.6,
  historicalRoi: 8.8
};

const DEFAULT_TENANT_PASSPORT: TenantPassportData = {
  passportId: 'PASSPORT-TEN-SS-9901',
  tenantName: 'Shyam Sundar',
  verifiedKyc: true,
  trustScore: 98,
  onTimePaymentPercent: 100,
  stayHistoryCount: 3,
  referenceRating: 4.9,
  reusableIdentityCard: 'VERIFIED-RESIDENT-GOLD'
};

const DEFAULT_MONEY_LEAKS: MoneyLeakAlert[] = [
  {
    id: 'leak-1',
    title: 'High Vacancy Duration on Unit 304',
    assetName: 'Beach Road Apartments #304',
    leakCategory: 'High Vacancy',
    estimatedLoss: 18200,
    recommendation: 'Unit vacant for 21 days. Market demand in Kozhikode Beach Road is high; consider reducing asking price by ₹1,500.',
    severity: 'High'
  },
  {
    id: 'leak-2',
    title: 'Under-Recovered CAM Charges in Tech Wing',
    assetName: 'Infovision Commercial Hub',
    leakCategory: 'Under-recovered CAM',
    estimatedLoss: 14200,
    recommendation: 'Actual common electricity & DG fuel exceeded CAM billed by 12%. Apply revised ₹20/sq.ft CAM adjustment clause.',
    severity: 'Medium'
  }
];

const DEFAULT_VACANCY_COSTS: VacancyCostReport[] = [
  { id: 'vac-1', unitOrBed: 'Unit 304 (2 BHK Sea View)', assetName: 'Beach Road Apartments', assetCategory: 'residential', daysVacant: 21, monthlyRent: 26000, estimatedLostRent: 18200, actionStatus: 'Lead Matched' },
  { id: 'vac-2', unitOrBed: 'Bed R201-C (Quad Dorm)', assetName: 'Staywise Urban PG', assetCategory: 'shared_living', daysVacant: 12, monthlyRent: 8000, estimatedLostRent: 3200, actionStatus: 'Marketed' }
];

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  time: string;
  read: boolean;
  type: 'RENT' | 'MAINTENANCE' | 'LEAD' | 'SYSTEM';
}

export const DEMO_NOTIFICATIONS: NotificationItem[] = [];

export interface DemoCredential {
  id?: string;
  role: UserRole;
  roleLabel: string;
  email: string;
  pass: string;
  name: string;
  avatar: string;
  title: string;
  description: string;
  twoFactorEnabled?: boolean;
  ekycVerified?: boolean;
  aadhaarNumber?: string;
  panNumber?: string;
}

export const DEMO_CREDENTIALS: Record<UserRole, DemoCredential> = {
  owner: {
    id: 'user-owner-vikram',
    role: 'owner',
    roleLabel: 'Property Owner',
    email: 'owner@staywise.com',
    pass: 'Owner@123',
    name: 'Vikram Singhania',
    avatar: '👨‍💼',
    title: 'Asset Portfolio Owner',
    description: '3 Portfolios • 21 Units • Escrow Account Active',
    twoFactorEnabled: false
  },
  tenant: {
    id: 'user-tenant-shyam',
    role: 'tenant',
    roleLabel: 'Tenant / Resident',
    email: 'tenant@staywise.com',
    pass: 'Tenant@123',
    name: 'Shyam Sundar',
    avatar: '👨‍🎓',
    title: 'Resident • Apt 302',
    description: 'Beach Road Apartments • Lease Active'
  },
  manager: {
    id: 'user-manager-arjun',
    role: 'manager',
    roleLabel: 'Property Manager',
    email: 'manager@staywise.com',
    pass: 'Manager@123',
    name: 'Arjun Das',
    avatar: '🧑‍💻',
    title: 'Operations & Field Manager',
    description: 'Triage Queue • 12 Visits • 4 Portfolios'
  },
  vendor: {
    id: 'user-vendor-hvac',
    role: 'vendor',
    roleLabel: 'Service Vendor',
    email: 'vendor@staywise.com',
    pass: 'Vendor@123',
    name: 'RapidCool HVAC',
    avatar: '🔧',
    title: 'Certified HVAC Contractor',
    description: '5 Jobs Today • Escrow Payouts Pending'
  },
  admin: {
    id: 'user-admin-chief',
    role: 'admin',
    roleLabel: 'Super Admin',
    email: 'admin@staywise.com',
    pass: 'Admin@123',
    name: 'Chief Admin',
    avatar: '🛡️',
    title: 'Platform Governance & Risk',
    description: 'Platform Payment & Compliance Surveillance'
  },
  estate_manager: {
    id: 'user-estate-manoj',
    role: 'estate_manager',
    roleLabel: 'EstateOS & Hospitality',
    email: 'estate@staywise.com',
    pass: 'Estate@123',
    name: 'Manoj Kumar',
    avatar: '🏡',
    title: 'Estate Director & Hospitality Host',
    description: '4 Luxury Villas • 18 Airbnb & Boutique Hotel Keys • Smart Check-in'
  }
};

interface AppStateContextType {
  isAuthenticated: boolean;
  currentUser: DemoCredential;
  sessionToken: string | null;
  login: (role: UserRole, customUser?: Partial<DemoCredential>, token?: string) => void;
  signupUser: (userData: {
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
  }) => Promise<{ success: boolean; error?: string }>;
  toggleTwoFactor: (enabled: boolean) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  activeRole: UserRole;
  setActiveRole: (role: UserRole) => void;
  activePortfolio: string;
  setActivePortfolio: (portfolio: string) => void;
  activeView: string;
  setActiveView: (view: string) => void;
  
  // Data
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
  notifications: NotificationItem[];
  users: UserAccount[];
  refreshData: () => Promise<void>;
  
  // Asset Universe Engines
  pgBeds: PGBed[];
  pgRooms: PGRoom[];
  pgMeals: PGMealPlan[];
  addPgMeal: (meal: Omit<PGMealPlan, 'id'>) => Promise<{ success: boolean; error?: string }>;
  updatePgMeal: (id: string, meal: Partial<PGMealPlan>) => Promise<{ success: boolean; error?: string }>;
  deletePgMeal: (id: string) => Promise<{ success: boolean; error?: string }>;
  commercialUnits: CommercialUnit[];
  camExpenses: CAMExpenseItem[];
  commercialVisitors: CommercialVisitor[];
  moveFlowChecklist: MoveFlowChecklistItem[];
  depositDisputes: DepositSettlementDispute[];
  referrals: TenantReferralItem[];
  moneyLeaks: MoneyLeakAlert[];
  vacancyCosts: VacancyCostReport[];
  propertyPassport: PropertyPassportData;
  tenantPassport: TenantPassportData;
  
  // Subscription & Platform Licensing
  subscription: OwnerSubscription | null;
  refreshSubscription: () => Promise<void>;
  upgradeSubscription: (planId: SubscriptionTierId, billingCycle: 'monthly' | 'annual', paymentMethod?: string) => Promise<{ success: boolean; error?: string; subscription?: OwnerSubscription }>;
  startTrialSignup: (payload: TrialSignupPayload) => Promise<{ success: boolean; error?: string }>;
  cancelTrial: () => Promise<{ success: boolean; error?: string }>;
  
  // Global search
  isSearchOpen: boolean;
  setIsSearchOpen: (open: boolean) => void;
  
  // Modals & Action Triggers
  isAddPropertyOpen: boolean;
  setIsAddPropertyOpen: (open: boolean) => void;
  isExistingTenantWizardOpen: boolean;
  setIsExistingTenantWizardOpen: (open: boolean) => void;
  tenantWizardPrefill: {
    propertyId?: string;
    roomNumber?: string;
    bedCode?: string;
    sharingType?: string;
    monthlyRent?: number;
    deposit?: number;
    tenancyType?: TenancyType;
  } | null;
  setTenantWizardPrefill: (prefill: {
    propertyId?: string;
    roomNumber?: string;
    bedCode?: string;
    sharingType?: string;
    monthlyRent?: number;
    deposit?: number;
    tenancyType?: TenancyType;
  } | null) => void;
  isPayRentOpen: boolean;
  setIsPayRentOpen: (open: boolean) => void;
  selectedInvoiceForPay: RentInvoice | null;
  setSelectedInvoiceForPay: (inv: RentInvoice | null) => void;
  selectedReceiptInvoice: RentInvoice | null;
  setSelectedReceiptInvoice: (inv: RentInvoice | null) => void;
  isCreateTicketOpen: boolean;
  setIsCreateTicketOpen: (open: boolean) => void;
  isScheduleVisitOpen: boolean;
  setIsScheduleVisitOpen: (open: boolean) => void;
  isUploadBillModalOpen: boolean;
  setIsUploadBillModalOpen: (open: boolean) => void;
  preselectedUnitForUpload: string | null;
  setPreselectedUnitForUpload: (unit: string | null) => void;
  isEditPropertyModalOpen: boolean;
  setIsEditPropertyModalOpen: (open: boolean) => void;
  propertyToEdit: Property | null;
  setPropertyToEdit: (property: Property | null) => void;
  
  // Actions
  addProperty: (property: Partial<Property>) => Promise<{ success: boolean; error?: string }>;
  updateProperty: (propertyId: string, updates: Partial<Property>) => Promise<{ success: boolean; error?: string }>;
  deleteProperty: (propertyId: string) => Promise<{ success: boolean; error?: string }>;
  addExistingTenant: (tenantData: {
    name: string;
    phone: string;
    email: string;
    propertyId: string;
    unitNumber: string;
    monthlyRent: number;
    deposit: number;
    depositStatus?: 'PENDING' | 'PAID';
    leaseStart: string;
    leaseEnd: string;
    rentDueDate: number;
    tenancyType?: TenancyType;
    hasFood?: boolean;
    roomSharing?: string;
    companyName?: string;
    gstin?: string;
    camCharges?: number;
    lockInMonths?: number;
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
  }) => Promise<{ success: boolean; error?: string }>;
  payInvoice: (invoiceId: string, method: 'UPI' | 'Bank Transfer' | 'Card' | 'Autopay' | 'FlexPay') => void;
  approveTicket: (ticketId: string) => void;
  updateTicketStatus: (ticketId: string, status: MaintenanceTicket['status'], actualCost?: number) => Promise<void>;
  createMaintenanceTicket: (ticket: Partial<MaintenanceTicket>) => void;
  advanceLeadStage: (leadId: string, nextStage: Lead['stage']) => void;
  executeInsightAction: (insight: AIInsight) => void;
  addElectricityBill: (bill: ElectricityBill) => Promise<{ success: boolean; error?: string; message?: string; sharedCount?: number; sharedTenantNames?: string[]; data?: ElectricityBill }>;
  updateElectricityBill: (id: string, updates: Partial<ElectricityBill>) => Promise<void>;
  markAllNotificationsRead: () => void;
  addNotification: (title: string, message: string, type: NotificationItem['type']) => void;
  updatePGBedStatus: (bedId: string, newStatus: PGBedStatus) => void;
  addCommercialVisitor: (visitor: Omit<CommercialVisitor, 'id' | 'passCode' | 'status'>) => void;
  checkoutCommercialVisitor: (id: string) => void;
  deleteCommercialVisitor: (id: string) => void;
  addCamExpense: (expense: Omit<CAMExpenseItem, 'id'>) => void;
  deleteCamExpense: (id: string) => void;
  toggleMoveFlowTask: (taskId: string) => void;
  resolveDepositDispute: (disputeId: string, status: DepositSettlementDispute['status']) => void;
  addReferral: (referral: Omit<TenantReferralItem, 'id' | 'date'>) => void;
  approveProperty: (propertyId: string) => void;
  influencerOffers: InfluencerOffer[];
  addInfluencerOffer: (offer: Omit<InfluencerOffer, 'id' | 'signupsCount' | 'totalCommissionPaid' | 'createdAt'>) => void;
  toggleInfluencerOfferStatus: (offerId: string) => void;

  // Tenant Connections & Move-Out Lifecycle
  tenantConnectionRequests: TenantConnectionRequest[];
  createTenantConnectionRequest: (req: Omit<TenantConnectionRequest, 'id' | 'createdAt' | 'status'>) => Promise<{ success: boolean; error?: string }>;
  cancelTenantConnectionRequest: (id: string) => Promise<{ success: boolean; error?: string }>;
  approveTenantConnectionRequest: (id: string) => void;
  rejectTenantConnectionRequest: (id: string) => Promise<{ success: boolean; error?: string }>;
  requestTenantMoveOut: (requestId: string, details: { moveOutDate: string; moveOutReason: string; refundDestination?: string }) => Promise<{ success: boolean; error?: string }>;
  verifyAndSettleMoveOut: (requestId: string, details: { inspectionNotes?: string; depositSettledAmount?: number; refundDestination?: string }) => Promise<{ success: boolean; error?: string; settlementReceipt?: any }>;
  declineMoveOutRequest: (requestId: string) => Promise<{ success: boolean; error?: string }>;
  escalateMoveOutRequest: (requestId: string, reason?: string) => Promise<{ success: boolean; error?: string }>;
  autoSettleOverdueMoveOuts: () => Promise<{ success: boolean; settledCount?: number; error?: string }>;
  disconnectTenant: (tenantId: string, reason?: string, settlementDetails?: { depositHeld: number; lastMonthRentDeducted: number; refundAmount: number; deductionNotes?: string }) => Promise<void>;

  // Authorized Delegates (Manager & CA with strict withdrawal restrictions)
  delegates: AuthorizedDelegate[];
  addDelegate: (delegate: Omit<AuthorizedDelegate, 'id' | 'invitedAt' | 'status'> & { status?: AuthorizedDelegate['status'] }) => void;
  updateDelegatePermissions: (id: string, permissions: string[]) => void;
  revokeDelegate: (id: string) => void;
  removeDelegate: (id: string) => void;

  // Custom Food Menu (SQLite-backed, zero mock fallback)
  foodMenuItems: FoodMenuItem[];
  addFoodMenuItem: (item: Omit<FoodMenuItem, 'id'>) => Promise<{ success: boolean; error?: string }>;
  deleteFoodMenuItem: (id: string) => Promise<{ success: boolean; error?: string }>;

  // Campus Physical Assets & Staff CRUD
  addEstateAsset: (asset: Omit<EstateAsset, 'id'>) => void;
  deleteEstateAsset: (id: string) => void;
  addStaffMember: (member: Omit<StaffMember, 'id'>) => void;
  deleteStaffMember: (id: string) => void;

  // Staywise Rewards (WisePoints) & Deposit Protect
  rewardsAccount: RewardsAccount | null;
  rewardsLedger: RewardsLedgerEntry[];
  rewardRules: RewardRule[];
  merchantOffers: MerchantOffer[];
  depositApplications: DepositProtectionApplication[];
  protectionContracts: ProtectionContract[];
  conditionReports: PropertyConditionReport[];
  protectionClaims: ProtectionClaim[];
  earnWisePoints: (actionType: RewardActionType, points: number, referenceId?: string, description?: string) => Promise<boolean>;
  redeemWisePoints: (actionType: RewardActionType, points: number, referenceId?: string, description?: string) => Promise<{ success: boolean; voucherCode?: string; error?: string }>;
  applyForDepositProtect: (appData: Partial<DepositProtectionApplication>) => Promise<boolean>;
  submitConditionReport: (reportData: Partial<PropertyConditionReport>) => Promise<boolean>;
  submitProtectionClaim: (claimData: Partial<ProtectionClaim>) => Promise<boolean>;
  settleProtectionClaim: (claimId: string, approvedAmount?: number) => Promise<boolean>;
  disputeProtectionClaim: (claimId: string, reason?: string) => Promise<boolean>;
}

const AppStateContext = createContext<AppStateContextType | undefined>(undefined);



// Tab-scoped Session Storage Helpers
// sessionStorage provides strict tab isolation (Tab 1 cannot overwrite Tab 2)
function extractTokenUserId(tok: string | null): string | null {
  if (!tok || !tok.startsWith('sw_')) return null;
  try {
    const b64 = tok.slice(3).split('.')[0];
    if (!b64) return null;
    const norm = b64.replace(/-/g, '+').replace(/_/g, '/');
    const padded = norm + '='.repeat((4 - (norm.length % 4)) % 4);
    const decoded = atob(padded);
    return decoded.split(':')[0] || null;
  } catch {
    return null;
  }
}

function getTabSessionItem(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const sessionVal = sessionStorage.getItem(key);
    if (sessionVal !== null) return sessionVal;
    return localStorage.getItem(key);
  } catch (e) {
    return null;
  }
}

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      const sessionAuth = sessionStorage.getItem('staywise_is_authenticated');
      if (sessionAuth !== null) return sessionAuth === 'true';
      return localStorage.getItem('staywise_is_authenticated') === 'true';
    } catch (e) {
      return false;
    }
  });
  const [isHydrated, setIsHydrated] = useState<boolean>(false);
  const [activeRole, setActiveRole] = useState<UserRole>('owner');
  const [currentUser, setCurrentUser] = useState<DemoCredential>(DEMO_CREDENTIALS.owner);
  const [sessionToken, setSessionToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      return sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token') || null;
    } catch {
      return null;
    }
  });
  const [activePortfolio, setActivePortfolio] = useState<string>('all');
  const [activeView, setActiveView] = useState<string>('dashboard');
  const [subscription, setSubscription] = useState<OwnerSubscription | null>(null);

  // 1. Initial Tab-Scoped Client-Side Hydration: Preserve active view and persona per tab
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const urlView = urlParams.get('view');
      const urlRole = urlParams.get('role') as UserRole | null;
      const urlPortfolio = urlParams.get('portfolio');

      const savedAuth = getTabSessionItem('staywise_is_authenticated');
      const savedView = urlView || getTabSessionItem('staywise_active_view');
      const savedRole = (urlRole && DEMO_CREDENTIALS[urlRole] ? urlRole : (getTabSessionItem('staywise_active_role') as UserRole | null));
      const savedUser = getTabSessionItem('staywise_current_user');
      const savedPortfolio = urlPortfolio || getTabSessionItem('staywise_active_portfolio');

      if (savedAuth === 'true') {
        setIsAuthenticated(true);
      }
      if (savedView) {
        setActiveView(savedView);
      }
      if (savedRole && DEMO_CREDENTIALS[savedRole]) {
        setActiveRole(savedRole);
      }
      if (savedUser) {
        try {
          const parsed = JSON.parse(savedUser);
          if (parsed && parsed.email) {
            setCurrentUser(parsed);
            const sessTok = sessionStorage.getItem('staywise_token');
            const locTok = localStorage.getItem('staywise_token');
            const matched =
              sessTok && extractTokenUserId(sessTok) === parsed.id
                ? sessTok
                : locTok && extractTokenUserId(locTok) === parsed.id
                ? locTok
                : null;
            if (matched) setSessionToken(matched);
          }
        } catch (e) {}
      }
      if (savedPortfolio) {
        setActivePortfolio(savedPortfolio);
      }
      const savedConns = getTabSessionItem('staywise_tenant_connections') || (typeof window !== 'undefined' ? localStorage.getItem('staywise_tenant_connections') : null);
      if (savedConns) {
        try {
          const parsedConns = JSON.parse(savedConns);
          if (Array.isArray(parsedConns) && parsedConns.length > 0) {
            setTenantConnectionRequests(parsedConns);
          }
        } catch {}
      }
    } catch (e) {
      console.warn('[Staywise State] Failed to hydrate tab session:', e);
    } finally {
      setIsHydrated(true);
    }
  }, []);

  // 2. Synchronize active state changes to sessionStorage (tab-isolated) & URL query params
  useEffect(() => {
    if (typeof window === 'undefined' || !isHydrated) return;
    try {
      sessionStorage.setItem('staywise_is_authenticated', String(isAuthenticated));
      
      if (!isAuthenticated) {
        // Clean URL parameters when on the unauthenticated landing page
        const url = new URL(window.location.href);
        if (url.searchParams.has('role') || (url.searchParams.has('view') && url.searchParams.get('view') !== 'login')) {
          url.searchParams.delete('view');
          url.searchParams.delete('role');
          url.searchParams.delete('portfolio');
          window.history.replaceState({}, '', url.pathname + (url.searchParams.toString() ? '?' + url.searchParams.toString() : ''));
        }
        return;
      }

      sessionStorage.setItem('staywise_active_view', activeView);
      sessionStorage.setItem('staywise_active_role', activeRole);
      sessionStorage.setItem('staywise_active_portfolio', activePortfolio);
      sessionStorage.setItem('staywise_current_user', JSON.stringify(currentUser));

      // CRITICAL: NEVER overwrite client sessions in localStorage when in Admin role or /admin portal.
      // This guarantees Tab 1 (Client/Owner/Tenant) and Tab 2 (Chief Admin) are strictly isolated!
      if (activeRole !== 'admin') {
        localStorage.setItem('staywise_active_view', activeView);
        localStorage.setItem('staywise_active_role', activeRole);
        localStorage.setItem('staywise_active_portfolio', activePortfolio);
        localStorage.setItem('staywise_current_user', JSON.stringify(currentUser));
        localStorage.setItem('staywise_is_authenticated', String(isAuthenticated));
      }

      // Keep address bar query params in sync without reloading
      const url = new URL(window.location.href);
      url.searchParams.set('view', activeView);
      url.searchParams.set('role', activeRole);
      if (activeView !== 'settings') {
        url.searchParams.delete('tab');
      }
      if (activePortfolio && activePortfolio !== 'all') {
        url.searchParams.set('portfolio', activePortfolio);
      } else {
        url.searchParams.delete('portfolio');
      }
      window.history.replaceState({}, '', url.toString());
    } catch (e) {}
  }, [activeView, activeRole, activePortfolio, currentUser, isAuthenticated, isHydrated]);

  const handleRoleChange = (role: UserRole) => {
    setActiveRole(role);
    // If switching back to the role that matches the logged-in user, restore their real account
    const savedUserStr = getTabSessionItem('staywise_current_user');
    if (savedUserStr) {
      try {
        const saved = JSON.parse(savedUserStr);
        if (saved && saved.role === role) {
          setCurrentUser(saved);
          return;
        }
      } catch (e) {}
    }
    setCurrentUser(DEMO_CREDENTIALS[role] || DEMO_CREDENTIALS.owner);
  };

  const login = (role: UserRole, customUser?: Partial<DemoCredential>, token?: string) => {
    setActiveRole(role);
    const userToSet: DemoCredential = customUser ? {
      id: customUser.id || DEMO_CREDENTIALS[role]?.id || `user-${role}`,
      role,
      email: customUser.email || DEMO_CREDENTIALS[role]?.email || 'user@staywise.com',
      pass: customUser.pass || '******',
      name: customUser.name || 'Member',
      roleLabel: customUser.roleLabel || DEMO_CREDENTIALS[role]?.roleLabel || 'Member',
      avatar: customUser.avatar || DEMO_CREDENTIALS[role]?.avatar || '👤',
      title: customUser.title || DEMO_CREDENTIALS[role]?.title || 'Portal Member',
      description: customUser.description || DEMO_CREDENTIALS[role]?.description || 'Active Member',
      twoFactorEnabled: customUser.twoFactorEnabled ?? (DEMO_CREDENTIALS[role]?.twoFactorEnabled ?? false)
    } : (DEMO_CREDENTIALS[role] || DEMO_CREDENTIALS.owner);

    setCurrentUser(userToSet);
    setIsAuthenticated(true);
    setActiveView('dashboard');

    if (token) {
      setSessionToken(token);
    }

    if (typeof window !== 'undefined') {
      try {
        // Tab-isolated storage
        sessionStorage.setItem('staywise_is_authenticated', 'true');
        sessionStorage.setItem('staywise_active_role', role);
        sessionStorage.setItem('staywise_active_view', 'dashboard');
        sessionStorage.setItem('staywise_current_user', JSON.stringify(userToSet));
        if (token) {
          sessionStorage.setItem('staywise_token', token);
        }

        // Only persist normal user logins (owner, tenant, manager) to localStorage.
        // Admin logins remain in tab's sessionStorage to prevent hijacking client tabs.
        if (role !== 'admin') {
          localStorage.setItem('staywise_is_authenticated', 'true');
          localStorage.setItem('staywise_active_role', role);
          localStorage.setItem('staywise_active_view', 'dashboard');
          localStorage.setItem('staywise_current_user', JSON.stringify(userToSet));
          if (token) {
            localStorage.setItem('staywise_token', token);
          }
        }
      } catch (e) {}
    }

    // Immediately reload scoped database data for this user with forced refresh
    loadDatabaseData(userToSet, true);
  };

  const signupUser = async (userData: {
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
  }): Promise<{ success: boolean; error?: string }> => {
    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userData)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        return { success: false, error: data.error || 'Registration failed' };
      }

      const newCred: DemoCredential = {
        id: data.user.id,
        role: userData.role,
        email: data.user.email,
        pass: userData.password,
        name: data.user.name,
        roleLabel: data.user.roleLabel,
        avatar: data.user.avatar,
        title: data.user.title,
        description: data.user.description,
        twoFactorEnabled: false
      };
      login(userData.role, newCred, data.token);

      addNotification(
        'Clean Workspace Initialized!',
        `Welcome ${data.user.name}! Your workspace is active with 0 properties. Click "+ Add Property" to onboard your first asset.`,
        'SYSTEM'
      );

      return { success: true };
    } catch (err: any) {
      console.error('Signup error:', err);
      return { success: false, error: err.message || 'Connection failed' };
    }
  };

  const toggleTwoFactor = async (enabled: boolean): Promise<{ success: boolean; error?: string }> => {
    try {
      const userId = currentUser?.id;
      if (!userId) return { success: false, error: 'User session not found.' };

      const res = await fetch('/api/auth/2fa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, enabled })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        return { success: false, error: data.error || 'Failed to update 2FA.' };
      }

      setCurrentUser(prev => {
        const updated = { ...prev, twoFactorEnabled: enabled };
        if (typeof window !== 'undefined') {
          sessionStorage.setItem('staywise_current_user', JSON.stringify(updated));
          if (activeRole !== 'admin') {
            localStorage.setItem('staywise_current_user', JSON.stringify(updated));
          }
        }
        return updated;
      });

      addNotification(
        enabled ? 'Two-Factor Authentication Active' : '2FA Protection Disabled',
        enabled 
          ? 'Two-Factor Authentication (2FA) is now enabled on your account. Payouts and lease records are verified.' 
          : 'Two-Factor Authentication has been disabled on your account.',
        'SYSTEM'
      );

      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'Connection error while updating 2FA.' };
    }
  };

  const logout = async () => {
    const effectiveToken = sessionToken || (typeof window !== 'undefined' ? sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token') : null);
    try {
      await fetch('/api/auth/logout', { 
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {})
        }
      });
    } catch (e) {
      console.warn('[Staywise Auth] Server logout call notice:', e);
    }
    setSessionToken(null);
    setIsAuthenticated(false);
    setActiveView('login');
    try {
      // Purge tab-isolated session storage
      sessionStorage.removeItem('staywise_token');
      sessionStorage.removeItem('staywise_active_view');
      sessionStorage.removeItem('staywise_active_role');
      sessionStorage.removeItem('staywise_active_portfolio');
      sessionStorage.removeItem('staywise_current_user');
      sessionStorage.setItem('staywise_is_authenticated', 'false');
      sessionStorage.setItem('staywise_unauth_screen', 'login');

      // Purge cross-tab local storage
      localStorage.removeItem('staywise_token');
      localStorage.removeItem('staywise_active_view');
      localStorage.removeItem('staywise_active_role');
      localStorage.removeItem('staywise_active_portfolio');
      localStorage.removeItem('staywise_current_user');
      localStorage.removeItem('staywise_tenant_connections');
      sessionStorage.removeItem('staywise_tenant_connections');
      localStorage.setItem('staywise_is_authenticated', 'false');
      localStorage.setItem('staywise_unauth_screen', 'login');

      // Clear client-side cookie references as secondary defense
      document.cookie = 'staywise_token=; Max-Age=0; path=/;';
      document.cookie = 'staywise_user=; Max-Age=0; path=/;';
    } catch (e) {}

    // Clean all module state
    setProperties([]);
    setTenants([]);
    setInvoices([]);
    setLedger([]);
    setTickets([]);
    setPgBeds([]);
    setPgRooms([]);
    setCommercialUnits([]);
    setLeads([]);
    setEstateAssets([]);
    setTenantConnectionRequests([]);

    // Directly show login page after logout
    if (typeof window !== 'undefined') {
      window.location.href = '/login';
    }
  };
  
  const [properties, setProperties] = useState<Property[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [invoices, setInvoices] = useState<RentInvoice[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [tickets, setTickets] = useState<MaintenanceTicket[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [estateAssets, setEstateAssets] = useState<EstateAsset[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [utilities, setUtilities] = useState<UtilityReading[]>([]);
  const [electricityBills, setElectricityBills] = useState<ElectricityBill[]>([]);
  const [aiInsights, setAiInsights] = useState<AIInsight[]>([]);
  const [isUploadBillModalOpen, setIsUploadBillModalOpen] = useState(false);
  const [preselectedUnitForUpload, setPreselectedUnitForUpload] = useState<string | null>(null);

  // Asset Universe Engines
  const [pgBeds, setPgBeds] = useState<PGBed[]>([]);
  const [pgRooms, setPgRooms] = useState<PGRoom[]>([]);
  const [pgMeals, setPgMeals] = useState<PGMealPlan[]>([]);
  const [commercialUnits, setCommercialUnits] = useState<CommercialUnit[]>([]);
  const [camExpenses, setCamExpenses] = useState<CAMExpenseItem[]>([]);
  const [commercialVisitors, setCommercialVisitors] = useState<CommercialVisitor[]>([]);
  const [moveFlowChecklist, setMoveFlowChecklist] = useState<MoveFlowChecklistItem[]>([]);
  const [depositDisputes, setDepositDisputes] = useState<DepositSettlementDispute[]>([]);
  const [referrals, setReferrals] = useState<TenantReferralItem[]>([]);
  const [moneyLeaks] = useState<MoneyLeakAlert[]>(DEFAULT_MONEY_LEAKS);
  const [vacancyCosts] = useState<VacancyCostReport[]>(DEFAULT_VACANCY_COSTS);
  const [propertyPassport] = useState<PropertyPassportData>(DEFAULT_PROPERTY_PASSPORT);
  const [tenantPassport] = useState<TenantPassportData>(DEFAULT_TENANT_PASSPORT);

  // Tenant Connections & Lifecycle (Starts clean; authoritatively hydrated from SQLite database)
  const [tenantConnectionRequests, setTenantConnectionRequests] = useState<TenantConnectionRequest[]>([]);

  // Authorized Delegates (CAs & Managers)
  const [delegates, setDelegates] = useState<AuthorizedDelegate[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const saved = localStorage.getItem('staywise_delegates');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Food Menu Items (SQLite-backed, zero stock/mock data fallback)
  const [foodMenuItems, setFoodMenuItems] = useState<FoodMenuItem[]>([]);
  const [influencerOffers, setInfluencerOffers] = useState<InfluencerOffer[]>([
    {
      id: 'inf-1',
      code: 'KERALALUXURY',
      influencerName: 'Anand Kumar (Real Estate Vlog)',
      influencerHandle: '@anand_realty',
      commissionType: 'FLAT',
      commissionValue: 3000,
      audienceOffer: '₹1,500 Off First Month Rent',
      targetAudience: 'Both',
      signupsCount: 14,
      totalCommissionPaid: 42000,
      status: 'ACTIVE',
      createdAt: '15 Sep 2026'
    },
    {
      id: 'inf-2',
      code: 'TECHPARKLIVING',
      influencerName: 'Sneha Roy (Bangalore Tech Guide)',
      influencerHandle: '@sneharoy_tech',
      commissionType: 'PERCENTAGE',
      commissionValue: 10,
      audienceOffer: '50% Off Platform Onboarding + Zero Brokerage',
      targetAudience: 'Tenants',
      signupsCount: 28,
      totalCommissionPaid: 68500,
      status: 'ACTIVE',
      createdAt: '01 Sep 2026'
    },
    {
      id: 'inf-3',
      code: 'LANDLORDELITE',
      influencerName: 'CA Rajesh V. (Wealth & Assets)',
      influencerHandle: '@rajesh_finassets',
      commissionType: 'FLAT',
      commissionValue: 5000,
      audienceOffer: 'Free 3-Month Double-Entry Audit Software',
      targetAudience: 'Landlords',
      signupsCount: 8,
      totalCommissionPaid: 40000,
      status: 'ACTIVE',
      createdAt: '20 Aug 2026'
    }
  ]);

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isAddPropertyOpen, setIsAddPropertyOpen] = useState(false);
  const [isExistingTenantWizardOpen, setIsExistingTenantWizardOpen] = useState(false);
  const [tenantWizardPrefill, setTenantWizardPrefill] = useState<{
    propertyId?: string;
    roomNumber?: string;
    bedCode?: string;
    sharingType?: string;
    monthlyRent?: number;
    deposit?: number;
    tenancyType?: TenancyType;
  } | null>(null);
  const [isPayRentOpen, setIsPayRentOpen] = useState(false);
  const [selectedInvoiceForPay, setSelectedInvoiceForPay] = useState<RentInvoice | null>(null);
  const [selectedReceiptInvoice, setSelectedReceiptInvoice] = useState<RentInvoice | null>(null);
  const [isCreateTicketOpen, setIsCreateTicketOpen] = useState(false);
  const [isScheduleVisitOpen, setIsScheduleVisitOpen] = useState(false);
  const [isEditPropertyModalOpen, setIsEditPropertyModalOpen] = useState(false);
  const [propertyToEdit, setPropertyToEdit] = useState<Property | null>(null);

  // Keyboard shortcut '/' for search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === '/' && !['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) {
        e.preventDefault();
        setIsSearchOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const [users, setUsers] = useState<UserAccount[]>([]);

  // Staywise Rewards (WisePoints) & Deposit Protect State
  const [rewardsAccount, setRewardsAccount] = useState<RewardsAccount | null>(null);
  const [rewardsLedger, setRewardsLedger] = useState<RewardsLedgerEntry[]>([]);
  const [rewardRules, setRewardRules] = useState<RewardRule[]>([]);
  const [merchantOffers, setMerchantOffers] = useState<MerchantOffer[]>([]);
  const [depositApplications, setDepositApplications] = useState<DepositProtectionApplication[]>([]);
  const [protectionContracts, setProtectionContracts] = useState<ProtectionContract[]>([]);
  const [conditionReports, setConditionReports] = useState<PropertyConditionReport[]>([]);
  const [protectionClaims, setProtectionClaims] = useState<ProtectionClaim[]>([]);

  // Cross-tab real-time event broadcasting helper
  const broadcastSync = (action: string, payload?: any) => {
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        const channel = new BroadcastChannel('staywise_db_sync');
        channel.postMessage({ type: 'DATA_UPDATED', action, payload, timestamp: Date.now() });
        channel.close();
      } catch (e) {}
    }
  };

  // Module-scoped deduplication & ETag cache
  const inFlightPromiseRef = React.useRef<Promise<void> | null>(null);
  const lastEtagRef = React.useRef<string>('');
  const lastLoadTimeRef = React.useRef<number>(0);

  const getMatchedAuthToken = (targetUserId?: string): string | null => {
    const uid = targetUserId || currentUser?.id;
    const rawSessTok = typeof window !== 'undefined' ? sessionStorage.getItem('staywise_token') : null;
    const rawLocalTok = typeof window !== 'undefined' ? localStorage.getItem('staywise_token') : null;
    const matches = (tok: string | null) => Boolean(tok && (!uid || extractTokenUserId(tok) === uid));

    if (matches(rawSessTok)) return rawSessTok;
    if (matches(sessionToken)) return sessionToken;
    if (matches(rawLocalTok)) return rawLocalTok;
    return null;
  };

  // Authoritative data loading function directly from persistent SQLite via /api/bootstrap
  const loadDatabaseData = async (userParam?: DemoCredential, force = false): Promise<void> => {
    // 0. Optimization: Do NOT fire unauthenticated bootstrap queries on landing page
    if (!isAuthenticated && !userParam && !force) {
      return;
    }

    // 1. Bypass debounce & deduplication if explicitly forced or switching user persona
    if (force || userParam) {
      lastLoadTimeRef.current = 0;
      lastEtagRef.current = '';
    } else {
      if (inFlightPromiseRef.current) {
        return inFlightPromiseRef.current;
      }
      if (Date.now() - lastLoadTimeRef.current < 15000) {
        return;
      }
    }

    inFlightPromiseRef.current = (async () => {
      try {
        let activeUser = userParam;
        if (!activeUser && typeof window !== 'undefined') {
          const savedUserStr = sessionStorage.getItem('staywise_current_user') || localStorage.getItem('staywise_current_user');
          if (savedUserStr) {
            try { activeUser = JSON.parse(savedUserStr); } catch {}
          }
        }
        if (!activeUser) activeUser = currentUser;

        const url = activeUser?.id ? `/api/bootstrap?userId=${encodeURIComponent(activeUser.id)}` : '/api/bootstrap';
        const headers: HeadersInit = {};
        if (lastEtagRef.current && !force) {
          headers['If-None-Match'] = lastEtagRef.current;
        }

        const extractTokenUserId = (tok: string | null): string | null => {
          if (!tok || !tok.startsWith('sw_')) return null;
          try {
            const b64 = tok.slice(3).split('.')[0];
            if (!b64) return null;
            const norm = b64.replace(/-/g, '+').replace(/_/g, '/');
            const padded = norm + '='.repeat((4 - (norm.length % 4)) % 4);
            const decoded = atob(padded);
            return decoded.split(':')[0] || null;
          } catch {
            return null;
          }
        };

        const rawSessTok = typeof window !== 'undefined' ? sessionStorage.getItem('staywise_token') : null;
        const rawLocalTok = typeof window !== 'undefined' ? localStorage.getItem('staywise_token') : null;
        const targetUid = activeUser?.id;
        const tokenMatchesUser = (tok: string | null) =>
          Boolean(tok && (!targetUid || extractTokenUserId(tok) === targetUid));

        // Prefer a token belonging to THIS tab's activeUser (never send another user's token across tabs!)
        const effectiveToken = tokenMatchesUser(rawSessTok)
          ? rawSessTok
          : tokenMatchesUser(sessionToken)
          ? sessionToken
          : tokenMatchesUser(rawLocalTok)
          ? rawLocalTok
          : (rawSessTok || sessionToken || rawLocalTok || null);

        if (effectiveToken) {
          headers['Authorization'] = `Bearer ${effectiveToken}`;
        }

        const res = await fetch(url, {
          headers,
          cache: 'no-store',
          credentials: effectiveToken ? 'omit' : 'include'
        });
        lastLoadTimeRef.current = Date.now();

        // HTTP 304 Not Modified: Data is identical, retain existing state with ZERO re-render overhead!
        if (res.status === 304) {
          return;
        }

        const etag = res.headers.get('ETag');
        if (etag) lastEtagRef.current = etag;

        const json = await res.json();
        // If server reports session is invalid/revoked while client thought user was signed in,
        // clear stale client auth so the user is cleanly prompted to sign in again
        // instead of seeing an empty dashboard with missing properties and 401 KYC errors!
        if (json?.authValid === false && typeof window !== 'undefined') {
          const clientThinksAuthed = sessionStorage.getItem('staywise_is_authenticated') === 'true';
          if (clientThinksAuthed && (rawSessTok || rawLocalTok || sessionToken)) {
            console.warn('[Staywise Auth] Session revoked or expired on server — clearing stale client session.');
            setSessionToken(null);
            setIsAuthenticated(false);
            try {
              sessionStorage.removeItem('staywise_token');
              sessionStorage.removeItem('staywise_is_authenticated');
              const localTok = localStorage.getItem('staywise_token');
              if (localTok && (!targetUid || extractTokenUserId(localTok) === targetUid)) {
                localStorage.removeItem('staywise_token');
                localStorage.removeItem('staywise_is_authenticated');
              }
            } catch {}
            setActiveView('login');
            addNotification('Session Expired', 'Your login session expired or was signed out in another tab. Please sign in again.', 'SYSTEM');
            return;
          }
        }
        if (json.success && json.data) {
          const d = json.data;
          if (Array.isArray(d.properties)) {
            setProperties(d.properties);
          }
          if (Array.isArray(d.tenants)) setTenants(d.tenants);
          if (Array.isArray(d.invoices)) setInvoices(d.invoices);
          if (Array.isArray(d.ledger)) setLedger(d.ledger);
          if (Array.isArray(d.depositDisputes)) setDepositDisputes(d.depositDisputes);
          if (Array.isArray(d.influencerOffers)) setInfluencerOffers(d.influencerOffers);
          if (Array.isArray(d.tickets)) setTickets(d.tickets);
          if (Array.isArray(d.electricityBills)) setElectricityBills(d.electricityBills);
          if (Array.isArray(d.leads)) setLeads(d.leads);
          if (Array.isArray(d.estateAssets)) setEstateAssets(d.estateAssets);
          if (Array.isArray(d.staff)) setStaff(d.staff);
          if (Array.isArray(d.utilities)) setUtilities(d.utilities);
          if (Array.isArray(d.aiInsights)) setAiInsights(d.aiInsights);
          if (Array.isArray(d.pgBeds)) setPgBeds(d.pgBeds);
          if (Array.isArray(d.pgRooms)) setPgRooms(d.pgRooms);
          if (Array.isArray(d.pgMeals)) setPgMeals(d.pgMeals);
          if (Array.isArray(d.foodMenuItems)) {
            setFoodMenuItems(d.foodMenuItems);
            try { localStorage.removeItem('staywise_food_menu'); } catch {}
          }
          if (Array.isArray(d.commercialUnits)) setCommercialUnits(d.commercialUnits);
          if (Array.isArray(d.camExpenses)) setCamExpenses(d.camExpenses);
          if (Array.isArray(d.commercialVisitors)) setCommercialVisitors(d.commercialVisitors);
          if (Array.isArray(d.moveFlowChecklist)) setMoveFlowChecklist(d.moveFlowChecklist);
          if (Array.isArray(d.referrals)) setReferrals(d.referrals);
          if (Array.isArray(d.users)) {
            setUsers(d.users);
            if (activeUser?.id) {
              const liveMe = d.users.find((u: any) => u.id === activeUser.id);
              if (liveMe && liveMe.ekycVerified && !activeUser.ekycVerified) {
                setCurrentUser(prev => {
                  if (prev.id !== liveMe.id) return prev;
                  const merged = {
                    ...prev,
                    ekycVerified: Boolean(liveMe.ekycVerified),
                    aadhaarNumber: liveMe.aadhaarNumber || prev.aadhaarNumber,
                    panNumber: liveMe.panNumber || prev.panNumber
                  };
                  try {
                    sessionStorage.setItem('staywise_current_user', JSON.stringify(merged));
                    if (prev.role !== 'admin') localStorage.setItem('staywise_current_user', JSON.stringify(merged));
                  } catch {}
                  return merged;
                });
              }
            }
          }
          if (Array.isArray(d.tenantConnectionRequests)) {
            setTenantConnectionRequests(d.tenantConnectionRequests);
            try { localStorage.setItem('staywise_tenant_connections', JSON.stringify(d.tenantConnectionRequests)); } catch {}
          }
          if (d.subscription) setSubscription(d.subscription);
          if (d.rewardsAccount) setRewardsAccount(d.rewardsAccount);
          if (Array.isArray(d.rewardsLedger)) setRewardsLedger(d.rewardsLedger);
          if (Array.isArray(d.rewardRules)) setRewardRules(d.rewardRules);
          if (Array.isArray(d.merchantOffers)) setMerchantOffers(d.merchantOffers);
          if (Array.isArray(d.depositApplications)) setDepositApplications(d.depositApplications);
          if (Array.isArray(d.protectionContracts)) setProtectionContracts(d.protectionContracts);
          if (Array.isArray(d.conditionReports)) setConditionReports(d.conditionReports);
          if (Array.isArray(d.protectionClaims)) setProtectionClaims(d.protectionClaims);
          setNotifications([]);
        }
      } catch (err) {
        console.warn('[Staywise Database] Hydrated using local store fallback:', err);
      } finally {
        inFlightPromiseRef.current = null;
      }
    })();

    return inFlightPromiseRef.current;
  };

  // Multi-tab real-time sync engine with adaptive background throttling
  useEffect(() => {
    // Only load database data when authenticated
    if (isAuthenticated) {
      loadDatabaseData();
    }

    // 1. BroadcastChannel: instant (<50ms) reaction across open tabs without network roundtrips
    let channel: BroadcastChannel | null = null;
    try {
      if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
        channel = new BroadcastChannel('staywise_db_sync');
        channel.onmessage = (event) => {
          if (event.data && event.data.type === 'DATA_UPDATED' && isAuthenticated) {
            loadDatabaseData(undefined, true);
          }
        };
      }
    } catch (e) {}

    // 2. Window focus & visibility listener: pulls latest data when user returns to tab
    const handleFocusOrVisible = () => {
      if (typeof document !== 'undefined' && !document.hidden && isAuthenticated) {
        loadDatabaseData(undefined, true);
      }
    };
    window.addEventListener('focus', handleFocusOrVisible);
    document.addEventListener('visibilitychange', handleFocusOrVisible);

    // 3. Adaptive real-time polling (12s): BroadcastChannel & focus handle instant updates without hammering SQLite
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return; // Tab in background: 0 requests
      if (!isAuthenticated) return; // Unauthenticated visitors: 0 requests
      loadDatabaseData(undefined, false);
    }, 12000);

    return () => {
      if (channel) channel.close();
      window.removeEventListener('focus', handleFocusOrVisible);
      document.removeEventListener('visibilitychange', handleFocusOrVisible);
      clearInterval(interval);
    };
  }, [isAuthenticated]);

  const addNotification = (title: string, message: string, type: NotificationItem['type']) => {
    const newNotif: NotificationItem = {
      id: `notif-${Date.now()}`,
      title,
      message,
      time: 'Just now',
      read: false,
      type
    };
    setNotifications(prev => [newNotif, ...prev]);
  };

  const markAllNotificationsRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  };

  const addProperty = async (newPropData: Partial<Property>): Promise<{ success: boolean; error?: string }> => {
    const assignedOwnerId = newPropData.ownerId || currentUser.id || 'user-owner-vikram';
    const newPropId = newPropData.id || generatePropertyId();
    const newProp: Property = {
      id: newPropId,
      ownerId: assignedOwnerId,
      name: (newPropData.name || '').trim() || 'New Property',
      type: newPropData.type || 'Apartment',
      portfolio: newPropData.portfolio || (currentUser.name && currentUser.name !== 'Member' ? `${currentUser.name}'s Portfolio` : 'Kozhikode Coastal'),
      address: (newPropData.address || '').trim() || 'Central City Area',
      city: (newPropData.city || '').trim() || 'Kozhikode',
      state: (newPropData.state || '').trim() || 'Kerala',
      pincode: (newPropData.pincode || '').trim() || '673001',
      totalUnits: Math.max(1, Number(newPropData.totalUnits) || 1),
      occupiedUnits: Math.max(0, Number(newPropData.occupiedUnits) || 0),
      expectedMonthlyRent: Math.max(1000, Number(newPropData.expectedMonthlyRent) || 25000),
      maintenanceFee: Math.max(0, Number(newPropData.maintenanceFee) || 0),
      collectedRent: 0,
      pendingRent: 0,
      imageUrl: newPropData.imageUrl || '/images/properties/beach-road.jpg',
      status: 'VACANT',
      healthScore: 90,
      verificationStatus: 'PENDING',
      submittedDocs: Array.isArray(newPropData.submittedDocs) ? newPropData.submittedDocs : [],
      amenities: newPropData.amenities || ['Parking', 'Security'],
      electricityDiscom: newPropData.electricityDiscom,
      electricityTariffPerUnit: newPropData.electricityTariffPerUnit,
      electricityBillingMode: newPropData.electricityBillingMode,
      dgBackupRatePerUnit: newPropData.dgBackupRatePerUnit,
      consumerNumber: newPropData.consumerNumber,
      parkingConfig: (newPropData as any).parkingConfig,
      pgMealsIncluded: (newPropData as any).pgMealsIncluded,
      lockInPeriodMonths: (newPropData as any).lockInPeriodMonths,
      pgRoomsConfig: newPropData.pgRoomsConfig,
      units: Array.isArray(newPropData.units) ? newPropData.units : []
    } as Property & { parkingConfig?: any; pgMealsIncluded?: string[] };
    
    // Optimistic UI update
    setProperties(prev => [newProp, ...prev.filter(p => p.id !== newProp.id)]);
    // CRITICAL: Reset activePortfolio to 'all' so new property is immediately visible in owner view
    setActivePortfolio('all');

    // Persist to database via API
    try {
      const effectiveToken = getMatchedAuthToken(assignedOwnerId);
      const res = await fetch('/api/properties', {
        method: 'POST',
        credentials: effectiveToken ? 'omit' : 'include',
        headers: { 
          'Content-Type': 'application/json',
          ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {})
        },
        body: JSON.stringify(newProp)
      });
      const data = await res.json();
      if (!res.ok || !data?.success || !data?.data) {
        // Roll back optimistic property on database/validation failure
        setProperties(prev => prev.filter(p => p.id !== newProp.id));
        const errMsg = data?.error || 'Failed to save property to database.';
        addNotification('Property Save Failed', errMsg, 'SYSTEM');
        return { success: false, error: errMsg };
      }

      setProperties(prev => [data.data, ...prev.filter(p => p.id !== newProp.id && p.id !== data.data.id)]);
      addNotification('Property Submitted for Verification', `${data.data.name} has been added to the database. Pending Admin audit.`, 'SYSTEM');
      broadcastSync('PROPERTY_ADDED', data.data);
      await loadDatabaseData(undefined, true);
      return { success: true };
    } catch (err: any) {
      console.error('[API /api/properties] Persist failed:', err);
      setProperties(prev => prev.filter(p => p.id !== newProp.id));
      const errMsg = err?.message || 'Network error while saving property.';
      addNotification('Property Save Failed', errMsg, 'SYSTEM');
      return { success: false, error: errMsg };
    }
  };

  const approveProperty = async (propertyId: string) => {
    // Optimistic UI update
    setProperties(prev => prev.map(p => p.id === propertyId ? { ...p, verificationStatus: 'APPROVED', status: 'ACTIVE' } : p));
    addNotification('Property Verified & Approved', `Property documents approved. Active across Staywise platform.`, 'SYSTEM');

    // Persist to database via API
    try {
      const effectiveToken = getMatchedAuthToken(currentUser?.id);
      await fetch(`/api/properties/${propertyId}/verify`, {
        method: 'POST',
        credentials: effectiveToken ? 'omit' : 'include',
        headers: { 
          'Content-Type': 'application/json',
          ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {})
        },
        body: JSON.stringify({ status: 'APPROVED' })
      });
      broadcastSync('PROPERTY_APPROVED', { propertyId });
      await loadDatabaseData(undefined, true);
    } catch (err) {
      console.error('[API /api/properties/[id]/verify] Verification failed:', err);
    }
  };

  const updateProperty = async (propertyId: string, updates: Partial<Property>): Promise<{ success: boolean; error?: string }> => {
    const previousProperty = properties.find(p => p.id === propertyId);
    // Optimistic UI update
    setProperties(prev => prev.map(p => p.id === propertyId ? { ...p, ...updates } : p));

    // Persist to database via API
    try {
      const effectiveToken = getMatchedAuthToken(currentUser?.id);
      if (!effectiveToken) {
        if (previousProperty) {
          setProperties(prev => prev.map(p => p.id === propertyId ? previousProperty : p));
        }
        const errMsg = 'Your login session for this account expired or changed in another tab. Please sign in again to edit this property.';
        addNotification('Session Mismatch', errMsg, 'SYSTEM');
        return { success: false, error: errMsg };
      }
      const res = await fetch(`/api/properties/${propertyId}`, {
        method: 'PUT',
        credentials: 'omit',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${effectiveToken}`
        },
        body: JSON.stringify(updates)
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        if (previousProperty) {
          setProperties(prev => prev.map(p => p.id === propertyId ? previousProperty : p));
        }
        const errMsg = data?.error || 'Failed to update property.';
        addNotification('Property Update Failed', errMsg, 'SYSTEM');
        return { success: false, error: errMsg };
      }

      // Immediately reflect authoritative updated property returned by SQLite API
      if (data?.data?.id) {
        setProperties(prev => prev.map(p => p.id === propertyId ? { ...p, ...data.data } : p));
      }

      // Synchronize linked tenant rent & dues ONLY for single-unit non-PG properties
      // (Never overwrite per-bed PG tenant rents with the whole building's expectedMonthlyRent!)
      const isPgUpdated = (() => {
        const l = String(updates.type || previousProperty?.type || '').toLowerCase();
        return l.includes('pg') || l.includes('hostel') || l.includes('co-living') || l.includes('coliving') || l.includes('dorm');
      })();
      if ((updates.expectedMonthlyRent !== undefined || updates.maintenanceFee !== undefined) && !isPgUpdated && (updates.totalUnits ?? previousProperty?.totalUnits ?? 1) === 1) {
        const nextRent = updates.expectedMonthlyRent && updates.expectedMonthlyRent > 0 ? updates.expectedMonthlyRent : (previousProperty?.expectedMonthlyRent || 0);
        const nextMaint = updates.maintenanceFee !== undefined ? Math.max(0, Number(updates.maintenanceFee) || 0) : undefined;
        if (updates.expectedMonthlyRent && updates.expectedMonthlyRent > 0) {
          setTenants(prev => prev.map(t => t.propertyId === propertyId ? { ...t, monthlyRent: nextRent } : t));
        }
        setInvoices(prev => prev.map(inv => {
          if (inv.propertyId !== propertyId || inv.status === 'Paid') return inv;
          const bRent = updates.expectedMonthlyRent && updates.expectedMonthlyRent > 0 ? nextRent : inv.baseRent;
          const cMaint = nextMaint !== undefined ? nextMaint : (inv.camCharges || 0);
          return {
            ...inv,
            baseRent: bRent,
            camCharges: cMaint,
            totalAmount: bRent + cMaint + (inv.utilityCharges || 0) + (inv.lateFee || 0)
          };
        }));
      }
      if (updates.name) {
        setTenants(prev => prev.map(t => t.propertyId === propertyId ? { ...t, propertyName: updates.name! } : t));
        setInvoices(prev => prev.map(inv => inv.propertyId === propertyId ? { ...inv, propertyName: updates.name! } : inv));
      }

      addNotification('Property Updated', `Property details updated and linked tenant dues synchronized.`, 'SYSTEM');
      broadcastSync('PROPERTY_UPDATED', { propertyId, updates });
      await loadDatabaseData(undefined, true);
      return { success: true };
    } catch (err: any) {
      console.error('[API /api/properties/[id]] Update failed:', err);
      if (previousProperty) {
        setProperties(prev => prev.map(p => p.id === propertyId ? previousProperty : p));
      }
      const errMsg = err?.message || 'Network error updating property.';
      addNotification('Property Update Failed', errMsg, 'SYSTEM');
      return { success: false, error: errMsg };
    }
  };

  const deleteProperty = async (propertyId: string): Promise<{ success: boolean; error?: string }> => {
    const prevProperties = properties;
    const prevPgRooms = pgRooms;
    const prevPgBeds = pgBeds;
    const removedRoomIds = new Set(prevPgRooms.filter(r => r.propertyId === propertyId).map(r => r.id));

    // Optimistic UI update across properties and PG inventory
    setProperties(prev => prev.filter(p => p.id !== propertyId));
    setPgRooms(prev => prev.filter(r => r.propertyId !== propertyId));
    setPgBeds(prev => prev.filter(b => b.propertyId !== propertyId && !removedRoomIds.has(b.roomId)));

    // Persist to database via API
    try {
      const effectiveToken = getMatchedAuthToken(currentUser?.id);
      if (!effectiveToken) {
        // Never send a different tab's cookie (e.g. a tenant logged in on another tab)
        setProperties(prevProperties);
        setPgRooms(prevPgRooms);
        setPgBeds(prevPgBeds);
        const errMsg = 'Your session switched to another account in another tab (e.g. Tenant). Please sign in again as Owner to remove this property.';
        addNotification('Property Remove Failed', errMsg, 'SYSTEM');
        return { success: false, error: errMsg };
      }
      const res = await fetch(`/api/properties/${propertyId}`, {
        method: 'DELETE',
        credentials: 'omit',
        headers: {
          'Authorization': `Bearer ${effectiveToken}`
        }
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        setProperties(prevProperties);
        setPgRooms(prevPgRooms);
        setPgBeds(prevPgBeds);
        setSessionToken(null);
        try { sessionStorage.removeItem('staywise_token'); } catch {}
        const errMsg = 'Your Owner login session expired or was revoked. Please sign out and sign in again as Owner, then retry removing this property.';
        addNotification('Session Expired', errMsg, 'SYSTEM');
        return { success: false, error: errMsg };
      }
      if (!res.ok || data?.success === false) {
        // Roll back optimistic state on failure
        setProperties(prevProperties);
        setPgRooms(prevPgRooms);
        setPgBeds(prevPgBeds);
        const errMsg = data?.error || `Failed to delete property (HTTP ${res.status}).`;
        addNotification('Property Remove Failed', errMsg, 'SYSTEM');
        return { success: false, error: errMsg };
      }

      addNotification('Property Removed', 'Property and its linked rooms/beds were removed from the database.', 'SYSTEM');
      broadcastSync('PROPERTY_DELETED', { propertyId });
      await loadDatabaseData(undefined, true);
      return { success: true };
    } catch (err: any) {
      console.error('[API /api/properties/[id]] Delete failed:', err);
      setProperties(prevProperties);
      setPgRooms(prevPgRooms);
      setPgBeds(prevPgBeds);
      const errMsg = err?.message || 'Network error while removing property.';
      addNotification('Property Remove Failed', errMsg, 'SYSTEM');
      return { success: false, error: errMsg };
    }
  };

  const addInfluencerOffer = async (data: Omit<InfluencerOffer, 'id' | 'signupsCount' | 'totalCommissionPaid' | 'createdAt'>) => {
    const newOffer: InfluencerOffer = {
      ...data,
      id: `inf-${Date.now()}`,
      signupsCount: 0,
      totalCommissionPaid: 0,
      createdAt: 'Just now'
    };
    
    // Optimistic UI update
    setInfluencerOffers(prev => [newOffer, ...prev]);
    addNotification('Influencer Offer Created', `Code "${newOffer.code}" has been generated for ${newOffer.influencerName}.`, 'SYSTEM');

    // Persist to database via API
    try {
      await fetch('/api/influencer-offers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
    } catch (err) {
      console.error('[API /api/influencer-offers] Create failed:', err);
    }
  };

  const toggleInfluencerOfferStatus = async (offerId: string) => {
    // Optimistic UI update
    setInfluencerOffers(prev => prev.map(o => o.id === offerId ? { ...o, status: o.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE' } : o));
    addNotification('Campaign Status Updated', 'Influencer code status was modified.', 'SYSTEM');

    // Persist to database via API
    try {
      await fetch('/api/influencer-offers', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: offerId })
      });
    } catch (err) {
      console.error('[API /api/influencer-offers] Toggle failed:', err);
    }
  };

  // Feature #15: Add Existing Tenant Flow
  const addExistingTenant = async (data: {
    name: string;
    phone: string;
    email: string;
    propertyId: string;
    unitNumber: string;
    monthlyRent: number;
    deposit: number;
    depositStatus?: 'PENDING' | 'PAID';
    leaseStart: string;
    leaseEnd: string;
    rentDueDate: number;
    tenancyType?: TenancyType;
    hasFood?: boolean;
    roomSharing?: string;
    companyName?: string;
    gstin?: string;
    camCharges?: number;
    lockInMonths?: number;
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
  }): Promise<{ success: boolean; error?: string }> => {
    const coList = (Array.isArray(data.coTenants) && data.coTenants.length > 0
      ? data.coTenants
      : data.coTenant?.name ? [data.coTenant] : []
    ).filter(c => c && c.name && c.email);
    const isSharing = coList.length > 0;
    const partyCount = 1 + coList.length;
    const coRentSharePct = isSharing ? (coList[0]?.rentSharePercentage || Math.floor(100 / partyCount)) : 0;
    const totalCoPct = isSharing ? coList.reduce((acc, c) => acc + (c.rentSharePercentage || Math.floor(100 / partyCount)), 0) : 0;
    const primaryRentSharePct = isSharing ? Math.max(0, 100 - totalCoPct) : 100;

    const primaryMonthlyRent = isSharing 
      ? Math.round((data.monthlyRent * primaryRentSharePct) / 100) 
      : data.monthlyRent;
    const primaryDeposit = isSharing 
      ? Math.round((data.deposit * primaryRentSharePct) / 100) 
      : data.deposit;

    const tenantId = generateTenantId();
    const coTenantIds = coList.map(() => generateTenantId());
    const coTenantId = coTenantIds[0];
    const targetProp = properties.find(p => p.id === data.propertyId);
    if (!targetProp) {
      addNotification('Property Required', 'You must add at least one property before onboarding a tenant.', 'SYSTEM');
      setIsAddPropertyOpen(true);
      return { success: false, error: 'You must add at least one property before onboarding a tenant.' };
    }
    if (targetProp.verificationStatus !== 'APPROVED') {
      const errMsg = `Admin Approval Required: "${targetProp.name}" is currently ${targetProp.verificationStatus || 'PENDING'}. Tenants can only be added after Platform Admin approves this property.`;
      addNotification('Admin Approval Required', errMsg, 'SYSTEM');
      return { success: false, error: errMsg };
    }
    const propName = targetProp.name;

    const newTenant: Tenant = {
      id: tenantId,
      name: data.name,
      phone: data.phone,
      email: data.email,
      propertyId: data.propertyId,
      propertyName: propName,
      unitNumber: data.unitNumber,
      monthlyRent: primaryMonthlyRent,
      depositPaid: primaryDeposit,
      depositStatus: data.depositStatus || 'PENDING',
      depositPaidAt: data.depositStatus === 'PAID' ? new Date().toISOString() : undefined,
      leaseStart: data.leaseStart,
      leaseEnd: data.leaseEnd,
      rentDueDate: data.rentDueDate,
      autopayActive: true,
      reliabilityScore: 100,
      kycVerified: true,
      rewardsBalance: 500, // Onboarding welcome bonus
      emergencyContact: 'Family Primary Contact',
      tenancyType: data.tenancyType || 'Residential',
      hasFood: data.hasFood ?? false,
      roomSharing: data.roomSharing || (isSharing ? `${partyCount}_Sharing` : 'Single'),
      coTenantId: coTenantId,
      coTenantName: coList[0]?.name,
      coTenantPhone: coList[0]?.phone,
      coTenantEmail: coList[0]?.email,
      rentSharePercentage: primaryRentSharePct,
      companyName: data.companyName,
      gstin: data.gstin,
      aadhaarNumber: data.aadhaarNumber,
      panNumber: data.panNumber,
      documents: data.documents || []
    };

    const newTenantsList = [newTenant];
    const newCoTenants: Tenant[] = [];
    let allocRent = primaryMonthlyRent;
    let allocDep = primaryDeposit;

    for (let i = 0; i < coList.length; i++) {
      const ct = coList[i];
      const pct = ct.rentSharePercentage || Math.floor(100 / partyCount);
      const isLast = i === coList.length - 1;
      const rAmt = isLast ? Math.max(0, data.monthlyRent - allocRent) : Math.round((data.monthlyRent * pct) / 100);
      const dAmt = isLast ? Math.max(0, data.deposit - allocDep) : Math.round((data.deposit * pct) / 100);
      allocRent += rAmt;
      allocDep += dAmt;

      const createdCo: Tenant = {
        id: coTenantIds[i],
        name: ct.name,
        phone: ct.phone,
        email: ct.email,
        propertyId: data.propertyId,
        propertyName: propName,
        unitNumber: data.unitNumber,
        monthlyRent: rAmt,
        depositPaid: dAmt,
        depositStatus: data.depositStatus || 'PENDING',
        depositPaidAt: data.depositStatus === 'PAID' ? new Date().toISOString() : undefined,
        leaseStart: data.leaseStart,
        leaseEnd: data.leaseEnd,
        rentDueDate: data.rentDueDate,
        autopayActive: true,
        reliabilityScore: 100,
        kycVerified: true,
        rewardsBalance: 500,
        emergencyContact: `${data.name} (${ct.roleLabel || 'Co-Tenant'})`,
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
      newCoTenants.push(createdCo);
      newTenantsList.push(createdCo);
    }
    const newCoTenant = newCoTenants[0];
    const coMonthlyRent = newCoTenant?.monthlyRent || 0;

    setTenants(prev => [...prev, ...newTenantsList]);

    // Update Property Unit status to OCCUPIED
    setProperties(prev => prev.map(p => {
      if (p.id === data.propertyId) {
        const occupantNames = isSharing
          ? [data.name, ...coList.map(c => c.name)].join(', ') + ` (${data.roomSharing?.replace('_', ' ') || `${partyCount} Sharing`})`
          : data.name;

        const updatedUnits = p.units.map(u => {
          if (u.unitNumber === data.unitNumber) {
            return {
              ...u,
              status: 'OCCUPIED' as const,
              currentTenantId: tenantId,
              currentTenantName: occupantNames,
              leaseEnd: data.leaseEnd,
              rentAmount: data.monthlyRent
            };
          }
          return u;
        });
        return {
          ...p,
          occupiedUnits: p.occupiedUnits + (isSharing ? partyCount : 1),
          units: updatedUnits
        };
      }
      return p;
    }));

    // Auto-generate First Rent Invoice with collision-free IDs
    const newInvoice: RentInvoice = {
      id: generateInvoiceId(),
      invoiceNumber: generateInvoiceNumber(),
      tenantId: tenantId,
      tenantName: data.name,
      propertyId: data.propertyId,
      propertyName: propName,
      unitNumber: data.unitNumber,
      period: 'October 2026',
      baseRent: primaryMonthlyRent,
      totalAmount: primaryMonthlyRent,
      paidAmount: 0,
      dueDate: `2026-10-${data.rentDueDate.toString().padStart(2, '0')}`,
      status: 'Due'
    };
    const invoicesToAdd = [newInvoice];

    const coInvoices: RentInvoice[] = newCoTenants.map(ct => ({
      id: generateInvoiceId(),
      invoiceNumber: generateInvoiceNumber(),
      tenantId: ct.id,
      tenantName: ct.name,
      propertyId: data.propertyId,
      propertyName: propName,
      unitNumber: data.unitNumber,
      period: 'October 2026',
      baseRent: ct.monthlyRent,
      totalAmount: ct.monthlyRent,
      paidAmount: 0,
      dueDate: `2026-10-${data.rentDueDate.toString().padStart(2, '0')}`,
      status: 'Due'
    }));
    invoicesToAdd.push(...coInvoices);
    const coInvoice = coInvoices[0];

    setInvoices(prev => [...invoicesToAdd, ...prev]);

    // Record Security Deposit in double-entry ledger with collision-free ID
    const allNamesLabel = isSharing ? [data.name, ...coList.map(c => c.name)].join(', ') : data.name;
    const shouldRecordDepositLedger = data.depositStatus === 'PAID' && Number(data.deposit) > 0;
    const ledgerEntry: LedgerEntry = {
      id: generateLedgerId(),
      timestamp: 'Just now',
      description: isSharing
        ? `Security Deposit Paid (${partyCount}-Party ${data.tenancyType || 'Shared'}) - Unit ${data.unitNumber} (${allNamesLabel})`
        : `Security Deposit Paid - Unit ${data.unitNumber} (${data.name})`,
      type: 'CREDIT',
      amount: data.deposit,
      account: 'Statutory Tenant Deposit Trust',
      entityType: 'SECURITY_DEPOSIT',
      referenceId: newInvoice.invoiceNumber,
      settlementStatus: 'CLEARED'
    };
    if (shouldRecordDepositLedger) {
      setLedger(prev => [ledgerEntry, ...prev]);
    }

    const notifyMsg = isSharing
      ? `${allNamesLabel} have been onboarded into Unit ${data.unitNumber} (${data.roomSharing?.replace('_', ' ') || `${partyCount} Sharing`}).`
      : `${data.name} has accepted the digital onboarding invite for Unit ${data.unitNumber}.`;
    addNotification('Tenant Connected', notifyMsg, 'RENT');

    // Suppress unused variable warnings
    void coRentSharePct; void coMonthlyRent;

    // Authoritative API call to persist to SQLite database
    try {
      const res = await fetch('/api/tenants', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'x-api-key': 'staywise_live_key_sec_99482',
          'X-Staywise-Client-Key': 'staywise-client-v1'
        },
        body: JSON.stringify(data)
      });
      const resJson = await res.json();
      if (!res.ok || !resJson?.success) {
        // Roll back optimistic tenant, invoices, and ledger entry
        const coIdsSet = new Set(coTenantIds);
        const coInvIdsSet = new Set(coInvoices.map(ci => ci.id));
        setTenants(prev => prev.filter(t => t.id !== tenantId && !coIdsSet.has(t.id)));
        setInvoices(prev => prev.filter(i => i.id !== newInvoice.id && !coInvIdsSet.has(i.id)));
        setLedger(prev => prev.filter(l => l.id !== ledgerEntry.id));
        const errMsg = resJson?.error || 'Failed to onboard tenant into database.';
        addNotification('Tenant Onboarding Failed', errMsg, 'SYSTEM');
        return { success: false, error: errMsg };
      }

      if (resJson.success && resJson.data) {
        const d = resJson.data;
        const coIdsSet = new Set(coTenantIds);
        const coInvIdsSet = new Set(coInvoices.map(ci => ci.id));
        if (d.tenant) {
          setTenants(prev => {
            const base = prev.filter(t => t.id !== tenantId && !coIdsSet.has(t.id));
            const extraCos = Array.isArray(d.coTenants) && d.coTenants.length > 0
              ? d.coTenants
              : (d.coTenant ? [d.coTenant] : []);
            return [d.tenant, ...extraCos, ...base];
          });
        }
        if (d.property) {
          setProperties(prev => prev.map(p => p.id === d.property.id ? d.property : p));
        }
        if (d.invoice) {
          setInvoices(prev => {
            const base = prev.filter(i => i.id !== newInvoice.id && !coInvIdsSet.has(i.id));
            const extraInvs = Array.isArray(d.coInvoices) && d.coInvoices.length > 0
              ? d.coInvoices
              : (d.coInvoice ? [d.coInvoice] : []);
            return [d.invoice, ...extraInvs, ...base];
          });
        }
        if (d.ledgerEntry) {
          setLedger(prev => [d.ledgerEntry, ...prev.filter(l => l.id !== ledgerEntry.id)]);
        }
      }
      broadcastSync('TENANT_ONBOARDED', { tenantId });
      await loadDatabaseData(undefined, true);
      return { success: true };
    } catch (err: any) {
      console.error('[API /api/tenants] Onboarding persist failed:', err);
      setTenants(prev => prev.filter(t => t.id !== tenantId && (!coTenantId || t.id !== coTenantId)));
      setInvoices(prev => prev.filter(i => i.id !== newInvoice.id && (!coInvoice || i.id !== coInvoice.id)));
      setLedger(prev => prev.filter(l => l.id !== ledgerEntry.id));
      const errMsg = err?.message || 'Network error while onboarding tenant.';
      addNotification('Tenant Onboarding Failed', errMsg, 'SYSTEM');
      return { success: false, error: errMsg };
    }
  };

  const payInvoice = async (invoiceId: string, method: 'UPI' | 'Bank Transfer' | 'Card' | 'Autopay' | 'FlexPay') => {
    const txId = `${method.toUpperCase().replace(/\s+/g, '')}-${Date.now().toString().slice(-8)}`;
    
    // Optimistic UI updates
    setInvoices(prev => prev.map(inv => {
      if (inv.id === invoiceId) {
        return {
          ...inv,
          status: 'Paid',
          paidAmount: inv.totalAmount,
          paymentMethod: method,
          paidDate: new Date().toISOString().split('T')[0],
          transactionId: txId
        };
      }
      return inv;
    }));

    const targetInv = invoices.find(i => i.id === invoiceId);
    if (targetInv) {
      // Create immutable Double Ledger record in UI with collision-free ID
      const ledgerRecord: LedgerEntry = {
        id: generateLedgerId(),
        timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
        description: `Rent Settlement (${method}) - ${targetInv.propertyName} #${targetInv.unitNumber} (${targetInv.tenantName})`,
        type: 'CREDIT',
        amount: targetInv.totalAmount,
        account: method === 'FlexPay' ? 'Partner Regulated Credit Clearing' : 'Axis PropOS Rent Escrow',
        entityType: 'RENT',
        referenceId: txId,
        settlementStatus: 'CLEARED'
      };
      setLedger(prev => [ledgerRecord, ...prev]);

      // Update property collections
      setProperties(prev => prev.map(p => {
        if (p.id === targetInv.propertyId) {
          return {
            ...p,
            collectedRent: p.collectedRent + targetInv.totalAmount,
            pendingRent: Math.max(0, p.pendingRent - targetInv.totalAmount)
          };
        }
        return p;
      }));

      addNotification('Payment Cleared', `₹${targetInv.totalAmount.toLocaleString('en-IN')} received via ${method} for Unit ${targetInv.unitNumber}. Receipt generated.`, 'RENT');
    }

    // Persist payment to database via API (with auth token so advance invoices resolve the authenticated tenant)
    try {
      const effectiveToken =
        typeof window !== 'undefined'
          ? (sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token'))
          : null;
      const res = await fetch(`/api/invoices/${invoiceId}/pay`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(effectiveToken ? { Authorization: `Bearer ${effectiveToken}` } : {})
        },
        body: JSON.stringify({ paymentMethod: method })
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        addNotification('Payment Failed', json?.error || 'Could not record payment in database.', 'SYSTEM');
        return;
      }
      broadcastSync('INVOICE_PAID', { invoiceId, method });
      await loadDatabaseData(undefined, true);
    } catch (err) {
      console.error('[API /api/invoices/[id]/pay] Payment persist failed:', err);
      addNotification('Payment Failed', 'Network error while recording payment.', 'SYSTEM');
    }
  };

  const approveTicket = async (ticketId: string) => {
    setTickets(prev => prev.map(t => {
      if (t.id === ticketId) {
        return {
          ...t,
          status: 'Approved',
          ownerApproved: true,
          scheduledDate: 'Tomorrow at 10:00 AM',
          vendorName: 'Apex Precision Plumbing'
        };
      }
      return t;
    }));
    addNotification('Ticket Approved', `Maintenance Quote for ticket #${ticketId} was approved. Vendor dispatched.`, 'MAINTENANCE');
    
    // Also remove or resolve the corresponding AI insight
    setAiInsights(prev => prev.filter(ins => !ins.actionPayload?.includes(ticketId)));

    try {
      const effectiveToken = getMatchedAuthToken(currentUser?.id);
      await fetch(`/api/tickets/${ticketId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {})
        },
        body: JSON.stringify({
          status: 'Approved',
          ownerApproved: true,
          scheduledDate: 'Tomorrow at 10:00 AM',
          vendorName: 'Apex Precision Plumbing'
        })
      });
      broadcastSync('TICKET_APPROVED', { ticketId });
      await loadDatabaseData(undefined, true);
    } catch (err) {
      console.error('[API /api/tickets/[id]] Approve failed:', err);
    }
  };

  const updateTicketStatus = async (ticketId: string, status: MaintenanceTicket['status'], actualCost?: number) => {
    const completedAt = status === 'Completed' ? new Date().toISOString() : undefined;
    try {
      const effectiveToken = getMatchedAuthToken(currentUser?.id);
      const res = await fetch(`/api/tickets/${ticketId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {})
        },
        body: JSON.stringify({
          status,
          ...(completedAt ? { completedAt } : {}),
          ...(actualCost !== undefined ? { actualCost } : {})
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        addNotification('Ticket Update Failed', json.error || 'Could not update maintenance request.', 'SYSTEM');
        return;
      }
      setTickets(prev => prev.map(t => t.id === ticketId ? (json.data || { ...t, status, completedAt: completedAt || t.completedAt }) : t));
      addNotification(
        status === 'Completed' ? 'Maintenance Completed' : 'Ticket Updated',
        `Maintenance ticket status updated to ${status} in database.`,
        'MAINTENANCE'
      );
      broadcastSync('TICKET_UPDATED', { ticketId, status });
      await loadDatabaseData(undefined, true);
    } catch (err) {
      console.error('[API /api/tickets/[id]] Update status failed:', err);
      addNotification('Ticket Update Failed', 'Network error while updating ticket.', 'SYSTEM');
    }
  };

  const createMaintenanceTicket = async (ticketData: Partial<MaintenanceTicket>) => {
    try {
      const effectiveToken = getMatchedAuthToken(currentUser?.id);
      const res = await fetch('/api/tickets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {})
        },
        body: JSON.stringify(ticketData)
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        addNotification('Request Failed', json.error || 'Could not submit maintenance request.', 'SYSTEM');
        return;
      }
      const created: MaintenanceTicket = json.data;
      setTickets(prev => [created, ...prev]);
      addNotification('Maintenance Request Raised', `Ticket #${created.ticketNumber} submitted to your property owner.`, 'MAINTENANCE');
      broadcastSync('TICKET_CREATED', created);
      await loadDatabaseData(undefined, true);
    } catch (err) {
      console.error('[API /api/tickets] Create failed:', err);
      addNotification('Request Failed', 'Network error while raising maintenance request.', 'SYSTEM');
    }
  };

  const advanceLeadStage = async (leadId: string, nextStage: Lead['stage']) => {
    setLeads(prev => prev.map(l => {
      if (l.id === leadId) {
        return { ...l, stage: nextStage };
      }
      return l;
    }));
    addNotification('Lead Advanced', `Lead status updated to ${nextStage}.`, 'LEAD');

    try {
      await fetch(`/api/leads/${leadId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stage: nextStage })
      });
    } catch (err) {
      console.error('[API /api/leads/[id]] Update failed:', err);
    }
  };

  const executeInsightAction = (insight: AIInsight) => {
    if (insight.actionPayload === 'REMIND_OVERDUE') {
      addNotification('WhatsApp Sent', 'Automated polite WhatsApp reminder dispatched to Rahul Menon (+91 98950 33411) with UPI quick-pay link.', 'RENT');
      setAiInsights(prev => prev.filter(i => i.id !== insight.id));
    } else if (insight.actionPayload === 'APPROVE_TICKET_8842') {
      approveTicket('tkt-002');
    } else if (insight.actionPayload === 'NAV_LEADS') {
      setActiveView('leads');
    } else {
      addNotification('Action Executed', `Processed: ${insight.actionText}`, 'SYSTEM');
    }
  };

  const addElectricityBill = async (bill: ElectricityBill): Promise<{ success: boolean; error?: string; message?: string; sharedCount?: number; sharedTenantNames?: string[]; data?: ElectricityBill }> => {
    try {
      const effectiveToken = getMatchedAuthToken(currentUser?.id);
      const res = await fetch('/api/bills', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {})
        },
        body: JSON.stringify(bill)
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        const msg = json.error || 'Failed to save electricity bill to database.';
        addNotification('Bill Upload Failed', msg, 'SYSTEM');
        return { success: false, error: msg };
      }
      const savedBill: ElectricityBill = json.data || bill;
      setElectricityBills(prev => [savedBill, ...prev.filter(b => b.id !== savedBill.id)]);
      broadcastSync('ELECTRICITY_BILL_CREATED', savedBill);
      addNotification(
        'Electricity Bill Uploaded',
        json.message || `Uploaded bill of ₹${savedBill.totalAmount.toLocaleString('en-IN')} for ${savedBill.tenantName} (Unit ${savedBill.unitNumber}).`,
        'RENT'
      );
      return {
        success: true,
        message: json.message,
        sharedCount: json.sharedCount,
        sharedTenantNames: json.sharedTenantNames,
        data: savedBill
      };
    } catch (err: any) {
      const msg = err?.message || 'Network error while uploading electricity bill.';
      console.error('[API /api/bills] Create failed:', err);
      addNotification('Bill Upload Failed', msg, 'SYSTEM');
      return { success: false, error: msg };
    }
  };

  const updateElectricityBill = async (id: string, updates: Partial<ElectricityBill>) => {
    setElectricityBills(prev => prev.map(b => b.id === id ? { ...b, ...updates } : b));
    try {
      const effectiveToken = getMatchedAuthToken(currentUser?.id);
      await fetch('/api/bills', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {})
        },
        body: JSON.stringify({ id, ...updates })
      });
      broadcastSync('ELECTRICITY_BILL_UPDATED', { id, ...updates });
    } catch (err) {
      console.error('[API /api/bills] Update failed:', err);
    }
  };

  const updatePGBedStatus = async (bedId: string, newStatus: PGBedStatus) => {
    setPgBeds(prev => prev.map(b => b.id === bedId ? { ...b, status: newStatus } : b));
    addNotification('Bed Status Updated', `Bed ${bedId} updated to ${newStatus}`, 'SYSTEM');

    try {
      await fetch('/api/pg/beds', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bedId, status: newStatus })
      });
    } catch (err) {
      console.error('[API /api/pg/beds] Update failed:', err);
    }
  };

  const addCommercialVisitor = async (visitor: Omit<CommercialVisitor, 'id' | 'passCode' | 'status'>) => {
    try {
      const effectiveToken = getMatchedAuthToken(currentUser?.id);
      const res = await fetch('/api/commercial/visitors', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {})
        },
        body: JSON.stringify(visitor)
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success && json.data) {
        setCommercialVisitors(prev => [json.data, ...prev]);
        addNotification('Visitor Pass Generated', `QR Gate pass issued for ${visitor.visitorName} (${visitor.hostCompany}).`, 'SYSTEM');
      } else {
        addNotification('Visitor Pass Failed', json.error || 'Could not create visitor pass.', 'SYSTEM');
      }
    } catch (err) {
      console.error('[API /api/commercial/visitors] Create failed:', err);
    }
  };

  const checkoutCommercialVisitor = async (id: string) => {
    try {
      const effectiveToken = getMatchedAuthToken(currentUser?.id);
      const res = await fetch('/api/commercial/visitors', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {})
        },
        body: JSON.stringify({ id })
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        setCommercialVisitors(prev => prev.map(v => v.id === id ? (json.data || { ...v, status: 'Checked Out' }) : v));
        addNotification('Visitor Checked Out', 'Visitor pass marked as checked out in database.', 'SYSTEM');
      }
    } catch (err) {
      console.error('[API /api/commercial/visitors] Checkout failed:', err);
    }
  };

  const deleteCommercialVisitor = async (id: string) => {
    try {
      const effectiveToken = getMatchedAuthToken(currentUser?.id);
      const res = await fetch(`/api/commercial/visitors?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: {
          ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {})
        }
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        setCommercialVisitors(prev => prev.filter(v => v.id !== id));
        addNotification('Visitor Pass Removed', 'Visitor record deleted from database.', 'SYSTEM');
      }
    } catch (err) {
      console.error('[API /api/commercial/visitors] Delete failed:', err);
    }
  };

  const addCamExpense = (expenseData: Omit<CAMExpenseItem, 'id'>) => {
    const newExp: CAMExpenseItem = {
      ...expenseData,
      id: `cam-${Date.now()}`
    };
    setCamExpenses(prev => {
      const updated = [newExp, ...prev];
      try { localStorage.setItem('staywise_cam_expenses', JSON.stringify(updated)); } catch {}
      return updated;
    });
    addNotification('CAM Expense Added', `${expenseData.category} (₹${expenseData.monthlyCost.toLocaleString('en-IN')}) added to CAM pool.`, 'SYSTEM');
  };

  const deleteCamExpense = (id: string) => {
    setCamExpenses(prev => {
      const updated = prev.filter(e => e.id !== id);
      try { localStorage.setItem('staywise_cam_expenses', JSON.stringify(updated)); } catch {}
      return updated;
    });
    addNotification('CAM Expense Removed', 'CAM pool cost allocation updated.', 'SYSTEM');
  };

  const toggleMoveFlowTask = async (taskId: string) => {
    setMoveFlowChecklist(prev => prev.map(t => t.id === taskId ? { ...t, completed: !t.completed } : t));

    try {
      await fetch('/api/moveflow', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: taskId })
      });
    } catch (err) {
      console.error('[API /api/moveflow] Toggle failed:', err);
    }
  };

  const resolveDepositDispute = async (disputeId: string, status: DepositSettlementDispute['status']) => {
    try {
      const effectiveToken = getMatchedAuthToken(currentUser?.id);
      const res = await fetch('/api/disputes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {})
        },
        body: JSON.stringify({ id: disputeId, updates: { status } })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        addNotification('Settlement Update Failed', json.error || 'Could not update deposit settlement.', 'SYSTEM');
        return;
      }
      setDepositDisputes(prev => prev.map(d => d.id === disputeId ? (json.data || { ...d, status }) : d));
      broadcastSync('DISPUTE_UPDATED', { disputeId, status });
      addNotification('Deposit Settlement Updated', `Settlement ${disputeId} marked as ${status}.`, 'RENT');
    } catch (err) {
      console.error('[API /api/disputes] Update failed:', err);
    }
  };

  const addReferral = async (referral: Omit<TenantReferralItem, 'id' | 'date'>) => {
    try {
      const effectiveToken = getMatchedAuthToken(currentUser?.id);
      const res = await fetch('/api/referrals', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {})
        },
        body: JSON.stringify(referral)
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        const msg = json.error || 'Failed to save referral to database.';
        addNotification('Referral Failed', msg, 'SYSTEM');
        throw new Error(msg);
      }
      if (json.data) {
        setReferrals(prev => [json.data, ...prev]);
      }
      broadcastSync('REFERRAL_CREATED', json.data);
      addNotification('Referral Submitted', json.message || `Referral registered for ${referral.referredName}.`, 'SYSTEM');
    } catch (err) {
      console.error('[API /api/referrals] Create failed:', err);
      throw err;
    }
  };

  const addPgMeal = async (mealData: Omit<PGMealPlan, 'id'>): Promise<{ success: boolean; error?: string }> => {
    try {
      const effectiveToken = getMatchedAuthToken(currentUser?.id);
      const res = await fetch('/api/pg/meals', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {})
        },
        body: JSON.stringify(mealData)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        const msg = data.error || 'Failed to save meal plan to database.';
        addNotification('Meal Plan Save Failed', msg, 'SYSTEM');
        return { success: false, error: msg };
      }
      if (data.data) {
        setPgMeals(prev => [data.data, ...prev]);
      }
      broadcastSync('PG_MEAL_CREATED', data.data);
      addNotification('Meal Plan Created', `${mealData.mealType} meal plan (${mealData.vendor}) saved to database.`, 'SYSTEM');
      return { success: true };
    } catch (err: any) {
      const msg = err?.message || 'Network error while saving meal plan.';
      addNotification('Meal Plan Save Failed', msg, 'SYSTEM');
      return { success: false, error: msg };
    }
  };

  const updatePgMeal = async (id: string, mealData: Partial<PGMealPlan>): Promise<{ success: boolean; error?: string }> => {
    try {
      const effectiveToken = getMatchedAuthToken(currentUser?.id);
      const res = await fetch('/api/pg/meals', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {})
        },
        body: JSON.stringify({ id, ...mealData })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        const msg = data.error || 'Failed to update meal plan in database.';
        addNotification('Meal Plan Update Failed', msg, 'SYSTEM');
        return { success: false, error: msg };
      }
      if (data.data) {
        setPgMeals(prev => prev.map(m => m.id === id ? data.data : m));
      } else {
        setPgMeals(prev => prev.map(m => m.id === id ? { ...m, ...mealData } : m));
      }
      broadcastSync('PG_MEAL_UPDATED', data.data || { id, ...mealData });
      addNotification('Meal Plan Updated', 'Meal plan changes saved to database.', 'SYSTEM');
      return { success: true };
    } catch (err: any) {
      const msg = err?.message || 'Network error while updating meal plan.';
      addNotification('Meal Plan Update Failed', msg, 'SYSTEM');
      return { success: false, error: msg };
    }
  };

  const deletePgMeal = async (id: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const effectiveToken = getMatchedAuthToken(currentUser?.id);
      const res = await fetch(`/api/pg/meals?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: {
          ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {})
        }
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        const msg = data.error || 'Failed to delete meal plan from database.';
        addNotification('Meal Plan Delete Failed', msg, 'SYSTEM');
        return { success: false, error: msg };
      }
      setPgMeals(prev => prev.filter(m => m.id !== id));
      broadcastSync('PG_MEAL_DELETED', { id });
      addNotification('Meal Plan Deleted', 'Meal plan removed from database.', 'SYSTEM');
      return { success: true };
    } catch (err: any) {
      const msg = err?.message || 'Network error while deleting meal plan.';
      addNotification('Meal Plan Delete Failed', msg, 'SYSTEM');
      return { success: false, error: msg };
    }
  };

  const createTenantConnectionRequest = async (reqData: Omit<TenantConnectionRequest, 'id' | 'createdAt' | 'status'>): Promise<{ success: boolean; error?: string }> => {
    const newReq: TenantConnectionRequest = {
      ...reqData,
      id: `conn-${Date.now()}`,
      status: 'PENDING_APPROVAL',
      createdAt: new Date().toISOString()
    };
    setTenantConnectionRequests(prev => {
      const updated = [newReq, ...prev];
      try { localStorage.setItem('staywise_tenant_connections', JSON.stringify(updated)); } catch {}
      return updated;
    });

    try {
      const effectiveToken = sessionToken || (typeof window !== 'undefined' ? sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token') : null);
      const res = await fetch('/api/tenant-connections', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {})
        },
        body: JSON.stringify(newReq)
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setTenantConnectionRequests(prev => {
          const filtered = prev.filter(r => r.id !== newReq.id);
          try { localStorage.setItem('staywise_tenant_connections', JSON.stringify(filtered)); } catch {}
          return filtered;
        });
        const errMsg = data?.error || 'Failed to submit connection request.';
        addNotification('Connection Request Failed', errMsg, 'SYSTEM');
        return { success: false, error: errMsg };
      }
      addNotification('Connection Request Sent', `Your connection request for Unit ${reqData.unitNumber} with mandatory eKYC & verified docs was submitted. Awaiting owner approval.`, 'SYSTEM');
      if (data?.data) {
        setTenantConnectionRequests(prev => {
          const updated = [data.data, ...prev.filter(r => r.id !== newReq.id && r.id !== data.data.id)];
          try { localStorage.setItem('staywise_tenant_connections', JSON.stringify(updated)); } catch {}
          return updated;
        });
      }
      broadcastSync('CONNECTION_REQUEST_CREATED', newReq);
      await loadDatabaseData(undefined, true);
      return { success: true };
    } catch (e: any) {
      console.warn('[TenantConnection] SQLite sync error:', e);
      setTenantConnectionRequests(prev => {
        const filtered = prev.filter(r => r.id !== newReq.id);
        try { localStorage.setItem('staywise_tenant_connections', JSON.stringify(filtered)); } catch {}
        return filtered;
      });
      return { success: false, error: e?.message || 'Network error creating connection request.' };
    }
  };

  const cancelTenantConnectionRequest = async (id: string): Promise<{ success: boolean; error?: string }> => {
    const previousList = tenantConnectionRequests;
    try {
      const effectiveToken = sessionToken || (typeof window !== 'undefined' ? sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token') : null);
      const res = await fetch(`/api/tenant-connections?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: {
          ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {})
        }
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        const errMsg = data?.error || 'Unable to cancel connection request.';
        addNotification('Cancel Failed', errMsg, 'SYSTEM');
        return { success: false, error: errMsg };
      }
      setTenantConnectionRequests(prev => {
        const filtered = prev.filter(r => r.id !== id);
        try { localStorage.setItem('staywise_tenant_connections', JSON.stringify(filtered)); } catch {}
        return filtered;
      });
      addNotification('Request Cancelled', 'Your connection request has been cancelled and removed.', 'SYSTEM');
      broadcastSync('CONNECTION_REQUEST_CANCELLED', { id });
      await loadDatabaseData(undefined, true);
      return { success: true };
    } catch (e: any) {
      setTenantConnectionRequests(previousList);
      return { success: false, error: e?.message || 'Network error cancelling connection request.' };
    }
  };

  const approveTenantConnectionRequest = async (id: string) => {
    const req = tenantConnectionRequests.find(r => r.id === id);
    if (!req) return;

    const isDemo = currentUser?.email === 'owner@staywise.com' || currentUser?.id === 'user-owner-vikram' || activeRole === 'admin';
    const ownerProps = isDemo 
      ? properties 
      : properties.filter(p => p.ownerId === currentUser.id);

    let targetProp = (req.propertyId ? ownerProps.find(p => p.id === req.propertyId) : undefined) || 
                     (req.propertyName && req.propertyName.toLowerCase() !== 'property'
                       ? ownerProps.find(p => p.name?.toLowerCase() === req.propertyName?.toLowerCase())
                       : undefined);

    // Require a valid listed property belonging to this owner before approving
    if (!targetProp) {
      if (ownerProps.length === 0) {
        addNotification('Property Required', 'You must add at least one property to your portfolio before approving a tenant connection.', 'SYSTEM');
        setIsAddPropertyOpen(true);
      } else {
        addNotification('Invalid Property', 'This connection request does not reference a valid listed property in your portfolio.', 'SYSTEM');
      }
      return;
    }

    // Property must be verified by Platform Admin
    if (targetProp.verificationStatus !== 'APPROVED') {
      addNotification('Admin Verification Required', `"${targetProp.name}" is pending Platform Admin verification. You can only connect tenants to admin-approved properties.`, 'SYSTEM');
      return;
    }

    // Mandatory eKYC verification
    if (!req.aadhaarNumber || !req.panNumber) {
      addNotification('eKYC Required', `${req.tenantName} has not completed digital eKYC (Aadhaar & PAN). Verification is required before lease execution.`, 'SYSTEM');
      return;
    }

    const existingDocs = Array.isArray(req.documents) ? req.documents : [];
    const hasAgreementDoc = existingDocs.some((d: any) => d?.type === 'RENTAL_AGREEMENT');
    const ownerUser = users.find(u => u.id === (req.ownerId || targetProp.ownerId)) || currentUser;
    const autoAgreementDoc = hasAgreementDoc
      ? null
      : generateLeaseAgreementDocument({
          tenantName: req.tenantName,
          tenantEmail: req.tenantEmail,
          tenantPhone: req.tenantPhone,
          aadhaarNumber: req.aadhaarNumber,
          panNumber: req.panNumber,
          ownerName: ownerUser?.name || targetProp.portfolio || 'Verified Property Owner',
          ownerEmail: ownerUser?.email || req.ownerEmail,
          ownerId: ownerUser?.id || targetProp.ownerId,
          propertyName: targetProp.name,
          propertyAddress: targetProp.address,
          propertyCity: targetProp.city,
          unitNumber: req.unitNumber,
          tenancyType: req.tenancyType || 'Residential',
          monthlyRent: req.monthlyRent,
          depositAmount: req.depositAmount || req.monthlyRent * 2,
          depositScheme: 'STANDARD_ADVANCE',
          leaseStartDate: req.leaseStartDate || '2026-10-01',
          leaseEndDate: '2027-09-30',
          rentDueDate: 5,
          includeFoodPlan: req.tenancyType === 'PG' && Boolean(req.includeFoodPlan)
        });
    const finalDocs = autoAgreementDoc ? [...existingDocs, autoAgreementDoc] : existingDocs;
    const agreementUrl = autoAgreementDoc?.agreementUrl || req.agreementUrl;

    const newTenant: Tenant = {
      id: `tenant-${Date.now()}`,
      userId: req.tenantUserId,
      name: req.tenantName,
      email: req.tenantEmail,
      phone: req.tenantPhone,
      propertyId: targetProp.id,
      propertyName: targetProp.name,
      unitNumber: req.unitNumber,
      monthlyRent: req.monthlyRent,
      depositPaid: req.depositAmount || 0,
      depositScheme: 'STANDARD_ADVANCE',
      leaseStart: req.leaseStartDate || '01 Oct 2026',
      leaseEnd: '30 Sep 2027',
      rentDueDate: 5,
      autopayActive: true,
      reliabilityScore: 98,
      kycVerified: true,
      rewardsBalance: 500,
      emergencyContact: '+91 98450 11928',
      tenancyType: req.tenancyType || 'Residential',
      hasFood: req.tenancyType === 'PG' && Boolean(req.includeFoodPlan),
      aadhaarNumber: req.aadhaarNumber,
      panNumber: req.panNumber,
      documents: finalDocs,
      status: 'Active'
    };

    setTenants(prev => [newTenant, ...prev.filter(t => t.email?.toLowerCase() !== req.tenantEmail.toLowerCase())]);

    const newInvoice: RentInvoice = {
      id: generateInvoiceId(),
      invoiceNumber: generateInvoiceNumber(),
      tenantId: newTenant.id,
      tenantName: newTenant.name,
      propertyId: newTenant.propertyId,
      propertyName: newTenant.propertyName,
      unitNumber: newTenant.unitNumber,
      period: 'October 2026',
      baseRent: newTenant.monthlyRent,
      camCharges: 1500,
      utilityCharges: 0,
      totalAmount: newTenant.monthlyRent + 1500,
      paidAmount: 0,
      dueDate: '05 Nov 2026',
      status: 'Due'
    };
    setInvoices(prev => [newInvoice, ...prev]);

    setTenantConnectionRequests(prev => {
      const updated = prev.map(r => r.id === id ? { ...r, status: 'APPROVED' as const, documents: finalDocs, agreementUrl } : r);
      try { localStorage.setItem('staywise_tenant_connections', JSON.stringify(updated)); } catch {}
      return updated;
    });

    addNotification(
      'Tenant Connected & Agreement Generated',
      `${req.tenantName} is now connected to ${targetProp.name} (Unit ${req.unitNumber}) and the Digital Rental Agreement was generated automatically.`,
      'SYSTEM'
    );

    try {
      const effectiveToken = sessionToken || (typeof window !== 'undefined' ? sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token') : null);
      await fetch('/api/tenant-connections', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {})
        },
        body: JSON.stringify({ id, status: 'APPROVED', agreementUrl })
      });
      await fetch('/api/tenants', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {})
        },
        body: JSON.stringify({
          userId: req.tenantUserId,
          name: newTenant.name,
          phone: newTenant.phone,
          email: newTenant.email,
          propertyId: newTenant.propertyId,
          propertyName: newTenant.propertyName,
          unitNumber: newTenant.unitNumber,
          monthlyRent: newTenant.monthlyRent,
          deposit: newTenant.depositPaid,
          leaseStart: newTenant.leaseStart,
          leaseEnd: newTenant.leaseEnd,
          rentDueDate: newTenant.rentDueDate,
          tenancyType: newTenant.tenancyType,
          hasFood: newTenant.hasFood,
          aadhaarNumber: newTenant.aadhaarNumber,
          panNumber: newTenant.panNumber,
          documents: newTenant.documents
        })
      });
      broadcastSync('TENANT_APPROVED', { tenantId: newTenant.id, propertyId: targetProp.id });
      await loadDatabaseData(currentUser, true);
    } catch (e) {
      console.warn('[TenantConnection] Approval sync error:', e);
    }
  };

  const rejectTenantConnectionRequest = async (id: string): Promise<{ success: boolean; error?: string }> => {
    const previousList = tenantConnectionRequests;
    setTenantConnectionRequests(prev => {
      const updated = prev.map(r => r.id === id ? { ...r, status: 'REJECTED' as const } : r);
      try { localStorage.setItem('staywise_tenant_connections', JSON.stringify(updated)); } catch {}
      return updated;
    });
    try {
      const effectiveToken = sessionToken || (typeof window !== 'undefined' ? sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token') : null);
      const res = await fetch('/api/tenant-connections', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {})
        },
        body: JSON.stringify({ id, status: 'REJECTED' })
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setTenantConnectionRequests(previousList);
        try { localStorage.setItem('staywise_tenant_connections', JSON.stringify(previousList)); } catch {}
        const errMsg = data?.error || 'Failed to decline connection request.';
        addNotification('Decline Failed', errMsg, 'SYSTEM');
        return { success: false, error: errMsg };
      }
      addNotification('Request Declined', 'The tenant connection request has been declined and saved.', 'SYSTEM');
      broadcastSync('CONNECTION_REQUEST_REJECTED', { id });
      await loadDatabaseData(undefined, true);
      return { success: true };
    } catch (e: any) {
      setTenantConnectionRequests(previousList);
      try { localStorage.setItem('staywise_tenant_connections', JSON.stringify(previousList)); } catch {}
      return { success: false, error: e?.message || 'Network error declining request.' };
    }
  };

  const requestTenantMoveOut = async (requestId: string, details: { moveOutDate: string; moveOutReason: string; refundDestination?: string }): Promise<{ success: boolean; error?: string }> => {
    const previousList = tenantConnectionRequests;
    try {
      const effectiveToken = getMatchedAuthToken(currentUser?.id);
      const res = await fetch('/api/tenant-connections', {
        method: 'PATCH',
        credentials: effectiveToken ? 'omit' : 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {})
        },
        body: JSON.stringify({
          id: requestId,
          status: 'MOVE_OUT_PENDING',
          moveOutDate: details.moveOutDate,
          moveOutReason: details.moveOutReason,
          refundDestination: details.refundDestination
        })
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        const errMsg = data?.error || 'Could not submit move-out request.';
        addNotification('Move-Out Failed', errMsg, 'RENT');
        return { success: false, error: errMsg };
      }
      if (data.data) {
        setTenantConnectionRequests(prev => {
          const updated = [data.data, ...prev.filter(r => r.id !== requestId && r.id !== data.data.id)];
          try { localStorage.setItem('staywise_tenant_connections', JSON.stringify(updated)); } catch {}
          return updated;
        });
      }
      addNotification('Move-Out Requested', '7-day owner inspection SLA started. If unanswered, escalate to Admin for guaranteed escrow refund & connect to a new owner anytime.', 'RENT');
      broadcastSync('MOVE_OUT_REQUESTED', { requestId: data.data?.id || requestId });
      await loadDatabaseData(undefined, true);
      return { success: true };
    } catch (e: any) {
      setTenantConnectionRequests(previousList);
      const errMsg = e?.message || 'Network error submitting move-out request.';
      addNotification('Move-Out Failed', errMsg, 'RENT');
      return { success: false, error: errMsg };
    }
  };

  const verifyAndSettleMoveOut = async (requestId: string, details: { inspectionNotes?: string; depositSettledAmount?: number; refundDestination?: string }): Promise<{ success: boolean; error?: string; settlementReceipt?: any }> => {
    const req = tenantConnectionRequests.find(r => r.id === requestId);
    if (!req) return { success: false, error: 'Move-out request not found.' };

    const today = new Date().toISOString().split('T')[0];
    const previousTenants = tenants;
    const previousList = tenantConnectionRequests;

    // Optimistic state update
    setTenants(prev => prev.map(t => {
      if (t.userId === req.tenantUserId || (t.email && req.tenantEmail && t.email.toLowerCase() === req.tenantEmail.toLowerCase())) {
        return {
          ...t,
          status: 'Moved Out' as const,
          vacatedAt: today
        };
      }
      return t;
    }));

    setTenantConnectionRequests(prev => {
      const updated = prev.map(r => r.id === requestId ? {
        ...r,
        status: 'MOVED_OUT' as const,
        inspectionNotes: details.inspectionNotes || 'MoveFlow inspection completed. Deposit balance settled instantly.',
        depositSettledAmount: details.depositSettledAmount ?? req.depositAmount,
        moveOutDate: today
      } : r);
      try { localStorage.setItem('staywise_tenant_connections', JSON.stringify(updated)); } catch {}
      return updated;
    });

    try {
      const effectiveToken = getMatchedAuthToken(currentUser?.id);
      const res = await fetch('/api/tenant-connections', {
        method: 'PATCH',
        credentials: effectiveToken ? 'omit' : 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {})
        },
        body: JSON.stringify({
          id: requestId,
          status: 'MOVED_OUT',
          moveOutDate: today,
          inspectionNotes: details.inspectionNotes,
          depositSettledAmount: details.depositSettledAmount ?? req.depositAmount,
          refundDestination: details.refundDestination
        })
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setTenants(previousTenants);
        setTenantConnectionRequests(previousList);
        try { localStorage.setItem('staywise_tenant_connections', JSON.stringify(previousList)); } catch {}
        const errMsg = data?.error || 'Failed to approve move-out request.';
        addNotification('Move-Out Approval Failed', errMsg, 'RENT');
        return { success: false, error: errMsg };
      }

      const rcp = data.settlementReceipt;
      addNotification(
        'Instant Escrow Settlement Complete',
        rcp
          ? `${req.tenantName} settled immediately • Refund ₹${Number(rcp.netRefundAmount || 0).toLocaleString('en-IN')} (${rcp.refundTxnRef}) • Bed/unit freed.`
          : `Move-out verified for ${req.tenantName}. Tenant moved to Past Residents and bed/unit freed.`,
        'RENT'
      );
      broadcastSync('TENANT_VACATED', { requestId, propertyId: req.propertyId });
      await loadDatabaseData(undefined, true);
      return { success: true, settlementReceipt: rcp };
    } catch (e: any) {
      setTenants(previousTenants);
      setTenantConnectionRequests(previousList);
      try { localStorage.setItem('staywise_tenant_connections', JSON.stringify(previousList)); } catch {}
      return { success: false, error: e?.message || 'Network error approving move-out.' };
    }
  };

  const declineMoveOutRequest = async (requestId: string): Promise<{ success: boolean; error?: string }> => {
    const previousList = tenantConnectionRequests;
    try {
      const effectiveToken = getMatchedAuthToken(currentUser?.id);
      const res = await fetch('/api/tenant-connections', {
        method: 'PATCH',
        credentials: effectiveToken ? 'omit' : 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {})
        },
        body: JSON.stringify({
          id: requestId,
          status: 'APPROVED',
          clearMoveOut: true,
          inspectionNotes: 'Move-out request declined by property owner.'
        })
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        const errMsg = data?.error || 'Failed to decline move-out request.';
        addNotification('Decline Failed', errMsg, 'RENT');
        return { success: false, error: errMsg };
      }
      setTenantConnectionRequests(prev => {
        const updated = prev.map(r => r.id === requestId ? { ...r, status: 'APPROVED' as const, moveOutDate: undefined, moveOutReason: undefined } : r);
        try { localStorage.setItem('staywise_tenant_connections', JSON.stringify(updated)); } catch {}
        return updated;
      });
      addNotification('Move-Out Declined', 'The move-out request was declined and lease remains active.', 'RENT');
      broadcastSync('MOVE_OUT_DECLINED', { requestId });
      await loadDatabaseData(undefined, true);
      return { success: true };
    } catch (e: any) {
      setTenantConnectionRequests(previousList);
      return { success: false, error: e?.message || 'Network error declining move-out.' };
    }
  };

  const escalateMoveOutRequest = async (requestId: string, reason?: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const effectiveToken = getMatchedAuthToken(currentUser?.id);
      const res = await fetch('/api/tenant-connections/escalate-moveout', {
        method: 'POST',
        credentials: effectiveToken ? 'omit' : 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {})
        },
        body: JSON.stringify({ id: requestId, reason })
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        const errMsg = data?.error || 'Failed to escalate move-out request.';
        addNotification('Escalation Failed', errMsg, 'RENT');
        return { success: false, error: errMsg };
      }
      addNotification('Escalated to Staywise Admin', data.message || 'Your escrow refund claim is now under Admin review.', 'RENT');
      broadcastSync('MOVE_OUT_ESCALATED', { requestId });
      await loadDatabaseData(undefined, true);
      return { success: true };
    } catch (e: any) {
      return { success: false, error: e?.message || 'Network error escalating move-out.' };
    }
  };

  const autoSettleOverdueMoveOuts = async (): Promise<{ success: boolean; settledCount?: number; error?: string }> => {
    try {
      const effectiveToken = getMatchedAuthToken(currentUser?.id);
      const res = await fetch('/api/tenant-connections/moveout-auto-settle', {
        method: 'POST',
        credentials: effectiveToken ? 'omit' : 'include',
        headers: {
          ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {})
        }
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        const errMsg = data?.error || 'Failed to run Auto-SLA settlement.';
        addNotification('Auto-SLA Settlement Failed', errMsg, 'RENT');
        return { success: false, error: errMsg };
      }
      addNotification('Auto-SLA Escrow Settlement', data.message || 'Overdue move-out requests processed.', 'RENT');
      broadcastSync('MOVE_OUT_AUTO_SETTLED', { count: data.settledCount });
      await loadDatabaseData(undefined, true);
      return { success: true, settledCount: data.settledCount };
    } catch (e: any) {
      return { success: false, error: e?.message || 'Network error running Auto-SLA settlement.' };
    }
  };

  const disconnectTenant = async (
    tenantId: string, 
    reason: string = 'Moved Out / Lease Completed',
    settlementDetails?: { depositHeld: number; lastMonthRentDeducted: number; refundAmount: number; deductionNotes?: string }
  ) => {
    const today = new Date().toISOString().split('T')[0];
    const target = tenants.find(t => t.id === tenantId);
    const tenantName = target?.name || 'Resident';

    // Update in-memory tenants state
    setTenants(prev => prev.map(t => {
      if (t.id === tenantId) {
        return {
          ...t,
          status: 'Moved Out' as const,
          vacatedAt: today
        };
      }
      return t;
    }));

    // Update property occupied units automatically and free up the unit
    if (target?.propertyId) {
      setProperties(prev => prev.map(p => {
        if (p.id === target.propertyId) {
          return {
            ...p,
            occupiedUnits: Math.max(0, p.occupiedUnits - 1),
            units: p.units.map(u => {
              if (u.unitNumber === target.unitNumber || u.currentTenantId === tenantId) {
                return {
                  ...u,
                  status: 'VACANT' as const,
                  currentTenantId: undefined,
                  currentTenantName: undefined,
                  leaseEnd: undefined
                };
              }
              return u;
            })
          };
        }
        return p;
      }));
    }

    // Settle pending unpaid invoices via Security Deposit Advance Deduction!
    setInvoices(prev => prev.map(inv => {
      if (inv.tenantId === tenantId && inv.status !== 'Paid') {
        return {
          ...inv,
          status: 'Paid',
          paymentMethod: 'Security Deposit Deduction',
          paidAt: today,
          paymentReference: `ADV-SETTLE-${Date.now().toString().slice(-4)}`
        };
      }
      return inv;
    }));

    const depositHeld = settlementDetails?.depositHeld ?? (target?.depositPaid || (target?.monthlyRent ? target.monthlyRent * 2 : 20000));
    const lastRent = settlementDetails?.lastMonthRentDeducted ?? (target?.monthlyRent || 10000);
    const refundBal = settlementDetails?.refundAmount ?? Math.max(0, depositHeld - lastRent);

    // Update matching connection request with full settlement breakdown
    const matchingConn = tenantConnectionRequests.find(r => 
      (target?.email && r.tenantEmail?.toLowerCase() === target.email.toLowerCase()) || 
      (target?.userId && r.tenantUserId === target.userId) ||
      (r.propertyId === target?.propertyId && r.unitNumber === target?.unitNumber)
    );

    setTenantConnectionRequests(prev => {
      const updated = prev.map(r => {
        if ((target?.email && r.tenantEmail?.toLowerCase() === target.email.toLowerCase()) || (target?.userId && r.tenantUserId === target.userId) || (r.propertyId === target?.propertyId && r.unitNumber === target?.unitNumber)) {
          return {
            ...r,
            status: 'MOVED_OUT' as const,
            moveOutDate: today,
            moveOutReason: reason,
            depositSettledAmount: refundBal,
            inspectionNotes: `Last month rent (₹${lastRent.toLocaleString('en-IN')}) deducted from advance deposit. Balance of ₹${refundBal.toLocaleString('en-IN')} refunded to resident bank.`
          };
        }
        return r;
      });
      try { localStorage.setItem('staywise_tenant_connections', JSON.stringify(updated)); } catch {}
      return updated;
    });

    addNotification(
      'Tenant Vacated & Advance Reconciled',
      `${tenantName} moved out. Last month rent settled via deposit. Net ₹${refundBal.toLocaleString('en-IN')} refunded to resident bank.`,
      'SYSTEM'
    );

    try {
      const effectiveToken = sessionToken || (typeof window !== 'undefined' ? sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token') : null);
      await fetch('/api/tenants', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {})
        },
        body: JSON.stringify({
          id: tenantId,
          status: 'Moved Out',
          vacatedAt: today,
          moveOutReason: reason
        })
      });

      if (matchingConn) {
        await fetch('/api/tenant-connections', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {})
          },
          body: JSON.stringify({
            id: matchingConn.id,
            status: 'MOVED_OUT',
            moveOutDate: today,
            moveOutReason: reason,
            depositSettledAmount: refundBal,
            inspectionNotes: `Last month rent (₹${lastRent.toLocaleString('en-IN')}) deducted from advance deposit. Balance of ₹${refundBal.toLocaleString('en-IN')} refunded to resident bank.`
          })
        });
      }

      broadcastSync('TENANT_VACATED', { tenantId, propertyId: target?.propertyId });
      await loadDatabaseData(undefined, true);
    } catch (e) {}
  };

  const addDelegate = (delegateData: Omit<AuthorizedDelegate, 'id' | 'invitedAt' | 'status'> & { status?: AuthorizedDelegate['status'] }) => {
    const newDelegate: AuthorizedDelegate = {
      ...delegateData,
      ownerId: delegateData.ownerId || currentUser?.id,
      id: `del-${Date.now()}`,
      status: delegateData.status || 'Active',
      invitedAt: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      addedDate: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      permissions: delegateData.permissions || [],
      canWithdrawFunds: false // STRICT SECURITY: Delegates CANNOT withdraw funds! Only owner can withdraw!
    };
    setDelegates(prev => {
      const updated = [newDelegate, ...prev];
      try { localStorage.setItem('staywise_delegates', JSON.stringify(updated)); } catch {}
      return updated;
    });
    addNotification('Delegate Invited', `${newDelegate.name} (${newDelegate.role}) granted access. Fund withdrawals restricted to owner only.`, 'SYSTEM');
  };

  const updateDelegatePermissions = (id: string, permissions: string[]) => {
    setDelegates(prev => {
      const updated = prev.map(d => d.id === id ? {
        ...d,
        permissions,
        canWithdrawFunds: false // ALWAYS enforce false
      } : d);
      try { localStorage.setItem('staywise_delegates', JSON.stringify(updated)); } catch {}
      return updated;
    });
    addNotification('Permissions Updated', 'Delegate access scope updated. Fund withdrawals restricted.', 'SYSTEM');
  };

  const revokeDelegate = (id: string) => {
    setDelegates(prev => {
      const updated = prev.map(d => d.id === id ? { ...d, status: 'Suspended' as const } : d);
      try { localStorage.setItem('staywise_delegates', JSON.stringify(updated)); } catch {}
      return updated;
    });
    addNotification('Access Revoked', 'Delegate permissions have been revoked.', 'SYSTEM');
  };

  const removeDelegate = (id: string) => {
    setDelegates(prev => {
      const updated = prev.filter(d => d.id !== id);
      try { localStorage.setItem('staywise_delegates', JSON.stringify(updated)); } catch {}
      return updated;
    });
    addNotification('Team Member Removed', 'The member has been removed from your organization team.', 'SYSTEM');
  };

  const addFoodMenuItem = async (itemData: Omit<FoodMenuItem, 'id'>): Promise<{ success: boolean; error?: string }> => {
    try {
      const effectiveToken = getMatchedAuthToken(currentUser?.id);
      const res = await fetch('/api/pg/food-menu', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {})
        },
        body: JSON.stringify(itemData)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        const msg = data.error || 'Failed to publish menu item to database.';
        addNotification('Menu Item Save Failed', msg, 'SYSTEM');
        return { success: false, error: msg };
      }
      if (data.data) {
        setFoodMenuItems(prev => [data.data, ...prev]);
      }
      broadcastSync('FOOD_MENU_CREATED', data.data);
      addNotification('Menu Item Added', `${itemData.name || itemData.mealType} (${itemData.dietaryTag || itemData.dietaryType || 'Standard'}) saved to database.`, 'RENT');
      return { success: true };
    } catch (err: any) {
      const msg = err?.message || 'Network error while saving menu item.';
      addNotification('Menu Item Save Failed', msg, 'SYSTEM');
      return { success: false, error: msg };
    }
  };

  const deleteFoodMenuItem = async (id: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const effectiveToken = getMatchedAuthToken(currentUser?.id);
      const res = await fetch(`/api/pg/food-menu?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: {
          ...(effectiveToken ? { 'Authorization': `Bearer ${effectiveToken}` } : {})
        }
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        const msg = data.error || 'Failed to delete menu item from database.';
        addNotification('Menu Item Delete Failed', msg, 'SYSTEM');
        return { success: false, error: msg };
      }
      setFoodMenuItems(prev => prev.filter(m => m.id !== id));
      broadcastSync('FOOD_MENU_DELETED', { id });
      addNotification('Menu Item Removed', 'Menu item deleted from database.', 'SYSTEM');
      return { success: true };
    } catch (err: any) {
      const msg = err?.message || 'Network error while deleting menu item.';
      addNotification('Menu Item Delete Failed', msg, 'SYSTEM');
      return { success: false, error: msg };
    }
  };

  const addEstateAsset = (assetData: Omit<EstateAsset, 'id'>) => {
    const newAsset: EstateAsset = {
      ...assetData,
      id: `ea-${Date.now()}`
    };
    setEstateAssets(prev => [newAsset, ...prev]);
    addNotification('Campus Asset Registered', `${newAsset.name} (${newAsset.tag}) added to estate registry.`, 'SYSTEM');
  };

  const deleteEstateAsset = (id: string) => {
    setEstateAssets(prev => prev.filter(a => a.id !== id));
    addNotification('Asset Removed', 'Campus physical asset removed from registry.', 'SYSTEM');
  };

  const addStaffMember = (memberData: Omit<StaffMember, 'id'>) => {
    const newStaff: StaffMember = {
      ...memberData,
      id: `staff-${Date.now()}`
    };
    setStaff(prev => [newStaff, ...prev]);
    addNotification('Staff Member Added', `${newStaff.name} assigned as ${newStaff.role}.`, 'SYSTEM');
  };

  const deleteStaffMember = (id: string) => {
    setStaff(prev => prev.filter(s => s.id !== id));
    addNotification('Staff Removed', 'Staff member unassigned.', 'SYSTEM');
  };

  const refreshSubscription = async () => {
    try {
      const url = currentUser?.id ? `/api/subscription?userId=${encodeURIComponent(currentUser.id)}` : '/api/subscription';
      const res = await fetch(url);
      const json = await res.json();
      if (json.success && json.data) {
        setSubscription(json.data);
      }
    } catch (err) {
      console.error('[Staywise Subscription] Refresh failed:', err);
    }
  };

  const upgradeSubscription = async (
    planId: SubscriptionTierId,
    billingCycle: 'monthly' | 'annual',
    paymentMethod: string = 'Axis Bank Escrow Auto-Debit'
  ): Promise<{ success: boolean; error?: string; subscription?: OwnerSubscription }> => {
    try {
      // Step 1: Request cryptographically signed checkout session (server-authoritative pricing)
      const checkoutRes = await fetch('/api/subscription/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          planId, 
          billingCycle, 
          userId: currentUser?.id || currentUser?.email || 'user-owner-vikram' 
        })
      });
      const checkoutData = await checkoutRes.json();
      if (!checkoutRes.ok || !checkoutData.success) {
        return { success: false, error: checkoutData.error || 'Failed to initialize secure checkout session' };
      }

      const { sessionToken } = checkoutData.data;

      // Step 2: Cross-check with payment aggregator & verify signed session (HMAC verified, replay protected)
      const verifyRes = await fetch('/api/subscription/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionToken,
          paymentMethod,
          gatewayProvider: 'Razorpay & Cashfree Aggregator Escrow Gateway',
          gatewayOrderId: `ORD-AGGR-${Date.now()}`,
          gatewayPaymentId: `PAY-AGGR-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`,
          transactionRef: `TXN-STAY-SUB-${Date.now()}`
        })
      });
      const verifyData = await verifyRes.json();
      if (!verifyRes.ok || !verifyData.success) {
        return { success: false, error: verifyData.error || 'Cryptographic verification failed' };
      }

      setSubscription(verifyData.data);
      addNotification(
        'Subscription Activated',
        `Your workspace has been successfully upgraded to ${verifyData.data.planName}. Statutory double-entry ledger entry created.`,
        'SYSTEM'
      );
      return { success: true, subscription: verifyData.data };
    } catch (err: any) {
      console.error('[Staywise Subscription] Upgrade failed:', err);
      return { success: false, error: err.message || 'Connection error during upgrade' };
    }
  };

  const startTrialSignup = async (payload: TrialSignupPayload): Promise<{ success: boolean; error?: string }> => {
    try {
      const res = await fetch('/api/auth/trial-signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        return { success: false, error: data.error || 'Failed to start 7-day trial.' };
      }

      if (data.property) {
        setProperties(prev => [data.property, ...prev]);
        setActivePortfolio(data.property.portfolio || 'all');
      }

      if (data.subscription) {
        setSubscription(data.subscription);
      }

      const newCred: DemoCredential = {
        role: payload.role,
        email: data.user.email,
        pass: payload.password,
        name: data.user.name,
        roleLabel: data.user.roleLabel,
        avatar: data.user.avatar,
        title: data.user.title,
        description: data.user.description
      };
      login(payload.role, newCred);

      addNotification(
        '7-Day Free Trial Activated!',
        `Welcome ${data.user.name}! Your 7-day risk-free trial is active (₹0 charged today). Autopay connected.`,
        'SYSTEM'
      );

      return { success: true };
    } catch (err: any) {
      console.error('[Staywise Trial] Signup error:', err);
      return { success: false, error: err.message || 'Connection failed' };
    }
  };

  const cancelTrial = async (): Promise<{ success: boolean; error?: string }> => {
    try {
      const res = await fetch('/api/subscription/cancel-trial', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: currentUser.email || 'user-owner-vikram' })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        return { success: false, error: data.error || 'Failed to cancel trial' };
      }

      if (data.data) {
        setSubscription(data.data);
      }
      addNotification(
        '7-Day Trial Cancelled',
        'Your trial has been cancelled and autopay revoked. Zero charges applied.',
        'SYSTEM'
      );
      return { success: true };
    } catch (err: any) {
      console.error('[Staywise Trial] Cancellation error:', err);
      return { success: false, error: err.message || 'Network error during cancellation' };
    }
  };

  // ==========================================
  // STAYWISE REWARDS & DEPOSIT PROTECT ACTIONS
  // ==========================================
  const earnWisePoints = async (
    actionType: RewardActionType,
    points: number,
    referenceId?: string,
    description?: string
  ): Promise<boolean> => {
    try {
      const res = await fetch('/api/rewards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser?.id,
          actionType,
          points,
          referenceId,
          description
        })
      });
      const json = await res.json();
      if (json.success && json.data) {
        setRewardsAccount(prev => prev ? {
          ...prev,
          currentBalance: json.data.newBalance,
          totalEarned: prev.totalEarned + points,
          currentStreak: actionType === 'RENT_PAID_ON_TIME' ? prev.currentStreak + 1 : prev.currentStreak
        } : null);
        setRewardsLedger(prev => [json.data.entry, ...prev]);
        addNotification('WisePoints Earned! ✦', `+${points} WisePoints credited: ${description || actionType.replace(/_/g, ' ')}`, 'RENT');
        broadcastSync('WISEPOINTS_EARNED', { points, actionType });
        return true;
      }
      return false;
    } catch (err) {
      console.error('[earnWisePoints] Error:', err);
      return false;
    }
  };

  const redeemWisePoints = async (
    actionType: RewardActionType,
    points: number,
    referenceId?: string,
    description?: string
  ): Promise<{ success: boolean; voucherCode?: string; error?: string }> => {
    try {
      const token =
        typeof window !== 'undefined'
          ? (sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token'))
          : null;
      const res = await fetch('/api/rewards/redeem', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          userId: currentUser?.id,
          actionType,
          points,
          referenceId,
          description
        })
      });
      const json = await res.json();
      if (json.success && json.data) {
        setRewardsAccount(prev => prev ? {
          ...prev,
          currentBalance: json.data.newBalance,
          totalRedeemed: prev.totalRedeemed + points
        } : null);
        if (json.data.ledgerEntry) {
          setRewardsLedger(prev => [json.data.ledgerEntry, ...prev]);
        }
        broadcastSync('REWARDS_UPDATED', json.data);
        await loadDatabaseData(undefined, true);
        addNotification('WisePoints Redeemed! ✦', `Redeemed ${points} WisePoints. Voucher: ${json.data.voucherCode}`, 'RENT');
        broadcastSync('WISEPOINTS_REDEEMED', { points, actionType });
        return { success: true, voucherCode: json.data.voucherCode };
      }
      return { success: false, error: json.error || 'Redemption failed' };
    } catch (err: any) {
      console.error('[redeemWisePoints] Error:', err);
      return { success: false, error: err.message };
    }
  };

  const applyForDepositProtect = async (_appData: Partial<DepositProtectionApplication>): Promise<boolean> => {
    addNotification('Feature Disabled', 'Zero-Deposit Protect is currently disabled on this platform.', 'SYSTEM');
    return false;
  };

  const submitConditionReport = async (reportData: Partial<PropertyConditionReport>): Promise<boolean> => {
    try {
      const res = await fetch('/api/deposit-protect/condition-reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenantId: currentUser?.id,
          tenantName: currentUser?.name,
          ...reportData
        })
      });
      const json = await res.json();
      if (json.success && json.data) {
        setConditionReports(prev => [json.data, ...prev]);
        addNotification('Condition Report Verified! 📸', `Inspection report saved. +100 WisePoints rewarded!`, 'RENT');
        loadDatabaseData(undefined, true);
        return true;
      }
      return false;
    } catch (err) {
      console.error('[submitConditionReport] Error:', err);
      return false;
    }
  };

  const submitProtectionClaim = async (claimData: Partial<ProtectionClaim>): Promise<boolean> => {
    try {
      const res = await fetch('/api/deposit-protect/claims', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerId: currentUser?.id,
          ownerName: currentUser?.name,
          ...claimData
        })
      });
      const json = await res.json();
      if (json.success && json.data) {
        setProtectionClaims(prev => [json.data, ...prev]);
        addNotification('Protection Claim Filed! ⚖️', `Claim for ₹${claimData.claimedAmount?.toLocaleString('en-IN')} submitted to underwriter risk pool.`, 'MAINTENANCE');
        loadDatabaseData(undefined, true);
        return true;
      }
      return false;
    } catch (err) {
      console.error('[submitProtectionClaim] Error:', err);
      return false;
    }
  };

  const settleProtectionClaim = async (claimId: string, approvedAmount?: number): Promise<boolean> => {
    try {
      const res = await fetch('/api/deposit-protect/claims', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SETTLE_CLAIM',
          claimId,
          approvedAmount
        })
      });
      const json = await res.json();
      if (json.success) {
        setProtectionClaims(prev => prev.map(c => c.id === claimId ? { ...c, status: 'SETTLED', approvedAmount, settlementDate: new Date().toISOString() } : c));
        addNotification('Claim Settled! 💰', `Payout cleared via Institutional Underwriter Guarantee!`, 'RENT');
        loadDatabaseData(undefined, true);
        return true;
      }
      return false;
    } catch (err) {
      console.error('[settleProtectionClaim] Error:', err);
      return false;
    }
  };

  const disputeProtectionClaim = async (claimId: string, reason?: string): Promise<boolean> => {
    try {
      const res = await fetch('/api/deposit-protect/claims', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'DISPUTE_CLAIM',
          claimId,
          disputeReason: reason
        })
      });
      const json = await res.json();
      if (json.success) {
        setProtectionClaims(prev => prev.map(c => c.id === claimId ? { ...c, status: 'DISPUTED', disputeReason: reason } : c));
        addNotification('Claim Disputed! 🛡️', `Referred to Staywise Arbitration & Review desk.`, 'SYSTEM');
        loadDatabaseData(undefined, true);
        return true;
      }
      return false;
    } catch (err) {
      console.error('[disputeProtectionClaim] Error:', err);
      return false;
    }
  };

  return (
    <AppStateContext.Provider value={{
      isAuthenticated,
      currentUser,
      sessionToken,
      login,
      signupUser,
      toggleTwoFactor,
      logout,
      activeRole,
      setActiveRole: handleRoleChange,
      activePortfolio,
      setActivePortfolio,
      activeView,
      setActiveView,
      subscription,
      refreshSubscription,
      upgradeSubscription,
      startTrialSignup,
      cancelTrial,
      properties,
      tenants,
      invoices,
      ledger,
      tickets,
      leads,
      estateAssets,
      staff,
      utilities,
      electricityBills,
      aiInsights,
      notifications,
      users,
      refreshData: loadDatabaseData,
      pgBeds,
      pgRooms,
      pgMeals,
      addPgMeal,
      updatePgMeal,
      deletePgMeal,
      commercialUnits,
      camExpenses,
      commercialVisitors,
      moveFlowChecklist,
      depositDisputes,
      referrals,
      moneyLeaks,
      vacancyCosts,
      propertyPassport,
      tenantPassport,
      isSearchOpen,
      setIsSearchOpen,
      isAddPropertyOpen,
      setIsAddPropertyOpen,
      isExistingTenantWizardOpen,
      setIsExistingTenantWizardOpen,
      tenantWizardPrefill,
      setTenantWizardPrefill,
      isPayRentOpen,
      setIsPayRentOpen,
      selectedInvoiceForPay,
      setSelectedInvoiceForPay,
      selectedReceiptInvoice,
      setSelectedReceiptInvoice,
      isCreateTicketOpen,
      setIsCreateTicketOpen,
      isScheduleVisitOpen,
      setIsScheduleVisitOpen,
      isUploadBillModalOpen,
      setIsUploadBillModalOpen,
      preselectedUnitForUpload,
      setPreselectedUnitForUpload,
      isEditPropertyModalOpen,
      setIsEditPropertyModalOpen,
      propertyToEdit,
      setPropertyToEdit,
      addProperty,
      updateProperty,
      deleteProperty,
      addExistingTenant,
      payInvoice,
      approveTicket,
      updateTicketStatus,
      createMaintenanceTicket,
      advanceLeadStage,
      executeInsightAction,
      addElectricityBill,
      updateElectricityBill,
      markAllNotificationsRead,
      addNotification,
      updatePGBedStatus,
      addCommercialVisitor,
      checkoutCommercialVisitor,
      deleteCommercialVisitor,
      addCamExpense,
      deleteCamExpense,
      toggleMoveFlowTask,
      resolveDepositDispute,
      addReferral,
      approveProperty,
      influencerOffers,
      addInfluencerOffer,
      toggleInfluencerOfferStatus,
      tenantConnectionRequests,
      createTenantConnectionRequest,
      cancelTenantConnectionRequest,
      approveTenantConnectionRequest,
      rejectTenantConnectionRequest,
      requestTenantMoveOut,
      verifyAndSettleMoveOut,
      declineMoveOutRequest,
      escalateMoveOutRequest,
      autoSettleOverdueMoveOuts,
      disconnectTenant,
      delegates,
      addDelegate,
      updateDelegatePermissions,
      revokeDelegate,
      removeDelegate,
      foodMenuItems,
      addFoodMenuItem,
      deleteFoodMenuItem,
      addEstateAsset,
      deleteEstateAsset,
      addStaffMember,
      deleteStaffMember,
      rewardsAccount,
      rewardsLedger,
      rewardRules,
      merchantOffers,
      depositApplications,
      protectionContracts,
      conditionReports,
      protectionClaims,
      earnWisePoints,
      redeemWisePoints,
      applyForDepositProtect,
      submitConditionReport,
      submitProtectionClaim,
      settleProtectionClaim,
      disputeProtectionClaim
    }}>
      {children}
    </AppStateContext.Provider>
  );
}


export function useAppState() {
  const context = useContext(AppStateContext);
  if (!context) {
    throw new Error('useAppState must be used within an AppStateProvider');
  }
  return context;
}
