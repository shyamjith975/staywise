'use client';

import React, { useState, useEffect } from 'react';
import { useAppState } from '../../../context/AppStateContext';
import { PropertyType, PGRoomConfigItem, RoomSharingType } from '../../../types';
import { getPlanLimits } from '../../../lib/security/planLimits';
import { 
  X, 
  MapPin, 
  IndianRupee, 
  CheckCircle,
  Home,
  BedDouble,
  Briefcase,
  Truck,
  ArrowLeft,
  ArrowRight,
  Sparkles,
  Upload,
  Check,
  ShieldCheck,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Navigation,
  Lock,
  RotateCcw,
  Save,
  CheckCircle2,
  Zap,
  Trees,
  FileText,
  Plus,
  Trash2
} from 'lucide-react';

interface AssetTypeOption {
  type: PropertyType;
  label: string;
  category: 'shared_living' | 'residential' | 'commercial' | 'industrial' | 'estate';
  tagline: string;
  description: string;
  icon: React.ReactNode;
}

const ASSET_TYPES: AssetTypeOption[] = [
  { 
    type: 'PG', 
    label: 'PG / Co-Living', 
    category: 'shared_living', 
    tagline: 'Students & professionals', 
    description: 'Bed-level inventory, meals, cleaning & curfews',
    icon: <BedDouble className="h-5 w-5 text-[#171717]" />
  },
  { 
    type: 'Flat', 
    label: 'Flat / Apartment', 
    category: 'residential', 
    tagline: 'Rent the whole-unit', 
    description: 'Gated society flats, single units & multi-unit complexes',
    icon: <Home className="h-5 w-5 text-[#171717]" />
  },
  { 
    type: 'Warehouse', 
    label: 'Warehouse / Industrial', 
    category: 'industrial', 
    tagline: 'Storage, logistics & clear height', 
    description: 'Heavy duty floor, loading bays & industrial power',
    icon: <Truck className="h-5 w-5 text-[#171717]" />
  },
  { 
    type: 'Commercial', 
    label: 'Commercial / Office', 
    category: 'commercial', 
    tagline: 'Offices, retail & tech parks', 
    description: 'Workstations, CAM charges, HVAC & corporate leases',
    icon: <Briefcase className="h-5 w-5 text-[#171717]" />
  }
  // Phase 2: Farmhouse / Agri Estate & Villa / Vacation Home temporarily hidden
];

const LOCAL_STORAGE_KEY = 'staywise_onboarding_draft_v2';

export default function AddPropertyModal() {
  const { isAddPropertyOpen, setIsAddPropertyOpen, addProperty, addNotification, currentUser, activePortfolio, properties, pgRooms, subscription } = useAppState();

  // Wizard Step
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [draftSavedToast, setDraftSavedToast] = useState(false);
  const [savedDraftInfo, setSavedDraftInfo] = useState<{
    propertyName: string;
    currentStep: 1 | 2 | 3 | 4 | 5 | 6;
    selectedAssetType: string;
    updatedAtTime: string;
    rawDraft: any;
  } | null>(null);
  const [isDraftExplicitlySaved, setIsDraftExplicitlySaved] = useState(false);

  // Field validation tracking
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [validationError, setValidationError] = useState<string | null>(null);

  // Clear specific field error on user interaction
  const clearFieldError = (fieldName: string) => {
    setFieldErrors(prev => {
      if (!prev[fieldName]) return prev;
      const next = { ...prev };
      delete next[fieldName];
      return next;
    });
    if (validationError) setValidationError(null);
  };

  // STEP 1: BASICS (Common)
  const [selectedAsset, setSelectedAsset] = useState<AssetTypeOption>(ASSET_TYPES[0]);
  const [propertyName, setPropertyName] = useState('');
  const [addressSearch, setAddressSearch] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [pincode, setPincode] = useState('');
  const [addressProofFile1, setAddressProofFile1] = useState<string | null>(null);
  const [mapPinCoords, setMapPinCoords] = useState<{ x: number; y: number }>({ x: 50, y: 46 });

  // Property-Specific Electricity & Utility Rules (Multi-State & Multi-City Support — Default: KSEB Kerala)
  const [propElectricityDiscom, setPropElectricityDiscom] = useState('KSEB Kerala');
  const [propElectricityTariff, setPropElectricityTariff] = useState<string | number>('6.8');
  const [propElectricityBillingMode, setPropElectricityBillingMode] = useState<'Sub-meter OCR' | 'Equal Split' | 'Included in Rent' | 'Direct DISCOM Pass-through'>('Sub-meter OCR');
  const [propDgBackupRate, setPropDgBackupRate] = useState<string | number>('24.0');
  const [propConsumerNumber, setPropConsumerNumber] = useState('');

  // STEP 2 & BEYOND: ASSET-SPECIFIC FIELDS (All clean without default hardcoded values)

  // === A. PG / HOSTEL SPECIFIC ===
  const [pgFloors, setPgFloors] = useState<string | number>('');
  const [pgRoomsPerFloor, setPgRoomsPerFloor] = useState<string | number>('');
  const [pgSharingType, setPgSharingType] = useState<RoomSharingType>('2-Sharing');
  const [pgRentPerBed, setPgRentPerBed] = useState<string | number>('');
  const [pgDepositPerBed, setPgDepositPerBed] = useState<string | number>('');
  const [pgRoomsConfig, setPgRoomsConfig] = useState<PGRoomConfigItem[]>([]);
  const [pgGenderPolicy, setPgGenderPolicy] = useState<'Male Only' | 'Female Only' | 'Unisex / Co-ed'>('Unisex / Co-ed');
  const [pgElectricityBilling, setPgElectricityBilling] = useState<'Sub-meter OCR' | 'Equal Split' | 'Included in Rent'>('Sub-meter OCR');
  const [pgRoomAmenities, setPgRoomAmenities] = useState<string[]>([]);
  const [pgBuildingAmenities, setPgBuildingAmenities] = useState<string[]>([]);
  const [pgCleaningFreq, setPgCleaningFreq] = useState<'Daily' | 'Weekly' | 'Bi-weekly'>('Daily');
  const [pgMealsIncluded, setPgMealsIncluded] = useState<string[]>([]);
  const [pgLaundryProvided, setPgLaundryProvided] = useState(false);
  const [pgLifestyleRules, setPgLifestyleRules] = useState<string[]>([]);
  const [pgGuestCurfew, setPgGuestCurfew] = useState<string>('');
  const [pgGateClosingTime, setPgGateClosingTime] = useState<string>('');

  // === B. FLAT / APARTMENT SPECIFIC ===
  const [flatUnitsCount, setFlatUnitsCount] = useState<string | number>(1);
  const [flatBhkType, setFlatBhkType] = useState('2 BHK');
  const [flatUnitNumber, setFlatUnitNumber] = useState('');
  const [flatFloorNumber, setFlatFloorNumber] = useState<string | number>('');
  const [flatAreaSqFt, setFlatAreaSqFt] = useState<string | number>('');
  const [flatMonthlyRent, setFlatMonthlyRent] = useState<string | number>('');
  const [flatSecurityDeposit, setFlatSecurityDeposit] = useState<string | number>('');
  const [flatMaintenanceFee, setFlatMaintenanceFee] = useState<string | number>('');
  const [flatFurnishing, setFlatFurnishing] = useState<'Fully Furnished' | 'Semi-Furnished' | 'Unfurnished'>('Semi-Furnished');
  const [flatFittings, setFlatFittings] = useState<string[]>([]);
  const [flatSocietyAmenities, setFlatSocietyAmenities] = useState<string[]>([]);
  const [flatTenantPreference, setFlatTenantPreference] = useState<'Family Preferred' | 'Bachelors Allowed' | 'Any Welcome'>('Any Welcome');
  const [flatPetPolicy, setFlatPetPolicy] = useState<'Pets Allowed' | 'No Pets' | 'Small Pets Only'>('Pets Allowed');
  const [flatQuietHours, setFlatQuietHours] = useState('');
  const [flatMoveInRule, setFlatMoveInRule] = useState('');

  // Multi-floor & multi-room builder for Flat / Apartment / Commercial / Office / Warehouse / Villa
  const [unitBuilderFloors, setUnitBuilderFloors] = useState<string | number>('1');
  const [unitBuilderRoomsPerFloor, setUnitBuilderRoomsPerFloor] = useState<string | number>('1');
  const [unitRoomsConfig, setUnitRoomsConfig] = useState<Array<{
    unitNumber: string;
    floor: number;
    type: string;
    rentAmount: number;
    depositAmount: number;
  }>>([]);

  // Compute live plan quota (Admin & demo account unlimited)
  const isUnlimitedActor =
    currentUser?.role === 'admin' ||
    currentUser?.id === 'user-owner-vikram' ||
    currentUser?.email === 'owner@staywise.com';
  const planLimits = isUnlimitedActor
    ? { maxBuildings: 999999, maxRooms: 999999, isUnlimited: true, label: 'Unlimited Buildings • Unlimited Rooms' }
    : getPlanLimits(subscription?.planId || 'starter');
  const ownerPropsForQuota = properties.filter(p => p.ownerId === currentUser?.id);
  const ownerPropIdSetQuota = new Set(ownerPropsForQuota.map(p => p.id));
  const usedBuildingsCount = ownerPropsForQuota.length;
  const usedRoomsCount =
    pgRooms.filter(r => ownerPropIdSetQuota.has(r.propertyId)).length +
    ownerPropsForQuota.reduce((sum, p) => {
      const pt = String(p.type || '').toLowerCase();
      if (pt.includes('pg') || pt.includes('hostel') || pt.includes('co-living') || pt.includes('coliving') || pt.includes('dorm')) {
        return sum;
      }
      return sum + (Array.isArray(p.units) && p.units.length > 0 ? p.units.length : Math.max(1, Number(p.totalUnits) || 1));
    }, 0);
  const remainingRoomsAllowance = planLimits.isUnlimited ? 999999 : Math.max(0, planLimits.maxRooms - usedRoomsCount);

  // === C. WAREHOUSE / INDUSTRIAL SPECIFIC ===
  const [whUnitsCount, setWhUnitsCount] = useState<string | number>(1);
  const [whMonthlyRent, setWhMonthlyRent] = useState<string | number>('');
  const [whSecurityDeposit, setWhSecurityDeposit] = useState<string | number>('');
  const [whMaintenanceFee, setWhMaintenanceFee] = useState<string | number>('');
  const [whCarpetAreaSqFt, setWhCarpetAreaSqFt] = useState<string | number>('');
  const [whClearHeightFt, setWhClearHeightFt] = useState<string | number>('');
  const [whFlooringType, setWhFlooringType] = useState('FM2 Heavy Duty Laser Screed (5T/sq.m)');
  const [whLoadingDocks, setWhLoadingDocks] = useState<string | number>('');
  const [whBaseRentSqFt, setWhBaseRentSqFt] = useState<string | number>('');
  const [whSecurityDepositMonths, setWhSecurityDepositMonths] = useState<string | number>('');
  const [whLockInMonths, setWhLockInMonths] = useState<string | number>('');
  const [whEscalationPercent, setWhEscalationPercent] = useState<string | number>('');
  const [whPowerKva, setWhPowerKva] = useState<string | number>('');
  const [whInfrastructure, setWhInfrastructure] = useState<string[]>([]);
  const [whCampusAmenities, setWhCampusAmenities] = useState<string[]>([]);
  const [whOperationsRule, setWhOperationsRule] = useState<'24/7/365 Unrestricted Entry' | 'Standard Freight Timings'>('24/7/365 Unrestricted Entry');
  const [whHazmatPolicy, setWhHazmatPolicy] = useState<'Non-Hazardous Goods Only' | 'Class A Hazmat Approved'>('Non-Hazardous Goods Only');
  const [whCamRateSqFt, setWhCamRateSqFt] = useState<string | number>('');

  // === D. COMMERCIAL / OFFICE SPECIFIC ===
  const [commUnitsCount, setCommUnitsCount] = useState<string | number>(1);
  const [commMonthlyRent, setCommMonthlyRent] = useState<string | number>('');
  const [commSecurityDeposit, setCommSecurityDeposit] = useState<string | number>('');
  const [commMaintenanceFee, setCommMaintenanceFee] = useState<string | number>('');
  const [commCarpetSqFt, setCommCarpetSqFt] = useState<string | number>('');
  const [commSuperBuiltUpSqFt, setCommSuperBuiltUpSqFt] = useState<string | number>('');
  const [commFitOutStatus, setCommFitOutStatus] = useState<'Plug & Play Furnished' | 'Warm Shell' | 'Bare Shell'>('Plug & Play Furnished');
  const [commWorkstations, setCommWorkstations] = useState<string | number>('');
  const [commMeetingRooms, setCommMeetingRooms] = useState<string | number>('');
  const [commBaseRentSqFt, setCommBaseRentSqFt] = useState<string | number>('');
  const [commCamSqFt, setCommCamSqFt] = useState<string | number>('');
  const [commCarBays, setCommCarBays] = useState<string | number>('');
  const [commTwoWheelerBays, setCommTwoWheelerBays] = useState<string | number>('');
  const [commLockInMonths, setCommLockInMonths] = useState<string | number>('');
  const [commFeatures, setCommFeatures] = useState<string[]>([]);
  const [commCampusAmenities, setCommCampusAmenities] = useState<string[]>([]);
  const [commOperatingHours, setCommOperatingHours] = useState<'24/7 ITeS Access Allowed' | 'Standard 8 AM - 9 PM'>('24/7 ITeS Access Allowed');

  // === E. VILLA / VACATION HOME SPECIFIC ===
  const [villaBedrooms, setVillaBedrooms] = useState<string | number>('');
  const [villaBuiltUpSqFt, setVillaBuiltUpSqFt] = useState<string | number>('');
  const [villaPlotSqFt, setVillaPlotSqFt] = useState<string | number>('');
  const [villaMonthlyRent, setVillaMonthlyRent] = useState<string | number>('');
  const [villaSecurityDeposit, setVillaSecurityDeposit] = useState<string | number>('');
  const [villaStaffBudget, setVillaStaffBudget] = useState<string | number>('');
  const [villaLuxuryAmenities, setVillaLuxuryAmenities] = useState<string[]>([]);
  const [villaServices, setVillaServices] = useState<string[]>([]);
  const [villaMaxGuests, setVillaMaxGuests] = useState<string | number>('');
  const [villaQuietHours, setVillaQuietHours] = useState('');

  // STEP 6: PREVIEW & PUBLISH / AADHAAR KYC & MANDATORY PROPERTY PROOF
  const [isKycVerified, setIsKycVerified] = useState(false);
  const [kycMethod, setKycMethod] = useState<'digilocker' | 'manual' | null>(null);
  const [isVerifyingDigiLocker, setIsVerifyingDigiLocker] = useState(false);
  const [expandedSection, setExpandedSection] = useState<'basics' | 'inventory' | 'amenities' | 'rules' | null>('basics');

  // Mandatory Property Proof Document State
  const [propertyProofFile, setPropertyProofFile] = useState<File | null>(null);
  const [propertyProofType, setPropertyProofType] = useState('Electricity Bill / Discom Sanction');
  const [propertyProofName, setPropertyProofName] = useState('');

  // Parking Configuration (All property types — synced to SQLite parking_slots)
  const [parkingBikeSlots, setParkingBikeSlots] = useState<string | number>('');
  const [parkingCarSlots, setParkingCarSlots] = useState<string | number>('');
  const [parkingHeavySlots, setParkingHeavySlots] = useState<string | number>('');
  const [parkingAllocationMode, setParkingAllocationMode] = useState<'Included in Rent' | 'Paid Add-On' | 'Assigned Per Unit' | 'First Come First Served'>('Assigned Per Unit');
  const [parkingMonthlyFee, setParkingMonthlyFee] = useState<string | number>('');

  // Reset all fields back to completely clean initial state (NO DEFAULT MOCK NUMBERS)
  const resetToInitialDefaults = () => {
    setCurrentStep(1);
    setSelectedAsset(ASSET_TYPES[0]);
    setPropertyName('');
    setAddressSearch('');
    setCity('');
    setState('');
    setPincode('');
    setAddressProofFile1(null);
    setPropertyProofFile(null);
    setPropertyProofType('Electricity Bill / Discom Sanction');
    setPropertyProofName('');
    setMapPinCoords({ x: 50, y: 46 });
    setPropElectricityDiscom('KSEB Kerala');
    setPropElectricityTariff('6.8');
    setPropElectricityBillingMode('Sub-meter OCR');
    setPropDgBackupRate('24.0');
    setPropConsumerNumber('');
    setFieldErrors({});
    setValidationError(null);

    // PG
    setPgFloors('');
    setPgRoomsPerFloor('');
    setPgSharingType('2-Sharing');
    setPgRentPerBed('');
    setPgDepositPerBed('');
    setPgRoomsConfig([]);
    setPgGenderPolicy('Unisex / Co-ed');
    setPgElectricityBilling('Sub-meter OCR');
    setPgRoomAmenities([]);
    setPgBuildingAmenities([]);
    setPgCleaningFreq('Daily');
    setPgMealsIncluded([]);
    setPgLaundryProvided(false);
    setPgLifestyleRules([]);
    setPgGuestCurfew('');
    setPgGateClosingTime('');

    // Flat
    setFlatUnitsCount(1);
    setFlatBhkType('2 BHK');
    setUnitRoomsConfig([]);
    setParkingBikeSlots('');
    setParkingCarSlots('');
    setParkingHeavySlots('');
    setParkingMonthlyFee('');
    setFlatUnitNumber('');
    setFlatFloorNumber('');
    setFlatAreaSqFt('');
    setFlatMonthlyRent('');
    setFlatSecurityDeposit('');
    setFlatMaintenanceFee('');
    setFlatFurnishing('Semi-Furnished');
    setFlatFittings([]);
    setFlatSocietyAmenities([]);
    setFlatTenantPreference('Any Welcome');
    setFlatPetPolicy('Pets Allowed');
    setFlatQuietHours('');
    setFlatMoveInRule('');

    // Warehouse
    setWhUnitsCount(1);
    setWhMonthlyRent('');
    setWhSecurityDeposit('');
    setWhMaintenanceFee('');
    setWhCarpetAreaSqFt('');
    setWhClearHeightFt('');
    setWhFlooringType('FM2 Heavy Duty Laser Screed (5T/sq.m)');
    setWhLoadingDocks('');
    setWhBaseRentSqFt('');
    setWhSecurityDepositMonths('');
    setWhLockInMonths('');
    setWhEscalationPercent('');
    setWhPowerKva('');
    setWhInfrastructure([]);
    setWhCampusAmenities([]);
    setWhOperationsRule('24/7/365 Unrestricted Entry');
    setWhHazmatPolicy('Non-Hazardous Goods Only');
    setWhCamRateSqFt('');
    setParkingBikeSlots('');
    setParkingCarSlots('');
    setParkingHeavySlots('');
    setParkingAllocationMode('Assigned Per Unit');
    setParkingMonthlyFee('');

    // Commercial
    setCommUnitsCount(1);
    setCommMonthlyRent('');
    setCommSecurityDeposit('');
    setCommMaintenanceFee('');
    setCommCarpetSqFt('');
    setCommSuperBuiltUpSqFt('');
    setCommFitOutStatus('Plug & Play Furnished');
    setCommWorkstations('');
    setCommMeetingRooms('');
    setCommBaseRentSqFt('');
    setCommCamSqFt('');
    setCommCarBays('');
    setCommTwoWheelerBays('');
    setCommLockInMonths('');
    setCommFeatures([]);
    setCommCampusAmenities([]);
    setCommOperatingHours('24/7 ITeS Access Allowed');

    // Villa
    setVillaBedrooms('');
    setVillaBuiltUpSqFt('');
    setVillaPlotSqFt('');
    setVillaMonthlyRent('');
    setVillaSecurityDeposit('');
    setVillaStaffBudget('');
    setVillaLuxuryAmenities([]);
    setVillaServices([]);
    setVillaMaxGuests('');
    setVillaQuietHours('');

    // KYC
    setIsKycVerified(false);
    setKycMethod(null);
    setIsDraftExplicitlySaved(false);
  };

  // Inspect LocalStorage for explicitly saved draft on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.isExplicitlySaved) {
          setSavedDraftInfo({
            propertyName: parsed.propertyName || 'Untitled Property',
            currentStep: (parsed.currentStep as any) || 1,
            selectedAssetType: parsed.selectedAssetType || 'PG',
            updatedAtTime: parsed.updatedAt ? new Date(parsed.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Recently',
            rawDraft: parsed
          });
        }
      }
    } catch {
      // Ignore localStorage errors
    }
    // Always start at Step 1 initially
    setCurrentStep(1);
  }, []);

  // When modal is reopened, ensure starting at step 1 if not explicitly saved
  useEffect(() => {
    if (isAddPropertyOpen && !isDraftExplicitlySaved) {
      setCurrentStep(1);
    }
  }, [isAddPropertyOpen, isDraftExplicitlySaved]);

  // Save Draft to LocalStorage explicitly
  const handleSaveDraft = () => {
    try {
      const draftData = {
        isExplicitlySaved: true,
        selectedAssetType: selectedAsset.type,
        propertyName,
        addressSearch,
        city,
        state,
        pincode,
        currentStep,
        isKycVerified,
        updatedAt: new Date().toISOString()
      };
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(draftData));
      setIsDraftExplicitlySaved(true);
      setSavedDraftInfo({
        propertyName,
        currentStep,
        selectedAssetType: selectedAsset.type,
        updatedAtTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        rawDraft: draftData
      });
      setDraftSavedToast(true);
      setTimeout(() => setDraftSavedToast(false), 2500);
    } catch {
      // Ignore
    }
  };

  // Resume explicitly saved draft
  const handleResumeDraft = () => {
    if (!savedDraftInfo?.rawDraft) return;
    const parsed = savedDraftInfo.rawDraft;
    if (parsed.propertyName) setPropertyName(parsed.propertyName);
    if (parsed.selectedAssetType) {
      const matched = ASSET_TYPES.find(a => a.type === parsed.selectedAssetType);
      if (matched) setSelectedAsset(matched);
    }
    if (parsed.addressSearch) setAddressSearch(parsed.addressSearch);
    if (parsed.city) setCity(parsed.city);
    if (parsed.state) setState(parsed.state);
    if (parsed.pincode) setPincode(parsed.pincode);
    if (parsed.isKycVerified !== undefined) setIsKycVerified(parsed.isKycVerified);
    if (parsed.currentStep) setCurrentStep(parsed.currentStep);
    setIsDraftExplicitlySaved(true);
  };

  // Discard saved draft and reset
  const handleDiscardDraft = () => {
    localStorage.removeItem(LOCAL_STORAGE_KEY);
    setSavedDraftInfo(null);
    setIsDraftExplicitlySaved(false);
    resetToInitialDefaults();
  };

  // Reset Form Cleanly
  const handleResetForm = () => {
    if (confirm('Are you sure you want to reset and start fresh? All entered data will be cleared.')) {
      handleDiscardDraft();
    }
  };

  // Handle closing modal without saving: resets back to starting step 1
  const handleCloseWithoutSaving = () => {
    if (!isDraftExplicitlySaved) {
      resetToInitialDefaults();
    }
    setCurrentStep(1);
    setIsAddPropertyOpen(false);
  };

  if (!isAddPropertyOpen) return null;

  // Asset selection triggers tailored form view
  const handleAssetSelect = (asset: AssetTypeOption) => {
    setSelectedAsset(asset);
    setFieldErrors({});
    setValidationError(null);
  };

  const sanitizeNumericInput = (raw: string): string => {
    const digitsOnly = raw.replace(/[^\d.]/g, '');
    if (digitsOnly === '') return '';
    // Prevent leading zeros like 02000 while keeping "0" or "0.5"
    return digitsOnly.replace(/^0+(?=\d)/, '');
  };

  const bedsCountForSharing = (s: RoomSharingType): number => {
    if (s === 'Single') return 1;
    const m = s.match(/(\d+)/);
    return m ? parseInt(m[1], 10) : 2;
  };

  const generatePgRoomsFromGrid = () => {
    const floors = Math.max(1, Math.min(20, Number(pgFloors) || 1));
    const rpf = Math.max(1, Math.min(25, Number(pgRoomsPerFloor) || 1));
    const baseRent = Math.max(500, Number(pgRentPerBed) || 6500);
    const baseDeposit = pgDepositPerBed !== '' ? Math.max(0, Number(pgDepositPerBed)) : baseRent * 2;
    const generated: PGRoomConfigItem[] = [];
    for (let f = 1; f <= floors; f++) {
      for (let r = 1; r <= rpf; r++) {
        generated.push({
          roomNumber: `${f}${String(r).padStart(2, '0')}`,
          floor: f,
          sharingType: pgSharingType,
          rentPerBed: baseRent,
          depositPerBed: baseDeposit,
          ac: pgRoomAmenities.includes('AC'),
          attachedBath: pgRoomAmenities.includes('Attached Bathroom') || true,
          foodIncluded: pgMealsIncluded.length > 0
        });
      }
    }
    setPgRoomsConfig(generated);
  };

  const addCustomPgRoom = () => {
    const baseRent = Math.max(500, Number(pgRentPerBed) || 6500);
    const baseDeposit = pgDepositPerBed !== '' ? Math.max(0, Number(pgDepositPerBed)) : baseRent * 2;
    const last = pgRoomsConfig[pgRoomsConfig.length - 1];
    const nextFloor = last ? last.floor : 1;
    const sameFloorCount = pgRoomsConfig.filter(r => r.floor === nextFloor).length;
    const nextNum = `${nextFloor}${String(sameFloorCount + 1).padStart(2, '0')}`;
    setPgRoomsConfig(prev => [
      ...prev,
      {
        roomNumber: nextNum,
        floor: nextFloor,
        sharingType: pgSharingType,
        rentPerBed: baseRent,
        depositPerBed: baseDeposit,
        ac: true,
        attachedBath: true,
        foodIncluded: pgMealsIncluded.length > 0
      }
    ]);
  };

  const updatePgRoomRow = (index: number, patch: Partial<PGRoomConfigItem>) => {
    setPgRoomsConfig(prev => prev.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  };

  const removePgRoomRow = (index: number) => {
    setPgRoomsConfig(prev => prev.filter((_, i) => i !== index));
  };

  const generateUnitRoomsFromGrid = () => {
    const floors = Math.max(1, Math.min(50, Number(unitBuilderFloors) || 1));
    const rpf = Math.max(1, Math.min(50, Number(unitBuilderRoomsPerFloor) || 1));
    const isComm = selectedAsset.type === 'Commercial' || selectedAsset.type === 'Office';
    const isWh = selectedAsset.type === 'Warehouse';
    const baseRent = isComm
      ? (commMonthlyRent !== '' ? Math.max(0, Number(commMonthlyRent) || 0) : 0)
      : isWh
      ? (whMonthlyRent !== '' ? Math.max(0, Number(whMonthlyRent) || 0) : 0)
      : (flatMonthlyRent !== '' ? Math.max(0, Number(flatMonthlyRent) || 0) : 0);
    const baseDeposit = isComm
      ? (commSecurityDeposit !== '' ? Math.max(0, Number(commSecurityDeposit) || 0) : 0)
      : isWh
      ? (whSecurityDeposit !== '' ? Math.max(0, Number(whSecurityDeposit) || 0) : 0)
      : (flatSecurityDeposit !== '' ? Math.max(0, Number(flatSecurityDeposit) || 0) : 0);
    const unitPrefix = isComm ? 'Suite ' : isWh ? 'Bay ' : '';
    const defaultType = isComm ? 'Office Suite' : isWh ? 'Warehouse Bay' : (selectedAsset.type === 'Flat' ? flatBhkType : selectedAsset.type);

    const generated: Array<{ unitNumber: string; floor: number; type: string; rentAmount: number; depositAmount: number }> = [];
    for (let f = 1; f <= floors; f++) {
      for (let r = 1; r <= rpf; r++) {
        generated.push({
          unitNumber: `${unitPrefix}${f}${String(r).padStart(2, '0')}`,
          floor: f,
          type: defaultType,
          rentAmount: baseRent,
          depositAmount: baseDeposit
        });
      }
    }
    setUnitRoomsConfig(generated);
    if (isComm) setCommUnitsCount(generated.length);
    else if (isWh) setWhUnitsCount(generated.length);
    else setFlatUnitsCount(generated.length);
  };

  const addCustomUnitRoom = () => {
    const isComm = selectedAsset.type === 'Commercial' || selectedAsset.type === 'Office';
    const isWh = selectedAsset.type === 'Warehouse';
    const baseRent = isComm
      ? (commMonthlyRent !== '' ? Math.max(0, Number(commMonthlyRent) || 0) : 0)
      : isWh
      ? (whMonthlyRent !== '' ? Math.max(0, Number(whMonthlyRent) || 0) : 0)
      : (flatMonthlyRent !== '' ? Math.max(0, Number(flatMonthlyRent) || 0) : 0);
    const baseDeposit = isComm
      ? (commSecurityDeposit !== '' ? Math.max(0, Number(commSecurityDeposit) || 0) : 0)
      : isWh
      ? (whSecurityDeposit !== '' ? Math.max(0, Number(whSecurityDeposit) || 0) : 0)
      : (flatSecurityDeposit !== '' ? Math.max(0, Number(flatSecurityDeposit) || 0) : 0);
    const unitPrefix = isComm ? 'Suite ' : isWh ? 'Bay ' : '';
    const defaultType = isComm ? 'Office Suite' : isWh ? 'Warehouse Bay' : (selectedAsset.type === 'Flat' ? flatBhkType : selectedAsset.type);
    const last = unitRoomsConfig[unitRoomsConfig.length - 1];
    const nextFloor = last ? last.floor : (Math.max(1, Number(flatFloorNumber) || 1));
    const sameFloorCount = unitRoomsConfig.filter(r => r.floor === nextFloor).length;
    const nextNum = `${unitPrefix}${nextFloor}${String(sameFloorCount + 1).padStart(2, '0')}`;
    const next = [
      ...unitRoomsConfig,
      {
        unitNumber: nextNum,
        floor: nextFloor,
        type: defaultType,
        rentAmount: baseRent,
        depositAmount: baseDeposit
      }
    ];
    setUnitRoomsConfig(next);
    if (isComm) setCommUnitsCount(next.length);
    else if (isWh) setWhUnitsCount(next.length);
    else setFlatUnitsCount(next.length);
  };

  // Calculations based on asset class
  const calculatedTotalUnits = () => {
    if (selectedAsset.type === 'PG' || selectedAsset.type === 'Hostel') {
      if (pgRoomsConfig.length > 0) {
        return pgRoomsConfig.reduce((sum, r) => sum + bedsCountForSharing(r.sharingType), 0);
      }
      const beds = bedsCountForSharing(pgSharingType);
      const floors = Number(pgFloors) || 0;
      const rooms = Number(pgRoomsPerFloor) || 0;
      const calc = floors * rooms * beds;
      return calc > 0 ? calc : 12;
    }
    if (selectedAsset.type === 'Flat' || selectedAsset.type === 'Apartment') {
      if (unitRoomsConfig.length > 0) return unitRoomsConfig.length;
      return Math.max(1, Number(flatUnitsCount) || 1);
    }
    if (selectedAsset.type === 'Warehouse') {
      return Math.max(1, Number(whUnitsCount) || Number(whLoadingDocks) || 1);
    }
    if (selectedAsset.type === 'Commercial' || selectedAsset.type === 'Office') {
      return Math.max(1, Number(commUnitsCount) || 1);
    }
    if (selectedAsset.type === 'Farmhouse' || selectedAsset.type === 'Independent House' || selectedAsset.type === 'Villa') {
      return Math.max(1, Number(villaBedrooms) || 1);
    }
    return 1;
  };

  const calculatedMonthlyRent = () => {
    if (selectedAsset.type === 'PG' || selectedAsset.type === 'Hostel') {
      if (pgRoomsConfig.length > 0) {
        const roomTotal = pgRoomsConfig.reduce(
          (sum, r) => sum + bedsCountForSharing(r.sharingType) * (Number(r.rentPerBed) || 0),
          0
        );
        return Math.max(1000, roomTotal);
      }
      const totalBeds = calculatedTotalUnits();
      const rentPerBed = Number(pgRentPerBed) || 6500;
      return Math.max(1000, totalBeds * rentPerBed);
    }
    if (selectedAsset.type === 'Flat' || selectedAsset.type === 'Apartment') {
      if (unitRoomsConfig.length > 0) {
        return Math.max(1000, unitRoomsConfig.reduce((sum, u) => sum + (Number(u.rentAmount) || 0), 0));
      }
      const units = Number(flatUnitsCount) || 1;
      const rentPerUnit = Number(flatMonthlyRent) || 25000;
      return Math.max(1000, units * rentPerUnit);
    }
    if (selectedAsset.type === 'Warehouse') {
      const units = Math.max(1, Number(whUnitsCount) || Number(whLoadingDocks) || 1);
      const rent = Number(whMonthlyRent) || 0;
      return rent > 0 ? units * rent : 25000;
    }
    if (selectedAsset.type === 'Commercial' || selectedAsset.type === 'Office') {
      const units = Math.max(1, Number(commUnitsCount) || 1);
      const rent = Number(commMonthlyRent) || 0;
      return rent > 0 ? units * rent : 25000;
    }
    if (selectedAsset.type === 'Farmhouse' || selectedAsset.type === 'Independent House' || selectedAsset.type === 'Villa') {
      return Math.max(1000, Number(villaMonthlyRent) || 45000);
    }
    return 25000;
  };

  // Validation logic across steps with per-field error mapping
  const validateCurrentStep = (stepNumber: number): boolean => {
    const errors: Record<string, string> = {};
    setValidationError(null);

    if (stepNumber === 1) {
      const trimmedName = propertyName.trim();
      if (!trimmedName || trimmedName.length < 3) {
        errors.propertyName = 'Property name is required (min 3 chars)';
      } else {
        const ownerIdToCheck = currentUser?.id;
        const dup = properties.find(
          p =>
            (!ownerIdToCheck || !p.ownerId || p.ownerId === ownerIdToCheck) &&
            (p.name || '').trim().toLowerCase() === trimmedName.toLowerCase()
        );
        if (dup) {
          errors.propertyName = `A property named "${trimmedName}" already exists. Use a unique property name.`;
        }
      }
      if (!addressSearch.trim() || addressSearch.trim().length < 3) {
        errors.addressSearch = 'Location / street address is required';
      }
    } else if (stepNumber === 2) {
      if (selectedAsset.type === 'PG' || selectedAsset.type === 'Hostel') {
        if (pgRoomsConfig.length === 0) {
          if (!pgFloors || Number(pgFloors) < 1) {
            errors.pgFloors = 'Enter valid floors (min 1)';
          }
          if (!pgRoomsPerFloor || Number(pgRoomsPerFloor) < 1) {
            errors.pgRoomsPerFloor = 'Enter rooms per floor (min 1)';
          }
          if (!pgRentPerBed || Number(pgRentPerBed) <= 0) {
            errors.pgRentPerBed = 'Enter monthly rent per bed (₹)';
          }
          if (pgDepositPerBed === '' || Number(pgDepositPerBed) < 0) {
            errors.pgDepositPerBed = 'Enter deposit amount (₹)';
          }
        } else {
          const invalidRoom = pgRoomsConfig.find(r => !String(r.roomNumber).trim() || Number(r.rentPerBed) <= 0);
          if (invalidRoom) {
            errors.pgRoomsConfig = 'Every configured room needs a Room # and valid Rent/Bed (₹).';
          }
        }
      } else if (selectedAsset.type === 'Flat' || selectedAsset.type === 'Apartment') {
        if (unitRoomsConfig.length === 0) {
          if (!flatUnitNumber.trim()) {
            errors.flatUnitNumber = 'Enter unit / flat number';
          }
          if (!flatMonthlyRent || Number(flatMonthlyRent) <= 0) {
            errors.flatMonthlyRent = 'Enter monthly rent for flat (₹)';
          }
          if (flatSecurityDeposit === '' || Number(flatSecurityDeposit) < 0) {
            errors.flatSecurityDeposit = 'Enter security deposit (₹)';
          }
          if (!flatAreaSqFt || Number(flatAreaSqFt) <= 0) {
            errors.flatAreaSqFt = 'Enter carpet area in sq.ft';
          }
        } else {
          const invalidUnit = unitRoomsConfig.find(u => !String(u.unitNumber || '').trim() || Number(u.rentAmount) <= 0);
          if (invalidUnit) {
            errors.flatUnitNumber = 'Every generated room needs a Unit # and Rent (₹).';
          }
        }
      } else if (selectedAsset.type === 'Warehouse') {
        if (!whUnitsCount || Number(whUnitsCount) < 1) {
          errors.whUnitsCount = 'Enter total units / bays (min 1)';
        }
        if (!whMonthlyRent || Number(whMonthlyRent) <= 0) {
          errors.whMonthlyRent = 'Enter monthly rent (₹)';
        }
        if (whSecurityDeposit === '' || Number(whSecurityDeposit) < 0) {
          errors.whSecurityDeposit = 'Enter security deposit (₹)';
        }
      } else if (selectedAsset.type === 'Office' || selectedAsset.type === 'Commercial') {
        if (!commUnitsCount || Number(commUnitsCount) < 1) {
          errors.commUnitsCount = 'Enter total units / suites (min 1)';
        }
        if (!commMonthlyRent || Number(commMonthlyRent) <= 0) {
          errors.commMonthlyRent = 'Enter monthly rent (₹)';
        }
        if (commSecurityDeposit === '' || Number(commSecurityDeposit) < 0) {
          errors.commSecurityDeposit = 'Enter security deposit (₹)';
        }
      } else if (selectedAsset.type === 'Independent House' || selectedAsset.type === 'Villa' || selectedAsset.type === 'Farmhouse') {
        if (!villaBedrooms || Number(villaBedrooms) < 1) {
          errors.villaBedrooms = 'Enter bedroom count';
        }
        if (!villaBuiltUpSqFt || Number(villaBuiltUpSqFt) <= 0) {
          errors.villaBuiltUpSqFt = 'Enter built-up area (sq.ft)';
        }
        if (!villaMonthlyRent || Number(villaMonthlyRent) <= 0) {
          errors.villaMonthlyRent = 'Enter monthly rent / tariff (₹)';
        }
        if (villaSecurityDeposit === '' || Number(villaSecurityDeposit) < 0) {
          errors.villaSecurityDeposit = 'Enter security deposit (₹)';
        }
      }
    }

    setFieldErrors(errors);
    const errorCount = Object.keys(errors).length;
    if (errorCount > 0) {
      setValidationError(`Please resolve the ${errorCount} highlighted field${errorCount > 1 ? 's' : ''} to proceed.`);
      return false;
    }
    return true;
  };

  const handleNextStep = () => {
    if (validateCurrentStep(currentStep)) {
      setValidationError(null);
      setCurrentStep((prev) => (prev + 1) as any);
    }
  };

  const handlePrevStep = () => {
    setValidationError(null);
    setCurrentStep((prev) => (prev - 1) as any);
  };

  const handleDigiLockerVerify = () => {
    setIsVerifyingDigiLocker(true);
    setTimeout(() => {
      setIsVerifyingDigiLocker(false);
      setIsKycVerified(true);
      setKycMethod('digilocker');
    }, 1100);
  };

  const handleManualUpload = () => {
    setIsKycVerified(true);
    setKycMethod('manual');
  };

  const handlePublishProperty = async () => {
    const finalPropertyName = propertyName.trim() || `${selectedAsset.label} Property`;
    const finalAddress = addressSearch.trim() || 'Central City Area';
    const finalCity = city.trim() || 'Bengaluru';
    const isPgAsset = selectedAsset.type === 'PG' || selectedAsset.type === 'Hostel';

    if (isPgAsset && !propertyProofFile && !propertyProofName.trim()) {
      setValidationError('Mandatory Documents Required: Please upload a valid property deed, lease agreement, or ownership proof before publishing a PG.');
      return;
    }

    const finalPgRoomsConfig: PGRoomConfigItem[] | undefined = isPgAsset
      ? (pgRoomsConfig.length > 0
          ? pgRoomsConfig.map(r => ({
              ...r,
              roomNumber: String(r.roomNumber || '101').trim(),
              floor: Math.max(1, Number(r.floor) || 1),
              rentPerBed: Math.max(0, Number(r.rentPerBed) || 0),
              depositPerBed: Math.max(0, Number(r.depositPerBed) || 0),
              foodIncluded: pgMealsIncluded.length > 0
            }))
          : (() => {
              const floors = Math.max(1, Number(pgFloors) || 1);
              const rpf = Math.max(1, Number(pgRoomsPerFloor) || 1);
              const baseRent = Math.max(500, Number(pgRentPerBed) || 6500);
              const baseDep = pgDepositPerBed !== '' ? Math.max(0, Number(pgDepositPerBed)) : baseRent * 2;
              const out: PGRoomConfigItem[] = [];
              for (let f = 1; f <= floors; f++) {
                for (let r = 1; r <= rpf; r++) {
                  out.push({
                    roomNumber: `${f}${String(r).padStart(2, '0')}`,
                    floor: f,
                    sharingType: pgSharingType,
                    rentPerBed: baseRent,
                    depositPerBed: baseDep,
                    ac: true,
                    attachedBath: true,
                    foodIncluded: pgMealsIncluded.length > 0
                  });
                }
              }
              return out;
            })())
      : undefined;

    const totalUnits = finalPgRoomsConfig && finalPgRoomsConfig.length > 0
      ? finalPgRoomsConfig.reduce((sum, r) => sum + bedsCountForSharing(r.sharingType), 0)
      : Math.max(1, Number(calculatedTotalUnits()) || 1);

    const expectedRent = finalPgRoomsConfig && finalPgRoomsConfig.length > 0
      ? finalPgRoomsConfig.reduce((sum, r) => sum + bedsCountForSharing(r.sharingType) * (Number(r.rentPerBed) || 0), 0)
      : Math.max(1000, Number(calculatedMonthlyRent()) || 25000);

    const amenitiesMap: Record<string, string[]> = {
      PG: [...pgRoomAmenities, ...pgBuildingAmenities],
      Flat: [...flatFittings, ...flatSocietyAmenities],
      Warehouse: [...whInfrastructure, ...whCampusAmenities],
      Commercial: [...commFeatures, ...commCampusAmenities],
      Office: [...commFeatures, ...commCampusAmenities],
      Farmhouse: [...villaLuxuryAmenities, ...villaServices],
      'Independent House': [...villaLuxuryAmenities, ...villaServices]
    };

    const assignedPortfolio = (activePortfolio && activePortfolio !== 'all')
      ? activePortfolio
      : (currentUser.name && currentUser.name !== 'Member' ? `${currentUser.name}'s Portfolio` : `${finalCity} Central`);

    const submittedDocsPayload: string[] = [];
    if (propertyProofName.trim()) {
      submittedDocsPayload.push(`${propertyProofType.replace(/[^a-zA-Z0-9]/g, '_')}_${propertyProofName.trim()}`);
    }
    if (isKycVerified) {
      submittedDocsPayload.push(kycMethod === 'digilocker' ? 'UIDAI_DigiLocker_eKYC_Verified.pdf' : 'Owner_Aadhaar_Manual_KYC.pdf');
    }

    const result = await addProperty({
      ownerId: currentUser.id || 'user-owner-vikram',
      name: finalPropertyName,
      type: selectedAsset.type,
      portfolio: assignedPortfolio,
      address: finalAddress,
      city: finalCity,
      state: state.trim() || 'Karnataka',
      pincode: pincode.trim() || '560001',
      totalUnits,
      expectedMonthlyRent: expectedRent,
      maintenanceFee: (selectedAsset.type === 'Flat' || selectedAsset.type === 'Apartment')
        ? Math.max(0, Number(flatMaintenanceFee) || 0)
        : (selectedAsset.type === 'Commercial' || selectedAsset.type === 'Office')
        ? Math.max(0, Number(commMaintenanceFee) || 0)
        : selectedAsset.type === 'Warehouse'
        ? Math.max(0, Number(whMaintenanceFee) || 0)
        : 0,
      amenities: amenitiesMap[selectedAsset.type] || ['24/7 Security', 'Elevator', 'Power Backup'],
      submittedDocs: submittedDocsPayload,
      imageUrl: selectedAsset.type === 'PG' || selectedAsset.type === 'Hostel'
        ? '/images/properties/beach-road.jpg'
        : selectedAsset.type === 'Warehouse' || selectedAsset.type === 'Commercial' || selectedAsset.type === 'Office'
        ? '/images/properties/tech-park.jpg'
        : selectedAsset.type === 'Independent House' || selectedAsset.type === 'Farmhouse'
        ? '/images/properties/estate-villa.jpg'
        : '/images/properties/beach-road.jpg',
      electricityDiscom: propElectricityDiscom,
      electricityTariffPerUnit: Number(propElectricityTariff) || 8.5,
      electricityBillingMode: propElectricityBillingMode,
      dgBackupRatePerUnit: Number(propDgBackupRate) || 24.0,
      consumerNumber: propConsumerNumber.trim() || undefined,
      parkingConfig: (Number(parkingBikeSlots) > 0 || Number(parkingCarSlots) > 0 || Number(parkingHeavySlots) > 0)
        ? {
            bikeSlots: Math.max(0, Number(parkingBikeSlots) || 0),
            carSlots: Math.max(0, Number(parkingCarSlots) || 0),
            heavyVehicleSlots: (selectedAsset.type === 'Commercial' || selectedAsset.type === 'Office' || selectedAsset.type === 'Warehouse')
              ? Math.max(0, Number(parkingHeavySlots) || 0)
              : 0,
            allocationMode: parkingAllocationMode,
            monthlyFee: Math.max(0, Number(parkingMonthlyFee) || 0)
          }
        : undefined,
      pgMealsIncluded: isPgAsset && pgMealsIncluded.length > 0 ? pgMealsIncluded : undefined,
      lockInPeriodMonths: (selectedAsset.type === 'Commercial' || selectedAsset.type === 'Office' || selectedAsset.type === 'Warehouse') && Number(commLockInMonths) > 0
        ? Number(commLockInMonths)
        : undefined,
      pgRoomsConfig: finalPgRoomsConfig,
      units: !isPgAsset && unitRoomsConfig.length > 0
        ? unitRoomsConfig.map((u, idx) => ({
            id: `unit-${Date.now()}-${idx}-${String(u.unitNumber).trim().toLowerCase().replace(/[^a-z0-9]/g, '')}`,
            propertyId: '',
            unitNumber: String(u.unitNumber).trim(),
            floor: Math.max(1, Number(u.floor) || 1),
            type: u.type || selectedAsset.type,
            rentAmount: Math.max(0, Number(u.rentAmount) || 0),
            depositAmount: Math.max(0, Number(u.depositAmount) || 0),
            status: 'VACANT' as const,
            areaSqFt: Math.max(100, Number(flatAreaSqFt) || 1000),
            bedrooms: 2,
            bathrooms: 2
          }))
        : !isPgAsset && (selectedAsset.type === 'Commercial' || selectedAsset.type === 'Office' || selectedAsset.type === 'Warehouse')
        ? Array.from({ length: totalUnits }, (_, idx) => {
            const isWh = selectedAsset.type === 'Warehouse';
            const floor = Math.ceil((idx + 1) / 2);
            const unitNumber = isWh ? `Bay ${idx + 1}` : `Suite ${floor}0${(idx % 2) + 1}`;
            const perUnitRent = Math.max(0, Number(isWh ? whMonthlyRent : commMonthlyRent) || 0);
            const perUnitDeposit = Math.max(0, Number(isWh ? whSecurityDeposit : commSecurityDeposit) || 0);
            const perUnitArea = Math.max(100, Number(isWh ? whCarpetAreaSqFt : commCarpetSqFt) || (isWh ? 5000 : 1000));
            return {
              id: `unit-${Date.now()}-${idx}-${unitNumber.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
              propertyId: '',
              unitNumber,
              floor,
              type: selectedAsset.type,
              rentAmount: perUnitRent,
              depositAmount: perUnitDeposit,
              status: 'VACANT' as const,
              areaSqFt: perUnitArea,
              bedrooms: 0,
              bathrooms: 1
            };
          })
        : !isPgAsset && (selectedAsset.type === 'Flat' || selectedAsset.type === 'Apartment') && flatUnitNumber.trim()
        ? [
            {
              id: `unit-${Date.now()}-0-${flatUnitNumber.trim().toLowerCase().replace(/[^a-z0-9]/g, '')}`,
              propertyId: '',
              unitNumber: flatUnitNumber.trim(),
              floor: Math.max(1, Number(flatFloorNumber) || 1),
              type: flatBhkType || 'Flat',
              rentAmount: Math.max(0, Number(flatMonthlyRent) || 0),
              depositAmount: Math.max(0, Number(flatSecurityDeposit) || 0),
              status: 'VACANT' as const,
              areaSqFt: Math.max(100, Number(flatAreaSqFt) || 1000),
              bedrooms: 2,
              bathrooms: 2
            }
          ]
        : undefined
    });

    if (!result?.success) {
      setValidationError(result?.error || 'Failed to save property to database. Please check your inputs and try again.');
      return;
    }

    addNotification(
      'Property Published & Live',
      `"${finalPropertyName}" (${selectedAsset.label}) is now saved in database with ${totalUnits} units/beds.`,
      'SYSTEM'
    );

    // Check mandatory owner compliance (Owner eKYC + Payout Bank Account) after adding a property
    try {
      const hasBankLocal = typeof window !== 'undefined' && currentUser?.id
        ? (() => {
            const raw = localStorage.getItem(`staywise_owner_banks_${currentUser.id}`);
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) && parsed.length > 0;
          })()
        : false;
      const needsKyc = !currentUser?.ekycVerified;
      const needsBank = !hasBankLocal;
      if (currentUser?.role === 'owner' && (needsKyc || needsBank)) {
        addNotification(
          'Mandatory Setup Required',
          `Please complete ${[needsKyc ? 'Owner eKYC (Aadhaar & PAN)' : '', needsBank ? 'Payout Bank Account setup' : ''].filter(Boolean).join(' and ')} to activate rent payouts.`,
          'SYSTEM'
        );
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('staywise:open-owner-setup', { detail: { needsKyc, needsBank } }));
        }
      }
    } catch {}

    localStorage.removeItem(LOCAL_STORAGE_KEY);
    setSavedDraftInfo(null);
    setIsDraftExplicitlySaved(false);
    resetToInitialDefaults();
    setIsAddPropertyOpen(false);
  };

  return (
    <div 
      className="fixed inset-0 z-50 bg-[#171717]/60 backdrop-blur-md flex items-center justify-center p-2 xs:p-3 sm:p-5 overflow-y-auto font-sans"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleCloseWithoutSaving();
      }}
    >
      <div className="w-full max-w-2xl bg-white border border-[#D2DDD7] rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[94vh] my-auto animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header Bar in Staywise Forest Theme */}
        <div className="bg-[#ffffff] border-b border-[#E0E0E0] px-4 sm:px-6 pt-4 pb-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {currentStep > 1 && (
                <button
                  type="button"
                  onClick={handlePrevStep}
                  className="h-7 w-7 rounded-xl bg-[#E8F0EC] hover:bg-[#171717] hover:text-white text-[#171717] flex items-center justify-center transition cursor-pointer"
                  title="Back (All entered data is preserved)"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                </button>
              )}
              <span className="text-[10px] font-black uppercase tracking-wider text-[#171717] bg-[#E8F0EC] px-2.5 py-0.5 rounded-full border border-[#171717]/20">
                Step {currentStep} of 6 · {
                  currentStep === 1 ? 'BASICS' :
                  currentStep === 2 ? (selectedAsset.type === 'PG' ? 'BED INVENTORY' : selectedAsset.type === 'Warehouse' ? 'SPECS & AREA' : (selectedAsset.type === 'Office' || selectedAsset.type === 'Commercial') ? 'FLOOR TERMS' : 'UNIT LAYOUT') :
                  currentStep === 3 ? (selectedAsset.type === 'Warehouse' ? 'INFRASTRUCTURE' : (selectedAsset.type === 'Office' || selectedAsset.type === 'Commercial') ? 'TECHNICAL SPECS' : 'IN-UNIT AMENITIES') :
                  currentStep === 4 ? (selectedAsset.type === 'Warehouse' ? 'LOGISTICS CAMPUS' : (selectedAsset.type === 'Office' || selectedAsset.type === 'Commercial') ? 'CAMPUS FACILITIES' : 'BUILDING AMENITIES') :
                  currentStep === 5 ? (selectedAsset.type === 'Warehouse' ? 'COMPLIANCE & CAM' : (selectedAsset.type === 'Office' || selectedAsset.type === 'Commercial') ? 'COMMERCIAL NORMS' : 'SERVICES & RULES') : 'PREVIEW & PUBLISH'
                }
              </span>
            </div>

            {/* Header Action Tools: Save Draft, Reset Form, Close */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSaveDraft}
                className="flex items-center gap-1 px-2.5 py-1 rounded-xl border border-[#D2DDD7] bg-white hover:border-[#171717] text-[11px] font-bold text-[#171717] transition cursor-pointer shadow-2xs"
                title="Save your progress draft"
              >
                <Save className="h-3 w-3" />
                <span className="hidden xs:inline">Save Draft</span>
              </button>

              <button
                type="button"
                onClick={handleResetForm}
                className="flex items-center gap-1 px-2.5 py-1 rounded-xl border border-[#D2DDD7] bg-white hover:bg-rose-50 hover:text-rose-700 text-[11px] font-bold text-[#666666] transition cursor-pointer shadow-2xs"
                title="Reset form and start fresh"
              >
                <RotateCcw className="h-3 w-3" />
                <span className="hidden xs:inline">Reset</span>
              </button>

              <button
                type="button"
                onClick={handleCloseWithoutSaving}
                className="text-[#666666] hover:text-[#171717] p-1 rounded-full hover:bg-slate-100 transition cursor-pointer"
                title="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Stepper Progress Bar (Staywise Forest Palette) */}
          <div className="grid grid-cols-6 gap-1.5 h-1.5 w-full bg-[#D2DDD7] rounded-full overflow-hidden">
            {[1, 2, 3, 4, 5, 6].map((s) => (
              <div 
                key={s}
                className={`h-full transition-all duration-300 rounded-full ${
                  s <= currentStep ? 'bg-[#171717]' : 'bg-transparent'
                }`}
              />
            ))}
          </div>

          {/* Toast Notification when Draft Saved */}
          {draftSavedToast && (
            <div className="py-1 px-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold flex items-center gap-1.5 animate-in fade-in">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              <span>Progress draft saved to local workspace. You can safely close or go back anytime.</span>
            </div>
          )}
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto max-h-[calc(94vh-125px)] space-y-5 bg-[#ffffff]">

          {/* Validation Error Alert Banner */}
          {validationError && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center justify-between gap-2.5 animate-in fade-in slide-in-from-top-1 shadow-xs">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                <span>{validationError}</span>
              </div>
              <button
                type="button"
                onClick={() => setValidationError(null)}
                className="text-rose-600 hover:text-rose-800 p-0.5 rounded-full cursor-pointer"
                title="Dismiss"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Saved Draft Resume Notice on Step 1 */}
          {savedDraftInfo && currentStep === 1 && (
            <div className="p-3.5 rounded-2xl bg-amber-50/90 border border-amber-200/80 text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-2xs animate-in fade-in">
              <div className="flex items-center gap-2.5">
                <div className="h-7 w-7 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                  <Save className="h-4 w-4" />
                </div>
                <div>
                  <div className="font-bold text-amber-950">
                    Saved Draft: &ldquo;{savedDraftInfo.propertyName}&rdquo;
                  </div>
                  <div className="text-[11px] text-amber-800">
                    Saved at Step {savedDraftInfo.currentStep} of 6 ({savedDraftInfo.selectedAssetType}) • {savedDraftInfo.updatedAtTime}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleResumeDraft}
                  className="px-3.5 py-1.5 rounded-xl bg-[#171717] hover:bg-[#171717] text-white font-bold text-xs transition cursor-pointer shadow-xs"
                >
                  Resume Draft →
                </button>
                <button
                  type="button"
                  onClick={handleDiscardDraft}
                  className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-[#D2DDD7] font-bold text-xs transition cursor-pointer"
                  title="Discard this draft and start fresh"
                >
                  Discard
                </button>
              </div>
            </div>
          )}

          {/* ============================================================ */}
          {/* STEP 1: BASICS (Tailored Asset Selection)                    */}
          {/* ============================================================ */}
          {currentStep === 1 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-xl sm:text-2xl font-black text-[#171717] tracking-tight">
                  Let's start with the basics.
                </h2>
                <p className="text-xs text-[#666666] mt-0.5">
                  Select your exact property asset class. Staywise will automatically tailor every following step to only include relevant fields.
                </p>
              </div>

              {/* Asset Class Selector */}
              <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#D2DDD7] space-y-3 shadow-2xs">
                <div>
                  <h3 className="text-xs font-bold text-[#171717]">Asset Class Engine</h3>
                  <p className="text-[11px] text-[#666666]">Pick the property type you are onboarding</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {ASSET_TYPES.map((asset) => {
                    const isSelected = selectedAsset.type === asset.type;
                    return (
                      <button
                        key={asset.type}
                        type="button"
                        onClick={() => handleAssetSelect(asset)}
                        className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                          isSelected
                            ? 'border-[#171717] bg-[#E8F0EC] ring-1 ring-[#171717] shadow-xs'
                            : 'border-[#D2DDD7] bg-white hover:border-[#171717]/40'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            {asset.icon}
                            <span className="text-xs font-bold text-[#171717]">{asset.label}</span>
                          </div>
                          {isSelected && <Check className="h-3.5 w-3.5 text-[#171717]" />}
                        </div>
                        <p className="text-[10px] text-[#666666] mt-1.5 leading-snug line-clamp-2">
                          {asset.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Property Identity Card */}
              <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#D2DDD7] space-y-3 shadow-2xs">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-[#171717]">
                      Property Name / Identification <span className="text-rose-600">*</span>
                    </label>
                    {fieldErrors.propertyName && (
                      <span className="text-[10px] font-bold text-rose-600 flex items-center gap-1 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-md animate-in fade-in">
                        <AlertCircle className="h-3 w-3 text-rose-600 shrink-0" />
                        {fieldErrors.propertyName}
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    value={propertyName}
                    onChange={(e) => {
                      setPropertyName(e.target.value);
                      clearFieldError('propertyName');
                    }}
                    placeholder="Enter building or property name (e.g. Sunrise PG, Greenview Villa)"
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-xs text-[#171717] placeholder-[#888888] focus:outline-none transition ${
                      fieldErrors.propertyName 
                        ? 'border-rose-500 bg-rose-50/20 ring-1 ring-rose-500/30' 
                        : 'border-[#D2DDD7] bg-white focus:border-[#171717]'
                    }`}
                  />
                  <p className="text-[10px] text-[#666666]">Displayed on tenant invoices, agreements, and online listings.</p>
                </div>

                {/* Location */}
                <div className="space-y-1 pt-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-[#171717]">
                      Where is it located? <span className="text-rose-600">*</span>
                    </label>
                    {fieldErrors.addressSearch && (
                      <span className="text-[10px] font-bold text-rose-600 flex items-center gap-1 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-md animate-in fade-in">
                        <AlertCircle className="h-3 w-3 text-rose-600 shrink-0" />
                        {fieldErrors.addressSearch}
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <MapPin className="absolute left-3.5 top-3 h-4 w-4 text-[#171717]" />
                    <input
                      type="text"
                      value={addressSearch}
                      onChange={(e) => {
                        setAddressSearch(e.target.value);
                        clearFieldError('addressSearch');
                      }}
                      placeholder="Enter full street address, building number, area, city..."
                      className={`w-full pl-9 pr-24 py-2.5 rounded-xl border text-xs text-[#171717] placeholder-[#888888] focus:outline-none transition ${
                        fieldErrors.addressSearch 
                          ? 'border-rose-500 bg-rose-50/20 ring-1 ring-rose-500/30' 
                          : 'border-[#D2DDD7] bg-white focus:border-[#171717]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (navigator.geolocation) {
                          navigator.geolocation.getCurrentPosition(
                            () => {
                              setMapPinCoords({ x: 52, y: 48 });
                            },
                            () => {
                              setMapPinCoords({ x: 50, y: 46 });
                            }
                          );
                        }
                      }}
                      className="absolute right-2 top-1.5 px-2.5 py-1 rounded-lg bg-[#E8F0EC] hover:bg-[#171717] hover:text-white text-[#171717] text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                    >
                      <Navigation className="h-3 w-3" />
                      <span>Pin Location</span>
                    </button>
                  </div>
                </div>

                {/* Map Simulator */}
                <div 
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const x = Math.min(90, Math.max(10, ((e.clientX - rect.left) / rect.width) * 100));
                    const y = Math.min(90, Math.max(10, ((e.clientY - rect.top) / rect.height) * 100));
                    setMapPinCoords({ x, y });
                  }}
                  className="relative h-36 rounded-xl border border-[#D2DDD7] bg-[#eef1ed] overflow-hidden cursor-crosshair group mt-2"
                >
                  <svg className="w-full h-full opacity-60" viewBox="0 0 400 160" preserveAspectRatio="none">
                    <rect width="400" height="160" fill="#E8F0EC" />
                    <path d="M-10 30 Q 120 60, 240 25 T 420 70" stroke="#D2DDD7" strokeWidth="10" fill="none" />
                    <path d="M60 -10 L 90 180" stroke="#ffffff" strokeWidth="8" />
                    <path d="M190 -10 L 220 180" stroke="#ffffff" strokeWidth="12" />
                    <path d="M-10 95 L 420 105" stroke="#759382" strokeWidth="4" />
                  </svg>

                  <div 
                    style={{ left: `${mapPinCoords.x}%`, top: `${mapPinCoords.y}%` }}
                    className="absolute -translate-x-1/2 -translate-y-full transition-all duration-150 flex flex-col items-center pointer-events-none"
                  >
                    <div className="px-2 py-0.5 rounded-md bg-[#171717] text-white text-[9px] font-extrabold shadow-sm whitespace-nowrap mb-0.5">
                      {propertyName || 'Property Pin'}
                    </div>
                    <div className="h-6 w-6 rounded-full bg-[#171717] text-white flex items-center justify-center shadow-lg border-2 border-white">
                      <MapPin className="h-3 w-3 fill-current" />
                    </div>
                  </div>

                  <div className="absolute top-2 left-2 px-2.5 py-0.5 rounded-full bg-[#171717]/80 text-white text-[9px] font-bold">
                    Tap to adjust pin location
                  </div>
                </div>

                {/* Proof of Address Upload */}
                <div className="pt-2 border-t border-[#E0E0E0] space-y-1.5">
                  <label className="block text-[11px] font-bold text-[#171717]">
                    Proof of Address (Electricity bill / Property tax / Deed)
                  </label>
                  {addressProofFile1 ? (
                    <div className="p-3.5 rounded-xl border border-dashed border-[#171717]/40 bg-[#E8F0EC]/40 flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="h-7 w-7 rounded-lg bg-[#171717] text-white flex items-center justify-center">
                          <Upload className="h-3.5 w-3.5" />
                        </div>
                        <div>
                          <span className="text-xs font-bold text-[#171717] block">{addressProofFile1}</span>
                          <span className="text-[10px] text-[#666666]">Attached Document</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAddressProofFile1(null)}
                        className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 hover:bg-rose-100 transition cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  ) : (
                    <label className="p-3.5 rounded-xl border border-dashed border-[#D2DDD7] hover:border-[#171717] bg-[#ffffff] hover:bg-[#E8F0EC]/30 flex items-center justify-between cursor-pointer transition">
                      <div className="flex items-center gap-2.5">
                        <div className="h-7 w-7 rounded-lg bg-[#E8F0EC] text-[#666666] flex items-center justify-center">
                          <Upload className="h-3.5 w-3.5" />
                        </div>
                        <div>
                          <span className="text-xs font-bold text-[#171717] block">Upload ownership or address document</span>
                          <span className="text-[10px] text-[#666666]">PDF, JPG, or PNG up to 10MB</span>
                        </div>
                      </div>
                      <span className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-[#171717] text-white">Browse</span>
                      <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) setAddressProofFile1(file.name);
                        }}
                      />
                    </label>
                  )}
                </div>

                {/* Electricity & State DISCOM Configuration */}
                <div className="pt-3 border-t border-[#E0E0E0] space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-black text-[#171717] flex items-center gap-1.5">
                        <Zap className="h-3.5 w-3.5 text-amber-600" />
                        <span>Electricity &amp; State DISCOM Rules</span>
                      </h4>
                      <p className="text-[10px] text-[#666666]">
                        Configured per property because DISCOM tariffs differ across states and cities
                      </p>
                    </div>
                    <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                      Location-Specific Tariff
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block text-[11px] font-bold text-[#171717] mb-1">
                        State / City DISCOM Board
                      </label>
                      <select
                        value={propElectricityDiscom}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPropElectricityDiscom(val);
                          if (val.includes('BESCOM')) setPropElectricityTariff('8.5');
                          else if (val.includes('MSEDCL') || val.includes('Tata Power') || val.includes('Adani')) setPropElectricityTariff('11.5');
                          else if (val.includes('KSEB')) setPropElectricityTariff('9.5');
                          else if (val.includes('TANGEDCO')) setPropElectricityTariff('8.0');
                          else if (val.includes('BSES') || val.includes('TPDDL')) setPropElectricityTariff('7.5');
                          else if (val.includes('TSSPDCL')) setPropElectricityTariff('9.0');
                          else if (val.includes('UPPCL')) setPropElectricityTariff('7.5');
                          else if (val.includes('CESC')) setPropElectricityTariff('8.5');
                          else if (val.includes('Torrent') || val.includes('DGVCL')) setPropElectricityTariff('7.2');
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] bg-white font-bold text-[#171717] text-xs focus:outline-none focus:border-[#171717]"
                      >
                        <optgroup label="Karnataka">
                          <option value="BESCOM Bangalore">BESCOM (Bengaluru &amp; Urban)</option>
                          <option value="MESCOM Mangalore">MESCOM (Mangaluru &amp; Coastal)</option>
                          <option value="HESCOM Hubli">HESCOM (Hubballi-Dharwad)</option>
                          <option value="CHESCOM Mysore">CHESCOM (Mysuru &amp; Southern)</option>
                        </optgroup>
                        <optgroup label="Maharashtra">
                          <option value="MSEDCL Mahavitaran">MSEDCL (Mahavitaran - Mumbai/Pune/State)</option>
                          <option value="Tata Power Mumbai">Tata Power (Mumbai Suburban)</option>
                          <option value="Adani Electricity Mumbai">Adani Electricity (Mumbai)</option>
                          <option value="BEST Mumbai">BEST (Mumbai Island City)</option>
                        </optgroup>
                        <optgroup label="Delhi NCR">
                          <option value="BSES Rajdhani Delhi">BSES Rajdhani (BRPL - South/West Delhi)</option>
                          <option value="BSES Yamuna Delhi">BSES Yamuna (BYPL - East/Central Delhi)</option>
                          <option value="Tata Power DDL Delhi">Tata Power DDL (North Delhi)</option>
                          <option value="NPCL Noida">NPCL (Greater Noida)</option>
                        </optgroup>
                        <optgroup label="Kerala">
                          <option value="KSEB Kerala">KSEB (Kerala State Electricity Board)</option>
                        </optgroup>
                        <optgroup label="Tamil Nadu">
                          <option value="TANGEDCO Chennai">TANGEDCO (Chennai &amp; Tamil Nadu)</option>
                        </optgroup>
                        <optgroup label="Telangana &amp; Andhra Pradesh">
                          <option value="TSSPDCL Hyderabad">TSSPDCL (Hyderabad &amp; Southern Telangana)</option>
                          <option value="TSNPDCL Warangal">TSNPDCL (Northern Telangana)</option>
                          <option value="APCPDCL Andhra">APCPDCL (Vijayawada &amp; Central AP)</option>
                          <option value="APEPDCL Visakhapatnam">APEPDCL (Visakhapatnam &amp; Eastern AP)</option>
                        </optgroup>
                        <optgroup label="Gujarat">
                          <option value="DGVCL Surat">DGVCL (Surat &amp; South Gujarat)</option>
                          <option value="Torrent Power Ahmedabad">Torrent Power (Ahmedabad / Surat / Gandhinagar)</option>
                          <option value="MGVCL Vadodara">MGVCL (Vadodara &amp; Central Gujarat)</option>
                        </optgroup>
                        <optgroup label="Uttar Pradesh &amp; Haryana">
                          <option value="UPPCL Uttar Pradesh">UPPCL (MVVNL / PVVNL / DVVNL)</option>
                          <option value="DHBVN Gurugram">DHBVN (Gurugram &amp; South Haryana)</option>
                          <option value="UHBVN Panchkula">UHBVN (Panchkula &amp; North Haryana)</option>
                        </optgroup>
                        <optgroup label="West Bengal">
                          <option value="CESC Kolkata">CESC (Kolkata &amp; Howrah)</option>
                          <option value="WBSEDCL West Bengal">WBSEDCL (West Bengal State)</option>
                        </optgroup>
                        <optgroup label="Other State / Custom">
                          <option value="Custom State DISCOM">Other State Board / Private Grid</option>
                        </optgroup>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#171717] mb-1">
                        Tariff Rate per kWh Unit (₹)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={propElectricityTariff}
                        onChange={(e) => setPropElectricityTariff(e.target.value)}
                        placeholder="e.g. 8.5"
                        className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] bg-white font-bold text-[#171717] text-xs focus:outline-none focus:border-[#171717]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#171717] mb-1">
                        Power Billing Method for Tenants
                      </label>
                      <select
                        value={propElectricityBillingMode}
                        onChange={(e) => setPropElectricityBillingMode(e.target.value as any)}
                        className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] bg-white font-bold text-[#171717] text-xs focus:outline-none focus:border-[#171717]"
                      >
                        <option value="Sub-meter OCR">Sub-meter OCR / Digital Meter Reading</option>
                        <option value="Equal Split">Equal Split Among Occupied Units</option>
                        <option value="Direct DISCOM Pass-through">Direct DISCOM Bill Pass-through</option>
                        <option value="Included in Rent">Included in Base Monthly Rent</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#171717] mb-1">
                        DG Generator Backup Surcharge (₹ / Unit)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        value={propDgBackupRate}
                        onChange={(e) => setPropDgBackupRate(e.target.value)}
                        placeholder="e.g. 24.0"
                        className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] bg-white font-bold text-[#171717] text-xs focus:outline-none focus:border-[#171717]"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold text-[#171717] mb-1">
                        Consumer / CA / Service Connection Number (Optional)
                      </label>
                      <input
                        type="text"
                        value={propConsumerNumber}
                        onChange={(e) => setPropConsumerNumber(e.target.value)}
                        placeholder="e.g. 1029481928 (Found on official electricity bill)"
                        className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] bg-white font-mono text-[#171717] text-xs focus:outline-none focus:border-[#171717]"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ============================================================ */}
          {/* STEP 2: INVENTORY & PRICING (Zero Default Hardcoded Data)    */}
          {/* ============================================================ */}
          {currentStep === 2 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-xl sm:text-2xl font-black text-[#171717] tracking-tight">
                  {selectedAsset.type === 'PG' ? 'Bed Inventory & Rent Structure' :
                   selectedAsset.type === 'Flat' ? 'Flat Configuration & Financials' :
                   selectedAsset.type === 'Warehouse' ? 'Warehouse Specifications & Leases' :
                   (selectedAsset.type === 'Office' || selectedAsset.type === 'Commercial') ? 'Office Floor Plate & Commercials' : 'Villa / Farmhouse Specs & Tariffs'}
                </h2>
                <p className="text-xs text-[#666666] mt-0.5">
                  Enter the capacity and leasing metrics for your {selectedAsset.label}.
                </p>
              </div>

              {/* PG ONLY */}
              {selectedAsset.type === 'PG' && (
                <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#D2DDD7] space-y-4 shadow-2xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-[#171717]">
                          Number of Floors <span className="text-rose-600">*</span>
                        </label>
                        {fieldErrors.pgFloors && (
                          <span className="text-[9px] font-bold text-rose-600 flex items-center gap-0.5 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded">
                            <AlertCircle className="h-2.5 w-2.5 text-rose-600 shrink-0" />
                            {fieldErrors.pgFloors}
                          </span>
                        )}
                      </div>
                      <input
                        type="number"
                        min="1"
                        max="30"
                        placeholder="e.g. 3"
                        value={pgFloors}
                        onChange={(e) => {
                          setPgFloors(sanitizeNumericInput(e.target.value));
                          clearFieldError('pgFloors');
                        }}
                        className={`w-full px-3 py-2 rounded-xl border text-xs font-bold transition focus:outline-none ${
                          fieldErrors.pgFloors
                            ? 'border-rose-500 bg-rose-50/20 ring-1 ring-rose-500/30'
                            : 'border-[#D2DDD7] focus:border-[#171717]'
                        }`}
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-[#171717]">
                          Rooms Per Floor <span className="text-rose-600">*</span>
                        </label>
                        {fieldErrors.pgRoomsPerFloor && (
                          <span className="text-[9px] font-bold text-rose-600 flex items-center gap-0.5 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded">
                            <AlertCircle className="h-2.5 w-2.5 text-rose-600 shrink-0" />
                            {fieldErrors.pgRoomsPerFloor}
                          </span>
                        )}
                      </div>
                      <input
                        type="number"
                        min="1"
                        max="50"
                        placeholder="e.g. 6"
                        value={pgRoomsPerFloor}
                        onChange={(e) => {
                          setPgRoomsPerFloor(sanitizeNumericInput(e.target.value));
                          clearFieldError('pgRoomsPerFloor');
                        }}
                        className={`w-full px-3 py-2 rounded-xl border text-xs font-bold transition focus:outline-none ${
                          fieldErrors.pgRoomsPerFloor
                            ? 'border-rose-500 bg-rose-50/20 ring-1 ring-rose-500/30'
                            : 'border-[#D2DDD7] focus:border-[#171717]'
                        }`}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-bold text-[#171717]">Default Room Sharing Tier (for quick generate)</label>
                      {pgRoomsConfig.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            setPgRoomsConfig(prev => prev.map(r => ({ ...r, sharingType: pgSharingType })));
                          }}
                          className="text-[10px] font-bold text-indigo-700 hover:text-indigo-900 underline cursor-pointer"
                        >
                          Apply {pgSharingType} to all {pgRoomsConfig.length} rooms
                        </button>
                      ) : (
                        <span className="text-[10px] text-[#666666]">Customize each room individually below</span>
                      )}
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                      {(['Single', '2-Sharing', '3-Sharing', '4-Sharing', '5-Sharing', '6-Sharing'] as const).map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => {
                            const prevDefault = pgSharingType;
                            setPgSharingType(s);
                            // If all generated rooms are still uniformly set to the previous default tier, sync them immediately
                            setPgRoomsConfig(prev => {
                              if (prev.length === 0) return prev;
                              const allMatchPrev = prev.every(r => r.sharingType === prevDefault);
                              return allMatchPrev ? prev.map(r => ({ ...r, sharingType: s })) : prev;
                            });
                          }}
                          className={`py-2 px-1.5 rounded-xl border text-[11px] font-bold transition cursor-pointer text-center ${
                            pgSharingType === s
                              ? 'border-[#171717] bg-[#E8F0EC] text-[#171717]'
                              : 'border-[#D2DDD7] text-[#666666] hover:bg-[#ffffff]'
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-[#171717]">
                          Rent per Bed / Month (₹) <span className="text-rose-600">*</span>
                        </label>
                        {fieldErrors.pgRentPerBed && (
                          <span className="text-[9px] font-bold text-rose-600 flex items-center gap-0.5 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded">
                            <AlertCircle className="h-2.5 w-2.5 text-rose-600 shrink-0" />
                            {fieldErrors.pgRentPerBed}
                          </span>
                        )}
                      </div>
                      <input
                        type="number"
                        placeholder="e.g. 12000"
                        value={pgRentPerBed}
                        onChange={(e) => {
                          setPgRentPerBed(sanitizeNumericInput(e.target.value));
                          clearFieldError('pgRentPerBed');
                        }}
                        className={`w-full px-3 py-2 rounded-xl border text-xs font-bold transition focus:outline-none ${
                          fieldErrors.pgRentPerBed
                            ? 'border-rose-500 bg-rose-50/20 ring-1 ring-rose-500/30'
                            : 'border-[#D2DDD7] text-[#171717] focus:border-[#171717]'
                        }`}
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-[#171717]">
                          Security Deposit / Bed (₹) <span className="text-rose-600">*</span>
                        </label>
                        {fieldErrors.pgDepositPerBed && (
                          <span className="text-[9px] font-bold text-rose-600 flex items-center gap-0.5 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded">
                            <AlertCircle className="h-2.5 w-2.5 text-rose-600 shrink-0" />
                            {fieldErrors.pgDepositPerBed}
                          </span>
                        )}
                      </div>
                      <input
                        type="number"
                        placeholder="e.g. 24000"
                        value={pgDepositPerBed}
                        onChange={(e) => {
                          setPgDepositPerBed(sanitizeNumericInput(e.target.value));
                          clearFieldError('pgDepositPerBed');
                        }}
                        className={`w-full px-3 py-2 rounded-xl border text-xs font-bold transition focus:outline-none ${
                          fieldErrors.pgDepositPerBed
                            ? 'border-rose-500 bg-rose-50/20 ring-1 ring-rose-500/30'
                            : 'border-[#D2DDD7] text-[#171717] focus:border-[#171717]'
                        }`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1 border-t border-[#E0E0E0]">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[#171717]">Gender Policy</label>
                      <select
                        value={pgGenderPolicy}
                        onChange={(e) => setPgGenderPolicy(e.target.value as any)}
                        className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] text-xs bg-white font-medium"
                      >
                        <option value="Male Only">Male Only</option>
                        <option value="Female Only">Female Only</option>
                        <option value="Unisex / Co-ed">Unisex / Co-ed</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[#171717]">Electricity Billing</label>
                      <select
                        value={pgElectricityBilling}
                        onChange={(e) => setPgElectricityBilling(e.target.value as any)}
                        className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] text-xs bg-white font-medium"
                      >
                        <option value="Sub-meter OCR">Sub-meter OCR (Per room)</option>
                        <option value="Equal Split">Equal Split across beds</option>
                        <option value="Included in Rent">Included in Rent (Fixed)</option>
                      </select>
                    </div>
                  </div>

                  {/* Room-Wise Sharing Configuration (Mixed 1/2/3/4/5/6 Sharing Per Room) */}
                  <div className="pt-3 border-t border-[#E0E0E0] space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h4 className="text-xs font-black text-[#171717]">Room-Wise Sharing Setup</h4>
                        <p className="text-[10px] text-[#666666]">
                          Set different sharing per room (e.g. Room 101 = 2-Sharing, Room 102 = 4-Sharing) and custom rent per bed
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={generatePgRoomsFromGrid}
                          className="px-2.5 py-1.5 rounded-xl bg-[#06110c] hover:bg-[#171717] text-white text-[10px] font-bold cursor-pointer transition whitespace-nowrap"
                        >
                          {pgRoomsConfig.length > 0 ? 'Regenerate Rooms' : 'Generate Rooms Grid'}
                        </button>
                        <button
                          type="button"
                          onClick={addCustomPgRoom}
                          className="px-2.5 py-1.5 rounded-xl bg-[#E8F0EC] hover:bg-[#D2DDD7] text-[#06110c] text-[10px] font-bold cursor-pointer transition flex items-center gap-1 whitespace-nowrap"
                        >
                          <Plus className="h-3 w-3" />
                          <span>Add Room</span>
                        </button>
                      </div>
                    </div>

                    {fieldErrors.pgRoomsConfig && (
                      <div className="p-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold flex items-center gap-1.5">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        <span>{fieldErrors.pgRoomsConfig}</span>
                      </div>
                    )}

                    {pgRoomsConfig.length === 0 ? (
                      <div className="p-3.5 rounded-xl bg-[#F7F8F6] border border-dashed border-[#D2DDD7] text-center space-y-1">
                        <div className="text-[11px] font-bold text-[#171717]">
                          No custom room-wise layout yet — click &ldquo;Generate Rooms Grid&rdquo; or &ldquo;+ Add Room&rdquo;
                        </div>
                        <div className="text-[10px] text-[#666666]">
                          If skipped, all generated rooms will use the default tier above ({pgSharingType}).
                        </div>
                      </div>
                    ) : (
                      <>
                        {/* Sharing Summary Strip */}
                        <div className="p-2.5 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] flex flex-wrap items-center justify-between gap-2 text-[10px]">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-black text-[#06110c]">{pgRoomsConfig.length} Rooms</span>
                            <span className="text-[#666666]">•</span>
                            <span className="font-black text-indigo-800">{calculatedTotalUnits()} Total Beds</span>
                            {Object.entries(
                              pgRoomsConfig.reduce<Record<string, number>>((acc, r) => {
                                acc[r.sharingType] = (acc[r.sharingType] || 0) + 1;
                                return acc;
                              }, {})
                            ).map(([tier, cnt]) => (
                              <span key={tier} className="px-1.5 py-0.5 rounded bg-white border border-[#D2DDD7] font-bold text-[#171717]">
                                {cnt}× {tier}
                              </span>
                            ))}
                          </div>
                          <span className="font-black text-emerald-800">
                            Expected: ₹{calculatedMonthlyRent().toLocaleString('en-IN')}/mo
                          </span>
                        </div>

                        <div className="overflow-x-auto max-h-64 border border-[#D2DDD7] rounded-xl">
                          <table className="w-full text-[11px] text-left">
                            <thead className="bg-[#F7F8F6] text-[#546E7A] uppercase text-[9px] sticky top-0 border-b border-[#D2DDD7]">
                              <tr>
                                <th className="py-2 px-2">Room #</th>
                                <th className="py-2 px-2">Floor</th>
                                <th className="py-2 px-2">Sharing</th>
                                <th className="py-2 px-2">Beds Preview</th>
                                <th className="py-2 px-2">Rent/Bed (₹)</th>
                                <th className="py-2 px-2">Deposit/Bed (₹)</th>
                                <th className="py-2 px-2 text-center">AC</th>
                                <th className="py-2 px-2 text-right"></th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E0E0E0] bg-white">
                              {pgRoomsConfig.map((room, idx) => {
                                const bedCount = bedsCountForSharing(room.sharingType);
                                const bedCodes = Array.from({ length: bedCount }, (_, b) => `${room.roomNumber}-${String.fromCharCode(65 + b)}`);
                                return (
                                  <tr key={idx} className="hover:bg-[#F7F8F6]">
                                    <td className="py-1.5 px-2">
                                      <input
                                        type="text"
                                        value={room.roomNumber}
                                        onChange={(e) => {
                                          updatePgRoomRow(idx, { roomNumber: e.target.value });
                                          clearFieldError('pgRoomsConfig');
                                        }}
                                        className="w-16 px-2 py-1 rounded-lg border border-[#D2DDD7] font-bold text-[#171717] text-[11px]"
                                      />
                                    </td>
                                    <td className="py-1.5 px-2">
                                      <input
                                        type="text"
                                        inputMode="numeric"
                                        value={room.floor ? String(room.floor) : ''}
                                        onChange={(e) => {
                                          const clean = sanitizeNumericInput(e.target.value);
                                          updatePgRoomRow(idx, { floor: clean === '' ? 0 : Math.min(30, parseInt(clean, 10) || 1) });
                                        }}
                                        onBlur={() => {
                                          if (!room.floor || room.floor < 1) updatePgRoomRow(idx, { floor: 1 });
                                        }}
                                        className="w-12 px-1.5 py-1 rounded-lg border border-[#D2DDD7] font-bold text-[#171717] text-[11px]"
                                      />
                                    </td>
                                    <td className="py-1.5 px-2">
                                      <select
                                        value={room.sharingType}
                                        onChange={(e) => updatePgRoomRow(idx, { sharingType: e.target.value as RoomSharingType })}
                                        className="px-2 py-1 rounded-lg border border-[#D2DDD7] bg-white font-bold text-[#171717] text-[11px]"
                                      >
                                        <option value="Single">Single (1)</option>
                                        <option value="2-Sharing">2-Sharing (2)</option>
                                        <option value="3-Sharing">3-Sharing (3)</option>
                                        <option value="4-Sharing">4-Sharing (4)</option>
                                        <option value="5-Sharing">5-Sharing (5)</option>
                                        <option value="6-Sharing">6-Sharing (6)</option>
                                      </select>
                                    </td>
                                    <td className="py-1.5 px-2">
                                      <div className="flex flex-wrap gap-1">
                                        {bedCodes.map(bc => (
                                          <span key={bc} className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 font-mono text-[9px] font-bold border border-indigo-200">
                                            {bc}
                                          </span>
                                        ))}
                                      </div>
                                    </td>
                                    <td className="py-1.5 px-2">
                                      <input
                                        type="text"
                                        inputMode="numeric"
                                        placeholder="e.g. 6500"
                                        value={room.rentPerBed === 0 ? '' : String(room.rentPerBed)}
                                        onChange={(e) => {
                                          const clean = sanitizeNumericInput(e.target.value);
                                          updatePgRoomRow(idx, { rentPerBed: clean === '' ? 0 : Math.max(0, Number(clean) || 0) });
                                          clearFieldError('pgRoomsConfig');
                                        }}
                                        className="w-20 px-2 py-1 rounded-lg border border-[#D2DDD7] font-bold text-[#171717] text-[11px]"
                                      />
                                    </td>
                                    <td className="py-1.5 px-2">
                                      <input
                                        type="text"
                                        inputMode="numeric"
                                        placeholder="e.g. 13000"
                                        value={room.depositPerBed === 0 ? '' : String(room.depositPerBed)}
                                        onChange={(e) => {
                                          const clean = sanitizeNumericInput(e.target.value);
                                          updatePgRoomRow(idx, { depositPerBed: clean === '' ? 0 : Math.max(0, Number(clean) || 0) });
                                        }}
                                        className="w-20 px-2 py-1 rounded-lg border border-[#D2DDD7] font-bold text-[#171717] text-[11px]"
                                      />
                                    </td>
                                    <td className="py-1.5 px-2 text-center">
                                      <input
                                        type="checkbox"
                                        checked={Boolean(room.ac)}
                                        onChange={(e) => updatePgRoomRow(idx, { ac: e.target.checked })}
                                        className="accent-[#06110c] cursor-pointer"
                                      />
                                    </td>
                                    <td className="py-1.5 px-2 text-right">
                                      <button
                                        type="button"
                                        onClick={() => removePgRoomRow(idx)}
                                        className="p-1 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                                        title="Remove room"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* FLAT ONLY */}
              {selectedAsset.type === 'Flat' && (
                <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#D2DDD7] space-y-4 shadow-2xs">
                  <div className="grid grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[#171717]">BHK Layout</label>
                      <select
                        value={flatBhkType}
                        onChange={(e) => setFlatBhkType(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] text-xs bg-white font-bold"
                      >
                        <option value="1 RK / Studio">1 RK / Studio</option>
                        <option value="1 BHK">1 BHK</option>
                        <option value="2 BHK">2 BHK</option>
                        <option value="3 BHK">3 BHK</option>
                        <option value="4 BHK Penthouse">4 BHK Penthouse</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-[#171717]">
                          Unit Number <span className="text-rose-600">*</span>
                        </label>
                        {fieldErrors.flatUnitNumber && (
                          <span className="text-[9px] font-bold text-rose-600 flex items-center gap-0.5 bg-rose-50 border border-rose-200 px-1 py-0.5 rounded">
                            <AlertCircle className="h-2.5 w-2.5 text-rose-600 shrink-0" />
                            {fieldErrors.flatUnitNumber}
                          </span>
                        )}
                      </div>
                      <input
                        type="text"
                        value={flatUnitNumber}
                        onChange={(e) => {
                          setFlatUnitNumber(e.target.value);
                          clearFieldError('flatUnitNumber');
                        }}
                        placeholder="e.g. 402 or Flat 3B"
                        className={`w-full px-3 py-2 rounded-xl border text-xs font-bold transition focus:outline-none ${
                          fieldErrors.flatUnitNumber
                            ? 'border-rose-500 bg-rose-50/20 ring-1 ring-rose-500/30'
                            : 'border-[#D2DDD7] focus:border-[#171717]'
                        }`}
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[#171717]">Floor Number</label>
                      <input
                        type="number"
                        placeholder="e.g. 4"
                        value={flatFloorNumber}
                        onChange={(e) => setFlatFloorNumber(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-[#171717]">
                          Monthly Rent for Flat (₹) <span className="text-rose-600">*</span>
                        </label>
                        {fieldErrors.flatMonthlyRent && (
                          <span className="text-[9px] font-bold text-rose-600 flex items-center gap-0.5 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded">
                            <AlertCircle className="h-2.5 w-2.5 text-rose-600 shrink-0" />
                            {fieldErrors.flatMonthlyRent}
                          </span>
                        )}
                      </div>
                      <input
                        type="number"
                        placeholder="e.g. 38000"
                        value={flatMonthlyRent}
                        onChange={(e) => {
                          setFlatMonthlyRent(e.target.value);
                          clearFieldError('flatMonthlyRent');
                        }}
                        className={`w-full px-3 py-2 rounded-xl border text-xs font-bold transition focus:outline-none ${
                          fieldErrors.flatMonthlyRent
                            ? 'border-rose-500 bg-rose-50/20 ring-1 ring-rose-500/30'
                            : 'border-[#D2DDD7] text-[#171717] focus:border-[#171717]'
                        }`}
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-[#171717]">
                          Security Deposit (₹) <span className="text-rose-600">*</span>
                        </label>
                        {fieldErrors.flatSecurityDeposit && (
                          <span className="text-[9px] font-bold text-rose-600 flex items-center gap-0.5 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded">
                            <AlertCircle className="h-2.5 w-2.5 text-rose-600 shrink-0" />
                            {fieldErrors.flatSecurityDeposit}
                          </span>
                        )}
                      </div>
                      <input
                        type="number"
                        placeholder="e.g. 150000"
                        value={flatSecurityDeposit}
                        onChange={(e) => {
                          setFlatSecurityDeposit(e.target.value);
                          clearFieldError('flatSecurityDeposit');
                        }}
                        className={`w-full px-3 py-2 rounded-xl border text-xs font-bold transition focus:outline-none ${
                          fieldErrors.flatSecurityDeposit
                            ? 'border-rose-500 bg-rose-50/20 ring-1 ring-rose-500/30'
                            : 'border-[#D2DDD7] text-[#171717] focus:border-[#171717]'
                        }`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1 border-t border-[#E0E0E0]">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-[#171717]">
                          Carpet Area (sq.ft) <span className="text-rose-600">*</span>
                        </label>
                        {fieldErrors.flatAreaSqFt && (
                          <span className="text-[9px] font-bold text-rose-600 flex items-center gap-0.5 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded">
                            <AlertCircle className="h-2.5 w-2.5 text-rose-600 shrink-0" />
                            {fieldErrors.flatAreaSqFt}
                          </span>
                        )}
                      </div>
                      <input
                        type="number"
                        placeholder="e.g. 1250"
                        value={flatAreaSqFt}
                        onChange={(e) => {
                          setFlatAreaSqFt(e.target.value);
                          clearFieldError('flatAreaSqFt');
                        }}
                        className={`w-full px-3 py-2 rounded-xl border text-xs transition focus:outline-none ${
                          fieldErrors.flatAreaSqFt
                            ? 'border-rose-500 bg-rose-50/20 ring-1 ring-rose-500/30'
                            : 'border-[#D2DDD7] focus:border-[#171717]'
                        }`}
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[#171717]">Society Maintenance (₹/mo)</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="e.g. 1000"
                        value={flatMaintenanceFee}
                        onChange={(e) => setFlatMaintenanceFee(sanitizeNumericInput(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] text-xs"
                      />
                    </div>
                  </div>

                  {/* Multi-Floor & Multi-Room Builder (respects subscription plan quota) */}
                  <div className="pt-3 border-t border-[#E0E0E0] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-xs font-black text-[#171717]">Multi-Floor &amp; Multi-Room Setup</h4>
                        <p className="text-[10px] text-[#666666]">
                          Add multiple floors &amp; rooms (e.g. 5 floors × 3 rooms = 15 rooms). Plan: <b>{planLimits.label}</b>
                          {!planLimits.isUnlimited && (
                            <> • Remaining rooms: <b>{remainingRoomsAllowance}</b></>
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={unitBuilderFloors}
                          onChange={(e) => setUnitBuilderFloors(sanitizeNumericInput(e.target.value))}
                          placeholder="Floors"
                          className="w-16 px-2 py-1.5 rounded-lg border border-[#D2DDD7] text-[11px] font-bold bg-white"
                          title="Number of Floors"
                        />
                        <span className="text-[10px] font-bold text-slate-500">fl ×</span>
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={unitBuilderRoomsPerFloor}
                          onChange={(e) => setUnitBuilderRoomsPerFloor(sanitizeNumericInput(e.target.value))}
                          placeholder="Rooms"
                          className="w-16 px-2 py-1.5 rounded-lg border border-[#D2DDD7] text-[11px] font-bold bg-white"
                          title="Rooms per Floor"
                        />
                        <button
                          type="button"
                          onClick={generateUnitRoomsFromGrid}
                          className="px-2.5 py-1.5 rounded-xl bg-[#06110c] hover:bg-[#171717] text-white text-[10px] font-bold cursor-pointer whitespace-nowrap"
                        >
                          Generate Rooms
                        </button>
                        <button
                          type="button"
                          onClick={addCustomUnitRoom}
                          className="px-2.5 py-1.5 rounded-xl bg-[#E8F0EC] hover:bg-[#D2DDD7] text-[#06110c] text-[10px] font-bold cursor-pointer flex items-center gap-1 whitespace-nowrap"
                        >
                          <Plus className="h-3 w-3" />
                          <span>Add Room</span>
                        </button>
                      </div>
                    </div>

                    {!planLimits.isUnlimited && (usedBuildingsCount >= planLimits.maxBuildings || unitRoomsConfig.length > remainingRoomsAllowance) && (
                      <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-[10px] font-bold text-amber-900">
                        Plan Limit Notice: Your current plan allows <b>{planLimits.label}</b> (Used: {usedBuildingsCount}/{planLimits.maxBuildings} buildings, {usedRoomsCount}/{planLimits.maxRooms} rooms). Upgrade to add more.
                      </div>
                    )}

                    {unitRoomsConfig.length > 0 && (
                      <div className="max-h-56 overflow-y-auto border border-[#D2DDD7] rounded-2xl">
                        <table className="w-full text-[11px] text-left">
                          <thead className="bg-[#E8F0EC] text-[#06110c] sticky top-0 text-[9px] uppercase">
                            <tr>
                              <th className="py-1.5 px-2">Room / Unit #</th>
                              <th className="py-1.5 px-2">Floor</th>
                              <th className="py-1.5 px-2">Type</th>
                              <th className="py-1.5 px-2">Rent (₹)</th>
                              <th className="py-1.5 px-2">Deposit (₹)</th>
                              <th className="py-1.5 px-2 text-right">Del</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {unitRoomsConfig.map((u, idx) => (
                              <tr key={idx}>
                                <td className="py-1.5 px-2">
                                  <input
                                    type="text"
                                    value={u.unitNumber}
                                    onChange={(e) => setUnitRoomsConfig(prev => prev.map((r, i) => i === idx ? { ...r, unitNumber: e.target.value } : r))}
                                    className="w-20 px-2 py-1 rounded-lg border border-[#D2DDD7] font-bold text-[11px]"
                                  />
                                </td>
                                <td className="py-1.5 px-2">
                                  <input
                                    type="number"
                                    min={1}
                                    value={u.floor}
                                    onChange={(e) => setUnitRoomsConfig(prev => prev.map((r, i) => i === idx ? { ...r, floor: Math.max(1, Number(e.target.value) || 1) } : r))}
                                    className="w-14 px-2 py-1 rounded-lg border border-[#D2DDD7] font-bold text-[11px]"
                                  />
                                </td>
                                <td className="py-1.5 px-2">
                                  <select
                                    value={u.type}
                                    onChange={(e) => setUnitRoomsConfig(prev => prev.map((r, i) => i === idx ? { ...r, type: e.target.value } : r))}
                                    className="w-36 min-w-[136px] px-2 py-1 rounded-lg border border-[#D2DDD7] bg-white font-bold text-[11px] text-[#171717]"
                                  >
                                    <option value={u.type}>{u.type || 'Select Type'}</option>
                                    <option value="1 BHK">1 BHK</option>
                                    <option value="2 BHK">2 BHK</option>
                                    <option value="3 BHK">3 BHK</option>
                                    <option value="4 BHK">4 BHK</option>
                                    <option value="Studio">Studio</option>
                                    <option value="Penthouse">Penthouse</option>
                                    <option value="Office Suite">Office Suite</option>
                                    <option value="Shop / Retail">Shop / Retail</option>
                                    <option value="Warehouse Bay">Warehouse Bay</option>
                                  </select>
                                </td>
                                <td className="py-1.5 px-2">
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={u.rentAmount === 0 ? '' : String(u.rentAmount)}
                                    onChange={(e) => {
                                      const clean = sanitizeNumericInput(e.target.value);
                                      setUnitRoomsConfig(prev => prev.map((r, i) => i === idx ? { ...r, rentAmount: clean === '' ? 0 : Number(clean) } : r));
                                    }}
                                    className="w-20 px-2 py-1 rounded-lg border border-[#D2DDD7] font-bold text-[11px]"
                                  />
                                </td>
                                <td className="py-1.5 px-2">
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={u.depositAmount === 0 ? '' : String(u.depositAmount)}
                                    onChange={(e) => {
                                      const clean = sanitizeNumericInput(e.target.value);
                                      setUnitRoomsConfig(prev => prev.map((r, i) => i === idx ? { ...r, depositAmount: clean === '' ? 0 : Number(clean) } : r));
                                    }}
                                    className="w-20 px-2 py-1 rounded-lg border border-[#D2DDD7] font-bold text-[11px]"
                                  />
                                </td>
                                <td className="py-1.5 px-2 text-right">
                                  <button
                                    type="button"
                                    onClick={() => setUnitRoomsConfig(prev => prev.filter((_, i) => i !== idx))}
                                    className="p-1 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* WAREHOUSE ONLY — Simplified Monthly Rent & Deposit Form */}
              {selectedAsset.type === 'Warehouse' && (
                <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#D2DDD7] space-y-4 shadow-2xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <label className="text-[11px] font-bold text-[#171717]">
                          Units / Loading Bays <span className="text-rose-600">*</span>
                        </label>
                        {fieldErrors.whUnitsCount && (
                          <span className="text-[9px] font-bold text-rose-600">{fieldErrors.whUnitsCount}</span>
                        )}
                      </div>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="e.g. 1"
                        value={whUnitsCount === 0 ? '' : String(whUnitsCount)}
                        onChange={(e) => {
                          const clean = e.target.value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '');
                          setWhUnitsCount(clean === '' ? '' : Math.max(1, Number(clean)));
                          clearFieldError('whUnitsCount');
                        }}
                        className={`w-full px-3 py-2 rounded-xl border text-xs font-bold transition focus:outline-none ${
                          fieldErrors.whUnitsCount ? 'border-rose-500 bg-rose-50/20' : 'border-[#D2DDD7] text-[#171717] focus:border-[#171717]'
                        }`}
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <label className="text-[11px] font-bold text-[#171717]">
                          Monthly Rent per Bay (₹) <span className="text-rose-600">*</span>
                        </label>
                        {fieldErrors.whMonthlyRent && (
                          <span className="text-[9px] font-bold text-rose-600">{fieldErrors.whMonthlyRent}</span>
                        )}
                      </div>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="e.g. 50000"
                        value={whMonthlyRent === 0 ? '' : String(whMonthlyRent)}
                        onChange={(e) => {
                          const clean = e.target.value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '');
                          setWhMonthlyRent(clean === '' ? '' : Number(clean));
                          clearFieldError('whMonthlyRent');
                        }}
                        className={`w-full px-3 py-2 rounded-xl border text-xs font-bold transition focus:outline-none ${
                          fieldErrors.whMonthlyRent ? 'border-rose-500 bg-rose-50/20' : 'border-[#D2DDD7] text-[#171717] focus:border-[#171717]'
                        }`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <label className="text-[11px] font-bold text-[#171717]">
                          Security Deposit (₹) <span className="text-rose-600">*</span>
                        </label>
                        {fieldErrors.whSecurityDeposit && (
                          <span className="text-[9px] font-bold text-rose-600">{fieldErrors.whSecurityDeposit}</span>
                        )}
                      </div>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="e.g. 150000"
                        value={whSecurityDeposit === '' ? '' : String(whSecurityDeposit)}
                        onChange={(e) => {
                          const clean = e.target.value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '');
                          setWhSecurityDeposit(clean === '' ? '' : Number(clean));
                          clearFieldError('whSecurityDeposit');
                        }}
                        className={`w-full px-3 py-2 rounded-xl border text-xs font-bold transition focus:outline-none ${
                          fieldErrors.whSecurityDeposit ? 'border-rose-500 bg-rose-50/20' : 'border-[#D2DDD7] text-[#171717] focus:border-[#171717]'
                        }`}
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[#171717]">Monthly Maintenance (₹) (Optional)</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="e.g. 5000"
                        value={whMaintenanceFee === '' ? '' : String(whMaintenanceFee)}
                        onChange={(e) => {
                          const clean = e.target.value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '');
                          setWhMaintenanceFee(clean === '' ? '' : Number(clean));
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] text-xs font-bold text-[#171717] focus:outline-none focus:border-[#171717]"
                      />
                    </div>
                  </div>

                  {Number(whMonthlyRent) > 0 && (
                    <div className="p-2.5 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-[#171717]">
                        Total Monthly: ₹{((Math.max(1, Number(whUnitsCount) || 1) * Number(whMonthlyRent)) + (Number(whMaintenanceFee) || 0)).toLocaleString('en-IN')}/mo
                      </span>
                      <span className="text-[#546E7A] font-semibold">
                        Deposit: ₹{(Number(whSecurityDeposit) || 0).toLocaleString('en-IN')}/bay
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-[#E0E0E0]">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[#546E7A]">Area (sq.ft) (Optional)</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="e.g. 5000"
                        value={whCarpetAreaSqFt}
                        onChange={(e) => setWhCarpetAreaSqFt(e.target.value.replace(/[^0-9]/g, ''))}
                        className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[#546E7A]">Clear Height (ft) (Optional)</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="e.g. 24"
                        value={whClearHeightFt}
                        onChange={(e) => setWhClearHeightFt(e.target.value.replace(/[^0-9]/g, ''))}
                        className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[#546E7A]">Lock-in (Months)</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="e.g. 11"
                        value={whLockInMonths}
                        onChange={(e) => setWhLockInMonths(e.target.value.replace(/[^0-9]/g, ''))}
                        className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* COMMERCIAL / OFFICE ONLY — Simplified Monthly Rent & Deposit Form (No per-sq.ft CAM trap) */}
              {(selectedAsset.type === 'Office' || selectedAsset.type === 'Commercial') && (
                <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#D2DDD7] space-y-4 shadow-2xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <label className="text-[11px] font-bold text-[#171717]">
                          Units / Office Suites <span className="text-rose-600">*</span>
                        </label>
                        {fieldErrors.commUnitsCount && (
                          <span className="text-[9px] font-bold text-rose-600">{fieldErrors.commUnitsCount}</span>
                        )}
                      </div>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="e.g. 1"
                        value={commUnitsCount === 0 ? '' : String(commUnitsCount)}
                        onChange={(e) => {
                          const clean = e.target.value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '');
                          setCommUnitsCount(clean === '' ? '' : Math.max(1, Number(clean)));
                          clearFieldError('commUnitsCount');
                        }}
                        className={`w-full px-3 py-2 rounded-xl border text-xs font-bold transition focus:outline-none ${
                          fieldErrors.commUnitsCount ? 'border-rose-500 bg-rose-50/20' : 'border-[#D2DDD7] text-[#171717] focus:border-[#171717]'
                        }`}
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <label className="text-[11px] font-bold text-[#171717]">
                          Monthly Rent per Suite (₹) <span className="text-rose-600">*</span>
                        </label>
                        {fieldErrors.commMonthlyRent && (
                          <span className="text-[9px] font-bold text-rose-600">{fieldErrors.commMonthlyRent}</span>
                        )}
                      </div>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="e.g. 12000"
                        value={commMonthlyRent === 0 ? '' : String(commMonthlyRent)}
                        onChange={(e) => {
                          const clean = e.target.value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '');
                          setCommMonthlyRent(clean === '' ? '' : Number(clean));
                          clearFieldError('commMonthlyRent');
                        }}
                        className={`w-full px-3 py-2 rounded-xl border text-xs font-bold transition focus:outline-none ${
                          fieldErrors.commMonthlyRent ? 'border-rose-500 bg-rose-50/20' : 'border-[#D2DDD7] text-[#171717] focus:border-[#171717]'
                        }`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <label className="text-[11px] font-bold text-[#171717]">
                          Security Deposit (₹) <span className="text-rose-600">*</span>
                        </label>
                        {fieldErrors.commSecurityDeposit && (
                          <span className="text-[9px] font-bold text-rose-600">{fieldErrors.commSecurityDeposit}</span>
                        )}
                      </div>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="e.g. 50000"
                        value={commSecurityDeposit === '' ? '' : String(commSecurityDeposit)}
                        onChange={(e) => {
                          const clean = e.target.value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '');
                          setCommSecurityDeposit(clean === '' ? '' : Number(clean));
                          clearFieldError('commSecurityDeposit');
                        }}
                        className={`w-full px-3 py-2 rounded-xl border text-xs font-bold transition focus:outline-none ${
                          fieldErrors.commSecurityDeposit ? 'border-rose-500 bg-rose-50/20' : 'border-[#D2DDD7] text-[#171717] focus:border-[#171717]'
                        }`}
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[#171717]">Monthly Maintenance (₹) (Optional)</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="e.g. 2000"
                        value={commMaintenanceFee === '' ? '' : String(commMaintenanceFee)}
                        onChange={(e) => {
                          const clean = e.target.value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '');
                          setCommMaintenanceFee(clean === '' ? '' : Number(clean));
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] text-xs font-bold text-[#171717] focus:outline-none focus:border-[#171717]"
                      />
                    </div>
                  </div>

                  {Number(commMonthlyRent) > 0 && (
                    <div className="p-2.5 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-[#171717]">
                        Total Monthly: ₹{((Math.max(1, unitRoomsConfig.length > 0 ? unitRoomsConfig.length : (Number(commUnitsCount) || 1)) * Number(commMonthlyRent)) + (Number(commMaintenanceFee) || 0)).toLocaleString('en-IN')}/mo
                      </span>
                      <span className="text-[#546E7A] font-semibold">
                        Deposit: ₹{(Number(commSecurityDeposit) || 0).toLocaleString('en-IN')}/suite
                      </span>
                    </div>
                  )}

                  {/* Commercial Multi-Floor & Bulk Suites Builder */}
                  <div className="pt-3 border-t border-[#E0E0E0] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-xs font-black text-[#171717]">Bulk Multi-Floor Suites Setup</h4>
                        <p className="text-[10px] text-[#666666]">
                          Generate multiple commercial floors &amp; suites in one click (e.g. 5 floors × 3 suites = 15 suites).
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={unitBuilderFloors}
                          onChange={(e) => setUnitBuilderFloors(Math.max(1, Number(e.target.value) || 1))}
                          className="w-14 px-2 py-1.5 rounded-xl border border-[#D2DDD7] text-xs font-bold text-center"
                          title="Floors"
                        />
                        <span className="text-[10px] text-[#546E7A] font-bold">fl ×</span>
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={unitBuilderRoomsPerFloor}
                          onChange={(e) => setUnitBuilderRoomsPerFloor(Math.max(1, Number(e.target.value) || 1))}
                          className="w-14 px-2 py-1.5 rounded-xl border border-[#D2DDD7] text-xs font-bold text-center"
                          title="Suites per floor"
                        />
                        <button
                          type="button"
                          onClick={generateUnitRoomsFromGrid}
                          className="px-3 py-1.5 rounded-xl bg-[#06110c] text-white text-[11px] font-bold cursor-pointer"
                        >
                          Generate Suites
                        </button>
                        <button
                          type="button"
                          onClick={addCustomUnitRoom}
                          className="px-3 py-1.5 rounded-xl bg-[#E8F0EC] text-[#06110c] text-[11px] font-bold border border-[#D2DDD7] cursor-pointer"
                        >
                          + Add Suite
                        </button>
                      </div>
                    </div>

                    {unitRoomsConfig.length > 0 && (
                      <div className="overflow-x-auto max-h-60 border border-[#D2DDD7] rounded-2xl">
                        <table className="w-full text-left text-[11px] min-w-[540px]">
                          <thead className="bg-[#E8F0EC] text-[#06110c] text-[9px] uppercase sticky top-0">
                            <tr>
                              <th className="py-2 px-2">Suite #</th>
                              <th className="py-2 px-2">Floor</th>
                              <th className="py-2 px-2">Type</th>
                              <th className="py-2 px-2">Rent (₹)</th>
                              <th className="py-2 px-2">Deposit (₹)</th>
                              <th className="py-2 px-2 text-right">Del</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#EEF2F0]">
                            {unitRoomsConfig.map((u, idx) => (
                              <tr key={`comm-u-${idx}`}>
                                <td className="py-1.5 px-2">
                                  <input
                                    type="text"
                                    value={u.unitNumber}
                                    onChange={(e) => setUnitRoomsConfig(prev => prev.map((r, i) => i === idx ? { ...r, unitNumber: e.target.value } : r))}
                                    className="w-24 px-2 py-1 rounded-lg border border-[#D2DDD7] font-bold text-[11px]"
                                  />
                                </td>
                                <td className="py-1.5 px-2">
                                  <input
                                    type="number"
                                    min={1}
                                    value={u.floor}
                                    onChange={(e) => setUnitRoomsConfig(prev => prev.map((r, i) => i === idx ? { ...r, floor: Math.max(1, Number(e.target.value) || 1) } : r))}
                                    className="w-14 px-2 py-1 rounded-lg border border-[#D2DDD7] font-bold text-[11px]"
                                  />
                                </td>
                                <td className="py-1.5 px-2">
                                  <select
                                    value={u.type}
                                    onChange={(e) => setUnitRoomsConfig(prev => prev.map((r, i) => i === idx ? { ...r, type: e.target.value } : r))}
                                    className="w-32 px-2 py-1 rounded-lg border border-[#D2DDD7] bg-white font-bold text-[11px]"
                                  >
                                    <option value={u.type}>{u.type}</option>
                                    <option value="Office Suite">Office Suite</option>
                                    <option value="Shop / Retail">Shop / Retail</option>
                                    <option value="Co-Working Desk">Co-Working Desk</option>
                                    <option value="Showroom">Showroom</option>
                                    <option value="Warehouse Bay">Warehouse Bay</option>
                                  </select>
                                </td>
                                <td className="py-1.5 px-2">
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={u.rentAmount === 0 ? '' : String(u.rentAmount)}
                                    onChange={(e) => {
                                      const clean = sanitizeNumericInput(e.target.value);
                                      setUnitRoomsConfig(prev => prev.map((r, i) => i === idx ? { ...r, rentAmount: clean === '' ? 0 : Number(clean) } : r));
                                    }}
                                    className="w-20 px-2 py-1 rounded-lg border border-[#D2DDD7] font-bold text-[11px]"
                                  />
                                </td>
                                <td className="py-1.5 px-2">
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={u.depositAmount === 0 ? '' : String(u.depositAmount)}
                                    onChange={(e) => {
                                      const clean = sanitizeNumericInput(e.target.value);
                                      setUnitRoomsConfig(prev => prev.map((r, i) => i === idx ? { ...r, depositAmount: clean === '' ? 0 : Number(clean) } : r));
                                    }}
                                    className="w-20 px-2 py-1 rounded-lg border border-[#D2DDD7] font-bold text-[11px]"
                                  />
                                </td>
                                <td className="py-1.5 px-2 text-right">
                                  <button
                                    type="button"
                                    onClick={() => setUnitRoomsConfig(prev => prev.filter((_, i) => i !== idx))}
                                    className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-[#E0E0E0]">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[#546E7A]">Fit-Out Status</label>
                      <select
                        value={commFitOutStatus}
                        onChange={(e) => setCommFitOutStatus(e.target.value as any)}
                        className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] text-xs bg-white font-bold"
                      >
                        <option value="Plug & Play Furnished">Plug &amp; Play Furnished</option>
                        <option value="Warm Shell">Warm Shell</option>
                        <option value="Bare Shell">Bare Shell</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[#546E7A]">Area (sq.ft) (Optional)</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="e.g. 600"
                        value={commCarpetSqFt}
                        onChange={(e) => setCommCarpetSqFt(e.target.value.replace(/[^0-9]/g, ''))}
                        className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[#546E7A]">Lock-in (Months)</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="e.g. 11"
                        value={commLockInMonths}
                        onChange={(e) => setCommLockInMonths(e.target.value.replace(/[^0-9]/g, ''))}
                        className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* VILLA / FARMHOUSE ONLY */}
              {(selectedAsset.type === 'Independent House' || selectedAsset.type === 'Farmhouse' || selectedAsset.type === 'Villa') && (
                <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#D2DDD7] space-y-4 shadow-2xs">
                  <div className="grid grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-[#171717]">
                          Bedrooms <span className="text-rose-600">*</span>
                        </label>
                        {fieldErrors.villaBedrooms && (
                          <span className="text-[9px] font-bold text-rose-600 flex items-center gap-0.5 bg-rose-50 border border-rose-200 px-1 py-0.5 rounded">
                            <AlertCircle className="h-2.5 w-2.5 text-rose-600 shrink-0" />
                            {fieldErrors.villaBedrooms}
                          </span>
                        )}
                      </div>
                      <input
                        type="number"
                        placeholder="e.g. 4"
                        value={villaBedrooms}
                        onChange={(e) => {
                          setVillaBedrooms(e.target.value);
                          clearFieldError('villaBedrooms');
                        }}
                        className={`w-full px-3 py-2 rounded-xl border text-xs font-bold transition focus:outline-none ${
                          fieldErrors.villaBedrooms
                            ? 'border-rose-500 bg-rose-50/20 ring-1 ring-rose-500/30'
                            : 'border-[#D2DDD7] focus:border-[#171717]'
                        }`}
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-[#171717]">
                          Built-up (sq.ft) <span className="text-rose-600">*</span>
                        </label>
                        {fieldErrors.villaBuiltUpSqFt && (
                          <span className="text-[9px] font-bold text-rose-600 flex items-center gap-0.5 bg-rose-50 border border-rose-200 px-1 py-0.5 rounded">
                            <AlertCircle className="h-2.5 w-2.5 text-rose-600 shrink-0" />
                            {fieldErrors.villaBuiltUpSqFt}
                          </span>
                        )}
                      </div>
                      <input
                        type="number"
                        placeholder="e.g. 4200"
                        value={villaBuiltUpSqFt}
                        onChange={(e) => {
                          setVillaBuiltUpSqFt(e.target.value);
                          clearFieldError('villaBuiltUpSqFt');
                        }}
                        className={`w-full px-3 py-2 rounded-xl border text-xs font-bold transition focus:outline-none ${
                          fieldErrors.villaBuiltUpSqFt
                            ? 'border-rose-500 bg-rose-50/20 ring-1 ring-rose-500/30'
                            : 'border-[#D2DDD7] focus:border-[#171717]'
                        }`}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[#171717]">Private Lawn (sq.ft)</label>
                      <input
                        type="number"
                        placeholder="e.g. 8500"
                        value={villaPlotSqFt}
                        onChange={(e) => setVillaPlotSqFt(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-[#171717]">
                          Monthly Rent / Tariff (₹) <span className="text-rose-600">*</span>
                        </label>
                        {fieldErrors.villaMonthlyRent && (
                          <span className="text-[9px] font-bold text-rose-600 flex items-center gap-0.5 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded">
                            <AlertCircle className="h-2.5 w-2.5 text-rose-600 shrink-0" />
                            {fieldErrors.villaMonthlyRent}
                          </span>
                        )}
                      </div>
                      <input
                        type="number"
                        placeholder="e.g. 125000"
                        value={villaMonthlyRent}
                        onChange={(e) => {
                          setVillaMonthlyRent(e.target.value);
                          clearFieldError('villaMonthlyRent');
                        }}
                        className={`w-full px-3 py-2 rounded-xl border text-xs font-bold transition focus:outline-none ${
                          fieldErrors.villaMonthlyRent
                            ? 'border-rose-500 bg-rose-50/20 ring-1 ring-rose-500/30'
                            : 'border-[#D2DDD7] text-[#171717] focus:border-[#171717]'
                        }`}
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-[#171717]">
                          Security Deposit (₹) <span className="text-rose-600">*</span>
                        </label>
                        {fieldErrors.villaSecurityDeposit && (
                          <span className="text-[9px] font-bold text-rose-600 flex items-center gap-0.5 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded">
                            <AlertCircle className="h-2.5 w-2.5 text-rose-600 shrink-0" />
                            {fieldErrors.villaSecurityDeposit}
                          </span>
                        )}
                      </div>
                      <input
                        type="number"
                        placeholder="e.g. 375000"
                        value={villaSecurityDeposit}
                        onChange={(e) => {
                          setVillaSecurityDeposit(e.target.value);
                          clearFieldError('villaSecurityDeposit');
                        }}
                        className={`w-full px-3 py-2 rounded-xl border text-xs font-bold transition focus:outline-none ${
                          fieldErrors.villaSecurityDeposit
                            ? 'border-rose-500 bg-rose-50/20 ring-1 ring-rose-500/30'
                            : 'border-[#D2DDD7] text-[#171717] focus:border-[#171717]'
                        }`}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ============================================================ */}
          {/* STEP 3: IN-UNIT / TECHNICAL AMENITIES (Checklist)            */}
          {/* ============================================================ */}
          {currentStep === 3 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-xl sm:text-2xl font-black text-[#171717] tracking-tight">
                  {selectedAsset.type === 'PG' ? 'In-Room Furnishings' :
                   selectedAsset.type === 'Flat' ? 'Flat In-Unit Fittings & Appliances' :
                   selectedAsset.type === 'Warehouse' ? 'Industrial Power & Safety Infrastructure' :
                   selectedAsset.type === 'Office' ? 'Corporate Floor Plate Specifications' : 'Luxury Villa In-House Amenities'}
                </h2>
                <p className="text-xs text-[#666666] mt-0.5">
                  Select what exists directly inside this {selectedAsset.label}.
                </p>
              </div>

              <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#D2DDD7] space-y-3 shadow-2xs">
                {/* Dynamically Render Checklist */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(selectedAsset.type === 'PG' ? [
                    'Air Conditioner (AC)',
                    'Attached Washroom',
                    'Geyser',
                    'Orthopedic Bed & Mattress',
                    'Spacious Wardrobe with Lock',
                    'Study Desk & Chair',
                    'Private Balcony',
                    'Smart LED TV'
                  ] : selectedAsset.type === 'Flat' ? [
                    'Modular Kitchen & Chimney',
                    'Piped Gas (PNG)',
                    'Geysers in All Baths',
                    'Bedroom Wardrobes',
                    'Balcony Safety Grills',
                    'Covered Car Parking Slot',
                    'RO Water Purifier',
                    'Inverter Power Wiring'
                  ] : selectedAsset.type === 'Warehouse' ? [
                    '250 kVA Industrial HT Power',
                    '100% Industrial DG Backup',
                    'NFPA Fire Hydrants & Sprinklers',
                    'Roof Turbo Ventilators & Skylights',
                    '40ft Multi-Axle Truck Turning Apron',
                    'FM2 Laser Screed Floor (5T/sq.m)'
                  ] : (selectedAsset.type === 'Office' || selectedAsset.type === 'Commercial') ? [
                    'Central HVAC (Mon-Sat 8AM-8PM)',
                    'Dual Leased Line Fiber Redundancy',
                    'RFID Turnstiles & Biometric Access',
                    'High-Speed Passenger & Freight Elevators',
                    '100% N+1 DG Power Backup',
                    'Acoustic Boardroom with Video Wall'
                  ] : [
                    'Private Swimming Pool & Jacuzzi',
                    'Landscaped Private Lawn & Gazebo',
                    'Equipped Chef Kitchen & Bar Counter',
                    'Smart Home Automation & Climate Control',
                    'Private Home Theatre',
                    'Italian Marble Flooring'
                  ]).map((item) => {
                    const activeList = selectedAsset.type === 'PG' ? pgRoomAmenities :
                                       selectedAsset.type === 'Flat' ? flatFittings :
                                       selectedAsset.type === 'Warehouse' ? whInfrastructure :
                                       (selectedAsset.type === 'Office' || selectedAsset.type === 'Commercial') ? commFeatures : villaLuxuryAmenities;
                    const isChecked = activeList.includes(item);

                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => {
                          if (selectedAsset.type === 'PG') {
                            setPgRoomAmenities(prev => prev.includes(item) ? prev.filter(x => x !== item) : [...prev, item]);
                          } else if (selectedAsset.type === 'Flat') {
                            setFlatFittings(prev => prev.includes(item) ? prev.filter(x => x !== item) : [...prev, item]);
                          } else if (selectedAsset.type === 'Warehouse') {
                            setWhInfrastructure(prev => prev.includes(item) ? prev.filter(x => x !== item) : [...prev, item]);
                          } else if (selectedAsset.type === 'Office' || selectedAsset.type === 'Commercial') {
                            setCommFeatures(prev => prev.includes(item) ? prev.filter(x => x !== item) : [...prev, item]);
                          } else {
                            setVillaLuxuryAmenities(prev => prev.includes(item) ? prev.filter(x => x !== item) : [...prev, item]);
                          }
                        }}
                        className={`p-3 rounded-xl border text-left transition cursor-pointer flex items-center justify-between ${
                          isChecked
                            ? 'border-[#171717] bg-[#E8F0EC] text-[#171717]'
                            : 'border-[#D2DDD7] bg-white text-[#666666] hover:bg-[#ffffff]'
                        }`}
                      >
                        <span className="text-xs font-semibold">{item}</span>
                        <div className={`h-4 w-4 rounded-md border flex items-center justify-center shrink-0 ${
                          isChecked ? 'bg-[#171717] border-[#171717] text-white' : 'border-[#D2DDD7]'
                        }`}>
                          {isChecked && <Check className="h-3 w-3" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ============================================================ */}
          {/* STEP 4: SHARED BUILDING / CAMPUS AMENITIES (Checklist)       */}
          {/* ============================================================ */}
          {currentStep === 4 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-xl sm:text-2xl font-black text-[#171717] tracking-tight">
                  {selectedAsset.type === 'PG' ? 'Building Common Facilities' :
                   selectedAsset.type === 'Flat' ? 'Gated Society Facilities' :
                   selectedAsset.type === 'Warehouse' ? 'Logistics Park & Periphery Facilities' :
                   selectedAsset.type === 'Office' ? 'Commercial Tech Campus Amenities' : 'Private Estate Services'}
                </h2>
                <p className="text-xs text-[#666666] mt-0.5">
                  Shared infrastructure and security outside the unit.
                </p>
              </div>

              <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#D2DDD7] space-y-3 shadow-2xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(selectedAsset.type === 'PG' ? [
                    'CCTV 24/7',
                    'Security Guard',
                    'Biometric Door Access',
                    'Commercial RO Water Plant',
                    'Power Backup Generator',
                    'Lift / Elevator',
                    '2-Wheeler Parking',
                    'Rooftop Clothes Drying Area'
                  ] : selectedAsset.type === 'Flat' ? [
                    'Gated Society Security',
                    'Intercom to Gate',
                    'Passenger & Service Lifts',
                    '100% DG Power Backup',
                    'Swimming Pool & Clubhouse',
                    'Gymnasium',
                    'Children Play Area',
                    'EV Charging Bay'
                  ] : selectedAsset.type === 'Warehouse' ? [
                    '24/7 Armed Security & Boom Barriers',
                    '100-Ton Truck Weighbridge',
                    'Driver Restroom & Canteen',
                    'Mezzanine Admin Office Space',
                    'Heavy Vehicle Parking Slots',
                    'Perimeter High-Mast Lighting'
                  ] : (selectedAsset.type === 'Office' || selectedAsset.type === 'Commercial') ? [
                    'Food Court & Executive Cafeteria',
                    'Visitor Reception with Digital Passes',
                    'ATM & Retail Banking',
                    'Fire Safety NOC & Smoke Evacuation',
                    'Dedicated Smoking Terrace Zone',
                    'Multi-Level Car Parking (MLCP)'
                  ] : [
                    'Resident Caretaker / Butler On-Site',
                    'Dedicated Swimming Pool Maintenance',
                    'Gardener & Landscaping Care',
                    'Daily Housekeeping & Fresh Linen',
                    'Private Chef On Call'
                  ]).map((item) => {
                    const activeList = selectedAsset.type === 'PG' ? pgBuildingAmenities :
                                       selectedAsset.type === 'Flat' ? flatSocietyAmenities :
                                       selectedAsset.type === 'Warehouse' ? whCampusAmenities :
                                       (selectedAsset.type === 'Office' || selectedAsset.type === 'Commercial') ? commCampusAmenities : villaServices;
                    const isChecked = activeList.includes(item);

                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => {
                          if (selectedAsset.type === 'PG') {
                            setPgBuildingAmenities(prev => prev.includes(item) ? prev.filter(x => x !== item) : [...prev, item]);
                          } else if (selectedAsset.type === 'Flat') {
                            setFlatSocietyAmenities(prev => prev.includes(item) ? prev.filter(x => x !== item) : [...prev, item]);
                          } else if (selectedAsset.type === 'Warehouse') {
                            setWhCampusAmenities(prev => prev.includes(item) ? prev.filter(x => x !== item) : [...prev, item]);
                          } else if (selectedAsset.type === 'Office' || selectedAsset.type === 'Commercial') {
                            setCommCampusAmenities(prev => prev.includes(item) ? prev.filter(x => x !== item) : [...prev, item]);
                          } else {
                            setVillaServices(prev => prev.includes(item) ? prev.filter(x => x !== item) : [...prev, item]);
                          }
                        }}
                        className={`p-3 rounded-xl border text-left transition cursor-pointer flex items-center justify-between ${
                          isChecked
                            ? 'border-[#171717] bg-[#E8F0EC] text-[#171717]'
                            : 'border-[#D2DDD7] bg-white text-[#666666] hover:bg-[#ffffff]'
                        }`}
                      >
                        <span className="text-xs font-semibold">{item}</span>
                        <div className={`h-4 w-4 rounded-md border flex items-center justify-center shrink-0 ${
                          isChecked ? 'bg-[#171717] border-[#171717] text-white' : 'border-[#D2DDD7]'
                        }`}>
                          {isChecked && <Check className="h-3 w-3" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Parking Capacity & Allocation (ALL Property Types — auto-creates SQLite parking_slots) */}
              <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#D2DDD7] space-y-3 shadow-2xs">
                <div>
                  <h3 className="text-xs font-extrabold text-[#171717]">Parking Capacity &amp; Allocation</h3>
                  <p className="text-[11px] text-[#666666]">
                    {(selectedAsset.type === 'Commercial' || selectedAsset.type === 'Office' || selectedAsset.type === 'Warehouse')
                      ? 'Configure Bike, Car, and Heavy Vehicle / Truck bays — slots auto-create in SQLite for tenant allocation.'
                      : 'Configure Bike / 2-Wheeler and Car / 4-Wheeler slots — slots auto-create in SQLite for tenant allocation.'}
                  </p>
                </div>

                <div className={`grid gap-3 ${(selectedAsset.type === 'Commercial' || selectedAsset.type === 'Office' || selectedAsset.type === 'Warehouse') ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'}`}>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#171717]">Bike / 2-Wheeler Slots</label>
                    <input
                      type="number"
                      min={0}
                      max={200}
                      placeholder="e.g. 10"
                      value={parkingBikeSlots}
                      onChange={(e) => setParkingBikeSlots(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] bg-white text-xs font-bold text-[#171717]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#171717]">Car / 4-Wheeler Slots</label>
                    <input
                      type="number"
                      min={0}
                      max={200}
                      placeholder="e.g. 4"
                      value={parkingCarSlots}
                      onChange={(e) => setParkingCarSlots(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] bg-white text-xs font-bold text-[#171717]"
                    />
                  </div>

                  {(selectedAsset.type === 'Commercial' || selectedAsset.type === 'Office' || selectedAsset.type === 'Warehouse') && (
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[#171717]">Heavy Vehicle / Truck Bays</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        placeholder="e.g. 2"
                        value={parkingHeavySlots}
                        onChange={(e) => setParkingHeavySlots(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] bg-white text-xs font-bold text-[#171717]"
                      />
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#171717]">Allocation Option</label>
                    <select
                      value={parkingAllocationMode}
                      onChange={(e) => setParkingAllocationMode(e.target.value as any)}
                      className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] bg-white text-xs font-bold text-[#171717]"
                    >
                      <option value="Assigned Per Unit">Assigned Per Unit / Tenant</option>
                      <option value="Included in Rent">Included in Rent</option>
                      <option value="Paid Add-On">Paid Monthly Add-On</option>
                      <option value="First Come First Served">First Come First Served</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#171717]">Default Parking Fee / Month (₹)</label>
                    <input
                      type="number"
                      min={0}
                      placeholder="0 if included in rent"
                      value={parkingMonthlyFee}
                      onChange={(e) => setParkingMonthlyFee(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] bg-white text-xs font-bold text-[#171717]"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ============================================================ */}
          {/* STEP 5: SERVICES & RULES (Clean Placeholders)                */}
          {/* ============================================================ */}
          {currentStep === 5 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-xl sm:text-2xl font-black text-[#171717] tracking-tight">
                  {selectedAsset.type === 'PG' ? 'PG Services & House Rules' :
                   selectedAsset.type === 'Flat' ? 'Society Rules & Tenant Policies' :
                   selectedAsset.type === 'Warehouse' ? 'Logistics Protocols & Compliance' :
                   selectedAsset.type === 'Office' ? 'Commercial Leasing Standards' : 'Estate Guest Norms'}
                </h2>
                <p className="text-xs text-[#666666] mt-0.5">
                  Define operating expectations, curfews, and service schedules.
                </p>
              </div>

              {/* PG ONLY: Services, Meals & Curfews */}
              {selectedAsset.type === 'PG' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="bg-white p-4 rounded-2xl border border-[#D2DDD7] space-y-3.5 shadow-2xs">
                    <span className="text-xs font-bold text-[#171717] block border-b border-[#E0E0E0] pb-2">Included Services</span>
                    
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold text-[#666666] uppercase">Housekeeping Frequency</span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['Daily', 'Weekly', 'Bi-weekly'] as const).map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => setPgCleaningFreq(f)}
                            className={`py-1 text-center rounded-lg text-[10px] font-bold border transition ${
                              pgCleaningFreq === f ? 'bg-[#E8F0EC] border-[#171717] text-[#171717]' : 'border-[#D2DDD7] text-[#666666]'
                            }`}
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[10px] font-bold text-[#666666] uppercase">Meals Included</span>
                      <div className="flex gap-1.5">
                        {['Breakfast', 'Lunch', 'Dinner'].map((m) => {
                          const isInc = pgMealsIncluded.includes(m);
                          return (
                            <button
                              key={m}
                              type="button"
                              onClick={() => setPgMealsIncluded(prev => prev.includes(m) ? prev.filter(x => x !== m) : [...prev, m])}
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition flex items-center gap-1 ${
                                isInc ? 'bg-[#E8F0EC] border-[#171717] text-[#171717]' : 'border-[#D2DDD7] text-[#666666]'
                              }`}
                            >
                              {isInc && <Check className="h-3 w-3" />}
                              <span>{m}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-xs text-[#171717]">Washing Machine / Laundry</span>
                      <button
                        type="button"
                        onClick={() => setPgLaundryProvided(!pgLaundryProvided)}
                        className={`w-9 h-5 rounded-full transition-colors relative ${pgLaundryProvided ? 'bg-[#171717]' : 'bg-slate-200'}`}
                      >
                        <span className={`absolute top-0.5 left-0.5 bg-white w-4 h-4 rounded-full transition-transform ${pgLaundryProvided ? 'translate-x-4' : 'translate-x-0'}`} />
                      </button>
                    </div>
                  </div>

                  <div className="bg-white p-4 rounded-2xl border border-[#D2DDD7] space-y-3.5 shadow-2xs">
                    <span className="text-xs font-bold text-[#171717] block border-b border-[#E0E0E0] pb-2">House Rules & Curfew</span>

                    <div className="space-y-1">
                      <span className="text-[10px] font-bold text-[#666666] uppercase">Main Gate Curfew</span>
                      <div className="grid grid-cols-4 gap-1.5">
                        {['9 PM', '10 PM', '11 PM', 'None'].map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setPgGateClosingTime(t)}
                            className={`py-1 text-center rounded-lg text-[10px] font-bold border transition ${
                              pgGateClosingTime === t ? 'bg-[#E8F0EC] border-[#171717] text-[#171717]' : 'border-[#D2DDD7] text-[#666666]'
                            }`}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[10px] font-bold text-[#666666] uppercase">Guest Hours Cutoff</span>
                      <div className="grid grid-cols-4 gap-1.5">
                        {['8 PM', '9 PM', '10 PM', 'No curfew'].map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setPgGuestCurfew(t)}
                            className={`py-1 text-center rounded-lg text-[10px] font-bold border transition ${
                              pgGuestCurfew === t ? 'bg-[#E8F0EC] border-[#171717] text-[#171717]' : 'border-[#D2DDD7] text-[#666666]'
                            }`}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* FLAT ONLY: Society Rules */}
              {selectedAsset.type === 'Flat' && (
                <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#D2DDD7] space-y-4 shadow-2xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[#171717]">Tenant Preference</label>
                      <select
                        value={flatTenantPreference}
                        onChange={(e) => setFlatTenantPreference(e.target.value as any)}
                        className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] text-xs bg-white font-medium"
                      >
                        <option value="Family Preferred">Family Preferred</option>
                        <option value="Bachelors Allowed">Bachelors Allowed</option>
                        <option value="Any Welcome">Any Welcome</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[#171717]">Pet Policy</label>
                      <select
                        value={flatPetPolicy}
                        onChange={(e) => setFlatPetPolicy(e.target.value as any)}
                        className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] text-xs bg-white font-medium"
                      >
                        <option value="Pets Allowed">Pets Allowed</option>
                        <option value="No Pets">No Pets</option>
                        <option value="Small Pets Only">Small Pets Only</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1 border-t border-[#E0E0E0]">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[#171717]">Move-in Timings</label>
                      <input
                        type="text"
                        placeholder="e.g. Weekdays 9 AM - 6 PM only"
                        value={flatMoveInRule}
                        onChange={(e) => setFlatMoveInRule(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] text-xs"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[#171717]">Society Quiet Hours</label>
                      <input
                        type="text"
                        placeholder="e.g. 10 PM - 7 AM"
                        value={flatQuietHours}
                        onChange={(e) => setFlatQuietHours(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* WAREHOUSE ONLY */}
              {selectedAsset.type === 'Warehouse' && (
                <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#D2DDD7] space-y-4 shadow-2xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[#171717]">Logistics Operating Hours</label>
                      <select
                        value={whOperationsRule}
                        onChange={(e) => setWhOperationsRule(e.target.value as any)}
                        className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] text-xs bg-white font-medium"
                      >
                        <option value="24/7/365 Unrestricted Entry">24/7/365 Unrestricted Entry</option>
                        <option value="Standard Freight Timings">Standard Freight Timings (6 AM - 10 PM)</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[#171717]">HAZMAT Material Policy</label>
                      <select
                        value={whHazmatPolicy}
                        onChange={(e) => setWhHazmatPolicy(e.target.value as any)}
                        className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] text-xs bg-white font-medium"
                      >
                        <option value="Non-Hazardous Goods Only">Non-Hazardous Goods Only</option>
                        <option value="Class A Hazmat Approved">Class A Hazmat Approved</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1 pt-1 border-t border-[#E0E0E0]">
                    <label className="text-[11px] font-bold text-[#171717]">CAM Charges Rate (₹/sq.ft)</label>
                    <input
                      type="number"
                      placeholder="e.g. 3.5"
                      value={whCamRateSqFt}
                      onChange={(e) => setWhCamRateSqFt(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] text-xs font-bold"
                    />
                  </div>
                </div>
              )}

              {/* COMMERCIAL / OFFICE ONLY */}
              {(selectedAsset.type === 'Office' || selectedAsset.type === 'Commercial') && (
                <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#D2DDD7] space-y-4 shadow-2xs">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#171717]">Corporate Access Timings</label>
                    <select
                      value={commOperatingHours}
                      onChange={(e) => setCommOperatingHours(e.target.value as any)}
                      className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] text-xs bg-white font-medium"
                    >
                      <option value="24/7 ITeS Access Allowed">24/7 ITeS Access Allowed (2-Shift/3-Shift)</option>
                      <option value="Standard 8 AM - 9 PM">Standard Business Hours (8 AM - 9 PM)</option>
                    </select>
                  </div>

                  <div className="p-3 rounded-xl bg-[#E8F0EC] border border-[#171717]/20 text-[11px] text-[#171717] leading-relaxed">
                    <span className="font-bold">Sub-Meter Energy Protocol: </span>
                    Primary HVAC billed in CAM. High-density server room power & internal light fixtures metered separately at state Discom commercial tariff.
                  </div>
                </div>
              )}

              {/* VILLA / FARMHOUSE ONLY */}
              {(selectedAsset.type === 'Independent House' || selectedAsset.type === 'Farmhouse' || selectedAsset.type === 'Villa') && (
                <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#D2DDD7] space-y-4 shadow-2xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[#171717]">Maximum Guest Capacity</label>
                      <input
                        type="number"
                        placeholder="e.g. 12"
                        value={villaMaxGuests}
                        onChange={(e) => setVillaMaxGuests(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] text-xs font-bold"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-[#171717]">Outdoor Music Cutoff</label>
                      <input
                        type="text"
                        placeholder="e.g. No loud music after 10 PM"
                        value={villaQuietHours}
                        onChange={(e) => setVillaQuietHours(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] text-xs font-bold"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ============================================================ */}
          {/* STEP 6: PREVIEW & PUBLISH / AADHAAR KYC                      */}
          {/* ============================================================ */}
          {currentStep === 6 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-xl sm:text-2xl font-black text-[#171717] tracking-tight">
                  Almost there.
                </h2>
                <p className="text-xs text-[#666666] mt-0.5">
                  Verify your identity to publish your listing and activate automated rent collection.
                </p>
              </div>

              {/* Aadhaar Verification Box (Staywise Forest Theme) */}
              <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#171717]/30 space-y-4 shadow-sm">
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 rounded-full bg-[#E8F0EC] text-[#171717] flex items-center justify-center shrink-0">
                    <ShieldCheck className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-[#171717]">Verify ownership with Aadhaar</h3>
                    <p className="text-[11px] text-[#666666]">Government-backed instant verification to list on Staywise.</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {/* DigiLocker (Recommended) */}
                  <div className={`p-4 rounded-xl border transition flex flex-col justify-between space-y-3 ${
                    isKycVerified && kycMethod === 'digilocker'
                      ? 'border-[#171717] bg-[#E8F0EC]'
                      : 'border-[#D2DDD7] bg-white hover:border-[#171717]'
                  }`}>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-sm text-[#171717]">DigiLocker</span>
                        <span className="px-2 py-0.5 rounded-full bg-[#171717] text-white text-[9px] font-black uppercase">
                          Recommended
                        </span>
                      </div>
                      <p className="text-[11px] text-[#666666]">
                        Instant 1-minute verification via UIDAI DigiLocker service
                      </p>

                      <div className="space-y-1 text-[10px] text-[#171717] font-medium pt-1">
                        <div className="flex items-center gap-1.5">
                          <Check className="h-3 w-3 text-[#171717] shrink-0" />
                          <span>Auto-fetches Aadhaar & verified address</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Check className="h-3 w-3 text-[#171717] shrink-0" />
                          <span>100% government-backed & paperless</span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isKycVerified || isVerifyingDigiLocker}
                      onClick={handleDigiLockerVerify}
                      className={`w-full py-2.5 rounded-xl font-bold text-xs transition cursor-pointer text-center ${
                        isKycVerified && kycMethod === 'digilocker'
                          ? 'bg-[#171717] text-white cursor-default'
                          : 'bg-[#171717] hover:bg-[#171717] text-white shadow-xs'
                      }`}
                    >
                      {isVerifyingDigiLocker ? 'Connecting to DigiLocker...' : isKycVerified && kycMethod === 'digilocker' ? 'Verified with DigiLocker ✓' : 'Verify with DigiLocker'}
                    </button>
                  </div>

                  {/* Manual Upload */}
                  <div className={`p-4 rounded-xl border transition flex flex-col justify-between space-y-3 ${
                    isKycVerified && kycMethod === 'manual'
                      ? 'border-[#171717] bg-[#E8F0EC]'
                      : 'border-[#D2DDD7] bg-white hover:border-[#171717]'
                  }`}>
                    <div className="space-y-2">
                      <h4 className="font-bold text-xs text-[#171717]">Manual Upload</h4>
                      <p className="text-[11px] text-[#666666]">
                        Upload photos of your Aadhaar card for manual audit (24h)
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleManualUpload}
                      className={`w-full py-2.5 rounded-xl font-bold text-xs border transition cursor-pointer text-center ${
                        isKycVerified && kycMethod === 'manual'
                          ? 'bg-[#171717] border-[#171717] text-white cursor-default'
                          : 'border-[#D2DDD7] text-[#171717] hover:bg-[#E8F0EC]'
                      }`}
                    >
                      {isKycVerified && kycMethod === 'manual' ? 'Document Uploaded ✓' : 'Upload Aadhaar Photo'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Status Lock Warning Banner */}
              {!isKycVerified ? (
                <div className="p-3.5 rounded-2xl bg-[#f5f5f5] border border-amber-300 flex items-center gap-2.5 text-amber-900 text-xs">
                  <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" />
                  <div>
                    <span className="font-bold block">Building launch locked</span>
                    <span className="text-[11px] text-amber-800">Complete Aadhaar KYC above to enable listing activation.</span>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-2xl bg-[#E8F0EC] border border-[#171717]/30 flex items-center gap-2.5 text-[#171717] text-xs">
                  <CheckCircle className="h-4 w-4 text-[#171717] shrink-0" />
                  <div>
                    <span className="font-bold block">Identity Verified via UIDAI DigiLocker</span>
                    <span className="text-[11px] text-[#171717]">Aadhaar Verified • Ready to link property proof</span>
                  </div>
                </div>
              )}

              {/* MANDATORY PROPERTY PROOF & STATUTORY OWNERSHIP CARD */}
              <div className={`p-4 sm:p-5 rounded-2xl border space-y-3.5 shadow-xs transition ${
                (propertyProofFile || propertyProofName) 
                  ? 'bg-emerald-50/70 border-emerald-300' 
                  : 'bg-white border-amber-300'
              }`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="h-8 w-8 rounded-full bg-[#E8F0EC] text-[#171717] flex items-center justify-center shrink-0">
                      <FileText className="h-4.5 w-4.5" />
                    </div>
                    <div>
                      <h3 className="text-xs font-bold text-[#171717] flex items-center gap-1.5">
                        <span>Mandatory Property Proof &amp; Sanction</span>
                        <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 text-[9px] font-black uppercase">
                          Required
                        </span>
                      </h3>
                      <p className="text-[11px] text-[#666666]">
                        Upload ownership proof, electricity sanction, or tax receipt to submit property to Admin.
                      </p>
                    </div>
                  </div>
                  {(propertyProofFile || propertyProofName) && (
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center gap-1">
                      <Check className="h-3 w-3" />
                      <span>Proof Attached</span>
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="text-[11px] font-bold text-[#171717] block mb-1">Document Type</label>
                    <select
                      value={propertyProofType}
                      onChange={(e) => setPropertyProofType(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] text-xs font-bold text-[#171717]"
                    >
                      <option value="Registered Title Deed / Sale Deed">Registered Title Deed / Sale Deed</option>
                      <option value="PG Lease Agreement / Leave & License">PG Lease Agreement / Leave &amp; License</option>
                      <option value="Electricity Bill / Discom Sanction">Electricity Bill / Tariff Sanction</option>
                      <option value="Property Tax Assessment Receipt">Property Tax Assessment Receipt (FY 25-26)</option>
                      <option value="Municipal Building Sanction NOC">Municipal Building Sanction NOC</option>
                      <option value="Commercial / Warehouse Master Lease">Commercial / Warehouse Master Lease</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-[#171717] block mb-1">Upload Document File (PDF, PNG, JPG)</label>
                    <label className="flex items-center justify-between px-3 py-2 rounded-xl border-2 border-dashed border-[#D2DDD7] hover:border-[#171717] bg-[#F8FAFC] cursor-pointer transition">
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            setPropertyProofFile(file);
                            setPropertyProofName(file.name);
                          }
                        }}
                        className="hidden"
                      />
                      <div className="flex items-center gap-2 truncate">
                        <Upload className="h-4 w-4 text-[#666666] shrink-0" />
                        <span className="text-xs font-bold text-[#171717] truncate">
                          {propertyProofName || 'Attach property proof file...'}
                        </span>
                      </div>
                      <span className="text-[10px] font-bold text-[#666666] bg-white px-2 py-0.5 rounded border border-[#D2DDD7] shrink-0">
                        Browse
                      </span>
                    </label>
                  </div>
                </div>

                {!(propertyProofFile || propertyProofName) && (
                  <div className="text-[11px] text-amber-800 bg-amber-50 p-2.5 rounded-xl border border-amber-200 flex items-center gap-1.5">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <span>Upload proof of ownership or electricity sanction to enable building publishing.</span>
                  </div>
                )}
              </div>

              {/* Live Preview Card */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold text-[#171717]">What tenants will see</h3>
                <div className="rounded-2xl border border-[#D2DDD7] bg-white overflow-hidden shadow-xs">
                  <div className="h-24 bg-gradient-to-r from-[#171717] via-[#171717] to-[#171717] p-3 text-white flex flex-col justify-between">
                    <div className="flex items-center justify-between">
                      <span className="px-2 py-0.5 rounded-md bg-[#171717] text-white text-[10px] font-black uppercase">
                        {selectedAsset.label}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-white/10 backdrop-blur-xs text-[10px] font-bold">
                        Staywise Verified
                      </span>
                    </div>

                    <div>
                      <h4 className="font-bold text-sm text-white tracking-tight">{propertyName || `${selectedAsset.label} Property`}</h4>
                      <p className="text-[10px] text-emerald-200/80 flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        <span>{addressSearch || 'Central Location'}</span>
                      </p>
                    </div>
                  </div>

                  <div className="p-3 flex items-center justify-between bg-white border-t border-[#E0E0E0]">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 text-[10px] text-[#666666]">
                        <span className="font-bold text-[#171717]">{calculatedTotalUnits()} {selectedAsset.type === 'PG' ? 'beds' : 'units/bays'}</span>
                        <span>•</span>
                        <span>{city || 'Bengaluru'}</span>
                      </div>
                      <div className="flex items-baseline gap-1">
                        <span className="text-[10px] text-[#666666] uppercase font-bold">
                          {(selectedAsset.type === 'PG' || selectedAsset.type === 'Hostel') ? 'RENT / BED' : 'RENT'}
                        </span>
                        <span className="text-base font-black text-[#171717]">
                          {(() => {
                            if ((selectedAsset.type === 'PG' || selectedAsset.type === 'Hostel') && pgRoomsConfig.length > 0) {
                              const rents = pgRoomsConfig.map(r => Number(r.rentPerBed) || 0).filter(v => v > 0);
                              if (rents.length === 0) return '₹0';
                              const minR = Math.min(...rents);
                              const maxR = Math.max(...rents);
                              return minR === maxR
                                ? `₹${minR.toLocaleString('en-IN')}`
                                : `₹${minR.toLocaleString('en-IN')} – ₹${maxR.toLocaleString('en-IN')}`;
                            }
                            const singleVal = selectedAsset.type === 'PG' || selectedAsset.type === 'Hostel'
                              ? (Number(pgRentPerBed) || 0)
                              : selectedAsset.type === 'Flat'
                              ? (Number(flatMonthlyRent) || 0)
                              : calculatedMonthlyRent();
                            return `₹${singleVal.toLocaleString('en-IN')}`;
                          })()}
                        </span>
                        <span className="text-[10px] text-[#666666]">/mo</span>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="text-[9px] uppercase tracking-wider text-[#666666] block font-bold">AUM / MONTH</span>
                      <span className="text-base font-black text-[#171717]">
                        ₹{(calculatedMonthlyRent() + (
                          (selectedAsset.type === 'Flat' || selectedAsset.type === 'Apartment')
                            ? (Number(flatMaintenanceFee) || 0)
                            : (selectedAsset.type === 'Commercial' || selectedAsset.type === 'Office')
                            ? (Number(commMaintenanceFee) || 0)
                            : selectedAsset.type === 'Warehouse'
                            ? (Number(whMaintenanceFee) || 0)
                            : 0
                        )).toLocaleString('en-IN')}
                      </span>
                      {(selectedAsset.type === 'Flat' || selectedAsset.type === 'Apartment') && (Number(flatMaintenanceFee) || 0) > 0 && (
                        <span className="text-[9px] font-bold text-emerald-700 block">
                          ₹{calculatedMonthlyRent().toLocaleString('en-IN')} + ₹{(Number(flatMaintenanceFee) || 0).toLocaleString('en-IN')} maint.
                        </span>
                      )}
                      {(selectedAsset.type === 'Commercial' || selectedAsset.type === 'Office') && (
                        <span className="text-[9px] font-bold text-indigo-700 block">
                          Deposit: ₹{(Number(commSecurityDeposit) || 0).toLocaleString('en-IN')}/suite
                          {(Number(commMaintenanceFee) || 0) > 0 ? ` • Maint: ₹${(Number(commMaintenanceFee) || 0).toLocaleString('en-IN')}` : ''}
                        </span>
                      )}
                      {selectedAsset.type === 'Warehouse' && (
                        <span className="text-[9px] font-bold text-indigo-700 block">
                          Deposit: ₹{(Number(whSecurityDeposit) || 0).toLocaleString('en-IN')}/bay
                          {(Number(whMaintenanceFee) || 0) > 0 ? ` • Maint: ₹${(Number(whMaintenanceFee) || 0).toLocaleString('en-IN')}` : ''}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Review Accordions */}
              <div className="rounded-xl border border-[#D2DDD7] bg-white divide-y divide-[#E0E0E0] text-xs">
                <div>
                  <button
                    type="button"
                    onClick={() => setExpandedSection(expandedSection === 'basics' ? null : 'basics')}
                    className="w-full px-4 py-2.5 flex items-center justify-between font-bold text-[#171717] cursor-pointer hover:bg-[#ffffff]"
                  >
                    <span>1. Basics & Asset Class</span>
                    {expandedSection === 'basics' ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </button>
                  {expandedSection === 'basics' && (
                    <div className="px-4 pb-3 pt-1 text-[11px] text-[#666666] space-y-1 bg-[#ffffff]">
                      <p>Property Name: <b>{propertyName || 'Not set'}</b></p>
                      <p>Class: <b>{selectedAsset.label}</b></p>
                      <p>Address: <b>{addressSearch || 'Not set'}</b></p>
                    </div>
                  )}
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => setExpandedSection(expandedSection === 'inventory' ? null : 'inventory')}
                    className="w-full px-4 py-2.5 flex items-center justify-between font-bold text-[#171717] cursor-pointer hover:bg-[#ffffff]"
                  >
                    <span>2. Capacity & Financials</span>
                    {expandedSection === 'inventory' ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </button>
                  {expandedSection === 'inventory' && (
                    <div className="px-4 pb-3 pt-1 text-[11px] text-[#666666] space-y-1 bg-[#ffffff]">
                      <p>Total Capacity: <b>{calculatedTotalUnits()} {selectedAsset.type === 'PG' ? 'beds' : 'units/bays'}</b></p>
                      {(selectedAsset.type === 'PG' || selectedAsset.type === 'Hostel') && pgRoomsConfig.length > 0 && (
                        <p>
                          Room-Wise Sharing: <b>{pgRoomsConfig.length} rooms</b> (
                          {Object.entries(
                            pgRoomsConfig.reduce<Record<string, number>>((acc, r) => {
                              acc[r.sharingType] = (acc[r.sharingType] || 0) + 1;
                              return acc;
                            }, {})
                          ).map(([tier, cnt]) => `${cnt}× ${tier}`).join(', ')})
                        </p>
                      )}
                      <p>Expected Monthly Rent: <b>₹{calculatedMonthlyRent().toLocaleString('en-IN')}</b></p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

        </div>

        {/* Modal Bottom Footer Navigation in Staywise Forest Theme */}
        <div className="px-4 sm:px-6 py-3 bg-white border-t border-[#E0E0E0] flex items-center justify-between gap-3">
          {currentStep > 1 ? (
            <button
              type="button"
              onClick={handlePrevStep}
              className="px-4 py-2 rounded-full border border-[#D2DDD7] text-[#666666] hover:bg-[#E8F0EC] font-bold text-xs transition cursor-pointer"
            >
              Back
            </button>
          ) : (
            <button
              type="button"
              onClick={handleCloseWithoutSaving}
              className="px-4 py-2 rounded-full border border-[#D2DDD7] text-[#666666] hover:bg-[#E8F0EC] font-bold text-xs transition cursor-pointer"
            >
              Cancel
            </button>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSaveDraft}
              className="px-3.5 py-2 rounded-full border border-[#D2DDD7] bg-white hover:border-[#171717] text-xs font-bold text-[#171717] transition cursor-pointer"
            >
              Save Draft
            </button>

            {currentStep < 6 ? (
              <button
                type="button"
                onClick={handleNextStep}
                className="px-6 py-2 rounded-full bg-[#171717] hover:bg-[#171717] text-white font-bold text-xs transition flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <span>Continue</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={!isKycVerified || (!propertyProofFile && !propertyProofName)}
                onClick={handlePublishProperty}
                className={`px-6 py-2 rounded-full font-bold text-xs transition flex items-center gap-2 shadow-md cursor-pointer ${
                  (isKycVerified && (propertyProofFile || propertyProofName))
                    ? 'bg-[#171717] hover:bg-[#171717] text-white'
                    : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                }`}
              >
                {!isKycVerified ? (
                  <>
                    <Lock className="h-3.5 w-3.5" />
                    <span>Verify Aadhaar to Launch</span>
                  </>
                ) : !propertyProofFile && !propertyProofName ? (
                  <>
                    <Lock className="h-3.5 w-3.5" />
                    <span>Attach Property Proof to Launch</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Create Building & Go Live</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
