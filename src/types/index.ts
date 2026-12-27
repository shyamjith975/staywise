/**
 * ============================================================================
 * STAYWISE PLATFORM — CORE DOMAIN TYPE SYSTEM & DATA SCHEMAS
 * ============================================================================
 * This file contains canonical TypeScript definitions for the entire Staywise
 * multi-asset property management platform.
 * 
 * CORE SECTIONS:
 * 1. User Roles & Access Control (Owner, Tenant, Manager, Admin, Vendor, Estate)
 * 2. Property & Asset Models (Residential, PG/Co-Living, Commercial, Luxury Villas)
 * 3. Leases, Tenants & MoveFlow Inspection Data
 * 4. RentFlow Invoices, Sub-meter Electricity & Double-Entry Ledger Entries
 * 5. Maintenance Tickets & Vendor Escrow Payouts
 * 6. Influencer Campaigns, Promo Codes & Referral Commission Models
 * 
 * BACKEND DEVELOPERS:
 * When connecting to a database (PostgreSQL, Supabase, Prisma, etc.), each
 * interface here directly maps to a database table or relational model.
 * ============================================================================
 */

export type UserRole = 
  | 'owner' 
  | 'tenant' 
  | 'manager' 
  | 'vendor' 
  | 'admin'
  | 'estate_manager';

export type PropertyStatus = 
  | 'ACTIVE' 
  | 'VACANT' 
  | 'LISTED' 
  | 'UNDER_MAINTENANCE' 
  | 'OCCUPIED' 
  | 'PARTIALLY_OCCUPIED' 
  | 'RESERVED' 
  | 'ARCHIVED';

export type AssetUniverseCategory = 
  | 'residential' 
  | 'shared_living' 
  | 'commercial' 
  | 'estate';

export type PropertyType = 
  // Residential
  | 'Apartment' 
  | 'Flat' 
  | 'Independent House' 
  | 'Villa' 
  | 'Duplex' 
  | 'Studio' 
  | 'Room' 
  | 'Shared Room' 
  | 'Serviced Apartment' 
  | 'Holiday Home' 
  | 'Vacation Rental' 
  | 'Senior Living' 
  | 'Student Accommodation'
  // Shared / Managed Living
  | 'PG' 
  | 'Hostel' 
  | 'Co-living' 
  | 'Dormitory' 
  | 'Student Housing' 
  | 'Working-Professional Housing' 
  | 'Women\'s PG' 
  | 'Men\'s PG' 
  | 'Family PG'
  // Commercial
  | 'Commercial'
  | 'Commercial Building'
  | 'Office' 
  | 'Office Building' 
  | 'Shop' 
  | 'Retail Space' 
  | 'Showroom' 
  | 'Restaurant Space' 
  | 'Mall Unit' 
  | 'Business Centre' 
  | 'Coworking Space' 
  | 'Clinic' 
  | 'School/Training Centre' 
  | 'Warehouse' 
  | 'Godown' 
  | 'Industrial Unit' 
  | 'Industrial Property'
  | 'Factory' 
  | 'Workshop' 
  | 'Commercial Complex'
  // Large Assets / Estates
  | 'Estate'
  | 'Villa Estate' 
  | 'Farmhouse' 
  | 'Plantation' 
  | 'Agricultural Estate' 
  | 'Holiday Estate' 
  | 'Gated Community' 
  | 'Private Estate' 
  | 'Resort Property' 
  | 'Corporate Campus' 
  | 'Industrial Estate' 
  | 'Business Park' 
  | 'Logistics Park';

export type TenancyType = 
  | 'PG' 
  | 'Flat' 
  | 'Residential' 
  | 'Warehouse' 
  | 'Industrial' 
  | 'Office' 
  | 'Commercial' 
  | 'Villa' 
  | 'Estate'
  | PropertyType;

export interface PropertyUnit {
  id: string;
  propertyId: string;
  unitNumber: string;
  floor: number;
  type: string;
  rentAmount: number;
  depositAmount: number;
  status: 'OCCUPIED' | 'VACANT' | 'UNDER_MAINTENANCE' | 'RESERVED' | 'PARTIALLY_OCCUPIED';
  currentTenantId?: string;
  currentTenantName?: string;
  leaseEnd?: string;
  areaSqFt: number;
  bedrooms: number;
  bathrooms: number;
}

export type RoomSharingType =
  | 'Single'
  | '2-Sharing'
  | '3-Sharing'
  | '4-Sharing'
  | '5-Sharing'
  | '6-Sharing';

export interface PGRoomConfigItem {
  roomNumber: string;
  floor: number;
  sharingType: RoomSharingType;
  rentPerBed: number;
  depositPerBed: number;
  ac?: boolean;
  attachedBath?: boolean;
  foodIncluded?: boolean;
}

export interface Property {
  id: string;
  ownerId?: string;
  name: string;
  type: PropertyType;
  portfolio: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  totalUnits: number;
  occupiedUnits: number;
  activeOccupantsCount?: number;
  totalCapacity?: number;
  occupancyDetailLabel?: string;
  expectedMonthlyRent: number;
  maintenanceFee?: number;
  collectedRent: number;
  pendingRent: number;
  imageUrl: string;
  status: PropertyStatus;
  healthScore: number;
  units: PropertyUnit[];
  amenities: string[];
  verificationStatus?: 'APPROVED' | 'PENDING' | 'REJECTED';
  submittedDocs?: string[];
  parkingConfig?: PropertyParkingConfig;
  pgMealsIncluded?: string[];
  lockInPeriodMonths?: number;
  electricityDiscom?: string;
  electricityTariffPerUnit?: number;
  electricityBillingMode?: 'Sub-meter OCR' | 'Equal Split' | 'Included in Rent' | 'Direct DISCOM Pass-through';
  dgBackupRatePerUnit?: number;
  consumerNumber?: string;
  pgRoomsConfig?: PGRoomConfigItem[];
}

export interface Tenant {
  id: string;
  userId?: string;
  name: string;
  email: string;
  phone: string;
  propertyId: string;
  propertyName: string;
  unitNumber: string;
  monthlyRent: number;
  depositPaid: number;
  depositStatus?: 'PENDING' | 'PAID' | 'REFUNDED';
  depositPaidAt?: string;
  leaseStart: string;
  leaseEnd: string;
  rentDueDate: number; // day of month, e.g. 5
  salaryDate?: number;
  autopayActive: boolean;
  reliabilityScore: number;
  kycVerified: boolean;
  rewardsBalance: number;
  emergencyContact: string;
  status?: 'Active' | 'Pending' | 'Moved Out' | 'Notice';
  tenancyType?: TenancyType;
  hasFood?: boolean;
  depositScheme?: 'ZERO_DEPOSIT_PROTECT' | 'STANDARD_ADVANCE';
  vacatedAt?: string;
  roomSharing?: string;
  roommateGroupId?: string;
  originalUnitRent?: number;
  originalUnitDeposit?: number;
  depositShareAmount?: number;
  depositReimburseToTenantId?: string;
  depositReimburseStatus?: 'NONE' | 'REQUESTED' | 'PAID' | 'REFUND_PENDING' | 'OWNER_REFUNDED_PENDING_ROOMMATE' | 'REFUNDED';
  coTenantId?: string;
  coTenantName?: string;
  coTenantPhone?: string;
  coTenantEmail?: string;
  rentSharePercentage?: number;
  companyName?: string;
  gstin?: string;
  aadhaarNumber?: string;
  panNumber?: string;
  documents?: { id: string; name: string; size?: string; date: string; type?: string; url?: string }[];
}

export type RentStatus = 
  | 'Upcoming' 
  | 'Due' 
  | 'Partially Paid' 
  | 'Paid' 
  | 'Overdue' 
  | 'Failed';

export interface RentInvoice {
  id: string;
  invoiceNumber: string;
  tenantId: string;
  tenantName: string;
  propertyId: string;
  propertyName: string;
  unitNumber: string;
  period: string; // e.g. "October 2026"
  baseRent: number;
  camCharges?: number;
  utilityCharges?: number;
  lateFee?: number;
  totalAmount: number;
  paidAmount: number;
  dueDate: string;
  status: RentStatus;
  paymentMethod?: 'UPI' | 'Bank Transfer' | 'Card' | 'Autopay' | 'FlexPay' | 'Security Deposit Deduction';
  paidDate?: string;
  transactionId?: string;
}

export interface LedgerEntry {
  id: string;
  timestamp: string;
  description: string;
  type: 'DEBIT' | 'CREDIT';
  amount: number;
  account: string;
  entityType: 'RENT' | 'MAINTENANCE' | 'SECURITY_DEPOSIT' | 'SETTLEMENT';
  referenceId: string;
  settlementStatus: 'PENDING' | 'CLEARED' | 'RECONCILED' | 'FLAGGED';
}

export type MaintenancePriority = 'Emergency' | 'High' | 'Medium' | 'Low';
export type MaintenanceStatus = 
  | 'Created' 
  | 'Triaged' 
  | 'Approved' 
  | 'Vendor Assigned' 
  | 'Scheduled'
  | 'In Progress' 
  | 'Completed' 
  | 'Tenant Confirmed' 
  | 'Closed';

export interface MaintenanceTicket {
  id: string;
  ticketNumber: string;
  propertyId: string;
  propertyName: string;
  unitNumber: string;
  tenantName: string;
  category: 'Electrical' | 'Plumbing' | 'AC' | 'Appliance' | 'Cleaning' | 'Structural' | 'Other';
  title: string;
  description: string;
  priority: MaintenancePriority;
  status: MaintenanceStatus;
  estimatedCost: number;
  actualCost?: number;
  requiresOwnerApproval: boolean;
  ownerApproved?: boolean;
  vendorId?: string;
  vendorName?: string;
  createdAt: string;
  scheduledDate?: string;
  completedAt?: string;
  beforePhotoUrl?: string;
  afterPhotoUrl?: string;
}

export interface Lead {
  id: string;
  name: string;
  phone: string;
  email: string;
  preferredArea: string;
  budgetMin: number;
  budgetMax: number;
  moveInUrgency: 'Immediate' | 'Within 15 Days' | 'Next Month';
  scoreCategory: 'Hot' | 'Warm' | 'Cold';
  scoreExplanation: string;
  stage: 'New' | 'Contacted' | 'Qualified' | 'Visit Scheduled' | 'Visited' | 'Interested' | 'Converted';
  propertyInterest: string;
  source: string;
  createdAt: string;
  assignedAgent: string;
  visitDate?: string;
}

export interface EstateAsset {
  id: string;
  name: string;
  tag: string;
  category: 'AC Unit' | 'Generator' | 'Solar System' | 'Water Pump' | 'Smart Locks' | 'CCTV';
  estateName: string;
  purchaseDate: string;
  warrantyUntil: string;
  amcProvider: string;
  lastService: string;
  nextService: string;
  condition: 'Excellent' | 'Good' | 'Needs Service' | 'Critical';
}

export interface StaffMember {
  id: string;
  name: string;
  role: 'Security' | 'Caretaker' | 'Gardener' | 'Housekeeping' | 'Electrician' | 'Manager' | string;
  estateName: string;
  phone: string;
  shift: 'Morning' | 'Evening' | 'Night' | 'Full-time' | string;
  attendanceStatus: 'Present' | 'On Leave' | 'Off Duty' | string;
  monthlySalary: number;
}

export interface UtilityReading {
  id: string;
  utilityType: 'Electricity' | 'Water' | 'Generator Fuel' | 'Solar Grid';
  estateName: string;
  meterNumber: string;
  previousReading: number;
  currentReading: number;
  consumptionUnit: string;
  billAmount: number;
  readingDate: string;
  paymentStatus: 'Paid' | 'Pending';
}

export interface AIInsight {
  id: string;
  category: 'URGENT' | 'FINANCIAL' | 'VACANCY' | 'MAINTENANCE';
  title: string;
  description: string;
  impactAmount?: number;
  actionText: string;
  actionPayload?: string;
}

export interface ElectricityBill {
  id: string;
  propertyId: string;
  propertyName: string;
  unitNumber: string;
  tenantId?: string;
  roommateGroupId?: string;
  sharedWithTenants?: string[];
  billingMonthKey?: string;
  tenantName: string;
  meterNumber: string;
  billingMonth: string;
  previousReading: number;
  currentReading: number;
  unitsConsumed: number;
  ratePerUnit: number;
  fixedCharges: number;
  totalAmount: number;
  dueDate: string;
  status: 'Paid' | 'Due' | 'Overdue';
  discom: string;
  paidDate?: string;
  attachmentName?: string;
  fileSize?: string;
  billDocumentUrl?: string;
  uploadedAt?: string;
  notes?: string;
}

export interface Roommate {
  id: string;
  name: string;
  phone: string;
  email: string;
  splitPercentage: number;
  rentShare: number;
  maintenanceShare?: number;
  depositShare?: number;
  depositReimburseStatus?: 'NONE' | 'REQUESTED' | 'PAID' | 'REFUND_PENDING' | 'OWNER_REFUNDED_PENDING_ROOMMATE' | 'REFUNDED';
  depositReimburseToTenantId?: string;
  roommateGroupId?: string;
  utilityShare: number;
  totalPayable: number;
  status: 'Paid' | 'Pending';
  inviteStatus?: 'Pending' | 'Active';
  isPrimary: boolean;
}

export interface AuthorizedDelegate {
  id: string;
  ownerId?: string;
  name: string;
  email: string;
  phone: string;
  role: 'Accountant' | 'Property Manager' | 'Tax Auditor';
  permissions: string[];
  addedDate?: string;
  invitedAt?: string;
  status: 'Active' | 'Invited' | 'Suspended';
  canWithdrawFunds?: boolean; // STRICT RULE: Must be false for delegates (only verified property owner can withdraw funds)
}

// ----------------------------------------------------
// PG / SHARED LIVING ENGINE (Sections 4-11)
// ----------------------------------------------------
export type PGBedStatus = 
  | 'Available' 
  | 'Occupied' 
  | 'Reserved' 
  | 'Maintenance' 
  | 'Blocked' 
  | 'Notice Given' 
  | 'Cleaning';

export interface PGBed {
  id: string;
  bedCode: string;
  roomId: string;
  propertyId?: string;
  roomNumber: string;
  floor: number;
  sharingType: RoomSharingType | string;
  status: PGBedStatus;
  monthlyRent: number;
  deposit: number;
  tenantId?: string;
  tenantName?: string;
  tenantPhone?: string;
  expectedVacantDate?: string;
  noticeGivenDate?: string;
  ac: boolean;
  attachedBath: boolean;
  foodIncluded: boolean;
  wifiIncluded: boolean;
  laundryIncluded: boolean;
}

export interface PGRoom {
  id: string;
  propertyId: string;
  roomNumber: string;
  floor: number;
  sharingType: RoomSharingType | string;
  beds: PGBed[];
  electricitySplitMethod: 'Equal' | 'Submeter' | 'Room-level';
  submeterReading?: number;
  roomRentTotal: number;
}

export interface PGMealPlan {
  id: string;
  ownerId?: string;
  propertyId?: string;
  date: string;
  mealType: 'Breakfast' | 'Lunch' | 'Dinner' | 'Snacks';
  menu: string;
  vendor: string;
  optedInCount: number;
  costPerMeal: number;
  createdAt?: string;
}

// ----------------------------------------------------
// COMMERCIAL & CAM ENGINE (Sections 12-21)
// ----------------------------------------------------
export interface CommercialUnit {
  id: string;
  propertyId: string;
  unitNumber: string;
  floor: number;
  businessName: string;
  businessType: string;
  areaSqFt: number;
  baseRent: number;
  camRatePerSqFt: number;
  camAmount: number;
  parkingSlots: number;
  lockInPeriodMonths: number;
  noticePeriodMonths: number;
  escalationPercent: number;
  fitOutStatus: 'Not Applicable' | 'In Progress' | 'Electrical & Interiors' | 'Ready for Opening';
  status: 'Occupied' | 'Vacant' | 'Fit-out' | 'Reserved';
}

export interface CAMExpenseItem {
  id: string;
  category: 'Security' | 'Housekeeping' | 'Lift AMC' | 'Generator Diesel' | 'Common Electricity' | 'Water Tanker' | 'Landscaping' | 'Fire Safety';
  monthlyCost: number;
  allocationMethod: 'Area-based' | 'Fixed' | 'Percentage' | 'Custom';
  vendorName: string;
}

export type PropertyExpenseCategory =
  | 'Owner Maintenance'
  | 'Electricity Bill (PG / Common)'
  | 'Repairs & Plumbing'
  | 'Electrical & Wiring'
  | 'Painting & Cleaning'
  | 'Security & Staff Salary'
  | 'Water / Tanker'
  | 'Wi-Fi / Internet'
  | 'Property Tax / Municipal'
  | 'Insurance'
  | 'Other Expense';

export interface PropertyExpense {
  id: string;
  ownerId?: string;
  propertyId: string;
  propertyName: string;
  unitOrRoom?: string;
  category: PropertyExpenseCategory | string;
  title: string;
  vendorName?: string;
  amount: number;
  expenseDate: string;
  paymentMethod: string;
  paidBy: 'Owner' | 'Manager' | 'Admin' | string;
  notes?: string;
  addedById?: string;
  addedByName?: string;
  addedByRole?: string;
  createdAt: string;
}

export interface CommercialVisitor {
  id: string;
  ownerId?: string;
  propertyId?: string;
  visitorName: string;
  hostCompany: string;
  purpose: string;
  vehicleNumber: string;
  checkInTime: string;
  checkOutTime?: string;
  passCode: string;
  status: 'Checked In' | 'Checked Out';
}

export type ParkingVehicleType =
  | 'Bike / 2-Wheeler'
  | 'Car / 4-Wheeler'
  | 'Heavy Vehicle / Truck'
  | 'EV Charging';

export interface ParkingSlot {
  id: string;
  ownerId?: string;
  propertyId: string;
  propertyName?: string;
  slotNumber: string;
  vehicleType: ParkingVehicleType;
  status: 'Vacant' | 'Allocated';
  allocatedTenantId?: string;
  allocatedTenantName?: string;
  allocatedUnitNumber?: string;
  monthlyFee: number;
  notes?: string;
  createdAt?: string;
}

export interface PropertyParkingConfig {
  bikeSlots?: number;
  carSlots?: number;
  heavyVehicleSlots?: number;
  allocationMode?: 'Included in Rent' | 'Paid Add-On' | 'Assigned Per Unit' | 'First Come First Served';
  monthlyFee?: number;
}

export interface CommercialParkingSlot {
  id: string;
  slotNumber: string;
  assignedTenant: string;
  vehicleNumber?: string;
  monthlyFee: number;
  status: 'Allocated' | 'Vacant';
}

// ----------------------------------------------------
// MOVEFLOW, RETENTION & PASSPORTS (Sections 27-35)
// ----------------------------------------------------
export interface MoveFlowChecklistItem {
  id: string;
  title: string;
  category: 'Moving' | 'Cleaning' | 'Utilities' | 'Deposit' | 'Next Home';
  completed: boolean;
  dueDate: string;
  servicePartner?: string;
  cost?: number;
}

export interface DepositSettlementDispute {
  id: string;
  propertyId: string;
  propertyName: string;
  unitOrBed: string;
  tenantName: string;
  depositPaid: number;
  deductions: { id?: string; item?: string; reason?: string; category?: string; amount: number; evidenceUrl?: string; timestamp?: string }[];
  proposedRefund: number;
  disputedAmount: number;
  tenantNotes: string;
  status: 'Pending Review' | 'Disputed' | 'Agreed' | 'Refund Processed' | 'SETTLED_REFUNDED';
  createdAt?: string;
}

export interface TenantReferralItem {
  id: string;
  referrerUserId?: string;
  referrerName?: string;
  referrerRole?: string;
  referralCode: string;
  referredName: string;
  referredEmail?: string;
  referredPhone?: string;
  propertyType: string;
  rewardAmount: number;
  status: 'Pending' | 'Converted' | 'Redeemed' | 'PAID' | 'PENDING_MOVE_IN' | 'Rejected';
  date: string;
}

export interface PropertyPassportData {
  passportId: string;
  propertyId: string;
  propertyName: string;
  digitalIdentityNumber: string;
  establishedYear: number;
  ownershipType: string;
  complianceCertificates: string[];
  maintenanceLogCount: number;
  lifetimeOccupancyRate: number;
  historicalRoi: number;
}

export interface TenantPassportData {
  passportId: string;
  tenantName: string;
  verifiedKyc: boolean;
  trustScore: number;
  onTimePaymentPercent: number;
  stayHistoryCount: number;
  referenceRating: number;
  reusableIdentityCard: string;
}

// ----------------------------------------------------
// INTELLIGENCE, VACANCY & LEAKS (Sections 38-46)
// ----------------------------------------------------
export interface MoneyLeakAlert {
  id: string;
  title: string;
  assetName: string;
  leakCategory: 'High Vacancy' | 'Maintenance Spike' | 'Under-recovered CAM' | 'Unused Parking' | 'Utility Spike' | 'Vendor Overcharge';
  estimatedLoss: number;
  recommendation: string;
  severity: 'High' | 'Medium' | 'Low';
}

export interface VacancyCostReport {
  id: string;
  unitOrBed: string;
  assetName: string;
  assetCategory: AssetUniverseCategory;
  daysVacant: number;
  monthlyRent: number;
  estimatedLostRent: number;
  actionStatus: 'Priced' | 'Cleaning' | 'Marketed' | 'Lead Matched';
}

export interface InfluencerOffer {
  id: string;
  code: string;
  influencerName: string;
  influencerHandle?: string;
  commissionType: 'PERCENTAGE' | 'FLAT';
  commissionValue: number;
  audienceOffer: string;
  targetAudience: 'Tenants' | 'Landlords' | 'Both';
  signupsCount: number;
  totalCommissionPaid: number;
  status: 'ACTIVE' | 'PAUSED' | 'EXPIRED';
  createdAt: string;
}

// ----------------------------------------------------
// OWNER SUBSCRIPTION & ANTI-TAMPER SECURITY (Sections 47-50)
// ----------------------------------------------------
export type SubscriptionTierId = 'starter' | 'growth_pro' | 'enterprise';

export interface SubscriptionPlan {
  id: SubscriptionTierId;
  name: string;
  tagline: string;
  monthlyPrice: number;
  annualPrice: number;
  maxUnits: number;
  maxBuildings?: number;
  maxRooms?: number;
  badge?: string;
  popular?: boolean;
  features: string[];
}

export interface SubscriptionInvoice {
  invoiceId: string;
  date: string;
  amount: number;
  currency: string;
  planId: SubscriptionTierId;
  planName: string;
  billingCycle: 'monthly' | 'annual';
  txnId: string;
  paymentMethod: string;
  status: 'PAID' | 'PENDING' | 'FAILED';
  gstin?: string;
  taxAmount: number;
  downloadUrl?: string;
}

export interface OwnerSubscription {
  id: string;
  userId: string;
  ownerName: string;
  entityName: string;
  planId: SubscriptionTierId;
  planName: string;
  status: 'ACTIVE' | 'EXPIRED' | 'TRIAL' | 'PAST_DUE' | 'CANCELLED';
  billingCycle: 'monthly' | 'annual';
  startDate: string;        // e.g. "2026-10-01"
  endDate: string;          // e.g. "2027-10-01"
  daysRemaining: number;
  amount: number;
  currency: string;
  maxUnits: number;
  currentUnits: number;
  paymentMethod: string;
  lastPaymentTxnId: string;
  lastPaymentDate: string;
  autoRenew: boolean;
  gstin?: string;
  tamperProofHash: string;  // SHA256 of immutable subscription parameters to prevent DB manipulation
  history: SubscriptionInvoice[];
  // 7-Day Free Trial & Autopay Fields
  isTrial?: boolean;
  trialDaysRemaining?: number;
  trialEndsAt?: string;
  canCancelBefore?: string;
  autopayConnected?: boolean;
  autopayMethod?: 'CARD' | 'BANK_MANDATE' | 'UPI' | 'NET_BANKING';
  autopayMaskedDetails?: string;
  firstChargeAmount?: number;
  firstChargeDate?: string;
}

export interface SignedCheckoutSession {
  sessionId: string;
  sessionToken: string;
  userId: string;
  planId: SubscriptionTierId;
  planName: string;
  billingCycle: 'monthly' | 'annual';
  authoritativeAmount: number;
  currency: string;
  nonce: string;
  createdAt: number;
  expiresAt: number;
  signature: string;
}

export interface TrialSignupPayload {
  name: string;
  email: string;
  password: string;
  phone: string;
  role: 'owner' | 'estate_manager';
  portfolioName: string;
  city: string;
  planId: SubscriptionTierId;
  billingCycle: 'monthly' | 'annual';
  autopayMethod: 'CARD' | 'BANK_MANDATE';
  cardDetails?: {
    holderName: string;
    cardNumberMasked: string;
    expiry: string;
    cardBrand?: string;
  };
  bankDetails?: {
    accountHolder: string;
    bankName: string;
    accountNumberMasked: string;
    ifsc: string;
    mandateType?: 'E_NACH' | 'UPI_MANDATE';
  };
}

export interface TenantConnectionRequest {
  id: string;
  tenantUserId: string;
  tenantName: string;
  tenantEmail: string;
  tenantPhone: string;
  ownerId?: string;
  ownerCode?: string;
  ownerEmail?: string;
  ownerPhone?: string;
  propertyId?: string;
  propertyName?: string;
  unitNumber: string;
  monthlyRent: number;
  depositAmount: number;
  leaseStartDate: string;
  status: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'MOVE_OUT_PENDING' | 'MOVED_OUT';
  createdAt: string;
  moveOutDate?: string;
  moveOutReason?: string;
  moveOutRequestedAt?: string;
  moveOutDeadlineAt?: string;
  moveOutDisputeStatus?: 'NONE' | 'ESCALATED' | 'RESOLVED';
  refundTxnRef?: string;
  refundSettledAt?: string;
  refundDestination?: string;
  settledBy?: 'OWNER_INSTANT' | 'ADMIN_ESCROW_RESOLUTION' | 'AUTO_SLA_EXPIRY';
  inspectionNotes?: string;
  depositSettledAmount?: number;
  tenancyType?: TenancyType;
  depositScheme?: 'ZERO_DEPOSIT_PROTECT' | 'STANDARD_ADVANCE';
  includeFoodPlan?: boolean;
  hasFood?: boolean;
  aadhaarNumber?: string;
  panNumber?: string;
  ekycVerified?: boolean;
  documents?: { id: string; name: string; size?: string; date: string; type?: string; url?: string }[];
  agreementUrl?: string;
  roomSharing?: string;
  coTenantName?: string;
  coTenantPhone?: string;
  coTenantEmail?: string;
}

export interface FoodMenuItem {
  id: string;
  ownerId?: string;
  propertyId?: string;
  category?: string;
  dayOfWeek?: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday' | 'Daily';
  mealType: 'Breakfast' | 'Lunch' | 'Dinner' | 'Snacks';
  menu?: string;
  name?: string;
  dietaryType?: 'Veg' | 'Non-Veg' | 'Jain' | 'Vegan';
  dietaryTag?: string;
  costPerMeal?: number;
  price?: number;
  vendor?: string;
  availableTimings?: string;
  description?: string;
  createdAt?: string;
}

// ----------------------------------------------------
// STAYWISE REWARDS (WISEPOINTS) — SECTIONS 51-54
// ----------------------------------------------------
export type RewardTier = 'SILVER' | 'GOLD' | 'PLATINUM';

export interface RewardsAccount {
  userId: string;
  userName?: string;
  userRole?: UserRole;
  totalEarned: number;
  totalRedeemed: number;
  currentBalance: number;
  pendingPoints: number;
  currentStreak: number;
  tier: RewardTier;
  updatedAt: string;
}

export type RewardActionType = 
  | 'RENT_PAID_ON_TIME'
  | 'MOVE_IN_INSPECTION_COMPLETED'
  | 'LEASE_RENEWAL'
  | 'REFERRAL_COMPLETED'
  | 'ANNUAL_STREAK_BONUS'
  | 'MERCHANT_PURCHASE'
  | 'DEPOSIT_PROTECT_BONUS'
  | 'REDEMPTION_RENT_CREDIT'
  | 'REDEMPTION_HOME_SERVICE'
  | 'REDEMPTION_MERCHANT_VOUCHER'
  | 'REDEMPTION_DEPOSIT_PROTECT_FEE'
  | 'POINTS_REVERSED'
  | 'POINTS_EXPIRED';

export interface RewardsLedgerEntry {
  id: string;
  userId: string;
  actionType: RewardActionType;
  points: number; // Positive for earned, negative for redeemed
  pointsType: 'EARNED' | 'REDEEMED' | 'REVERSED' | 'PENDING';
  referenceId?: string; // invoiceId, contractId, referralId, etc.
  referenceType?: 'INVOICE' | 'INSPECTION' | 'LEASE' | 'REFERRAL' | 'VOUCHER' | 'CLAIM';
  description: string;
  financialCost: number; // Cost in INR to platform/merchant
  createdAt: string;
}

export interface RewardRule {
  id: string;
  ruleCode: string;
  name: string;
  description: string;
  pointsAwarded: number;
  isActive: boolean;
  category: 'RENT' | 'TENANCY' | 'COMMUNITY' | 'MERCHANT' | 'LOYALTY';
  monthlyCap: number;
  partnerFunded: boolean;
}

export interface MerchantOffer {
  id: string;
  partnerName: string;
  category: 'Dining' | 'Fitness' | 'Home Services' | 'Groceries' | 'Furnishing' | 'Lifestyle';
  offerTitle: string;
  discountDescription: string;
  pointsRequired: number;
  voucherCode: string;
  imageUrl?: string;
  terms: string;
  isActive: boolean;
  expiryDate?: string;
}

// ----------------------------------------------------
// STAYWISE DEPOSIT PROTECT (ZERO-DEPOSIT) — SECTIONS 55-60
// ----------------------------------------------------
export type ProtectionApplicationStatus = 
  | 'PENDING_ASSESSMENT' 
  | 'APPROVED' 
  | 'REJECTED' 
  | 'CONSENTED' 
  | 'ACTIVE';

export type ProtectionContractStatus = 
  | 'PENDING_CONSENT'
  | 'ACTIVE'
  | 'EXPIRED'
  | 'CLAIM_PENDING'
  | 'SETTLED'
  | 'CANCELLED';

export interface DepositProtectionApplication {
  id: string;
  tenantId: string;
  tenantName: string;
  tenantEmail?: string;
  tenantPhone?: string;
  ownerId: string;
  ownerName?: string;
  propertyId: string;
  propertyName: string;
  unitNumber: string;
  monthlyRent: number;
  traditionalDepositAmount: number; // e.g. ₹60,000
  monthlyFee: number; // e.g. ₹750/mo
  coverageLimit: number; // e.g. ₹1,00,000
  riskScore: number; // 0-100 (e.g. 88)
  eligibilityStatus: 'ELIGIBLE' | 'REQUIRES_CO_SIGNER' | 'INELIGIBLE';
  status: ProtectionApplicationStatus;
  disclosuresAccepted: boolean;
  partnerProvider: string; // e.g. 'Staywise Partner Guarantee / Institutional Underwriter'
  createdAt: string;
  updatedAt: string;
}

export interface ProtectionContract {
  id: string;
  applicationId: string;
  policyNumber: string;
  tenantId: string;
  tenantName: string;
  ownerId: string;
  ownerName: string;
  propertyId: string;
  propertyName: string;
  unitNumber: string;
  coverageLimit: number; // e.g. ₹1,00,000
  monthlyFee: number; // e.g. ₹750/mo
  startDate: string;
  endDate: string;
  status: ProtectionContractStatus;
  partnerName: string;
  certificateUrl?: string;
  coveredRisks: string[];
  exclusions: string[];
  createdAt: string;
}

export interface ConditionReportItem {
  id: string;
  area: string; // 'Living Room', 'Kitchen', 'Master Bedroom', 'Bathroom', 'Balcony'
  item: string; // 'Walls & Paint', 'Fixtures & Switches', 'Flooring & Tiles', 'Air Conditioner', 'Windows & Glass'
  condition: 'EXCELLENT' | 'GOOD' | 'FAIR' | 'DAMAGED';
  notes: string;
  photoUrl?: string;
}

export interface PropertyConditionReport {
  id: string;
  contractId?: string;
  propertyId: string;
  propertyName: string;
  unitNumber: string;
  tenantId: string;
  tenantName: string;
  reportType: 'MOVE_IN' | 'MOVE_OUT';
  inspectionDate: string;
  overallCondition: 'Pristine' | 'Satisfactory' | 'Needs Attention' | 'Severe Damage';
  items: ConditionReportItem[];
  photos: string[];
  notes: string;
  verifiedBy: string;
  status: 'SUBMITTED' | 'VERIFIED' | 'DISPUTED';
  createdAt: string;
}

export type ClaimType = 'UNPAID_RENT' | 'TENANT_DAMAGE' | 'PAINTING_CLEANING' | 'COMBINED';
export type ClaimStatus = 'FILED' | 'UNDER_REVIEW' | 'TENANT_REVIEW' | 'APPROVED' | 'DISPUTED' | 'SETTLED' | 'REJECTED';

export interface ProtectionClaim {
  id: string;
  contractId: string;
  policyNumber: string;
  propertyId: string;
  propertyName: string;
  unitNumber: string;
  ownerId: string;
  ownerName: string;
  tenantId: string;
  tenantName: string;
  claimType: ClaimType;
  claimedAmount: number;
  approvedAmount?: number;
  deductible: number;
  description: string;
  evidenceUrls: string[];
  status: ClaimStatus;
  disputeReason?: string;
  settlementDate?: string;
  settlementTxnId?: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  ownerId: string;
  tenantId: string;
  propertyId?: string;
  senderId: string;
  senderRole: UserRole;
  senderName: string;
  message: string;
  attachmentName?: string;
  createdAt: string;
}





