'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useAppState } from '../../../context/AppStateContext';
import {
  X,
  UserPlus,
  Send,
  CheckCircle,
  Copy,
  ShieldCheck,
  AlertCircle,
  Users,
  Home,
  Building,
  Utensils,
  Share2,
  Check,
  BedDouble,
  Truck,
  Briefcase,
  Plus,
  ExternalLink,
  FileText
} from 'lucide-react';
import { TenancyType } from '../../../types';

type BaseCategoryKey = 'PG' | 'Flat' | 'Warehouse' | 'Commercial' | 'Villa';

interface CategoryConfig {
  key: BaseCategoryKey;
  label: string;
  tagline: string;
  subtitle: string;
  step2Title: string;
  icon: React.ComponentType<{ className?: string }>;
  defaultFood: boolean;
  showFoodOption: boolean;
  showBusinessFields: boolean;
  showBedSelector: boolean;
  structureHeading: string;
  structureHelper: string;
  options: Array<{ count: number; label: string; code: string }>;
  primaryRoleLabel: string;
  coPartySingular: string;
  coPartyPlural: string;
  unitFieldLabel: string;
  unitPlaceholder: string;
  rentFieldLabel: string;
  depositFieldLabel: string;
  agreementTitle: string;
  agreementNote: string;
  namePlaceholder: string;
  coNamePlaceholder: string;
}

const CATEGORY_CONFIGS: CategoryConfig[] = [
  {
    key: 'PG',
    label: 'PG / Co-Living',
    tagline: 'Students & Shared Living',
    subtitle: 'PG Room-Wise Sharing, Bed Allocation & License Agreements',
    step2Title: '2. Send Sharing Invite Links',
    icon: BedDouble,
    defaultFood: false,
    showFoodOption: true,
    showBusinessFields: false,
    showBedSelector: true,
    structureHeading: 'Room Sharing & Bed Allocation',
    structureHelper: 'Select sharing tier for this PG room — assign each resident to an exact bed',
    options: [
      { count: 1, label: 'Single Bed', code: 'Single' },
      { count: 2, label: '2-Sharing', code: '2_Sharing' },
      { count: 3, label: '3-Sharing', code: '3_Sharing' },
      { count: 4, label: '4-Sharing', code: '4_Sharing' }
    ],
    primaryRoleLabel: 'Resident 1 (Primary Bedmate)',
    coPartySingular: 'Bedmate',
    coPartyPlural: 'Shared Bedmates',
    unitFieldLabel: 'Room Number',
    unitPlaceholder: 'e.g. 101 or 204',
    rentFieldLabel: 'Total Room Rent (₹)',
    depositFieldLabel: 'Total Security Deposit (₹)',
    agreementTitle: 'PG / Co-Living License & Sharing Agreement',
    agreementNote: 'Includes bed code assignment, house rules, electricity split & mess plan terms.',
    namePlaceholder: 'e.g. Rohith Varma',
    coNamePlaceholder: 'e.g. Aditya Nair'
  },
  {
    key: 'Flat',
    label: 'Flat / Apartment',
    tagline: 'Whole-Unit / Roommates',
    subtitle: 'Flat Lease & Roommate Co-Tenant Digital Onboarding',
    step2Title: '2. Send Roommate Invite Links',
    icon: Home,
    defaultFood: false,
    showFoodOption: false,
    showBusinessFields: false,
    showBedSelector: false,
    structureHeading: 'Flat Occupancy & Roommates',
    structureHelper: 'Rent as a single/family unit or split lease & rent between roommates',
    options: [
      { count: 1, label: 'Single / Family', code: 'Single' },
      { count: 2, label: '2 Roommates', code: '2_Sharing' },
      { count: 3, label: '3 Roommates', code: '3_Sharing' },
      { count: 4, label: '4 Roommates', code: '4_Sharing' }
    ],
    primaryRoleLabel: 'Primary Tenant (Lead Signatory)',
    coPartySingular: 'Roommate',
    coPartyPlural: 'Roommates / Co-Occupants',
    unitFieldLabel: 'Flat / Unit Number',
    unitPlaceholder: 'e.g. Flat 3B or 402',
    rentFieldLabel: 'Total Monthly Flat Rent (₹)',
    depositFieldLabel: 'Total Security Deposit (₹)',
    agreementTitle: 'Residential Flat & Roommate Rental Agreement',
    agreementNote: 'Under Model Tenancy Act, 2021 with individual roommate rent share schedule.',
    namePlaceholder: 'e.g. Arjun Menon',
    coNamePlaceholder: 'e.g. Ananya Nair'
  },
  {
    key: 'Warehouse',
    label: 'Warehouse / Industrial',
    tagline: 'Storage & Logistics',
    subtitle: 'Industrial Bay Lease & Joint Operator Onboarding',
    step2Title: '2. Send Operator Invite Links',
    icon: Truck,
    defaultFood: false,
    showFoodOption: false,
    showBusinessFields: true,
    showBedSelector: false,
    structureHeading: 'Operator Structure & Joint Partners',
    structureHelper: 'Lease to a single operator or multiple joint logistics partners',
    options: [
      { count: 1, label: 'Single Operator', code: 'Single' },
      { count: 2, label: '2 Partners', code: '2_Partners' },
      { count: 3, label: '3 Partners', code: '3_Partners' }
    ],
    primaryRoleLabel: 'Primary Lessee / Operator',
    coPartySingular: 'Joint Operator',
    coPartyPlural: 'Joint Operators / Partners',
    unitFieldLabel: 'Loading Bay / Zone ID',
    unitPlaceholder: 'e.g. Bay 1-2 or Zone A',
    rentFieldLabel: 'Total Monthly Lease Rent (₹)',
    depositFieldLabel: 'Total Security Deposit (₹)',
    agreementTitle: 'Industrial / Warehouse Lease Agreement',
    agreementNote: 'Includes GSTIN, CAM charges, lock-in period, fire NOC & hazmat compliance clauses.',
    namePlaceholder: 'e.g. Vikram Freight Pvt Ltd',
    coNamePlaceholder: 'e.g. Karthik Logistics'
  },
  {
    key: 'Commercial',
    label: 'Commercial / Office',
    tagline: 'Offices & Retail Leases',
    subtitle: 'Commercial Lease, GSTIN & Business Partner Onboarding',
    step2Title: '2. Send Partner Invite Links',
    icon: Briefcase,
    defaultFood: false,
    showFoodOption: false,
    showBusinessFields: true,
    showBedSelector: false,
    structureHeading: 'Lessee Structure & Business Partners',
    structureHelper: 'Onboard a sole company/lessee or joint business partners / co-lessees',
    options: [
      { count: 1, label: 'Sole Entity', code: 'Single' },
      { count: 2, label: '2 Partners', code: '2_Partners' },
      { count: 3, label: '3 Partners', code: '3_Partners' },
      { count: 4, label: '4 Partners', code: '4_Partners' }
    ],
    primaryRoleLabel: 'Authorized Signatory (Partner 1)',
    coPartySingular: 'Partner',
    coPartyPlural: 'Business Partners / Co-Lessees',
    unitFieldLabel: 'Suite / Floor / Shop #',
    unitPlaceholder: 'e.g. Suite 201 or Floor 3',
    rentFieldLabel: 'Total Base Monthly Rent (₹)',
    depositFieldLabel: 'Total Security Deposit (₹)',
    agreementTitle: 'Commercial Lease & Joint Partner Agreement',
    agreementNote: 'Includes firm/GSTIN details, CAM pool charges, lock-in clause & joint liability for partners.',
    namePlaceholder: 'e.g. Rahul Sharma (Director)',
    coNamePlaceholder: 'e.g. Priya Kapoor (Partner)'
  },
  {
    key: 'Villa',
    label: 'Villa / Vacation Home',
    tagline: 'Private Luxury Residences',
    subtitle: 'Villa Lease & Co-Lessee Digital Onboarding',
    step2Title: '2. Send Co-Lessee Invite Links',
    icon: Home,
    defaultFood: false,
    showFoodOption: false,
    showBusinessFields: false,
    showBedSelector: false,
    structureHeading: 'Occupancy & Co-Lessees',
    structureHelper: 'Single family lease or joint co-lessees sharing the residence',
    options: [
      { count: 1, label: 'Single / Family', code: 'Single' },
      { count: 2, label: '2 Co-Lessees', code: '2_Sharing' },
      { count: 3, label: '3 Co-Lessees', code: '3_Sharing' },
      { count: 4, label: '4 Co-Lessees', code: '4_Sharing' }
    ],
    primaryRoleLabel: 'Primary Lessee',
    coPartySingular: 'Co-Lessee',
    coPartyPlural: 'Co-Lessees / Joint Occupants',
    unitFieldLabel: 'Villa / Wing Name',
    unitPlaceholder: 'e.g. Villa 01 or West Wing',
    rentFieldLabel: 'Total Monthly Rent (₹)',
    depositFieldLabel: 'Total Security Deposit (₹)',
    agreementTitle: 'Villa / Private Residence Lease Agreement',
    agreementNote: 'Covers private grounds, caretaking norms & joint lessee deposit escrow.',
    namePlaceholder: 'e.g. Sanjay Rao',
    coNamePlaceholder: 'e.g. Meera Rao'
  }
];

interface CoPartyForm {
  name: string;
  phone: string;
  email: string;
  rentSharePercentage: number;
  bedCode: string;
}

function resolveCategoryKey(rawType?: string): BaseCategoryKey {
  const t = (rawType || 'PG').toLowerCase();
  if (t.includes('pg') || t.includes('hostel') || t.includes('co-living') || t.includes('coliving') || t.includes('dorm')) return 'PG';
  if (t.includes('warehouse') || t.includes('godown') || t.includes('industrial') || t.includes('factory')) return 'Warehouse';
  if (t.includes('commercial') || t.includes('office') || t.includes('retail') || t.includes('shop') || t.includes('coworking')) return 'Commercial';
  if (t.includes('villa') || t.includes('estate') || t.includes('farmhouse') || t.includes('independent house') || t.includes('holiday')) return 'Villa';
  return 'Flat';
}

function equalPercentages(totalParties: number): number[] {
  const base = Math.floor(100 / totalParties);
  const rem = 100 - base * totalParties;
  return Array.from({ length: totalParties }, (_, idx) => (idx === 0 ? base + rem : base));
}

export default function ExistingTenantWizardModal() {
  const {
    isExistingTenantWizardOpen,
    setIsExistingTenantWizardOpen,
    tenantWizardPrefill,
    setTenantWizardPrefill,
    setIsAddPropertyOpen,
    properties,
    tenants,
    pgRooms,
    pgBeds,
    addExistingTenant,
    createTenantConnectionRequest,
    currentUser
  } = useAppState();

  const isDemo = currentUser?.email === 'owner@staywise.com' || currentUser?.id === 'user-owner-vikram' || currentUser?.role === 'admin';
  const ownerProperties = useMemo(
    () => (isDemo
      ? properties
      : (currentUser?.id
          ? properties.filter(p => p.ownerId === currentUser.id || (currentUser.email && (p as any).ownerEmail?.toLowerCase() === currentUser.email.toLowerCase()))
          : [])),
    [isDemo, properties, currentUser?.id, currentUser?.email]
  );
  const approvedOwnerProperties = useMemo(
    () => ownerProperties.filter(p => p.verificationStatus === 'APPROVED'),
    [ownerProperties]
  );
  const pendingOwnerProperties = useMemo(
    () => ownerProperties.filter(p => p.verificationStatus !== 'APPROVED'),
    [ownerProperties]
  );

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [autoPriceSource, setAutoPriceSource] = useState<string | null>(null);
  const [selectedFloorFilter, setSelectedFloorFilter] = useState<string>('ALL');

  const [partyCount, setPartyCount] = useState<number>(1);
  const [primarySharePct, setPrimarySharePct] = useState<number>(100);
  const [primaryBedCode, setPrimaryBedCode] = useState<string>('');
  const [coParties, setCoParties] = useState<CoPartyForm[]>([]);

  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
    propertyId: '',
    unitNumber: '',
    monthlyRent: '' as string | number,
    deposit: '' as string | number,
    leaseStart: '2026-10-01',
    leaseEnd: '2027-09-30',
    rentDueDate: 5,
    tenancyType: 'PG' as TenancyType,
    includeFood: false,
    depositAlreadyPaid: false,
    companyName: '',
    gstin: '',
    camCharges: '' as string | number,
    lockInMonths: '11'
  });

  // Sync default propertyId to an APPROVED property when modal opens or properties load
  useEffect(() => {
    if (!isExistingTenantWizardOpen) return;
    if (tenantWizardPrefill?.propertyId || tenantWizardPrefill?.roomNumber || tenantWizardPrefill?.bedCode) {
      return;
    }
    if (approvedOwnerProperties.length > 0) {
      const stillValid = approvedOwnerProperties.some(p => p.id === formData.propertyId);
      if (!stillValid) {
        const first = approvedOwnerProperties[0];
        const catKey = resolveCategoryKey(first.type);
        const cfg = CATEGORY_CONFIGS.find(c => c.key === catKey)!;
        const unitRent = first.units?.[0]?.rentAmount || (first.totalUnits > 0 ? Math.round((first.expectedMonthlyRent || 0) / first.totalUnits) : 0);
        const unitDep = first.units?.[0]?.depositAmount || unitRent * 2;
        setFormData(prev => ({
          ...prev,
          propertyId: first.id,
          tenancyType: cfg.key as TenancyType,
          includeFood: cfg.defaultFood,
          monthlyRent: catKey === 'PG' ? prev.monthlyRent : (unitRent > 0 ? unitRent : ''),
          deposit: catKey === 'PG' ? prev.deposit : (unitDep > 0 ? unitDep : '')
        }));
        if (catKey !== 'PG' && unitRent > 0) {
          setAutoPriceSource(`Auto-fetched from ${first.name}`);
        }
      }
    }
  }, [isExistingTenantWizardOpen, approvedOwnerProperties, formData.propertyId, tenantWizardPrefill]);

  // Auto-detect property, room number, bed code, rent & deposit when opened via PG "Assign" button
  useEffect(() => {
    if (!isExistingTenantWizardOpen || !tenantWizardPrefill) return;

    const matchedProp = tenantWizardPrefill.propertyId
      ? approvedOwnerProperties.find(p => p.id === tenantWizardPrefill.propertyId) ||
        properties.find(p => p.id === tenantWizardPrefill.propertyId)
      : undefined;

    const targetPropId = matchedProp?.id || approvedOwnerProperties[0]?.id || '';
    const targetRooms = targetPropId
      ? pgRooms.filter(r => r.propertyId === targetPropId)
      : pgRooms;

    const cleanPrefillRoom = String(tenantWizardPrefill.roomNumber || '')
      .replace(/^room\s*/i, '')
      .trim()
      .toLowerCase();

    const matchedRoom = cleanPrefillRoom
      ? targetRooms.find(r => r.roomNumber.trim().toLowerCase() === cleanPrefillRoom)
      : undefined;

    const matchedBed = tenantWizardPrefill.bedCode
      ? pgBeds.find(
          b =>
            b.bedCode?.trim().toLowerCase() === tenantWizardPrefill.bedCode?.trim().toLowerCase() &&
            (!targetPropId || b.propertyId === targetPropId)
        )
      : undefined;

    const resolvedRoomNumber = matchedRoom?.roomNumber || matchedBed?.roomNumber || tenantWizardPrefill.roomNumber || '';
    const resolvedBedCode = matchedBed?.bedCode || tenantWizardPrefill.bedCode || '';
    const resolvedRent = Number(matchedBed?.monthlyRent) || Number(tenantWizardPrefill.monthlyRent) || 0;
    const resolvedDeposit = Number(matchedBed?.deposit) || Number(tenantWizardPrefill.deposit) || (resolvedRent > 0 ? resolvedRent * 2 : 0);

    setStep(1);
    setPartyCount(1);
    setPrimarySharePct(100);
    setCoParties([]);
    setPrimaryBedCode(resolvedBedCode);
    setValidationError(null);
    setFieldErrors({});
    setFormData(prev => ({
      ...prev,
      propertyId: targetPropId || prev.propertyId,
      tenancyType: (tenantWizardPrefill.tenancyType || 'PG') as TenancyType,
      includeFood: false,
      unitNumber: resolvedRoomNumber,
      monthlyRent: resolvedRent > 0 ? resolvedRent : '',
      deposit: resolvedDeposit > 0 ? resolvedDeposit : ''
    }));

    if (resolvedRoomNumber && resolvedBedCode) {
      setAutoPriceSource(`Auto-fetched from Room ${resolvedRoomNumber} (${resolvedBedCode})`);
    } else if (resolvedRoomNumber) {
      setAutoPriceSource(`Auto-fetched from Room ${resolvedRoomNumber}`);
    } else {
      setAutoPriceSource(null);
    }
  }, [isExistingTenantWizardOpen, tenantWizardPrefill]);

  const activeCategoryKey = resolveCategoryKey(formData.tenancyType);
  const activeConfig = CATEGORY_CONFIGS.find(c => c.key === activeCategoryKey) || CATEGORY_CONFIGS[0];
  const selectedStructureOption =
    activeConfig.options.find(o => o.count === partyCount) || activeConfig.options[0];
  const roomSharingCode = selectedStructureOption.code;

  // PG rooms belonging to selected property
  const selectedPropPgRooms = useMemo(() => {
    if (!formData.propertyId) return [];
    return pgRooms
      .filter(r => r.propertyId === formData.propertyId)
      .sort((a, b) => a.roomNumber.localeCompare(b.roomNumber, undefined, { numeric: true }));
  }, [pgRooms, formData.propertyId]);

  // Selected property object & its non-PG DB units (property_units from SQLite)
  const selectedPropertyObj = useMemo(
    () => approvedOwnerProperties.find(p => p.id === formData.propertyId) || properties.find(p => p.id === formData.propertyId),
    [approvedOwnerProperties, properties, formData.propertyId]
  );

  const selectedPropDbUnits = useMemo(() => {
    if (!selectedPropertyObj?.units || !Array.isArray(selectedPropertyObj.units)) return [];
    return [...selectedPropertyObj.units].sort((a, b) => {
      if ((a.floor || 1) !== (b.floor || 1)) return (a.floor || 1) - (b.floor || 1);
      return String(a.unitNumber || '').localeCompare(String(b.unitNumber || ''), undefined, { numeric: true });
    });
  }, [selectedPropertyObj]);

  // Unique DB floors for selected property (PG uses pg_rooms, others use property_units)
  const availableFloorsForProp = useMemo(() => {
    const floorSet = new Set<number>();
    if (activeCategoryKey === 'PG' && selectedPropPgRooms.length > 0) {
      selectedPropPgRooms.forEach(r => floorSet.add(Number(r.floor) || 1));
    } else if (selectedPropDbUnits.length > 0) {
      selectedPropDbUnits.forEach(u => floorSet.add(Number(u.floor) || 1));
    }
    return Array.from(floorSet).sort((a, b) => a - b);
  }, [activeCategoryKey, selectedPropPgRooms, selectedPropDbUnits]);

  const filteredPgRoomsByFloor = useMemo(() => {
    if (selectedFloorFilter === 'ALL') return selectedPropPgRooms;
    const fNum = Number(selectedFloorFilter);
    return selectedPropPgRooms.filter(r => (Number(r.floor) || 1) === fNum);
  }, [selectedPropPgRooms, selectedFloorFilter]);

  const filteredDbUnitsByFloor = useMemo(() => {
    if (selectedFloorFilter === 'ALL') return selectedPropDbUnits;
    const fNum = Number(selectedFloorFilter);
    return selectedPropDbUnits.filter(u => (Number(u.floor) || 1) === fNum);
  }, [selectedPropDbUnits, selectedFloorFilter]);

  const selectedRoomObj = useMemo(() => {
    const clean = String(formData.unitNumber || '').replace(/^room\s*/i, '').trim().toLowerCase();
    return selectedPropPgRooms.find(r => r.roomNumber.toLowerCase() === clean);
  }, [selectedPropPgRooms, formData.unitNumber]);

  const selectedRoomBeds = useMemo(() => {
    if (!selectedRoomObj) return [];
    return pgBeds.filter(b => b.roomId === selectedRoomObj.id);
  }, [selectedRoomObj, pgBeds]);

  const vacantRoomBeds = useMemo(
    () => selectedRoomBeds.filter(b => b.status === 'Available'),
    [selectedRoomBeds]
  );

  const computePgBedsTotal = (roomObj: typeof selectedRoomObj, bedCodesList: string[], count: number) => {
    if (!roomObj) return null;
    const roomBeds = pgBeds.filter(b => b.roomId === roomObj.id);
    if (roomBeds.length === 0) {
      const unitRent = Number(roomObj.roomRentTotal) || 0;
      return unitRent > 0 ? { rent: unitRent, deposit: unitRent * 2, label: `Room ${roomObj.roomNumber}` } : null;
    }
    const chosenBeds = bedCodesList
      .slice(0, count)
      .map(code => roomBeds.find(b => b.bedCode?.toLowerCase() === code?.toLowerCase()))
      .filter((b): b is NonNullable<typeof b> => Boolean(b));
    const fallbackBeds = roomBeds.filter(b => b.status === 'Available').slice(0, count);
    const activeBeds = chosenBeds.length > 0 ? chosenBeds : (fallbackBeds.length > 0 ? fallbackBeds : roomBeds.slice(0, count));
    const rentSum = activeBeds.reduce((s, b) => s + (Number(b.monthlyRent) || 0), 0);
    const depSum = activeBeds.reduce((s, b) => s + (Number(b.deposit) || (Number(b.monthlyRent) || 0) * 2), 0);
    return {
      rent: rentSum,
      deposit: depSum,
      label: `Room ${roomObj.roomNumber} (${activeBeds.map(b => b.bedCode).join(', ')})`
    };
  };

  const applyPartyCount = (newCount: number, prefillBeds?: string[], overrideRoom?: typeof selectedRoomObj) => {
    setPartyCount(newCount);
    const shares = equalPercentages(newCount);
    setPrimarySharePct(shares[0]);
    const roomRef = overrideRoom || selectedRoomObj;
    const roomVacant = roomRef ? pgBeds.filter(b => b.roomId === roomRef.id && b.status === 'Available') : vacantRoomBeds;

    const nextPrimaryBed = (prefillBeds && prefillBeds[0])
      ? prefillBeds[0]
      : (primaryBedCode && roomVacant.some(b => b.bedCode === primaryBedCode) ? primaryBedCode : (roomVacant[0]?.bedCode || ''));
    setPrimaryBedCode(nextPrimaryBed);

    const nextCoBeds: string[] = [];
    setCoParties(prev => {
      const needed = Math.max(0, newCount - 1);
      return Array.from({ length: needed }, (_, idx) => {
        const chosenBed = prefillBeds?.[idx + 1] || prev[idx]?.bedCode || roomVacant[idx + 1]?.bedCode || '';
        nextCoBeds.push(chosenBed);
        return {
          name: prev[idx]?.name || '',
          phone: prev[idx]?.phone || '',
          email: prev[idx]?.email || '',
          rentSharePercentage: shares[idx + 1],
          bedCode: chosenBed
        };
      });
    });

    if (roomRef) {
      const priced = computePgBedsTotal(roomRef, [nextPrimaryBed, ...nextCoBeds], newCount);
      if (priced && priced.rent > 0) {
        setFormData(prev => ({ ...prev, monthlyRent: priced.rent, deposit: priced.deposit }));
        setAutoPriceSource(`Auto-fetched from ${priced.label}`);
      }
    }
    setFieldErrors({});
  };

  const handleEqualSplit = () => {
    const shares = equalPercentages(partyCount);
    setPrimarySharePct(shares[0]);
    setCoParties(prev => prev.map((c, idx) => ({ ...c, rentSharePercentage: shares[idx + 1] })));
  };

  const handleCategorySelect = (cat: CategoryConfig) => {
    const matchingProp = approvedOwnerProperties.find(p => resolveCategoryKey(p.type) === cat.key);
    const unitRent = matchingProp && cat.key !== 'PG'
      ? (matchingProp.units?.[0]?.rentAmount || (matchingProp.totalUnits > 0 ? Math.round((matchingProp.expectedMonthlyRent || 0) / matchingProp.totalUnits) : 0))
      : 0;
    const unitDep = matchingProp && cat.key !== 'PG'
      ? (matchingProp.units?.[0]?.depositAmount || unitRent * 2)
      : 0;
    setFormData(prev => ({
      ...prev,
      tenancyType: cat.key as TenancyType,
      includeFood: cat.defaultFood,
      propertyId: matchingProp ? matchingProp.id : prev.propertyId,
      unitNumber: '',
      monthlyRent: unitRent > 0 ? unitRent : '',
      deposit: unitDep > 0 ? unitDep : '',
      companyName: cat.showBusinessFields ? prev.companyName : '',
      gstin: cat.showBusinessFields ? prev.gstin : '',
      camCharges: matchingProp && (matchingProp.maintenanceFee || 0) > 0 ? matchingProp.maintenanceFee! : (cat.showBusinessFields ? prev.camCharges : '')
    }));
    setAutoPriceSource(unitRent > 0 && matchingProp ? `Auto-fetched from ${matchingProp.name}` : null);
    setPrimaryBedCode('');
    applyPartyCount(1);
    setFieldErrors({});
    setValidationError(null);
  };

  const handlePropertyChange = (propertyId: string) => {
    const chosen = approvedOwnerProperties.find(p => p.id === propertyId);
    const inferredKey = chosen ? resolveCategoryKey(chosen.type) : activeCategoryKey;
    const cfg = CATEGORY_CONFIGS.find(c => c.key === inferredKey) || activeConfig;
    const unitRent = chosen && inferredKey !== 'PG'
      ? (chosen.units?.[0]?.rentAmount || (chosen.totalUnits > 0 ? Math.round((chosen.expectedMonthlyRent || 0) / chosen.totalUnits) : 0))
      : 0;
    const unitDep = chosen && inferredKey !== 'PG'
      ? (chosen.units?.[0]?.depositAmount || unitRent * 2)
      : 0;
    setFormData(prev => ({
      ...prev,
      propertyId,
      tenancyType: cfg.key as TenancyType,
      includeFood: cfg.defaultFood,
      unitNumber: '',
      monthlyRent: unitRent > 0 ? unitRent : '',
      deposit: unitDep > 0 ? unitDep : '',
      camCharges: chosen && (chosen.maintenanceFee || 0) > 0 ? chosen.maintenanceFee! : ''
    }));
    setAutoPriceSource(unitRent > 0 && chosen ? `Auto-fetched from ${chosen.name}` : null);
    setSelectedFloorFilter('ALL');
    setPrimaryBedCode('');
    applyPartyCount(1);
  };

  const handleSelectDbUnit = (unitNumber: string) => {
    const unit = selectedPropDbUnits.find(u => String(u.unitNumber) === String(unitNumber));
    if (!unit) {
      setFormData(prev => ({ ...prev, unitNumber }));
      setAutoPriceSource(null);
      return;
    }
    const uRent = Number(unit.rentAmount) || 0;
    const uDep = Number(unit.depositAmount) || (uRent > 0 ? uRent * 2 : 0);
    const uMaint = Number(selectedPropertyObj?.maintenanceFee) || 0;
    setFormData(prev => ({
      ...prev,
      unitNumber: unit.unitNumber,
      monthlyRent: uRent > 0 ? uRent : prev.monthlyRent,
      deposit: uDep > 0 ? uDep : prev.deposit,
      camCharges: uMaint > 0 ? uMaint : prev.camCharges
    }));
    setAutoPriceSource(
      `Auto-fetched from Floor ${unit.floor || 1} • Unit ${unit.unitNumber}${uMaint > 0 ? ` (+ ₹${uMaint.toLocaleString('en-IN')} maint.)` : ''}`
    );
    clearFieldError('unitNumber');
    clearFieldError('monthlyRent');
  };

  const handleSelectPgRoom = (roomNumber: string) => {
    const room = selectedPropPgRooms.find(r => r.roomNumber === roomNumber);
    if (!room) {
      setFormData(prev => ({ ...prev, unitNumber: roomNumber }));
      setAutoPriceSource(null);
      return;
    }
    const beds = pgBeds.filter(b => b.roomId === room.id);
    const avail = beds.filter(b => b.status === 'Available');
    const selectedBed = avail[0] || beds[0];
    const singleRent = selectedBed
      ? (Number(selectedBed.monthlyRent) || 0)
      : Math.round((Number(room.roomRentTotal) || 0) / Math.max(1, beds.length || 1));
    const singleDeposit = selectedBed
      ? (Number(selectedBed.deposit) || singleRent * 2)
      : singleRent * 2;

    setFormData(prev => ({
      ...prev,
      unitNumber: room.roomNumber,
      monthlyRent: singleRent || '',
      deposit: singleDeposit || ''
    }));
    setAutoPriceSource(
      selectedBed
        ? `Auto-fetched from Room ${room.roomNumber} (${selectedBed.bedCode})`
        : `Auto-fetched from Room ${room.roomNumber}`
    );
    setPrimaryBedCode(selectedBed?.bedCode || '');
    applyPartyCount(1, avail.map(b => b.bedCode), room);
    clearFieldError('unitNumber');
    clearFieldError('monthlyRent');
  };

  const handleClose = () => {
    setIsExistingTenantWizardOpen(false);
    setTenantWizardPrefill(null);
    setAutoPriceSource(null);
    setSelectedFloorFilter('ALL');
    setValidationError(null);
    setFieldErrors({});
    setStep(1);
    setPartyCount(1);
    setPrimarySharePct(100);
    setPrimaryBedCode('');
    setCoParties([]);
    setCopiedKey(null);
    const first = ownerProperties[0];
    const catKey = resolveCategoryKey(first?.type);
    const cfg = CATEGORY_CONFIGS.find(c => c.key === catKey) || CATEGORY_CONFIGS[0];
    setFormData({
      name: '',
      phone: '',
      email: '',
      propertyId: first?.id || '',
      unitNumber: '',
      monthlyRent: '',
      deposit: '',
      leaseStart: '2026-10-01',
      leaseEnd: '2027-09-30',
      rentDueDate: 5,
      tenancyType: cfg.key as TenancyType,
      includeFood: cfg.defaultFood,
      depositAlreadyPaid: false,
      companyName: '',
      gstin: '',
      camCharges: '',
      lockInMonths: '11'
    });
  };

  if (!isExistingTenantWizardOpen) return null;

  if (approvedOwnerProperties.length === 0) {
    return (
      <div
        onClick={(e) => { if (e.target === e.currentTarget) handleClose(); }}
        className="fixed inset-0 z-50 bg-[#171717]/60 backdrop-blur-md flex items-center justify-center p-4 font-sans"
      >
        <div className="w-full max-w-md bg-white border border-[#D2DDD7] rounded-3xl p-6 sm:p-8 text-center space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
          <div className="w-14 h-14 rounded-full bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center mx-auto">
            <Building className="h-7 w-7" />
          </div>
          {ownerProperties.length === 0 ? (
            <div className="space-y-1.5">
              <h3 className="text-lg font-black text-[#171717]">Property Required First</h3>
              <p className="text-xs text-[#666666] leading-relaxed">
                You must register at least 1 property in your portfolio before you can onboard tenants, allocate units, or generate digital lease invite links.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <h3 className="text-lg font-black text-[#171717]">Admin Approval Required</h3>
              <p className="text-xs text-[#666666] leading-relaxed">
                Tenants can only be added after Platform Admin verifies and approves your property. Your submitted property is currently awaiting review:
              </p>
              <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-left space-y-1 text-xs">
                {pendingOwnerProperties.map(p => (
                  <div key={p.id} className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#171717] truncate">{p.name}</span>
                    <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-white text-amber-800 border border-amber-300 shrink-0">
                      {p.verificationStatus || 'PENDING'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleClose}
              className="flex-1 py-2.5 rounded-full bg-slate-100 hover:bg-slate-200 text-[#171717] text-xs font-bold transition cursor-pointer"
            >
              Close
            </button>
            {ownerProperties.length === 0 && (
              <button
                type="button"
                onClick={() => {
                  handleClose();
                  setIsAddPropertyOpen(true);
                }}
                className="flex-1 py-2.5 rounded-full bg-[#a31c1b] hover:bg-[#8e1817] text-white text-xs font-black shadow-sm transition cursor-pointer"
              >
                + Add Property First
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const clearFieldError = (field: string) => {
    setFieldErrors(prev => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    if (validationError) setValidationError(null);
  };

  const totalRentNum = Number(formData.monthlyRent) || 0;
  const totalDepositNum = Number(formData.deposit) || 0;
  const totalSharePct = partyCount === 1
    ? 100
    : primarySharePct + coParties.reduce((s, c) => s + (Number(c.rentSharePercentage) || 0), 0);

  const primaryRentNum = partyCount > 1
    ? Math.round((totalRentNum * primarySharePct) / 100)
    : totalRentNum;
  const primaryDepositNum = partyCount > 1
    ? Math.round((totalDepositNum * primarySharePct) / 100)
    : totalDepositNum;

  const computedCoShares = coParties.reduce<{ items: Array<{ rent: number; deposit: number }>; rentUsed: number; depUsed: number }>(
    (acc, c, idx) => {
      const isLast = idx === coParties.length - 1;
      const pct = Number(c.rentSharePercentage) || 0;
      const rent = isLast ? Math.max(0, totalRentNum - acc.rentUsed) : Math.round((totalRentNum * pct) / 100);
      const deposit = isLast ? Math.max(0, totalDepositNum - acc.depUsed) : Math.round((totalDepositNum * pct) / 100);
      acc.items.push({ rent, deposit });
      acc.rentUsed += rent;
      acc.depUsed += deposit;
      return acc;
    },
    { items: [], rentUsed: primaryRentNum, depUsed: primaryDepositNum }
  ).items;

  const handleSendInvite = (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};
    setValidationError(null);

    if (!formData.name.trim() || formData.name.trim().length < 2) {
      errors.name = 'Full name is required (min 2 chars)';
    }
    const cleanPhone = formData.phone.replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      errors.phone = 'Valid 10-digit phone required';
    }
    if (!formData.email.trim() || !formData.email.includes('@') || !formData.email.includes('.')) {
      errors.email = 'Valid email is required';
    }
    if (!formData.unitNumber.trim()) {
      errors.unitNumber = `${activeConfig.unitFieldLabel} is required`;
    }
    if (!formData.monthlyRent || Number(formData.monthlyRent) <= 0) {
      errors.monthlyRent = 'Enter valid rent (₹)';
    }
    if (partyCount > 1 && totalSharePct !== 100) {
      errors.sharePct = `Total split must equal 100% (currently ${totalSharePct}%)`;
    }

    // Duplicate active tenant validation
    const activeTenants = tenants.filter(t => t.status !== 'Moved Out');
    const normEmail = formData.email.trim().toLowerCase();
    const normPhone10 = cleanPhone.slice(-10);
    if (normEmail && activeTenants.some(t => (t.email || '').trim().toLowerCase() === normEmail)) {
      errors.email = `Email "${formData.email.trim()}" already registered`;
    }
    if (normPhone10.length === 10 && activeTenants.some(t => (t.phone || '').replace(/\D/g, '').slice(-10) === normPhone10)) {
      errors.phone = `Phone "${formData.phone.trim()}" already registered`;
    }

    // Validate all co-parties
    coParties.forEach((cp, idx) => {
      if (!cp.name.trim() || cp.name.trim().length < 2) {
        errors[`co_name_${idx}`] = `${activeConfig.coPartySingular} ${idx + 2} name required`;
      }
      if (cp.phone.replace(/\D/g, '').length < 10) {
        errors[`co_phone_${idx}`] = 'Valid 10-digit phone required';
      }
      if (!cp.email.trim() || !cp.email.includes('@')) {
        errors[`co_email_${idx}`] = 'Valid email required';
      }
    });

    setFieldErrors(errors);
    const errorCount = Object.keys(errors).length;
    if (errorCount > 0) {
      setValidationError(`Please fix the ${errorCount} highlighted field${errorCount > 1 ? 's' : ''} before generating invites.`);
      return;
    }

    const targetProp = ownerProperties.find(p => p.id === formData.propertyId) || ownerProperties[0];
    try {
      createTenantConnectionRequest({
        tenantUserId: `usr-pending-${Date.now().toString().slice(-6)}`,
        tenantName: formData.name,
        tenantEmail: formData.email,
        tenantPhone: formData.phone || '+91 98450 11928',
        ownerId: currentUser?.id,
        ownerEmail: currentUser?.email,
        propertyId: formData.propertyId,
        propertyName: targetProp?.name || 'Staywise Residence',
        unitNumber: formData.unitNumber || '101',
        monthlyRent: primaryRentNum,
        depositAmount: primaryDepositNum,
        leaseStartDate: formData.leaseStart,
        tenancyType: formData.tenancyType,
        hasFood: activeConfig.showFoodOption ? formData.includeFood : false,
        roomSharing: roomSharingCode,
        coTenantName: coParties[0]?.name || undefined,
        coTenantPhone: coParties[0]?.phone || undefined,
        coTenantEmail: coParties[0]?.email || undefined,
        documents: []
      });
    } catch (err) {
      console.warn('Pre-registration connection error:', err);
    }

    setStep(2);
  };

  const handleSimulateTenantAcceptance = async () => {
    setValidationError(null);
    const normalizedCoTenants = coParties.map((cp, idx) => ({
      name: cp.name.trim(),
      phone: cp.phone.trim(),
      email: cp.email.trim(),
      rentSharePercentage: Number(cp.rentSharePercentage) || Math.floor(100 / partyCount),
      bedCode: cp.bedCode || undefined,
      roleLabel: `${activeConfig.coPartySingular} ${idx + 2}`
    }));

    const result = await addExistingTenant({
      name: formData.name.trim(),
      phone: formData.phone.trim(),
      email: formData.email.trim(),
      propertyId: formData.propertyId,
      unitNumber: formData.unitNumber.trim() || '101',
      monthlyRent: Number(formData.monthlyRent) || 25000,
      deposit: Number(formData.deposit) || 50000,
      depositStatus: formData.depositAlreadyPaid ? 'PAID' : 'PENDING',
      leaseStart: formData.leaseStart,
      leaseEnd: formData.leaseEnd,
      rentDueDate: Number(formData.rentDueDate) || 5,
      tenancyType: formData.tenancyType,
      hasFood: activeConfig.showFoodOption ? formData.includeFood : false,
      roomSharing: roomSharingCode,
      companyName: activeConfig.showBusinessFields ? (formData.companyName.trim() || undefined) : undefined,
      gstin: activeConfig.showBusinessFields ? (formData.gstin.trim().toUpperCase() || undefined) : undefined,
      camCharges: Number(formData.camCharges) || 0,
      lockInMonths: activeConfig.showBusinessFields ? (Number(formData.lockInMonths) || 0) : 0,
      bedCode: activeConfig.showBedSelector ? (primaryBedCode || undefined) : undefined,
      coTenant: normalizedCoTenants[0],
      coTenants: normalizedCoTenants
    });

    if (!result?.success) {
      setValidationError(result?.error || 'Could not onboard tenant. Duplicate or invalid details.');
      return;
    }
    setStep(3);
  };

  const targetProp = ownerProperties.find(p => p.id === formData.propertyId) || ownerProperties[0];
  const appOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://staywise.in';
  const buildInviteLink = (p: {
    name: string;
    email: string;
    phone: string;
    rent: number;
    deposit: number;
    bedCode?: string;
    isCo?: boolean;
  }) =>
    `${appOrigin}/invite?propertyId=${encodeURIComponent(formData.propertyId || '')}` +
    `&propertyName=${encodeURIComponent(targetProp?.name || 'Staywise Residence')}` +
    `&unitNumber=${encodeURIComponent(formData.unitNumber || '101')}` +
    `&rent=${p.rent}&deposit=${p.deposit}` +
    `&name=${encodeURIComponent(p.name || 'Resident')}` +
    `&email=${encodeURIComponent(p.email || '')}` +
    `&phone=${encodeURIComponent(p.phone || '')}` +
    `&ownerId=${encodeURIComponent(currentUser?.id || 'owner-vikram')}` +
    `&ownerEmail=${encodeURIComponent(currentUser?.email || 'owner@staywise.com')}` +
    `&type=${encodeURIComponent(formData.tenancyType)}` +
    `&sharing=${encodeURIComponent(roomSharingCode)}` +
    `&includeFoodPlan=${activeConfig.showFoodOption && formData.includeFood ? 'true' : 'false'}` +
    `&depositPaid=${formData.depositAlreadyPaid ? 'true' : 'false'}` +
    (p.bedCode ? `&bedCode=${encodeURIComponent(p.bedCode)}` : '') +
    (formData.companyName ? `&companyName=${encodeURIComponent(formData.companyName)}` : '') +
    (p.isCo ? '&isCoTenant=true' : '');

  const allPartySummaries = [
    {
      key: 'primary',
      roleLabel: activeConfig.primaryRoleLabel,
      name: formData.name,
      email: formData.email,
      phone: formData.phone,
      sharePct: partyCount === 1 ? 100 : primarySharePct,
      rent: primaryRentNum,
      deposit: primaryDepositNum,
      bedCode: activeConfig.showBedSelector ? primaryBedCode : '',
      isCo: false
    },
    ...coParties.map((cp, idx) => ({
      key: `co-${idx}`,
      roleLabel: `${activeConfig.coPartySingular} ${idx + 2}`,
      name: cp.name,
      email: cp.email,
      phone: cp.phone,
      sharePct: Number(cp.rentSharePercentage) || 0,
      rent: computedCoShares[idx]?.rent || 0,
      deposit: computedCoShares[idx]?.deposit || 0,
      bedCode: activeConfig.showBedSelector ? cp.bedCode : '',
      isCo: true
    }))
  ];

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  return (
    <div
      onClick={(e) => { if (e.target === e.currentTarget) handleClose(); }}
      className="fixed inset-0 z-50 bg-[#171717]/60 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-4 font-sans overflow-y-auto"
    >
      <div className="w-full max-w-3xl bg-white border border-[#D2DDD7] rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] my-auto animate-in fade-in zoom-in-95 duration-200">
        {/* Modal Header */}
        <div className="flex items-start sm:items-center justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#E0E0E0] bg-[#ffffff] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 shrink-0 rounded-2xl bg-[#E8F0EC] text-[#06110c] flex items-center justify-center">
              <UserPlus className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-[#171717] leading-snug">
                Onboard {activeCategoryKey === 'Commercial' ? 'Lessee & Partners' : activeCategoryKey === 'Warehouse' ? 'Operator & Partners' : activeCategoryKey === 'PG' ? 'PG Residents (Sharing)' : activeCategoryKey === 'Flat' ? 'Tenant & Roommates' : 'Lessee & Co-Lessees'}
              </h2>
              <p className="text-[11px] text-[#666666] leading-snug mt-0.5">{activeConfig.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="h-8 w-8 shrink-0 rounded-full flex items-center justify-center text-[#666666] hover:text-[#171717] hover:bg-[#E8F0EC] transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Dynamic Step Indicator */}
        <div className="px-4 sm:px-6 py-2.5 bg-[#E8F0EC] border-b border-[#E0E0E0] grid grid-cols-3 gap-2 items-center shrink-0">
          {[
            {
              n: 1,
              short: activeCategoryKey === 'Commercial' || activeCategoryKey === 'Warehouse' ? 'Lease Terms' : activeCategoryKey === 'PG' ? 'Sharing Terms' : 'Tenancy Terms',
              full: activeCategoryKey === 'Commercial' || activeCategoryKey === 'Warehouse' ? '1. Lease & Partner Terms' : activeCategoryKey === 'PG' ? '1. Room Sharing & Bed Terms' : '1. Tenancy & Roommate Terms'
            },
            {
              n: 2,
              short: partyCount > 1 ? 'Invite Links' : 'Invite Link',
              full: partyCount > 1 ? activeConfig.step2Title : '2. Send Invite Link'
            },
            {
              n: 3,
              short: 'Connected',
              full: '3. Agreement & Connected'
            }
          ].map(s => (
            <div
              key={s.n}
              className={`flex items-center justify-center sm:justify-start gap-1.5 text-center sm:text-left min-w-0 ${
                step >= s.n ? 'text-[#06110c] font-bold' : 'text-[#888888] font-medium'
              }`}
            >
              <span className={`h-5 w-5 shrink-0 rounded-full text-[10px] font-black flex items-center justify-center ${
                step >= s.n ? 'bg-[#06110c] text-white' : 'bg-white text-[#888888] border border-[#D2DDD7]'
              }`}>
                {s.n}
              </span>
              <span className="text-[10px] sm:text-xs leading-tight truncate sm:hidden">{s.short}</span>
              <span className="hidden sm:inline text-xs leading-tight truncate">{s.full.replace(/^\d+\.\s*/, '')}</span>
            </div>
          ))}
        </div>

        {/* Body Content */}
        <div className="p-4 sm:p-6 overflow-y-auto overflow-x-hidden space-y-4 bg-[#ffffff]">
          {validationError && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center justify-between gap-2 animate-in fade-in">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                <span>{validationError}</span>
              </div>
              <button
                type="button"
                onClick={() => setValidationError(null)}
                className="text-rose-600 hover:text-rose-800 p-0.5 rounded-full cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {step === 1 && (
            <form onSubmit={handleSendInvite} className="space-y-4 text-xs">
              {/* 1. Tenancy Type Selection */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-1.5 mb-2">
                  <label className="block text-[#171717] font-bold">
                    Tenancy Category
                  </label>
                  <span className="text-[10px] text-[#06110c] font-bold bg-[#E8F0EC] px-2 py-0.5 rounded-full shrink-0">
                    Agreement auto-adapts
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                  {CATEGORY_CONFIGS.map((opt) => {
                    const IconComp = opt.icon;
                    const isSelected = activeCategoryKey === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => handleCategorySelect(opt)}
                        className={`p-2.5 sm:p-3 rounded-2xl border text-center transition cursor-pointer flex flex-col items-center justify-between gap-1.5 min-h-[86px] ${
                          isSelected
                            ? 'bg-[#06110c] text-white border-[#06110c] shadow-xs'
                            : 'bg-[#E8F0EC] text-[#171717] border-[#D2DDD7] hover:bg-[#DCE8E1]'
                        }`}
                      >
                        <div className={`p-1 rounded-lg ${isSelected ? 'text-white' : 'text-[#06110c]'}`}>
                          <IconComp className="h-4 w-4" />
                        </div>
                        <div>
                          <span className="font-bold text-[11px] block leading-tight">{opt.label}</span>
                          <span className={`text-[9px] block leading-tight mt-0.5 ${isSelected ? 'text-white/80' : 'text-[#666666]'}`}>
                            {opt.tagline}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Property, Floor & Unit/Room Selection (All pulled directly from SQLite) */}
              <div className={`grid grid-cols-1 ${availableFloorsForProp.length > 0 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3 items-end`}>
                <div className="min-w-0">
                  <label className="text-[#171717] font-semibold block mb-1.5">Target Property (Admin-Approved Only)</label>
                  <select
                    value={formData.propertyId}
                    onChange={(e) => handlePropertyChange(e.target.value)}
                    className="w-full min-w-0 h-10 px-3.5 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] text-[#171717] text-xs font-semibold focus:outline-none focus:border-[#06110c]"
                  >
                    {approvedOwnerProperties.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.type}) ✓ Approved
                      </option>
                    ))}
                  </select>
                  {pendingOwnerProperties.length > 0 && (
                    <span className="text-[10px] text-amber-700 font-semibold mt-1 block">
                      {pendingOwnerProperties.length} pending propert{pendingOwnerProperties.length === 1 ? 'y' : 'ies'} hidden until Admin approves.
                    </span>
                  )}
                </div>

                {availableFloorsForProp.length > 0 && (
                  <div className="min-w-0">
                    <label className="text-[#171717] font-semibold block mb-1.5">Floor (from DB)</label>
                    <select
                      value={selectedFloorFilter}
                      onChange={(e) => setSelectedFloorFilter(e.target.value)}
                      className="w-full min-w-0 h-10 px-3 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] text-[#171717] text-xs font-semibold focus:outline-none focus:border-[#06110c]"
                    >
                      <option value="ALL">All Floors ({availableFloorsForProp.length})</option>
                      {availableFloorsForProp.map(f => (
                        <option key={f} value={String(f)}>
                          Floor {f}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5">
                    <label className="text-[#171717] font-semibold">
                      {activeConfig.unitFieldLabel} <span className="text-rose-600">*</span>
                    </label>
                    {fieldErrors.unitNumber && (
                      <span className="text-[10px] font-bold text-rose-600">{fieldErrors.unitNumber}</span>
                    )}
                  </div>
                  {activeCategoryKey === 'PG' && selectedPropPgRooms.length > 0 ? (
                    <div className="flex flex-col sm:flex-row gap-2">
                      <select
                        value={selectedRoomObj?.roomNumber || ''}
                        onChange={(e) => handleSelectPgRoom(e.target.value)}
                        className="w-full sm:flex-1 min-w-0 h-10 px-3 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] text-[#171717] text-xs font-semibold focus:outline-none focus:border-[#06110c]"
                      >
                        <option value="">Select PG room...</option>
                        {filteredPgRoomsByFloor.map(r => {
                          const rBeds = pgBeds.filter(b => b.roomId === r.id);
                          const vac = rBeds.filter(b => b.status === 'Available').length;
                          return (
                            <option key={r.id} value={r.roomNumber}>
                              Fl {r.floor} • Room {r.roomNumber} • {r.sharingType} ({vac}/{rBeds.length} vacant)
                            </option>
                          );
                        })}
                      </select>
                      <input
                        type="text"
                        placeholder="Or type #"
                        value={formData.unitNumber}
                        onChange={(e) => {
                          setFormData({ ...formData, unitNumber: e.target.value });
                          clearFieldError('unitNumber');
                        }}
                        className="w-full sm:w-20 min-w-0 h-10 px-2.5 rounded-xl border bg-white border-[#D2DDD7] text-[#171717] text-xs font-bold focus:outline-none focus:border-[#06110c]"
                      />
                    </div>
                  ) : selectedPropDbUnits.length > 0 ? (
                    <div className="flex flex-col sm:flex-row gap-2">
                      <select
                        value={selectedPropDbUnits.some(u => u.unitNumber === formData.unitNumber) ? formData.unitNumber : ''}
                        onChange={(e) => handleSelectDbUnit(e.target.value)}
                        className="w-full sm:flex-1 min-w-0 h-10 px-3 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] text-[#171717] text-xs font-semibold focus:outline-none focus:border-[#06110c]"
                      >
                        <option value="">Select room / unit...</option>
                        {filteredDbUnitsByFloor.map(u => (
                          <option key={u.id} value={u.unitNumber}>
                            Fl {u.floor || 1} • Unit {u.unitNumber} • ₹{Number(u.rentAmount || 0).toLocaleString('en-IN')} ({u.status === 'OCCUPIED' ? 'Occupied' : 'Vacant'})
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        placeholder="Or #"
                        value={formData.unitNumber}
                        onChange={(e) => {
                          setFormData({ ...formData, unitNumber: e.target.value });
                          clearFieldError('unitNumber');
                        }}
                        className="w-full sm:w-20 min-w-0 h-10 px-2.5 rounded-xl border bg-white border-[#D2DDD7] text-[#171717] text-xs font-bold focus:outline-none focus:border-[#06110c]"
                      />
                    </div>
                  ) : (
                    <input
                      type="text"
                      placeholder={activeConfig.unitPlaceholder}
                      value={formData.unitNumber}
                      onChange={(e) => {
                        setFormData({ ...formData, unitNumber: e.target.value });
                        clearFieldError('unitNumber');
                      }}
                      className={`w-full min-w-0 h-10 px-3.5 rounded-xl border text-[#171717] text-xs placeholder-[#888888] focus:outline-none transition ${
                        fieldErrors.unitNumber
                          ? 'border-rose-500 bg-rose-50/20'
                          : 'bg-[#E8F0EC] border-[#D2DDD7] focus:border-[#06110c]'
                      }`}
                    />
                  )}
                </div>
              </div>

              {/* 3. Dynamic Category-Aware Sharing / Partners / Roommates Selector */}
              <div className="p-3.5 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7] space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <label className="text-[#171717] font-bold text-xs flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-[#06110c] shrink-0" />
                      <span>{activeConfig.structureHeading}</span>
                    </label>
                    <p className="text-[10px] text-[#666666] mt-0.5 leading-snug">{activeConfig.structureHelper}</p>
                  </div>
                  <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1 p-1 bg-white rounded-xl border border-[#D2DDD7] shrink-0">
                    {activeConfig.options.map(opt => (
                      <button
                        key={opt.count}
                        type="button"
                        onClick={() => applyPartyCount(opt.count)}
                        className={`px-2.5 py-1.5 sm:py-1 rounded-lg text-[11px] font-bold transition cursor-pointer whitespace-nowrap text-center ${
                          partyCount === opt.count
                            ? 'bg-[#06110c] text-white shadow-2xs'
                            : 'text-[#666666] hover:text-[#171717] hover:bg-[#E8F0EC]/60'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Live Vacant Beds hint when PG room selected */}
                {activeCategoryKey === 'PG' && selectedRoomObj && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#D2DDD7] text-[10px]">
                    <span className="font-bold text-[#171717]">
                      Room {selectedRoomObj.roomNumber} ({selectedRoomObj.sharingType}):
                    </span>
                    {selectedRoomBeds.map(b => (
                      <span
                        key={b.id}
                        className={`px-2 py-0.5 rounded-md font-mono font-bold border ${
                          b.status === 'Available'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-indigo-50 text-indigo-800 border-indigo-200'
                        }`}
                      >
                        {b.bedCode}: {b.status === 'Available' ? `Vacant (₹${b.monthlyRent.toLocaleString('en-IN')})` : `Occupied (${b.tenantName || 'Assigned'})`}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* 4. Commercial / Warehouse Entity Details */}
              {activeConfig.showBusinessFields && (
                <div className="p-3.5 rounded-2xl bg-teal-50/50 border border-teal-200 space-y-3 animate-in fade-in">
                  <div className="font-extrabold text-teal-900 text-xs flex items-center gap-1.5">
                    <Briefcase className="h-3.5 w-3.5" />
                    <span>Business / Entity Lease Details</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                    <div className="sm:col-span-2 min-w-0">
                      <label className="text-[#171717] font-semibold block mb-1.5">Company / Firm Name</label>
                      <input
                        type="text"
                        placeholder="e.g. BlueFin Capital LLP"
                        value={formData.companyName}
                        onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                        className="w-full min-w-0 h-10 px-3.5 rounded-xl bg-white border border-teal-200 text-[#171717] text-xs placeholder-[#888888] focus:outline-none focus:border-teal-600"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="text-[#171717] font-semibold block mb-1.5">GSTIN (Optional)</label>
                      <input
                        type="text"
                        placeholder="29ABCDE1234F1Z5"
                        value={formData.gstin}
                        onChange={(e) => setFormData({ ...formData, gstin: e.target.value.toUpperCase() })}
                        className="w-full min-w-0 h-10 px-3.5 rounded-xl bg-white border border-teal-200 text-[#171717] text-xs font-mono placeholder-[#888888] focus:outline-none focus:border-teal-600"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="text-[#171717] font-semibold block mb-1.5">Lock-in (Months)</label>
                      <input
                        type="number"
                        min={0}
                        value={formData.lockInMonths}
                        onChange={(e) => setFormData({ ...formData, lockInMonths: e.target.value })}
                        className="w-full min-w-0 h-10 px-3.5 rounded-xl bg-white border border-teal-200 text-[#171717] text-xs focus:outline-none focus:border-teal-600"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* 5. Primary Party Details */}
              <div className="space-y-3 p-3.5 rounded-2xl bg-[#E8F0EC]/50 border border-[#D2DDD7]">
                <div className="font-extrabold text-[#06110c] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span>{activeConfig.primaryRoleLabel}</span>
                  <div className="flex items-center gap-2">
                    {activeConfig.showBedSelector && (
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-[#666666]">Bed:</span>
                        {vacantRoomBeds.length > 0 ? (
                          <select
                            value={primaryBedCode}
                            onChange={(e) => {
                              const nextBed = e.target.value;
                              setPrimaryBedCode(nextBed);
                              const priced = computePgBedsTotal(selectedRoomObj, [nextBed, ...coParties.map(c => c.bedCode)], partyCount);
                              if (priced && priced.rent > 0) {
                                setFormData(prev => ({ ...prev, monthlyRent: priced.rent, deposit: priced.deposit }));
                                setAutoPriceSource(`Auto-fetched from ${priced.label}`);
                              }
                            }}
                            className="px-2 py-0.5 rounded-lg bg-white border border-[#D2DDD7] text-[10px] font-mono font-bold text-[#06110c]"
                          >
                            {vacantRoomBeds.map(b => (
                              <option key={b.id} value={b.bedCode}>{b.bedCode} (₹{Number(b.monthlyRent || 0).toLocaleString('en-IN')})</option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            placeholder="101-A"
                            value={primaryBedCode}
                            onChange={(e) => setPrimaryBedCode(e.target.value)}
                            className="w-16 px-2 py-0.5 rounded-lg bg-white border border-[#D2DDD7] text-[10px] font-mono font-bold"
                          />
                        )}
                      </div>
                    )}
                    {partyCount > 1 && (
                      <div className="flex items-center gap-1 bg-white px-2 py-0.5 rounded-full border border-[#D2DDD7]">
                        <span className="text-[10px] text-[#666666]">Share:</span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={primarySharePct}
                          onChange={(e) => {
                            setPrimarySharePct(Math.max(0, Math.min(100, Number(e.target.value) || 0)));
                            clearFieldError('sharePct');
                          }}
                          className="w-10 text-[10px] font-black text-[#06110c] text-right focus:outline-none"
                        />
                        <span className="text-[10px] font-bold">%</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5">
                      <label className="text-[#171717] font-semibold">Full Name <span className="text-rose-600">*</span></label>
                      {fieldErrors.name && <span className="text-[10px] font-bold text-rose-600">{fieldErrors.name}</span>}
                    </div>
                    <input
                      type="text"
                      placeholder={activeConfig.namePlaceholder}
                      value={formData.name}
                      onChange={(e) => { setFormData({ ...formData, name: e.target.value }); clearFieldError('name'); }}
                      className={`w-full min-w-0 h-10 px-3.5 rounded-xl border text-[#171717] text-xs placeholder-[#888888] focus:outline-none ${
                        fieldErrors.name ? 'border-rose-500 bg-rose-50/20' : 'bg-white border-[#D2DDD7] focus:border-[#06110c]'
                      }`}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5">
                      <label className="text-[#171717] font-semibold">Mobile <span className="text-rose-600">*</span></label>
                      {fieldErrors.phone && <span className="text-[10px] font-bold text-rose-600">{fieldErrors.phone}</span>}
                    </div>
                    <input
                      type="tel"
                      placeholder="+91 98470 XXXXX"
                      value={formData.phone}
                      onChange={(e) => { setFormData({ ...formData, phone: e.target.value }); clearFieldError('phone'); }}
                      className={`w-full min-w-0 h-10 px-3.5 rounded-xl border text-[#171717] text-xs placeholder-[#888888] focus:outline-none ${
                        fieldErrors.phone ? 'border-rose-500 bg-rose-50/20' : 'bg-white border-[#D2DDD7] focus:border-[#06110c]'
                      }`}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5">
                      <label className="text-[#171717] font-semibold">Email <span className="text-rose-600">*</span></label>
                      {fieldErrors.email && <span className="text-[10px] font-bold text-rose-600">{fieldErrors.email}</span>}
                    </div>
                    <input
                      type="email"
                      placeholder="party1@example.com"
                      value={formData.email}
                      onChange={(e) => { setFormData({ ...formData, email: e.target.value }); clearFieldError('email'); }}
                      className={`w-full min-w-0 h-10 px-3.5 rounded-xl border text-[#171717] text-xs placeholder-[#888888] focus:outline-none ${
                        fieldErrors.email ? 'border-rose-500 bg-rose-50/20' : 'bg-white border-[#D2DDD7] focus:border-[#06110c]'
                      }`}
                    />
                  </div>
                </div>
              </div>

              {/* 6. Dynamic Co-Parties Table (Bedmates / Roommates / Business Partners / Co-Lessees) */}
              {coParties.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-amber-50/60 border border-amber-200 space-y-3 animate-in fade-in">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-extrabold text-amber-900 flex items-center gap-1.5 text-xs">
                      <Users className="h-3.5 w-3.5 text-amber-800" />
                      <span>{activeConfig.coPartyPlural} ({coParties.length} Additional)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {fieldErrors.sharePct && (
                        <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">
                          {fieldErrors.sharePct}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={handleEqualSplit}
                        className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 text-[10px] font-bold hover:bg-amber-100 cursor-pointer"
                      >
                        Equal Split ({Math.floor(100 / partyCount)}% each)
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-amber-200 bg-white">
                    <table className="w-full text-[11px] text-left">
                      <thead className="bg-amber-50/80 text-amber-900 uppercase text-[9px] border-b border-amber-200">
                        <tr>
                          <th className="py-2 px-2">Role</th>
                          {activeConfig.showBedSelector && <th className="py-2 px-2">Bed</th>}
                          <th className="py-2 px-2">Full Name *</th>
                          <th className="py-2 px-2">Mobile *</th>
                          <th className="py-2 px-2">Email *</th>
                          <th className="py-2 px-2 text-right">Share %</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-amber-100">
                        {coParties.map((cp, idx) => (
                          <tr key={idx}>
                            <td className="py-2 px-2 font-bold text-amber-950 whitespace-nowrap">
                              {activeConfig.coPartySingular} {idx + 2}
                            </td>
                            {activeConfig.showBedSelector && (
                              <td className="py-2 px-2">
                                {vacantRoomBeds.length > 0 ? (
                                  <select
                                    value={cp.bedCode}
                                    onChange={(e) => {
                                      const nextBed = e.target.value;
                                      const nextCo = coParties.map((x, i) => i === idx ? { ...x, bedCode: nextBed } : x);
                                      setCoParties(nextCo);
                                      const priced = computePgBedsTotal(selectedRoomObj, [primaryBedCode, ...nextCo.map(c => c.bedCode)], partyCount);
                                      if (priced && priced.rent > 0) {
                                        setFormData(prev => ({ ...prev, monthlyRent: priced.rent, deposit: priced.deposit }));
                                        setAutoPriceSource(`Auto-fetched from ${priced.label}`);
                                      }
                                    }}
                                    className="px-1.5 py-1 rounded-lg border border-amber-200 font-mono text-[10px] font-bold bg-white"
                                  >
                                    <option value="">Auto</option>
                                    {vacantRoomBeds.map(b => (
                                      <option key={b.id} value={b.bedCode}>{b.bedCode} (₹{Number(b.monthlyRent || 0).toLocaleString('en-IN')})</option>
                                    ))}
                                  </select>
                                ) : (
                                  <input
                                    type="text"
                                    placeholder={`101-${String.fromCharCode(66 + idx)}`}
                                    value={cp.bedCode}
                                    onChange={(e) => setCoParties(prev => prev.map((x, i) => i === idx ? { ...x, bedCode: e.target.value } : x))}
                                    className="w-16 px-1.5 py-1 rounded-lg border border-amber-200 font-mono text-[10px]"
                                  />
                                )}
                              </td>
                            )}
                            <td className="py-2 px-2">
                              <input
                                type="text"
                                placeholder={activeConfig.coNamePlaceholder}
                                value={cp.name}
                                onChange={(e) => {
                                  setCoParties(prev => prev.map((x, i) => i === idx ? { ...x, name: e.target.value } : x));
                                  clearFieldError(`co_name_${idx}`);
                                }}
                                className={`w-full min-w-[120px] px-2 py-1 rounded-lg border ${
                                  fieldErrors[`co_name_${idx}`] ? 'border-rose-500 bg-rose-50/30' : 'border-amber-200'
                                }`}
                              />
                            </td>
                            <td className="py-2 px-2">
                              <input
                                type="tel"
                                placeholder="+91 98450 XXXXX"
                                value={cp.phone}
                                onChange={(e) => {
                                  setCoParties(prev => prev.map((x, i) => i === idx ? { ...x, phone: e.target.value } : x));
                                  clearFieldError(`co_phone_${idx}`);
                                }}
                                className={`w-full min-w-[110px] px-2 py-1 rounded-lg border ${
                                  fieldErrors[`co_phone_${idx}`] ? 'border-rose-500 bg-rose-50/30' : 'border-amber-200'
                                }`}
                              />
                            </td>
                            <td className="py-2 px-2">
                              <input
                                type="email"
                                placeholder={`party${idx + 2}@example.com`}
                                value={cp.email}
                                onChange={(e) => {
                                  setCoParties(prev => prev.map((x, i) => i === idx ? { ...x, email: e.target.value } : x));
                                  clearFieldError(`co_email_${idx}`);
                                }}
                                className={`w-full min-w-[130px] px-2 py-1 rounded-lg border ${
                                  fieldErrors[`co_email_${idx}`] ? 'border-rose-500 bg-rose-50/30' : 'border-amber-200'
                                }`}
                              />
                            </td>
                            <td className="py-2 px-2 text-right">
                              <input
                                type="number"
                                min={0}
                                max={100}
                                value={cp.rentSharePercentage}
                                onChange={(e) => {
                                  setCoParties(prev => prev.map((x, i) => i === idx ? { ...x, rentSharePercentage: Math.max(0, Math.min(100, Number(e.target.value) || 0)) } : x));
                                  clearFieldError('sharePct');
                                }}
                                className="w-14 px-1.5 py-1 rounded-lg border border-amber-200 text-right font-bold"
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 7. Rent, Deposit & Optional CAM */}
              {autoPriceSource && (
                <div className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold flex items-center gap-1.5">
                  <CheckCircle className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                  <span>{autoPriceSource}</span>
                </div>
              )}
              <div className={`grid gap-3 items-end ${activeConfig.showBusinessFields ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'}`}>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5">
                    <label className="text-[#171717] font-semibold">
                      {activeConfig.rentFieldLabel} <span className="text-rose-600">*</span>
                    </label>
                    {fieldErrors.monthlyRent && <span className="text-[10px] font-bold text-rose-600">{fieldErrors.monthlyRent}</span>}
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="e.g. 24000"
                    value={formData.monthlyRent}
                    onChange={(e) => {
                      const clean = e.target.value.replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '');
                      setFormData({ ...formData, monthlyRent: clean });
                      clearFieldError('monthlyRent');
                    }}
                    className={`w-full min-w-0 h-10 px-3.5 rounded-xl border text-[#171717] text-xs placeholder-[#888888] focus:outline-none font-tabular ${
                      fieldErrors.monthlyRent ? 'border-rose-500 bg-rose-50/20' : 'bg-[#E8F0EC] border-[#D2DDD7] focus:border-[#06110c]'
                    }`}
                  />
                </div>

                <div className="min-w-0">
                  <label className="block text-[#171717] font-semibold mb-1.5">{activeConfig.depositFieldLabel}</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="e.g. 48000"
                    value={formData.deposit}
                    onChange={(e) => {
                      const clean = e.target.value.replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '');
                      setFormData({ ...formData, deposit: clean });
                    }}
                    className="w-full min-w-0 h-10 px-3.5 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] text-[#171717] text-xs placeholder-[#888888] focus:outline-none focus:border-[#06110c] font-tabular"
                  />
                </div>

                <div className="min-w-0">
                  <label className="block text-[#171717] font-semibold mb-1.5">
                    {activeConfig.showBusinessFields ? 'Monthly CAM Charges (₹)' : 'Monthly Maintenance (₹)'}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder={activeConfig.showBusinessFields ? 'e.g. 15000' : 'e.g. 1000'}
                    value={formData.camCharges}
                    onChange={(e) => {
                      const clean = e.target.value.replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '');
                      setFormData({ ...formData, camCharges: clean });
                    }}
                    className="w-full min-w-0 h-10 px-3.5 rounded-xl bg-teal-50/60 border border-teal-200 text-[#171717] text-xs placeholder-[#888888] focus:outline-none focus:border-teal-600 font-tabular"
                  />
                  {(Number(formData.camCharges) || 0) > 0 && (Number(formData.monthlyRent) || 0) > 0 && (
                    <span className="text-[10px] font-bold text-emerald-700 mt-1 block">
                      Total Payable: ₹{((Number(formData.monthlyRent) || 0) + (Number(formData.camCharges) || 0)).toLocaleString('en-IN')}/mo
                      (₹{(Number(formData.monthlyRent) || 0).toLocaleString('en-IN')} + ₹{(Number(formData.camCharges) || 0).toLocaleString('en-IN')})
                    </span>
                  )}
                </div>
              </div>

              {/* Owner Toggle: Advance / Security Deposit Already Paid */}
              <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7] cursor-pointer hover:bg-[#E8F0EC]/60 transition">
                <input
                  type="checkbox"
                  checked={formData.depositAlreadyPaid}
                  onChange={(e) => setFormData({ ...formData, depositAlreadyPaid: e.target.checked })}
                  className="mt-0.5 h-4 w-4 rounded accent-[#06110c] cursor-pointer shrink-0"
                />
                <div>
                  <span className="text-xs font-bold text-[#171717] block">
                    Advance / Security Deposit Already Paid
                  </span>
                  <span className="text-[10px] text-[#666666] block leading-snug">
                    Tick if the tenant has already paid the advance deposit directly to you. If unticked, paying the deposit will be mandatory for the tenant upon onboarding.
                  </span>
                </div>
              </label>

              {/* 8. Live Agreement & Rent Split Summary Table */}
              <div className="p-3.5 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-extrabold text-[#06110c] text-xs">
                    <FileText className="h-3.5 w-3.5" />
                    <span>Agreement Preview: {activeConfig.agreementTitle}</span>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-[#D2DDD7] text-[#171717]">
                    {selectedStructureOption.label}
                  </span>
                </div>
                <p className="text-[10px] text-[#666666]">{activeConfig.agreementNote}</p>

                {totalRentNum > 0 && (
                  <div className="overflow-x-auto rounded-xl border border-[#D2DDD7] bg-white">
                    <table className="w-full text-[11px] text-left">
                      <thead className="bg-[#E8F0EC] text-[#06110c] uppercase text-[9px]">
                        <tr>
                          <th className="py-1.5 px-2.5">Party Role</th>
                          {activeConfig.showBedSelector && <th className="py-1.5 px-2.5">Bed</th>}
                          <th className="py-1.5 px-2.5">Name</th>
                          <th className="py-1.5 px-2.5 text-right">Share</th>
                          <th className="py-1.5 px-2.5 text-right">Monthly Rent</th>
                          <th className="py-1.5 px-2.5 text-right">Deposit</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E0E0E0]">
                        {allPartySummaries.map(row => (
                          <tr key={row.key}>
                            <td className="py-1.5 px-2.5 font-semibold text-[#171717]">{row.roleLabel}</td>
                            {activeConfig.showBedSelector && (
                              <td className="py-1.5 px-2.5 font-mono text-[10px] text-indigo-700 font-bold">
                                {row.bedCode || 'Auto'}
                              </td>
                            )}
                            <td className="py-1.5 px-2.5 text-[#171717]">{row.name || '—'}</td>
                            <td className="py-1.5 px-2.5 text-right font-bold">{row.sharePct}%</td>
                            <td className="py-1.5 px-2.5 text-right font-bold text-emerald-800">₹{row.rent.toLocaleString('en-IN')}</td>
                            <td className="py-1.5 px-2.5 text-right text-[#546E7A]">₹{row.deposit.toLocaleString('en-IN')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* 9. PG Food & Mess Checkbox (ONLY for PG/Co-Living) */}
              {activeConfig.showFoodOption && (
                <div className="p-3.5 rounded-2xl bg-[#E8F0EC] border border-[#D2DDD7] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="h-8 w-8 shrink-0 rounded-xl bg-white text-[#06110c] flex items-center justify-center">
                      <Utensils className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-[#171717] text-xs leading-snug">Include PG Food &amp; Mess Subscription</div>
                      <div className="text-[10px] text-[#666666] leading-snug mt-0.5">
                        {formData.includeFood
                          ? 'Dining card active on resident portal (breakfast, lunch, dinner passes included)'
                          : 'Accommodation-only plan (no food charges included in agreement)'}
                      </div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={formData.includeFood}
                    onChange={(e) => setFormData({ ...formData, includeFood: e.target.checked })}
                    className="h-4 w-4 shrink-0 rounded accent-[#06110c] cursor-pointer"
                  />
                </div>
              )}

              {/* 10. Dates (Mobile-first stacked layout with uniform iOS-safe height & width) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div className="min-w-0">
                  <label className="block text-[#171717] font-semibold mb-1.5">Lease Start</label>
                  <input
                    type="date"
                    value={formData.leaseStart}
                    onChange={(e) => setFormData({ ...formData, leaseStart: e.target.value })}
                    className="block w-full min-w-0 max-w-full h-10 px-3.5 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] text-[#171717] text-xs font-medium appearance-none focus:outline-none focus:border-[#06110c]"
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-[#171717] font-semibold mb-1.5">Lease End</label>
                  <input
                    type="date"
                    value={formData.leaseEnd}
                    onChange={(e) => setFormData({ ...formData, leaseEnd: e.target.value })}
                    className="block w-full min-w-0 max-w-full h-10 px-3.5 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] text-[#171717] text-xs font-medium appearance-none focus:outline-none focus:border-[#06110c]"
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-[#171717] font-semibold mb-1.5">Rent Due Date</label>
                  <select
                    value={formData.rentDueDate}
                    onChange={(e) => setFormData({ ...formData, rentDueDate: Number(e.target.value) })}
                    className="block w-full min-w-0 max-w-full h-10 px-3.5 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] text-[#171717] text-xs font-medium focus:outline-none focus:border-[#06110c]"
                  >
                    <option value={1}>1st of month</option>
                    <option value={5}>5th of month</option>
                    <option value={10}>10th of month</option>
                  </select>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full py-3.5 rounded-2xl bg-[#06110c] hover:bg-[#171717] text-white font-bold text-xs shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                  <span>
                    {partyCount > 1
                      ? `Generate ${partyCount} Invite Links & ${activeConfig.agreementTitle}`
                      : `Generate Invite Link & ${activeConfig.agreementTitle}`}
                  </span>
                </button>
              </div>
            </form>
          )}

          {step === 2 && (
            <div className="space-y-4 text-xs">
              <div className="p-4 rounded-2xl bg-[#E8F0EC] border border-[#06110c]/30 text-[#171717]">
                <div className="font-extrabold text-sm mb-1 text-[#06110c]">
                  {partyCount > 1
                    ? `${partyCount} ${activeConfig.coPartyPlural} Onboarding Links Ready!`
                    : 'Invitation Link Ready!'}
                </div>
                <p className="text-[11px] leading-relaxed">
                  Each party will complete mandatory Aadhaar/PAN eKYC and sign the <b>{activeConfig.agreementTitle}</b> for <b>{targetProp?.name}</b> ({formData.unitNumber}).
                </p>
              </div>

              {allPartySummaries.map((party, idx) => {
                const link = buildInviteLink({
                  name: party.name,
                  email: party.email,
                  phone: party.phone,
                  rent: party.rent,
                  deposit: party.deposit,
                  bedCode: party.bedCode,
                  isCo: party.isCo
                });
                const isCopied = copiedKey === party.key;
                return (
                  <div
                    key={party.key}
                    className={`p-3.5 rounded-2xl border space-y-2 ${
                      idx === 0 ? 'bg-white border-[#D2DDD7]' : 'bg-amber-50/70 border-amber-300'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#171717] text-xs">
                          {idx + 1}. {party.name} ({party.roleLabel})
                        </span>
                        {party.bedCode && (
                          <span className="text-[10px] font-mono font-bold text-indigo-800 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full">
                            Bed {party.bedCode}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] font-bold text-[#06110c] bg-[#E8F0EC] px-2 py-0.5 rounded-full">
                        {party.sharePct}% • ₹{party.rent.toLocaleString('en-IN')}/mo
                      </span>
                    </div>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={link}
                        className="w-full sm:flex-1 min-w-0 h-10 px-3 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] text-[#171717] text-xs select-all font-mono"
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopy(party.key, link)}
                          className="flex-1 sm:flex-initial justify-center h-10 px-3 rounded-xl bg-[#06110c] text-white font-bold flex items-center gap-1 cursor-pointer"
                        >
                          {isCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                          <span>{isCopied ? 'Copied' : 'Copy'}</span>
                        </button>
                        <a
                          href={link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 sm:flex-initial justify-center h-10 px-3 rounded-xl bg-[#171717] text-white font-bold flex items-center gap-1"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Open</span>
                        </a>
                        <a
                          href={`https://wa.me/?text=${encodeURIComponent(`Hi ${party.name}, here is your ${activeConfig.agreementTitle} onboarding link for ${targetProp?.name} (${formData.unitNumber}): ${link}`)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 sm:flex-initial justify-center h-10 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                          <span>WhatsApp</span>
                        </a>
                      </div>
                    </div>
                  </div>
                );
              })}

              <div className="pt-2 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-4 py-2.5 rounded-2xl bg-[#E8F0EC] text-[#171717] hover:bg-[#D2DDD7] font-bold cursor-pointer text-center"
                >
                  Edit Terms
                </button>
                <button
                  type="button"
                  onClick={handleSimulateTenantAcceptance}
                  className="flex-1 py-3 px-4 rounded-2xl bg-[#06110c] hover:bg-[#171717] text-white font-bold shadow-md transition flex items-center justify-center gap-2 cursor-pointer text-center"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>
                    {partyCount > 1
                      ? `Simulate Acceptance & Connect All ${partyCount} Parties`
                      : 'Simulate Instant Acceptance & Generate Agreement'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="text-center py-4 space-y-4">
              <div className="h-14 w-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                <CheckCircle className="h-8 w-8" />
              </div>

              <div>
                <h3 className="text-lg font-extrabold text-[#171717]">
                  {partyCount > 1
                    ? `All ${partyCount} ${activeConfig.coPartyPlural} Connected!`
                    : `${activeConfig.label} Lease Successfully Connected!`}
                </h3>
                <p className="text-xs text-[#666666] max-w-md mx-auto mt-1 leading-relaxed">
                  Generated <b>{activeConfig.agreementTitle}</b> for <b>{targetProp?.name}</b> ({formData.unitNumber}). Split invoices, escrow deposit ledger entry, and bed/unit occupancy are now updated live.
                </p>
              </div>

              <div className="max-w-lg mx-auto overflow-x-auto rounded-2xl border border-[#D2DDD7] text-left">
                <table className="w-full text-xs">
                  <thead className="bg-[#E8F0EC] text-[#06110c] text-[10px] uppercase">
                    <tr>
                      <th className="py-2 px-3">Party</th>
                      <th className="py-2 px-3">Role / Bed</th>
                      <th className="py-2 px-3 text-right">Rent Invoice</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E0E0E0]">
                    {allPartySummaries.map(p => (
                      <tr key={p.key}>
                        <td className="py-2 px-3 font-bold text-[#171717]">{p.name}</td>
                        <td className="py-2 px-3 text-[#546E7A]">
                          {p.roleLabel}{p.bedCode ? ` • Bed ${p.bedCode}` : ''}
                        </td>
                        <td className="py-2 px-3 text-right font-bold text-emerald-800">
                          ₹{p.rent.toLocaleString('en-IN')}/mo ({p.sharePct}%)
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-6 py-2.5 rounded-2xl bg-[#06110c] hover:bg-[#171717] text-white font-bold text-xs shadow-md transition cursor-pointer"
                >
                  Return to Dashboard
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
