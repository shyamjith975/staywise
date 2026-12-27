'use client';

import React, { useState } from 'react';
import { useAppState } from '../../../context/AppStateContext';
import { computePropertyOccupancy } from '../../../lib/occupancy/calculator';
import ParkingManagementPanel from '../parking/ParkingManagementPanel';
import { PGBed, PGBedStatus } from '../../../types';
import { 
  BedDouble, 
  Users, 
  IndianRupee, 
  Zap, 
  Utensils, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  ShieldAlert, 
  RefreshCw, 
  Sparkles, 
  ChevronRight,
  Filter,
  Plus,
  Phone,
  DoorOpen,
  Calendar,
  Layers,
  Search,
  Wifi,
  Wind,
  Building2,
  Briefcase,
  Home,
  Warehouse,
  SlidersHorizontal,
  ExternalLink,
  MapPin,
  UserPlus,
  LayoutGrid,
  List,
  Car
} from 'lucide-react';

export default function PGBedManagementView() {
  const { 
    currentUser,
    activeRole,
    pgBeds, 
    pgRooms, 
    pgMeals, 
    addPgMeal,
    updatePgMeal,
    deletePgMeal,
    properties,
    tenants,
    invoices,
    updatePGBedStatus, 
    addNotification,
    setIsAddPropertyOpen,
    setIsExistingTenantWizardOpen,
    setTenantWizardPrefill,
    setActiveView,
    foodMenuItems,
    addFoodMenuItem,
    deleteFoodMenuItem
  } = useAppState();

  const [activeTab, setActiveTab] = useState<'LISTINGS' | 'BEDS' | 'MEALS' | 'HOSTEL' | 'PARKING'>('LISTINGS');
  const [listingCategoryFilter, setListingCategoryFilter] = useState<'ALL' | 'PG' | 'ROOM' | 'COMMERCIAL' | 'RESIDENTIAL'>('ALL');
  const [selectedFloor, setSelectedFloor] = useState<number | 'ALL'>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBedForAction, setSelectedBedForAction] = useState<PGBed | null>(null);
  const [selectedRoomFilter, setSelectedRoomFilter] = useState<string | null>(null);
  const [selectedPropertyFilter, setSelectedPropertyFilter] = useState<string | null>(null);

  const openAssignModalForBed = (bed?: PGBed | null) => {
    if (bed) {
      setTenantWizardPrefill({
        propertyId: bed.propertyId,
        roomNumber: bed.roomNumber,
        bedCode: bed.bedCode,
        sharingType: bed.sharingType,
        monthlyRent: Number(bed.monthlyRent) || 0,
        deposit: Number(bed.deposit) || (Number(bed.monthlyRent) || 0) * 2,
        tenancyType: 'PG'
      });
    } else {
      setTenantWizardPrefill(null);
    }
    setIsExistingTenantWizardOpen(true);
  };
  const [bedViewMode, setBedViewMode] = useState<'ROOM_WISE' | 'GRID'>('ROOM_WISE');

  // Meal Modal State
  const [isMealModalOpen, setIsMealModalOpen] = useState(false);
  const [editingMealId, setEditingMealId] = useState<string | null>(null);
  const [mealForm, setMealForm] = useState<{
    propertyId: string;
    mealType: 'Breakfast' | 'Lunch' | 'Dinner' | 'Snacks';
    menu: string;
    vendor: string;
    costPerMeal: number;
    optedInCount: number;
  }>({
    propertyId: '',
    mealType: 'Breakfast',
    menu: '',
    vendor: '',
    costPerMeal: 0,
    optedInCount: 0
  });
  const [isSavingMeal, setIsSavingMeal] = useState(false);
  const [mealError, setMealError] = useState('');
  const [confirmDeleteMealId, setConfirmDeleteMealId] = useState<string | null>(null);
  const [deletingMealId, setDeletingMealId] = useState<string | null>(null);

  // Submeter modal state
  const [isUpdateSubmeterModalOpen, setIsUpdateSubmeterModalOpen] = useState(false);
  const [meterModalRoomId, setMeterModalRoomId] = useState<string>('');
  const [meterModalReading, setMeterModalReading] = useState<number>(0);
  const [meterModalSplitMethod, setMeterModalSplitMethod] = useState<'Equal' | 'Submeter' | 'Room-level'>('Submeter');
  const [meterModalRate, setMeterModalRate] = useState<number>(8.5);

  // Total building bill state for electricity split calculation
  const isDemoAccountInitial = currentUser?.email === 'owner@staywise.com' || currentUser?.id === 'user-owner-vikram' || activeRole === 'admin';
  const [totalBuildingBill, setTotalBuildingBill] = useState<number>(isDemoAccountInitial ? 20000 : 0);

  // Local room overrides for manual submeter updates
  const [roomOverrides, setRoomOverrides] = useState<Record<string, { submeterReading: number; electricitySplitMethod: 'Equal' | 'Submeter' | 'Room-level' }>>({});

  // Daily Food Menu Item Modal State
  const [isFoodModalOpen, setIsFoodModalOpen] = useState(false);
  const [foodItemForm, setFoodItemForm] = useState({
    propertyId: '',
    name: '',
    category: 'Standard' as 'Standard' | 'Special' | 'Add-on',
    mealType: 'Breakfast' as 'Breakfast' | 'Lunch' | 'Dinner' | 'Snacks',
    dietaryTag: 'Vegetarian' as 'Vegetarian' | 'Non-Vegetarian' | 'Jain',
    price: 0,
    availableTimings: '07:30 - 10:00 AM',
    description: ''
  });
  const [isSavingFood, setIsSavingFood] = useState(false);
  const [foodError, setFoodError] = useState('');
  const [confirmDeleteFoodId, setConfirmDeleteFoodId] = useState<string | null>(null);
  const [deletingFoodId, setDeletingFoodId] = useState<string | null>(null);

  // Check demo account vs real new onboarded owner
  const isDemoAccount = currentUser?.email === 'owner@staywise.com' || currentUser?.id === 'user-owner-vikram' || activeRole === 'admin';

  // Demo vs dynamic guardian & visitor states
  const [guardianContacts, setGuardianContacts] = useState(isDemoAccount ? [
    { id: 'g-1', studentName: 'Aditya Verma (Bed 101-A)', guardianName: 'Rajesh Verma (Father)', phone: '+91 98410 88219', status: 'Verified' },
    { id: 'g-2', studentName: 'Varun Nair (Bed 101-B)', guardianName: 'S. Nair (Mother)', phone: '+91 94470 33100', status: 'Verified' }
  ] : []);
  const [isAddGuardianModalOpen, setIsAddGuardianModalOpen] = useState(false);
  const [guardianForm, setGuardianForm] = useState({
    studentName: '',
    guardianName: '',
    relationship: 'Father',
    phone: ''
  });

  const [hostelVisitors, setHostelVisitors] = useState(isDemoAccount ? [
    { id: 'v-1', name: 'Meenakshi Verma', purpose: 'Visiting Aditya (Room 101) • 4:00 PM - 6:30 PM', status: 'Checked Out' },
    { id: 'v-2', name: 'Praveen K. (Laptop Repair)', purpose: 'Authorized Tech Vendor • In Common Room', status: 'Inside Campus' }
  ] : []);
  const [isLogVisitorModalOpen, setIsLogVisitorModalOpen] = useState(false);
  const [visitorForm, setVisitorForm] = useState({
    name: '',
    purpose: '',
    status: 'Inside Campus' as 'Inside Campus' | 'Checked Out'
  });

  // Helper to classify property types cleanly
  const isPgPropertyType = (t?: string) => {
    const l = (t || '').toLowerCase();
    return l.includes('pg') || l.includes('hostel') || l.includes('co-living') || l.includes('coliving') || l.includes('dorm') || l.includes('student housing') || l.includes('working-professional');
  };
  const isCommercialPropertyType = (t?: string) => {
    const l = (t || '').toLowerCase();
    return l.includes('commercial') || l.includes('office') || l.includes('warehouse') || l.includes('godown') || l.includes('industrial') || l.includes('retail') || l.includes('shop') || l.includes('coworking') || l.includes('factory');
  };

  // Scope properties strictly to owner (Admin sees ALL properties platform-wide, including newly approved PGs!)
  const userOwnedProperties = React.useMemo(
    () => (activeRole === 'admin' ? properties : properties.filter(p => p.ownerId === currentUser?.id)),
    [activeRole, properties, currentUser?.id]
  );
  const pgPropertiesList = React.useMemo(
    () => userOwnedProperties.filter(p => isPgPropertyType(p.type)),
    [userOwnedProperties]
  );
  const commercialPropertiesList = React.useMemo(
    () => userOwnedProperties.filter(p => isCommercialPropertyType(p.type)),
    [userOwnedProperties]
  );
  const residentialPropertiesList = React.useMemo(
    () => userOwnedProperties.filter(p => !isPgPropertyType(p.type) && !isCommercialPropertyType(p.type)),
    [userOwnedProperties]
  );

  // Build room->property lookup for exact matching (prevents Room 101 collisions across multiple PGs)
  const roomToPropId = React.useMemo(() => {
    const map = new Map<string, string>();
    pgRooms.forEach(r => map.set(r.id, r.propertyId));
    return map;
  }, [pgRooms]);

  const propNameById = React.useMemo(() => {
    const map = new Map<string, string>();
    properties.forEach(p => map.set(p.id, p.name));
    return map;
  }, [properties]);

  // Real DB rooms scoped to user's PG properties
  const dbPgRooms = React.useMemo(() => {
    const allowedIds = new Set(userOwnedProperties.map(p => p.id));
    return pgRooms.filter(r => allowedIds.has(r.propertyId));
  }, [pgRooms, userOwnedProperties]);

  // Per-property beds: use real DB pg_beds when available, synthesize ONLY for PG properties that have zero DB beds
  const { allEffectiveBeds, allEffectiveRooms } = React.useMemo(() => {
    const targetProps = pgPropertiesList;
    const allBedsOut: (PGBed & { propertyId: string; propertyName: string })[] = [];
    const allRoomsOut: Array<{
      id: string;
      propertyId: string;
      propertyName: string;
      roomNumber: string;
      floor: number;
      sharingType: string;
      electricitySplitMethod: 'Equal' | 'Submeter' | 'Room-level';
      submeterReading?: number;
      roomRentTotal: number;
    }> = [];

    targetProps.forEach(prop => {
      const propDbRooms = dbPgRooms.filter(r => r.propertyId === prop.id);
      const propDbRoomIds = new Set(propDbRooms.map(r => r.id));
      const propDbBeds = pgBeds.filter(
        b => b.propertyId === prop.id || propDbRoomIds.has(b.roomId) || roomToPropId.get(b.roomId) === prop.id
      );

      if (propDbRooms.length > 0 && propDbBeds.length > 0) {
        propDbRooms.forEach(r => {
          allRoomsOut.push({
            id: r.id,
            propertyId: prop.id,
            propertyName: prop.name,
            roomNumber: r.roomNumber,
            floor: r.floor,
            sharingType: r.sharingType,
            electricitySplitMethod: r.electricitySplitMethod || 'Submeter',
            submeterReading: r.submeterReading,
            roomRentTotal: r.roomRentTotal
          });
        });
        propDbBeds.forEach(b => {
          const matchedRoom = propDbRooms.find(r => r.id === b.roomId);
          // If the bed's assigned tenant has already Moved Out, treat the bed as Available immediately!
          const bedTenantRecord = b.tenantId ? tenants.find(t => t.id === b.tenantId) : undefined;
          const isStaleMovedOut = Boolean(bedTenantRecord && bedTenantRecord.status === 'Moved Out');

          // Fallback live tenant match for legacy onboarded PG tenants whose bed row wasn't flipped to Occupied yet
          const matchedTenant = (b.status !== 'Occupied' || isStaleMovedOut)
            ? tenants.find(t =>
                t.status !== 'Moved Out' &&
                t.propertyId === prop.id &&
                b.bedCode &&
                String(t.unitNumber || '').trim().toLowerCase() === b.bedCode.trim().toLowerCase()
              )
            : undefined;
          allBedsOut.push({
            ...b,
            sharingType: matchedRoom?.sharingType || b.sharingType,
            status: matchedTenant ? 'Occupied' : (isStaleMovedOut ? 'Available' : b.status),
            tenantId: matchedTenant ? matchedTenant.id : (isStaleMovedOut ? undefined : b.tenantId),
            tenantName: matchedTenant ? matchedTenant.name : (isStaleMovedOut ? undefined : b.tenantName),
            tenantPhone: matchedTenant ? matchedTenant.phone : (isStaleMovedOut ? undefined : b.tenantPhone),
            propertyId: prop.id,
            propertyName: prop.name
          });
        });
      } else if (propDbRooms.length > 0) {
        // Property has real DB rooms with room-wise sharing types, but zero beds saved yet:
        // preserve EACH room's exact sharingType & rent instead of defaulting to 2-Sharing!
        const propTenants = tenants.filter(t => t.propertyId === prop.id && t.status !== 'Moved Out');
        let tCursor = 0;

        const bedsCountFromSharing = (s?: string): number => {
          if (!s) return 2;
          const m = String(s).match(/(\d+)/);
          if (m) return Math.min(8, Math.max(1, parseInt(m[1], 10)));
          const sl = String(s).toLowerCase();
          if (sl.includes('single')) return 1;
          if (sl.includes('triple')) return 3;
          if (sl.includes('quad')) return 4;
          return 2;
        };

        propDbRooms.forEach(r => {
          const bedCount = bedsCountFromSharing(r.sharingType);
          const perBedRent = Math.max(500, Math.round((Number(r.roomRentTotal) || 0) / bedCount));
          allRoomsOut.push({
            id: r.id,
            propertyId: prop.id,
            propertyName: prop.name,
            roomNumber: r.roomNumber,
            floor: r.floor,
            sharingType: r.sharingType,
            electricitySplitMethod: r.electricitySplitMethod || 'Submeter',
            submeterReading: r.submeterReading,
            roomRentTotal: r.roomRentTotal
          });
          for (let bIdx = 0; bIdx < bedCount; bIdx++) {
            const bedCode = `${r.roomNumber}-${String.fromCharCode(65 + bIdx)}`;
            const matchedTenant = propTenants.find(
              t => t.unitNumber && String(t.unitNumber).trim().toLowerCase() === bedCode.toLowerCase()
            ) || propTenants[tCursor++];
            allBedsOut.push({
              id: `synth-bed-${prop.id}-${bedCode}`,
              bedCode,
              roomId: r.id,
              propertyId: prop.id,
              propertyName: prop.name,
              roomNumber: r.roomNumber,
              floor: r.floor,
              sharingType: r.sharingType,
              status: matchedTenant ? 'Occupied' : 'Available',
              monthlyRent: matchedTenant?.monthlyRent || perBedRent,
              deposit: (matchedTenant?.monthlyRent || perBedRent) * 2,
              tenantId: matchedTenant?.id,
              tenantName: matchedTenant?.name,
              tenantPhone: matchedTenant?.phone,
              ac: true,
              attachedBath: true,
              foodIncluded: Boolean(matchedTenant?.hasFood),
              wifiIncluded: true,
              laundryIncluded: true
            });
          }
        });
      } else {
        // Synthesize fallback room/bed inventory ONLY for this property
        const propTenants = tenants.filter(t => t.propertyId === prop.id && t.status !== 'Moved Out');
        const totalUnits = Math.max(1, prop.totalUnits || 1);
        const rentPerUnit = Math.max(500, Math.round((prop.expectedMonthlyRent || 10000) / totalUnits));
        const roomsCount = Math.max(1, Math.ceil(totalUnits / 2));
        let remaining = totalUnits;
        let tCursor = 0;

        for (let rIdx = 1; rIdx <= roomsCount; rIdx++) {
          const floor = Math.ceil(rIdx / 4);
          const roomNum = `${floor}${String(((rIdx - 1) % 4) + 1).padStart(2, '0')}`;
          const roomId = `synth-room-${prop.id}-${roomNum}`;
          const bedCount = Math.min(2, Math.max(1, remaining));
          remaining -= bedCount;
          const sharingLabel = bedCount === 1 ? 'Single' : '2-Sharing';

          allRoomsOut.push({
            id: roomId,
            propertyId: prop.id,
            propertyName: prop.name,
            roomNumber: roomNum,
            floor,
            sharingType: sharingLabel,
            electricitySplitMethod: 'Submeter',
            submeterReading: 0,
            roomRentTotal: rentPerUnit * bedCount
          });

          for (let bIdx = 0; bIdx < bedCount; bIdx++) {
            const bedCode = `${roomNum}-${String.fromCharCode(65 + bIdx)}`;
            const assignedTenant = propTenants[tCursor++];
            allBedsOut.push({
              id: `synth-bed-${prop.id}-${bedCode}`,
              bedCode,
              roomId,
              propertyId: prop.id,
              propertyName: prop.name,
              roomNumber: roomNum,
              floor,
              sharingType: sharingLabel,
              status: assignedTenant ? 'Occupied' : 'Available',
              monthlyRent: assignedTenant?.monthlyRent || rentPerUnit,
              deposit: (assignedTenant?.monthlyRent || rentPerUnit) * 2,
              tenantId: assignedTenant?.id,
              tenantName: assignedTenant?.name,
              tenantPhone: assignedTenant?.phone,
              ac: true,
              attachedBath: true,
              foodIncluded: Boolean(assignedTenant?.hasFood),
              wifiIncluded: true,
              laundryIncluded: true
            });
          }
        }
      }
    });

    return { allEffectiveBeds: allBedsOut, allEffectiveRooms: allRoomsOut };
  }, [pgPropertiesList, dbPgRooms, pgBeds, tenants, roomToPropId]);

  // Exact rent status lookup per tenant/bed from real invoices
  const getBedPaymentInfo = React.useCallback((bed: PGBed & { propertyId: string }) => {
    if (bed.status !== 'Occupied') {
      return { paidAmount: 0, dueAmount: 0, paymentStatus: bed.status === 'Available' ? 'Unrented' as const : 'N/A' as const };
    }
    const matchingInvoices = invoices.filter(inv =>
      (bed.tenantId && inv.tenantId === bed.tenantId) ||
      (bed.tenantName && inv.propertyId === bed.propertyId && inv.tenantName?.toLowerCase() === bed.tenantName.toLowerCase())
    );
    if (matchingInvoices.length === 0) {
      return { paidAmount: 0, dueAmount: bed.monthlyRent || 0, paymentStatus: 'Due' as const };
    }
    const paidAmount = matchingInvoices.reduce((s, i) => s + (Number(i.paidAmount) || 0), 0);
    const totalAmount = matchingInvoices.reduce((s, i) => s + (Number(i.totalAmount) || 0), 0);
    const dueAmount = Math.max(0, totalAmount - paidAmount);
    const hasOverdue = matchingInvoices.some(i => i.status === 'Overdue');
    const paymentStatus = paidAmount >= totalAmount && totalAmount > 0
      ? 'Paid' as const
      : paidAmount > 0
      ? 'Partial' as const
      : hasOverdue
      ? 'Overdue' as const
      : 'Due' as const;
    return { paidAmount, dueAmount, paymentStatus };
  }, [invoices]);

  // Compute exact metrics for any property
  const getPropertyPgMetrics = React.useCallback((propId: string) => {
    const pRooms = allEffectiveRooms.filter(r => r.propertyId === propId);
    const pBeds = allEffectiveBeds.filter(b => b.propertyId === propId);
    const occupied = pBeds.filter(b => b.status === 'Occupied');
    const vacant = pBeds.filter(b => b.status === 'Available');
    const expectedFromBeds = pBeds.reduce((s, b) => s + (Number(b.monthlyRent) || 0), 0);
    const unrentedLoss = vacant.reduce((s, b) => s + (Number(b.monthlyRent) || 0), 0);
    const propObj = properties.find(p => p.id === propId);
    const paidInvoicesSum = invoices
      .filter(i => i.propertyId === propId && (i.status === 'Paid' || Number(i.paidAmount) > 0))
      .reduce((s, i) => s + (Number(i.paidAmount) || 0), 0);
    const collectedExact = Math.max(paidInvoicesSum, Number(propObj?.collectedRent) || 0);
    const occupiedRentTotal = occupied.reduce((s, b) => s + (Number(b.monthlyRent) || 0), 0);
    const pendingFromOccupied = Math.max(0, occupiedRentTotal - paidInvoicesSum);

    const sharingCounts: Record<string, number> = {};
    pRooms.forEach(r => {
      sharingCounts[r.sharingType] = (sharingCounts[r.sharingType] || 0) + 1;
    });

    return {
      roomsCount: pRooms.length,
      totalBeds: pBeds.length,
      occupiedCount: occupied.length,
      vacantCount: vacant.length,
      occupancyPct: pBeds.length > 0 ? Math.round((occupied.length / pBeds.length) * 1000) / 10 : 0,
      expectedRent: expectedFromBeds > 0 ? expectedFromBeds : (propObj?.expectedMonthlyRent || 0),
      collectedRent: collectedExact,
      unrentedLoss,
      pendingFromOccupied,
      sharingCounts
    };
  }, [allEffectiveRooms, allEffectiveBeds, properties, invoices]);

  // Apply selectedPropertyFilter to active beds & rooms
  const scopedBeds = React.useMemo(
    () => (selectedPropertyFilter ? allEffectiveBeds.filter(b => b.propertyId === selectedPropertyFilter) : allEffectiveBeds),
    [allEffectiveBeds, selectedPropertyFilter]
  );
  const activePgRooms = React.useMemo(
    () => (selectedPropertyFilter ? allEffectiveRooms.filter(r => r.propertyId === selectedPropertyFilter) : allEffectiveRooms),
    [allEffectiveRooms, selectedPropertyFilter]
  );
  const availableFloors = React.useMemo(
    () => Array.from(new Set(scopedBeds.map(b => b.floor))).sort((a, b) => a - b),
    [scopedBeds]
  );

  // Dynamic PG Dashboard Metrics (exact from scoped beds + invoices!)
  const totalBeds = scopedBeds.length;
  const occupiedBedsList = scopedBeds.filter(b => b.status === 'Occupied');
  const vacantBedsList = scopedBeds.filter(b => b.status === 'Available');
  const occupiedBeds = occupiedBedsList.length;
  const vacantBeds = vacantBedsList.length;
  const reservedBeds = scopedBeds.filter(b => b.status === 'Reserved').length;
  const occupancyPercent = totalBeds > 0 ? ((occupiedBeds / totalBeds) * 100).toFixed(1) : '0.0';

  const expectedRevenue = scopedBeds.reduce((acc, b) => acc + (Number(b.monthlyRent) || 0), 0);
  const unrentedRevenueLoss = vacantBedsList.reduce((acc, b) => acc + (Number(b.monthlyRent) || 0), 0);
  const collectedRevenue = React.useMemo(() => {
    const propIds = selectedPropertyFilter ? [selectedPropertyFilter] : pgPropertiesList.map(p => p.id);
    const invSum = invoices
      .filter(i => propIds.includes(i.propertyId) && (i.status === 'Paid' || Number(i.paidAmount) > 0))
      .reduce((s, i) => s + (Number(i.paidAmount) || 0), 0);
    const propCollectedSum = pgPropertiesList
      .filter(p => propIds.includes(p.id))
      .reduce((s, p) => s + (Number(p.collectedRent) || 0), 0);
    return Math.max(invSum, propCollectedSum);
  }, [selectedPropertyFilter, pgPropertiesList, invoices]);
  const occupiedExpectedRent = occupiedBedsList.reduce((acc, b) => acc + (Number(b.monthlyRent) || 0), 0);
  const pendingRevenue = Math.max(0, expectedRevenue - collectedRevenue);
  const pendingFromOccupiedTotal = Math.max(0, occupiedExpectedRent - collectedRevenue);

  // Filtered Beds
  const filteredBeds = scopedBeds.filter(bed => {
    if (selectedRoomFilter && bed.roomNumber !== selectedRoomFilter) return false;
    if (selectedFloor !== 'ALL' && bed.floor !== selectedFloor) return false;
    if (selectedStatus !== 'ALL' && bed.status !== selectedStatus) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return (
        bed.bedCode.toLowerCase().includes(q) ||
        bed.roomNumber.toLowerCase().includes(q) ||
        bed.propertyName.toLowerCase().includes(q) ||
        (bed.tenantName && bed.tenantName.toLowerCase().includes(q))
      );
    }
    return true;
  });

  // Group filtered beds by Room (unique by propertyId + roomNumber)
  const groupedRooms = React.useMemo(() => {
    const map = new Map<string, {
      key: string;
      propertyId: string;
      propertyName: string;
      roomNumber: string;
      floor: number;
      sharingType: string;
      beds: (PGBed & { propertyId: string; propertyName: string })[];
    }>();
    filteredBeds.forEach(bed => {
      const key = `${bed.propertyId}::${bed.roomNumber}`;
      const existing = map.get(key);
      if (existing) {
        existing.beds.push(bed);
      } else {
        map.set(key, {
          key,
          propertyId: bed.propertyId,
          propertyName: bed.propertyName,
          roomNumber: bed.roomNumber,
          floor: bed.floor,
          sharingType: bed.sharingType,
          beds: [bed]
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => {
      if (a.propertyName !== b.propertyName) return a.propertyName.localeCompare(b.propertyName);
      if (a.floor !== b.floor) return a.floor - b.floor;
      return a.roomNumber.localeCompare(b.roomNumber, undefined, { numeric: true });
    });
  }, [filteredBeds]);

  // Suppress unused helper warning
  void propNameById; void pendingFromOccupiedTotal;

  const getStatusColor = (status: PGBedStatus) => {
    switch (status) {
      case 'Available':
        return 'bg-emerald-50 text-emerald-700 border-emerald-300';
      case 'Occupied':
        return 'bg-indigo-50 text-indigo-700 border-indigo-200';
      case 'Reserved':
        return 'bg-amber-50 text-amber-700 border-amber-300';
      case 'Maintenance':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case 'Blocked':
        return 'bg-slate-100 text-slate-700 border-slate-300';
      case 'Notice Given':
        return 'bg-purple-50 text-purple-700 border-purple-300';
      case 'Cleaning':
        return 'bg-cyan-50 text-cyan-700 border-cyan-200';
      default:
        return 'bg-slate-50 text-slate-700 border-slate-200';
    }
  };

  const handleStatusTransition = (bedId: string, nextStatus: PGBedStatus) => {
    updatePGBedStatus(bedId, nextStatus);
    setSelectedBedForAction(null);
  };

  return (
    <div className="space-y-6 font-sans">
      
      {/* Top Banner & Overview */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 sm:p-6 rounded-3xl border border-[#D2DDD7] shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
              Staywise Asset Universe &amp; Bed Operations
            </span>
            <span className="text-xs text-slate-500 font-medium">PGs • Private Rooms • Commercial Buildings • Residential</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-[#171717]">
            Bed, Room &amp; Building Universe
          </h1>
          <p className="text-xs text-[#666666]">
            Comprehensive multi-asset inventory management with PG bed state machines, private rooms, commercial floors, and sub-meter power.
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-[#E8F0EC] border border-[#D2DDD7] self-start md:self-auto overflow-x-auto max-w-full">
          <button
            onClick={() => setActiveTab('LISTINGS')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 ${
              activeTab === 'LISTINGS'
                ? 'bg-[#06110c] text-white shadow-xs'
                : 'text-[#546E7A] hover:text-[#171717]'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            <span>Asset Directory</span>
          </button>
          <button
            onClick={() => setActiveTab('BEDS')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 ${
              activeTab === 'BEDS'
                ? 'bg-[#06110c] text-white shadow-xs'
                : 'text-[#546E7A] hover:text-[#171717]'
            }`}
          >
            <BedDouble className="h-3.5 w-3.5" />
            <span>Rooms &amp; Units Grid</span>
          </button>
          <button
            onClick={() => setActiveTab('MEALS')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 ${
              activeTab === 'MEALS'
                ? 'bg-[#06110c] text-white shadow-xs'
                : 'text-[#546E7A] hover:text-[#171717]'
            }`}
          >
            <Utensils className="h-3.5 w-3.5" />
            <span>Food &amp; Mess</span>
          </button>
          <button
            onClick={() => setActiveTab('HOSTEL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 ${
              activeTab === 'HOSTEL'
                ? 'bg-[#06110c] text-white shadow-xs'
                : 'text-[#546E7A] hover:text-[#171717]'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Hostel &amp; Visitors</span>
          </button>
          <button
            onClick={() => setActiveTab('PARKING')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer ${
              activeTab === 'PARKING'
                ? 'bg-[#06110c] text-white shadow-xs'
                : 'text-[#546E7A] hover:text-[#171717]'
            }`}
          >
            <Car className="h-3.5 w-3.5" />
            <span>Bike &amp; Car Parking</span>
          </button>
        </div>
      </div>

      {/* SECTION 5: PG Dashboard Key Metrics Cards (Live & Scoped to Active Property) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        <div className="p-3.5 rounded-2xl bg-white border border-[#D2DDD7] shadow-sm">
          <div className="text-[10px] uppercase font-bold text-slate-400">Total Beds</div>
          <div className="text-xl font-black text-slate-900 mt-1">{totalBeds}</div>
          <div className="text-[10px] text-slate-500 mt-0.5">{activePgRooms.length} Active Rooms</div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white border border-indigo-200/80 shadow-sm">
          <div className="text-[10px] uppercase font-bold text-indigo-600">Rented / Occupied</div>
          <div className="text-xl font-black text-indigo-950 mt-1">{occupiedBeds}</div>
          <div className="text-[10px] text-indigo-700 font-semibold mt-0.5">{occupancyPercent}% Occupancy</div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white border border-emerald-200 shadow-sm">
          <div className="text-[10px] uppercase font-bold text-emerald-700">Vacant / Unrented</div>
          <div className="text-xl font-black text-emerald-950 mt-1">{vacantBeds}</div>
          <div className="text-[10px] text-emerald-600 font-medium mt-0.5">{vacantBeds > 0 ? 'Ready to Rent' : 'Fully Rented'}</div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white border border-amber-200 shadow-sm">
          <div className="text-[10px] uppercase font-bold text-amber-700">Reserved</div>
          <div className="text-xl font-black text-amber-950 mt-1">{reservedBeds}</div>
          <div className="text-[10px] text-amber-600 font-medium mt-0.5">Deposits Received</div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white border border-[#D2DDD7] shadow-sm">
          <div className="text-[10px] uppercase font-bold text-slate-400">Expected (Full)</div>
          <div className="text-xl font-black text-slate-900 mt-1">
            ₹{expectedRevenue.toLocaleString('en-IN')}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">
            {totalBeds > 0 ? `₹${Math.round(expectedRevenue / totalBeds).toLocaleString('en-IN')} avg/bed` : '₹0 avg'}
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white border border-emerald-300 shadow-sm">
          <div className="text-[10px] uppercase font-bold text-emerald-700">Rent Collected</div>
          <div className="text-xl font-black text-emerald-900 mt-1">
            ₹{collectedRevenue.toLocaleString('en-IN')}
          </div>
          <div className="text-[10px] text-emerald-600 font-semibold mt-0.5">
            {expectedRevenue > 0 ? `${Math.round((collectedRevenue / expectedRevenue) * 100)}% Collected` : '0%'}
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white border border-rose-200 shadow-sm col-span-2 sm:col-span-1">
          <div className="text-[10px] uppercase font-bold text-rose-600">Unrented Loss</div>
          <div className="text-xl font-black text-rose-950 mt-1">
            ₹{unrentedRevenueLoss.toLocaleString('en-IN')}
          </div>
          <div className="text-[10px] text-rose-600 font-medium mt-0.5">
            {vacantBeds} unrented • ₹{pendingRevenue.toLocaleString('en-IN')} total gap
          </div>
        </div>
      </div>

      {/* SECTION TO LIST PG, ROOM, COMMERCIAL BUILDING, RESIDENTIAL */}
      {activeTab === 'LISTINGS' && (
        <div className="space-y-5">
          {/* Controls Bar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-[#D2DDD7] shadow-sm">
            {/* Category Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              {[
                { id: 'ALL', label: 'All Assets', icon: <Layers className="h-3.5 w-3.5" /> },
                { id: 'PG', label: 'PG & Co-Living', icon: <BedDouble className="h-3.5 w-3.5 text-indigo-600" /> },
                { id: 'ROOM', label: 'Individual Rooms', icon: <DoorOpen className="h-3.5 w-3.5 text-emerald-600" /> },
                { id: 'COMMERCIAL', label: 'Commercial Buildings', icon: <Briefcase className="h-3.5 w-3.5 text-teal-600" /> },
                { id: 'RESIDENTIAL', label: 'Residential Flats', icon: <Home className="h-3.5 w-3.5 text-amber-600" /> },
              ].map(cat => (
                <button
                  key={cat.id}
                  onClick={() => setListingCategoryFilter(cat.id as any)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap ${
                    listingCategoryFilter === cat.id
                      ? 'bg-[#171717] text-white shadow-sm'
                      : 'bg-[#E8F0EC] text-slate-600 hover:text-slate-900 hover:bg-[#E8F0EC]'
                  }`}
                >
                  {cat.icon}
                  <span>{cat.label}</span>
                </button>
              ))}
            </div>
          </div>

          {userOwnedProperties.length === 0 ? (
            <div className="bg-white rounded-3xl p-10 border-2 border-dashed border-[#D2DDD7] text-center space-y-4 animate-in fade-in duration-200">
              <Building2 className="h-12 w-12 text-slate-300 mx-auto" />
              <div className="space-y-1">
                <h3 className="text-base font-extrabold text-[#171717]">No assets or properties registered yet</h3>
                <p className="text-xs text-[#666666] max-w-md mx-auto">
                  Your asset universe is currently clean. Use the <span className="font-semibold text-[#06110c]">+ Add Property</span> button to start managing rooms, beds, and tenants.
                </p>
              </div>
              <button
                onClick={() => setIsAddPropertyOpen(true)}
                className="px-4 py-2 rounded-xl bg-[#06110c] text-white text-xs font-bold cursor-pointer"
              >
                + Add Property
              </button>
            </div>
          ) : (
            <>
              {/* ASSET SECTION 1: LIVE PG & Co-Living Properties (Includes ALL Approved & Pending PGs) */}
              {(listingCategoryFilter === 'ALL' || listingCategoryFilter === 'PG') && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <BedDouble className="h-4 w-4 text-indigo-600" />
                      <h2 className="font-extrabold text-[#171717] text-sm">Managed PG &amp; Co-Living Buildings</h2>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                        {pgPropertiesList.length} {pgPropertiesList.length === 1 ? 'Property' : 'Properties'} • {allEffectiveBeds.length} Total Beds
                      </span>
                    </div>
                    <button
                      onClick={() => {
                        setSelectedPropertyFilter(null);
                        setSelectedRoomFilter(null);
                        setActiveTab('BEDS');
                      }}
                      className="text-xs font-bold text-indigo-700 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <span>Open Room &amp; Bed Grid</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {pgPropertiesList.length === 0 ? (
                    <div className="bg-white p-6 rounded-2xl border border-dashed border-[#D2DDD7] text-center text-xs text-slate-500">
                      No PG or Co-Living properties added yet. Click <b>+ Add Property</b> and select <b>PG / Co-Living</b> to configure room-wise sharing.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {pgPropertiesList.map(prop => {
                        const m = getPropertyPgMetrics(prop.id);
                        const isApproved = prop.verificationStatus !== 'PENDING' && prop.verificationStatus !== 'REJECTED';
                        const sharingEntries = Object.entries(m.sharingCounts);
                        return (
                          <div key={prop.id} className="bg-white p-5 rounded-3xl border border-[#D2DDD7] shadow-sm hover:shadow-md transition space-y-4">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="text-[10px] uppercase font-bold text-indigo-600 tracking-wider flex items-center gap-1.5 flex-wrap">
                                  <span>{prop.type} • {prop.city || 'India'}</span>
                                  <span className={`px-2 py-0.5 rounded font-bold text-[9px] border ${
                                    isApproved
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : 'bg-amber-50 text-amber-800 border-amber-200'
                                  }`}>
                                    {isApproved ? 'Approved & Live' : prop.verificationStatus || 'Pending Audit'}
                                  </span>
                                </div>
                                <h3 className="text-base font-black text-slate-900 mt-0.5 truncate">{prop.name}</h3>
                                <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5 truncate">
                                  <MapPin className="h-3 w-3 text-slate-400 shrink-0" />
                                  <span className="truncate">{prop.address}</span>
                                </div>
                              </div>
                              <span className="text-[10px] font-extrabold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 shrink-0">
                                {m.occupancyPct}% Rented
                              </span>
                            </div>

                            <div className="grid grid-cols-4 gap-2 p-3 rounded-2xl bg-[#E8F0EC] border border-[#D2DDD7] text-center">
                              <div>
                                <span className="text-[9px] text-slate-500 font-bold block uppercase">Rooms</span>
                                <span className="text-sm font-black text-slate-900">{m.roomsCount}</span>
                              </div>
                              <div>
                                <span className="text-[9px] text-indigo-700 font-bold block uppercase">Rented</span>
                                <span className="text-sm font-black text-indigo-900">{m.occupiedCount}/{m.totalBeds}</span>
                              </div>
                              <div>
                                <span className="text-[9px] text-emerald-700 font-bold block uppercase">Vacant</span>
                                <span className="text-sm font-black text-emerald-800">{m.vacantCount}</span>
                              </div>
                              <div>
                                <span className="text-[9px] text-rose-700 font-bold block uppercase">Unrented ₹</span>
                                <span className="text-xs font-black text-rose-800">₹{m.unrentedLoss.toLocaleString('en-IN')}</span>
                              </div>
                            </div>

                            {/* Exact Rent Collected Strip */}
                            <div className="grid grid-cols-2 gap-2 text-xs">
                              <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between">
                                <span className="text-[10px] font-bold text-emerald-800">Rent Collected</span>
                                <span className="font-black text-emerald-950">₹{m.collectedRent.toLocaleString('en-IN')}</span>
                              </div>
                              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                                <span className="text-[10px] font-bold text-slate-600">Full Potential</span>
                                <span className="font-black text-slate-900">₹{m.expectedRent.toLocaleString('en-IN')}</span>
                              </div>
                            </div>

                            {/* Room-Wise Sharing Breakdown Pills */}
                            <div className="flex flex-wrap gap-1.5 text-[10px]">
                              {sharingEntries.length > 0 ? sharingEntries.map(([tier, cnt]) => (
                                <span key={tier} className="px-2 py-0.5 rounded-md bg-white border border-[#D2DDD7] font-bold text-slate-700">
                                  {cnt} {cnt === 1 ? 'room' : 'rooms'} • {tier}
                                </span>
                              )) : (
                                <span className="px-2 py-0.5 rounded-md bg-white border border-[#D2DDD7] font-semibold text-slate-500">
                                  {prop.totalUnits} Beds Configured
                                </span>
                              )}
                            </div>

                            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#E8F0EC]">
                              <button
                                onClick={() => {
                                  setSelectedPropertyFilter(prop.id);
                                  setSelectedRoomFilter(null);
                                  setSelectedStatus('ALL');
                                  setSelectedFloor('ALL');
                                  setBedViewMode('ROOM_WISE');
                                  setActiveTab('BEDS');
                                }}
                                className="py-2 px-2 rounded-xl bg-[#171717] hover:bg-[#06110c] text-white text-xs font-bold text-center transition cursor-pointer"
                              >
                                Rooms &amp; Beds
                              </button>
                              <button
                                onClick={() => {
                                  setSelectedPropertyFilter(prop.id);
                                  setSelectedRoomFilter(null);
                                  setSelectedStatus('Available');
                                  setSelectedFloor('ALL');
                                  setBedViewMode('ROOM_WISE');
                                  setActiveTab('BEDS');
                                }}
                                className="py-2 px-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 text-xs font-bold text-center transition cursor-pointer"
                              >
                                Vacant ({m.vacantCount})
                              </button>
                              <button
                                onClick={() => setActiveView('reports')}
                                className="py-2 px-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold text-center transition cursor-pointer"
                              >
                                Expenses
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Individual PG Rooms Overview moved into Rooms & Units Grid (BEDS) tab */}

              {/* ASSET SECTION 3: Commercial Buildings (Live from DB) */}
              {(listingCategoryFilter === 'ALL' || listingCategoryFilter === 'COMMERCIAL') && commercialPropertiesList.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Briefcase className="h-4 w-4 text-teal-600" />
                      <h2 className="font-extrabold text-[#171717] text-sm">Commercial Buildings, Offices &amp; Warehouses</h2>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200">
                        {commercialPropertiesList.length} Properties
                      </span>
                    </div>
                    <button
                      onClick={() => setActiveView('commercial')}
                      className="text-xs font-bold text-teal-700 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <span>Open Commercial &amp; CAM Hub</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {commercialPropertiesList.map(prop => {
                      const occ = computePropertyOccupancy(prop, tenants);
                      const totalR = Math.max(1, occ.totalUnits || Number(prop.totalUnits) || 1);
                      const rentedR = occ.occupiedUnits || 0;
                      const vacantR = Math.max(0, totalR - rentedR);
                      const rentedPct = Math.round((rentedR / totalR) * 100);
                      const fullPotential = Number(prop.expectedMonthlyRent || 0);
                      const collected = Number(prop.collectedRent || 0);
                      const unrentedAmt = Math.max(0, fullPotential - collected);
                      const typeCounts: Record<string, number> = {};
                      if (Array.isArray((prop as any).units)) {
                        for (const u of (prop as any).units) {
                          const t = String(u?.type || prop.type);
                          typeCounts[t] = (typeCounts[t] || 0) + 1;
                        }
                      }
                      const typeChips = Object.entries(typeCounts);

                      return (
                        <div key={prop.id} className="bg-white p-4 rounded-3xl border border-[#D2DDD7] shadow-xs space-y-3">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5 mb-1">
                                <span className="text-[9px] font-black uppercase text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-200">
                                  {prop.type} • {prop.city || 'India'}
                                </span>
                                <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full border ${
                                  prop.verificationStatus === 'APPROVED'
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : 'bg-amber-50 text-amber-800 border-amber-200'
                                }`}>
                                  {prop.verificationStatus === 'APPROVED' ? 'Approved & Live' : 'Pending Approval'}
                                </span>
                              </div>
                              <h3 className="font-black text-slate-900 text-sm">{prop.name}</h3>
                              <p className="text-[11px] text-slate-500">{prop.address || prop.city}</p>
                            </div>
                            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200">
                              {rentedPct}% Rented
                            </span>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#E8F0EC] p-2.5 rounded-2xl text-center">
                            <div>
                              <div className="text-[9px] font-bold uppercase text-[#546E7A]">Rooms</div>
                              <div className="text-sm font-black text-[#171717] font-tabular">{totalR}</div>
                            </div>
                            <div>
                              <div className="text-[9px] font-bold uppercase text-indigo-700">Rented</div>
                              <div className="text-sm font-black text-indigo-900 font-tabular">{rentedR}/{totalR}</div>
                            </div>
                            <div>
                              <div className="text-[9px] font-bold uppercase text-emerald-700">Vacant</div>
                              <div className="text-sm font-black text-emerald-900 font-tabular">{vacantR}</div>
                            </div>
                            <div>
                              <div className="text-[9px] font-bold uppercase text-rose-700">Unrented ₹</div>
                              <div className="text-sm font-black text-rose-800 font-tabular">₹{unrentedAmt.toLocaleString('en-IN')}</div>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                            <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between">
                              <span className="font-bold text-emerald-800">Rent Collected</span>
                              <span className="font-black text-[#06110c] font-tabular">₹{collected.toLocaleString('en-IN')}</span>
                            </div>
                            <div className="p-2.5 rounded-xl bg-white border border-[#D2DDD7] flex items-center justify-between">
                              <span className="font-bold text-[#546E7A]">Full Potential</span>
                              <span className="font-black text-[#06110c] font-tabular">₹{fullPotential.toLocaleString('en-IN')}</span>
                            </div>
                          </div>

                          {typeChips.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {typeChips.map(([label, cnt]) => (
                                <span key={label} className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-[#F7F8F6] border border-[#D2DDD7] text-[#171717]">
                                  {cnt} {cnt === 1 ? 'suite' : 'suites'} • {label}
                                </span>
                              ))}
                            </div>
                          )}

                          <div className="grid grid-cols-3 gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setActiveTab('BEDS')}
                              className="py-2 px-2 rounded-xl bg-[#06110c] hover:bg-[#171717] text-white text-[11px] font-bold cursor-pointer"
                            >
                              Rooms &amp; Units
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveTab('BEDS')}
                              className="py-2 px-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 text-[11px] font-bold cursor-pointer"
                            >
                              Vacant ({vacantR})
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveView('reports')}
                              className="py-2 px-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-[11px] font-bold cursor-pointer"
                            >
                              Expenses
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ASSET SECTION 4: Residential Apartments & Flats (Live from DB) */}
              {(listingCategoryFilter === 'ALL' || listingCategoryFilter === 'RESIDENTIAL') && residentialPropertiesList.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Home className="h-4 w-4 text-amber-600" />
                      <h2 className="font-extrabold text-[#171717] text-sm">Residential Apartments, Flats &amp; Villas</h2>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                        {residentialPropertiesList.length} Properties
                      </span>
                    </div>
                    <button
                      onClick={() => setActiveView('properties')}
                      className="text-xs font-bold text-amber-700 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <span>Open Properties &amp; Units</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {residentialPropertiesList.map(prop => {
                      const occ = computePropertyOccupancy(prop, tenants);
                      const totalR = Math.max(1, occ.totalUnits || Number(prop.totalUnits) || 1);
                      const rentedR = occ.occupiedUnits || 0;
                      const vacantR = Math.max(0, totalR - rentedR);
                      const rentedPct = Math.round((rentedR / totalR) * 100);
                      const fullPotential = Number(prop.expectedMonthlyRent || 0);
                      const collected = Number(prop.collectedRent || 0);
                      const unrentedAmt = Math.max(0, fullPotential - collected);
                      const bhkCounts: Record<string, number> = {};
                      if (Array.isArray((prop as any).units)) {
                        for (const u of (prop as any).units) {
                          const t = String(u?.type || prop.type);
                          bhkCounts[t] = (bhkCounts[t] || 0) + 1;
                        }
                      }
                      const bhkChips = Object.entries(bhkCounts);

                      return (
                        <div key={prop.id} className="bg-white p-5 rounded-3xl border border-[#D2DDD7] shadow-xs space-y-4">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5 mb-1">
                                <span className="text-[10px] font-black uppercase text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-200">
                                  {prop.type} • {prop.city || 'India'}
                                </span>
                                <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full border ${
                                  prop.verificationStatus === 'APPROVED'
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : 'bg-amber-50 text-amber-800 border-amber-200'
                                }`}>
                                  {prop.verificationStatus === 'APPROVED' ? 'Approved & Live' : 'Pending Approval'}
                                </span>
                              </div>
                              <h3 className="font-black text-slate-900 text-sm">{prop.name}</h3>
                              <p className="text-[11px] text-slate-500">{prop.address || prop.city}</p>
                            </div>
                            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200">
                              {rentedPct}% Rented
                            </span>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#E8F0EC] p-2.5 rounded-2xl text-center">
                            <div>
                              <div className="text-[9px] font-bold uppercase text-[#546E7A]">Rooms</div>
                              <div className="text-sm font-black text-[#171717] font-tabular">{totalR}</div>
                            </div>
                            <div>
                              <div className="text-[9px] font-bold uppercase text-indigo-700">Rented</div>
                              <div className="text-sm font-black text-indigo-900 font-tabular">{rentedR}/{totalR}</div>
                            </div>
                            <div>
                              <div className="text-[9px] font-bold uppercase text-emerald-700">Vacant</div>
                              <div className="text-sm font-black text-emerald-900 font-tabular">{vacantR}</div>
                            </div>
                            <div>
                              <div className="text-[9px] font-bold uppercase text-rose-700">Unrented ₹</div>
                              <div className="text-sm font-black text-rose-800 font-tabular">₹{unrentedAmt.toLocaleString('en-IN')}</div>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                            <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between">
                              <span className="font-bold text-emerald-800">Rent Collected</span>
                              <span className="font-black text-[#06110c] font-tabular">₹{collected.toLocaleString('en-IN')}</span>
                            </div>
                            <div className="p-2.5 rounded-xl bg-white border border-[#D2DDD7] flex items-center justify-between">
                              <span className="font-bold text-[#546E7A]">Full Potential</span>
                              <span className="font-black text-[#06110c] font-tabular">₹{fullPotential.toLocaleString('en-IN')}</span>
                            </div>
                          </div>

                          {bhkChips.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {bhkChips.map(([label, cnt]) => (
                                <span key={label} className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-[#F7F8F6] border border-[#D2DDD7] text-[#171717]">
                                  {cnt} {cnt === 1 ? 'unit' : 'units'} • {label}
                                </span>
                              ))}
                            </div>
                          )}

                          <div className="grid grid-cols-3 gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setActiveTab('BEDS')}
                              className="py-2 px-2 rounded-xl bg-[#06110c] hover:bg-[#171717] text-white text-[11px] font-bold cursor-pointer"
                            >
                              Rooms &amp; Units
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveTab('BEDS')}
                              className="py-2 px-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 text-[11px] font-bold cursor-pointer"
                            >
                              Vacant ({vacantR})
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveView('reports')}
                              className="py-2 px-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-[11px] font-bold cursor-pointer"
                            >
                              Expenses
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}

        </div>
      )}

      {/* TAB 2: BED GRID & ROOM-WISE OCCUPANCY / RENT TRACKER */}
      {activeTab === 'BEDS' && (
        <div className="space-y-4">

          {/* Category Filter Pills (All / PG / Commercial / Residential) */}
          <div className="flex flex-wrap items-center gap-1.5 bg-white p-2.5 rounded-2xl border border-[#D2DDD7]">
            <span className="text-[10px] uppercase font-bold text-[#546E7A] px-1.5">Asset Type:</span>
            {([
              { id: 'ALL', label: 'All Properties' },
              { id: 'PG', label: 'PG & Co-Living' },
              { id: 'COMMERCIAL', label: 'Commercial' },
              { id: 'RESIDENTIAL', label: 'Residential' }
            ] as const).map(cat => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setListingCategoryFilter(cat.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  listingCategoryFilter === cat.id
                    ? 'bg-[#06110c] text-white shadow-xs'
                    : 'bg-[#E8F0EC] text-[#171717] hover:bg-[#D2DDD7]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Property Selector Bar (Switch between All PGs or any individual approved/pending PG) */}
          {(listingCategoryFilter === 'ALL' || listingCategoryFilter === 'PG') && pgPropertiesList.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 bg-white p-3 rounded-2xl border border-[#D2DDD7] min-w-0 max-w-full overflow-hidden">
              <span className="text-[10px] uppercase font-bold text-slate-500 px-1">PG Property:</span>
              <button
                onClick={() => { setSelectedPropertyFilter(null); setSelectedRoomFilter(null); setSelectedFloor('ALL'); }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  !selectedPropertyFilter ? 'bg-[#06110c] text-white' : 'bg-[#E8F0EC] text-[#171717] hover:bg-[#D2DDD7]'
                }`}
              >
                All PGs ({allEffectiveBeds.length} beds)
              </button>
              {pgPropertiesList.map(prop => {
                const pm = getPropertyPgMetrics(prop.id);
                const active = selectedPropertyFilter === prop.id;
                return (
                  <button
                    key={prop.id}
                    onClick={() => { setSelectedPropertyFilter(prop.id); setSelectedRoomFilter(null); setSelectedFloor('ALL'); }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                      active ? 'bg-[#06110c] text-white' : 'bg-[#E8F0EC] text-[#171717] hover:bg-[#D2DDD7]'
                    }`}
                  >
                    <span>{prop.name}</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${active ? 'bg-white/20 text-white' : 'bg-white text-slate-700'}`}>
                      {pm.occupiedCount}/{pm.totalBeds} • {pm.vacantCount} vacant
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {(listingCategoryFilter === 'ALL' || listingCategoryFilter === 'PG') && (
          <>
          {/* Active Room Filter Banner */}
          {selectedRoomFilter && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-indigo-50 border border-indigo-200 shadow-sm">
              <div className="flex items-center gap-2.5">
                <BedDouble className="h-5 w-5 text-indigo-700 shrink-0" />
                <div>
                  <span className="text-xs font-bold text-indigo-950">
                    Showing Beds for: <span className="font-black text-indigo-900">Room {selectedRoomFilter}</span>
                  </span>
                  <span className="text-[11px] text-indigo-700 ml-2 font-mono font-semibold">
                    {filteredBeds.length} Bed(s) Listed
                  </span>
                </div>
              </div>
              <button
                onClick={() => setSelectedRoomFilter(null)}
                className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-indigo-100 text-indigo-900 text-xs font-bold border border-indigo-300 shadow-sm transition shrink-0 cursor-pointer"
              >
                Clear Filter / Show All Rooms
              </button>
            </div>
          )}

          {/* Controls & Filter Bar */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-[#D2DDD7] overflow-hidden min-w-0">
            {/* Search */}
            <div className="relative flex-1 min-w-0 lg:max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search property, room, bed code, or tenant..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3.5 py-1.5 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#171717]"
              />
            </div>

            {/* Filter Buttons & View Switcher */}
            <div className="flex flex-wrap items-center gap-2 min-w-0 w-full lg:w-auto">
              <div className="flex flex-wrap items-center gap-1 bg-[#E8F0EC] p-1 rounded-xl border border-[#D2DDD7] max-w-full min-w-0">
                <button
                  onClick={() => setSelectedFloor('ALL')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                    selectedFloor === 'ALL' ? 'bg-[#171717] text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All Floors
                </button>
                {availableFloors.map(floor => (
                  <button
                    key={floor}
                    onClick={() => setSelectedFloor(floor)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                      selectedFloor === floor ? 'bg-[#171717] text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Floor {floor}
                  </button>
                ))}
              </div>

              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] text-xs font-semibold text-slate-800"
              >
                <option value="ALL">All Statuses</option>
                <option value="Available">Vacant / Available</option>
                <option value="Occupied">Rented / Occupied</option>
                <option value="Reserved">Reserved</option>
                <option value="Notice Given">Notice Given</option>
                <option value="Cleaning">Cleaning</option>
                <option value="Maintenance">Maintenance</option>
                <option value="Blocked">Blocked</option>
              </select>

              {/* View Mode Switcher */}
              <div className="flex items-center gap-1 bg-[#E8F0EC] p-1 rounded-xl border border-[#D2DDD7]">
                <button
                  onClick={() => setBedViewMode('ROOM_WISE')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                    bedViewMode === 'ROOM_WISE' ? 'bg-[#06110c] text-white' : 'text-slate-600'
                  }`}
                >
                  <List className="h-3 w-3" />
                  <span>Room-Wise</span>
                </button>
                <button
                  onClick={() => setBedViewMode('GRID')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                    bedViewMode === 'GRID' ? 'bg-[#06110c] text-white' : 'text-slate-600'
                  }`}
                >
                  <LayoutGrid className="h-3 w-3" />
                  <span>Bed Grid</span>
                </button>
              </div>
            </div>
          </div>

          {/* Room-Wise Occupancy & Exact Rent Breakdown View */}
          {filteredBeds.length === 0 ? (
            <div className="py-12 text-center bg-white rounded-3xl border border-dashed border-[#D2DDD7] p-8 space-y-3">
              <BedDouble className="h-10 w-10 text-slate-300 mx-auto" />
              <h3 className="font-bold text-slate-800 text-sm">No PG Beds Match Filter</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Try clearing filters or use <b>+ Add Property</b> to add a PG with room-wise sharing.
              </p>
            </div>
          ) : bedViewMode === 'ROOM_WISE' ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {groupedRooms.map(room => {
                const roomOcc = room.beds.filter(b => b.status === 'Occupied').length;
                const roomVac = room.beds.filter(b => b.status === 'Available').length;
                const roomCollected = room.beds.reduce((s, b) => s + getBedPaymentInfo(b).paidAmount, 0);
                const roomUnrented = room.beds
                  .filter(b => b.status === 'Available')
                  .reduce((s, b) => s + (Number(b.monthlyRent) || 0), 0);
                const roomExpected = room.beds.reduce((s, b) => s + (Number(b.monthlyRent) || 0), 0);
                return (
                  <div key={room.key} className="bg-white rounded-3xl border border-[#D2DDD7] p-4 shadow-sm space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-black text-[#171717]">Room {room.roomNumber}</h3>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200">
                            {room.sharingType}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-500">Floor {room.floor}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{room.propertyName}</div>
                      </div>
                      <div className="text-right text-[10px]">
                        <div className="font-black text-slate-900">
                          {roomOcc}/{room.beds.length} Rented • <span className={roomVac > 0 ? 'text-emerald-700' : 'text-slate-400'}>{roomVac} Vacant</span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-end gap-2">
                          <span className="text-emerald-700 font-bold">Collected: ₹{roomCollected.toLocaleString('en-IN')}</span>
                          {roomUnrented > 0 && (
                            <span className="text-rose-700 font-bold">Unrented: ₹{roomUnrented.toLocaleString('en-IN')}</span>
                          )}
                        </div>
                        <div className="text-[9px] text-slate-400">Room Expected: ₹{roomExpected.toLocaleString('en-IN')}/mo</div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {room.beds.map(bed => {
                        const pay = getBedPaymentInfo(bed);
                        const isVacant = bed.status === 'Available';
                        const isOccupied = bed.status === 'Occupied';
                        return (
                          <div
                            key={bed.id}
                            className={`rounded-2xl border p-3 flex flex-col justify-between gap-2 transition ${
                              isVacant
                                ? 'bg-emerald-50/40 border-emerald-200'
                                : isOccupied
                                ? 'bg-indigo-50/40 border-indigo-200'
                                : 'bg-slate-50 border-slate-200'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-1">
                              <div>
                                <div className="text-xs font-black text-[#171717] font-mono">{bed.bedCode}</div>
                                <div className="text-[11px] font-bold text-slate-800">
                                  ₹{bed.monthlyRent.toLocaleString('en-IN')}<span className="text-[9px] font-normal text-slate-500">/mo</span>
                                </div>
                              </div>
                              <div className="flex flex-col items-end gap-1">
                                <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${getStatusColor(bed.status)}`}>
                                  {isVacant ? 'Vacant / Not Rented' : bed.status}
                                </span>
                                {isOccupied && (
                                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${
                                    pay.paymentStatus === 'Paid'
                                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                      : pay.paymentStatus === 'Partial'
                                      ? 'bg-amber-100 text-amber-900 border-amber-300'
                                      : 'bg-rose-100 text-rose-800 border-rose-300'
                                  }`}>
                                    {pay.paymentStatus === 'Paid'
                                      ? `Paid ₹${pay.paidAmount.toLocaleString('en-IN')}`
                                      : `Due ₹${pay.dueAmount.toLocaleString('en-IN')}`}
                                  </span>
                                )}
                              </div>
                            </div>

                            {bed.tenantName ? (
                              <div className="text-[11px] font-bold text-slate-800 flex items-center gap-1 truncate">
                                <Users className="h-3 w-3 text-indigo-600 shrink-0" />
                                <span className="truncate">{bed.tenantName}</span>
                              </div>
                            ) : (
                              <div className="text-[10px] text-emerald-800 font-semibold italic">
                                {isVacant ? 'Bed is vacant — ready to assign tenant' : bed.status}
                              </div>
                            )}

                            <div className="flex items-center gap-1.5 pt-1 border-t border-white/70">
                              {isVacant && (
                                <button
                                  onClick={() => openAssignModalForBed(bed)}
                                  className="flex-1 py-1 rounded-lg bg-[#06110c] text-white text-[10px] font-bold cursor-pointer flex items-center justify-center gap-1"
                                >
                                  <UserPlus className="h-2.5 w-2.5" />
                                  <span>Assign</span>
                                </button>
                              )}
                              <button
                                onClick={() => setSelectedBedForAction(bed)}
                                className={`${isVacant ? 'px-2.5' : 'flex-1'} py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-[10px] font-bold cursor-pointer`}
                              >
                                Update State
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5">
              {filteredBeds.map((bed) => {
                const pay = getBedPaymentInfo(bed);
                return (
                  <div
                    key={bed.id}
                    className="bg-white rounded-2xl border border-[#D2DDD7] p-3.5 shadow-sm hover:border-[#171717] hover:shadow-md transition flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className="text-[9px] font-bold text-slate-500 truncate">{bed.propertyName}</span>
                        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md border shrink-0 ${getStatusColor(bed.status)}`}>
                          {bed.status}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 mb-2">
                        <DoorOpen className="h-3.5 w-3.5 text-slate-500" />
                        <span className="font-extrabold text-xs text-slate-900">Room {bed.roomNumber}</span>
                        <span className="text-[9px] text-indigo-700 font-bold ml-auto">{bed.sharingType}</span>
                      </div>

                      <div className="flex items-center justify-between border-t border-b border-slate-100 py-2 my-2">
                        <div>
                          <div className="text-[10px] text-slate-400 font-medium">Bed</div>
                          <div className="text-sm font-black text-[#171717] font-mono">{bed.bedCode}</div>
                        </div>
                        <div className="text-right">
                          <div className="text-[10px] text-slate-400 font-medium">Rent</div>
                          <div className="text-xs font-black text-emerald-800">₹{bed.monthlyRent.toLocaleString('en-IN')}</div>
                          {bed.status === 'Occupied' && (
                            <div className={`text-[9px] font-bold ${pay.paymentStatus === 'Paid' ? 'text-emerald-700' : 'text-rose-700'}`}>
                              {pay.paymentStatus === 'Paid' ? 'Paid' : `Due ₹${pay.dueAmount.toLocaleString('en-IN')}`}
                            </div>
                          )}
                        </div>
                      </div>

                      {bed.tenantName ? (
                        <div className="space-y-1 my-1">
                          <div className="text-xs font-bold text-slate-800 truncate flex items-center gap-1">
                            <Users className="h-3 w-3 text-indigo-600 shrink-0" />
                            <span className="truncate">{bed.tenantName}</span>
                          </div>
                          {bed.tenantPhone && (
                            <div className="text-[10px] text-slate-500 flex items-center gap-1">
                              <Phone className="h-2.5 w-2.5" />
                              <span>{bed.tenantPhone}</span>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="text-[11px] text-emerald-700 font-semibold italic py-1">
                          Not Rented — Vacant
                        </div>
                      )}
                    </div>

                    <div className="mt-3 pt-2 border-t border-slate-100 flex items-center gap-1.5">
                      {bed.status === 'Available' && (
                        <button
                          onClick={() => openAssignModalForBed(bed)}
                          className="flex-1 py-1.5 rounded-xl bg-[#06110c] text-white text-[10px] font-bold cursor-pointer"
                        >
                          Assign
                        </button>
                      )}
                      <button
                        onClick={() => setSelectedBedForAction(bed)}
                        className={`${bed.status === 'Available' ? 'px-2' : 'w-full'} py-1.5 rounded-xl bg-slate-100 hover:bg-[#171717] hover:text-white text-slate-700 text-[10px] font-bold transition flex items-center justify-center gap-1 cursor-pointer`}
                      >
                        <span>State</span>
                        <ChevronRight className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* State Transition Modal */}
          {selectedBedForAction && (
            <div 
              className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
              onClick={(e) => { if (e.target === e.currentTarget) setSelectedBedForAction(null); }}
            >
              <div className="w-full max-w-md bg-white rounded-3xl p-5 border border-[#D2DDD7] shadow-2xl space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="font-extrabold text-sm text-slate-900">Transition Bed Status</h3>
                    <p className="text-[11px] text-slate-500">Bed {selectedBedForAction.bedCode} • Room {selectedBedForAction.roomNumber}</p>
                  </div>
                  <button onClick={() => setSelectedBedForAction(null)} className="p-1 text-slate-400 hover:text-slate-800">
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="text-xs text-slate-600">
                  Current Status: <span className="font-bold text-slate-900">{selectedBedForAction.status}</span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  {(['Available', 'Occupied', 'Reserved', 'Notice Given', 'Cleaning', 'Maintenance', 'Blocked'] as PGBedStatus[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={selectedBedForAction.status === st}
                      onClick={() => handleStatusTransition(selectedBedForAction.id, st)}
                      className={`p-2.5 rounded-xl text-left font-bold border transition ${
                        selectedBedForAction.status === st 
                          ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                          : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      <div className="text-xs">{st}</div>
                      <div className="text-[9px] font-normal text-slate-400">
                        {st === 'Notice Given' && 'Triggers Vacancy Engine'}
                        {st === 'Cleaning' && 'Housekeeping alert'}
                        {st === 'Available' && 'Ready on portal'}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
          </>
          )}

          {/* Commercial & Residential Rooms / Units Grid (mirrors PG Bed Grid) */}
          {(() => {
            const nonPgProps = userOwnedProperties.filter(p => {
              if (isPgPropertyType(p.type)) return false;
              const isComm = isCommercialPropertyType(p.type);
              if (listingCategoryFilter === 'PG') return false;
              if (listingCategoryFilter === 'COMMERCIAL') return isComm;
              if (listingCategoryFilter === 'RESIDENTIAL') return !isComm;
              return true;
            });
            if (nonPgProps.length === 0) return null;
            return (
              <div className="bg-white rounded-3xl border border-[#D2DDD7] p-5 sm:p-6 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#EEF2F0] pb-3">
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200">
                      Commercial, Warehouse &amp; Residential Units
                    </span>
                    <h3 className="text-base font-extrabold text-[#171717] mt-1">
                      Commercial &amp; Residential Rooms Grid
                    </h3>
                    <p className="text-xs text-[#546E7A]">
                      Live unit-by-unit status fetched from database — occupied tenants, vacant units, and monthly rent.
                    </p>
                  </div>
                  <span className="text-xs font-bold px-3 py-1 rounded-full bg-[#E8F0EC] text-[#06110c] shrink-0">
                    {nonPgProps.length} Property(s)
                  </span>
                </div>

                <div className="space-y-5">
                  {nonPgProps.map(prop => {
                    const propTenants = tenants.filter(
                      t => t.status !== 'Moved Out' && (t.propertyId === prop.id || (t.propertyName && t.propertyName.toLowerCase() === prop.name.toLowerCase()))
                    );
                    const realUnits = Array.isArray((prop as any).units) && (prop as any).units.length > 0
                      ? (prop as any).units
                      : [];
                    const unitCount = realUnits.length > 0 ? realUnits.length : Math.max(1, Number(prop.totalUnits) || propTenants.length || 1);
                    const defaultUnitRent = Math.round((Number(prop.expectedMonthlyRent) || 0) / unitCount);
                    const isComm = String(prop.type).toLowerCase().includes('commercial') || String(prop.type).toLowerCase().includes('warehouse');

                    const unitCards = realUnits.length > 0
                      ? realUnits.map((u: any) => {
                          const assigned = propTenants.find(t => String(t.unitNumber || '').toLowerCase() === String(u.unitNumber || '').toLowerCase());
                          const inferredFloor = Number(u.floor) || (parseInt(String(u.unitNumber || '').replace(/\D/g, '').slice(0, 1), 10) || 1);
                          return {
                            unitLabel: String(u.unitNumber || 'Unit'),
                            floor: inferredFloor,
                            typeLabel: String(u.type || prop.type),
                            tenant: assigned || null,
                            rent: assigned ? (Number(assigned.monthlyRent) || Number(u.rentAmount) || defaultUnitRent) : (Number(u.rentAmount) || defaultUnitRent)
                          };
                        })
                      : Array.from({ length: unitCount }, (_, idx) => {
                          const assigned = propTenants[idx];
                          const floor = assigned?.unitNumber
                            ? (parseInt(String(assigned.unitNumber).replace(/\D/g, '').slice(0, 1), 10) || 1)
                            : Math.floor(idx / 2) + 1;
                          return {
                            unitLabel: assigned?.unitNumber || `${isComm ? 'Suite' : 'Flat'} ${floor}0${(idx % 2) + 1}`,
                            floor,
                            typeLabel: String(prop.type),
                            tenant: assigned || null,
                            rent: assigned ? (Number(assigned.monthlyRent) || defaultUnitRent) : defaultUnitRent
                          };
                        });

                    const rentedCount = unitCards.filter((c: any) => Boolean(c.tenant)).length;
                    const vacantCount = Math.max(0, unitCards.length - rentedCount);
                    const fullPotential = unitCards.reduce((s: number, c: any) => s + Number(c.rent || 0), 0);
                    const unrentedPotential = unitCards.filter((c: any) => !c.tenant).reduce((s: number, c: any) => s + Number(c.rent || 0), 0);
                    const rentedPct = unitCards.length > 0 ? Math.round((rentedCount / unitCards.length) * 100) : 0;
                    const propCollectedRent = Number((prop as any).collectedRent || 0);

                    // Group units floor-wise
                    const floorMap = new Map<number, typeof unitCards>();
                    for (const card of unitCards) {
                      const f = Number(card.floor) || 1;
                      if (!floorMap.has(f)) floorMap.set(f, []);
                      floorMap.get(f)!.push(card);
                    }
                    const sortedFloors = Array.from(floorMap.entries()).sort((a, b) => a[0] - b[0]);

                    return (
                      <div key={prop.id} className="p-4 sm:p-5 rounded-3xl bg-[#F7F8F6] border border-[#D2DDD7] space-y-4">
                        {/* Header matching PG card */}
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5 mb-1">
                              <span className="text-[10px] font-black uppercase text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-200">
                                {prop.type} • {prop.city || 'India'}
                              </span>
                              <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full border ${
                                prop.verificationStatus === 'APPROVED'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}>
                                {prop.verificationStatus === 'APPROVED' ? 'Approved & Live' : 'Pending Approval'}
                              </span>
                            </div>
                            <div className="font-extrabold text-base text-[#171717]">{prop.name}</div>
                            <div className="text-[11px] text-[#546E7A]">{prop.address}</div>
                          </div>
                          <span className="text-[11px] font-bold px-3 py-1 rounded-full bg-white border border-[#D2DDD7] text-[#06110c]">
                            {rentedPct}% Rented
                          </span>
                        </div>

                        {/* PG-Style Summary Stats Bar */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#E8F0EC] p-3 rounded-2xl text-center">
                          <div>
                            <div className="text-[9px] font-bold uppercase text-[#546E7A]">Rooms</div>
                            <div className="text-base font-black text-[#171717] font-tabular">{unitCards.length}</div>
                          </div>
                          <div>
                            <div className="text-[9px] font-bold uppercase text-indigo-700">Rented</div>
                            <div className="text-base font-black text-indigo-900 font-tabular">{rentedCount}/{unitCards.length}</div>
                          </div>
                          <div>
                            <div className="text-[9px] font-bold uppercase text-emerald-700">Vacant</div>
                            <div className="text-base font-black text-emerald-900 font-tabular">{vacantCount}</div>
                          </div>
                          <div>
                            <div className="text-[9px] font-bold uppercase text-rose-700">Unrented ₹</div>
                            <div className="text-base font-black text-rose-800 font-tabular">₹{unrentedPotential.toLocaleString('en-IN')}</div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                          <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between">
                            <span className="font-bold text-emerald-800">Rent Collected</span>
                            <span className="font-black text-[#06110c] font-tabular">₹{propCollectedRent.toLocaleString('en-IN')}</span>
                          </div>
                          <div className="p-3 rounded-xl bg-white border border-[#D2DDD7] flex items-center justify-between">
                            <span className="font-bold text-[#546E7A]">Full Potential</span>
                            <span className="font-black text-[#06110c] font-tabular">₹{fullPotential.toLocaleString('en-IN')}</span>
                          </div>
                        </div>

                        {/* Floor-wise Units Grid */}
                        <div className="space-y-3 pt-1">
                          {sortedFloors.map(([floorNum, cards]) => {
                            const fRented = cards.filter((c: any) => Boolean(c.tenant)).length;
                            return (
                              <div key={`${prop.id}-floor-${floorNum}`} className="space-y-2">
                                <div className="flex items-center justify-between">
                                  <span className="text-[11px] font-black uppercase tracking-wider text-[#06110c]">
                                    Floor {floorNum}
                                  </span>
                                  <span className="text-[10px] font-bold text-[#546E7A]">
                                    {fRented}/{cards.length} Rented
                                  </span>
                                </div>
                                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 text-xs">
                                  {cards.map((card: any) => (
                                    <div
                                      key={`${prop.id}-${card.unitLabel}`}
                                      className={`p-3 rounded-xl border space-y-1 ${
                                        card.tenant
                                          ? 'bg-emerald-50/70 border-emerald-200'
                                          : 'bg-white border-dashed border-[#D2DDD7]'
                                      }`}
                                    >
                                      <div className="flex items-center justify-between gap-1">
                                        <span className="font-black text-[#171717] truncate">{card.unitLabel}</span>
                                        <span className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full shrink-0 ${
                                          card.tenant ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-50 text-amber-800'
                                        }`}>
                                          {card.tenant ? 'Rented' : 'Vacant'}
                                        </span>
                                      </div>
                                      <div className="text-[10px] font-bold text-indigo-700 truncate">{card.typeLabel}</div>
                                      <div className="text-[11px] text-[#546E7A] truncate">
                                        {card.tenant ? card.tenant.name : 'Available for lease'}
                                      </div>
                                      <div className="text-[11px] font-bold text-[#06110c] font-tabular">
                                        ₹{Number(card.rent || 0).toLocaleString('en-IN')}/mo
                                      </div>
                                      {!card.tenant && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setTenantWizardPrefill?.({
                                              propertyId: prop.id,
                                              roomNumber: card.unitLabel,
                                              monthlyRent: Number(card.rent || 0),
                                              tenancyType: isCommercialPropertyType(prop.type) ? 'Commercial' : isPgPropertyType(prop.type) ? 'PG' : 'Residential'
                                            });
                                            setIsExistingTenantWizardOpen(true);
                                          }}
                                          className="mt-1.5 w-full py-1.5 px-2 rounded-lg bg-[#06110c] hover:bg-[#171717] text-white text-[10px] font-bold transition cursor-pointer"
                                        >
                                          + Onboard Tenant
                                        </button>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* TAB 3: PG FOOD & MESS MANAGEMENT */}
      {activeTab === 'MEALS' && (
        <div className="space-y-4">
          <div className="bg-white p-5 rounded-3xl border border-[#D2DDD7] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider bg-emerald-50 px-2.5 py-0.5 rounded-full">
                  Mess &amp; Meal Operations
                </span>
                <h2 className="text-base font-extrabold text-[#171717] mt-1">PG &amp; Hostel Mess Management</h2>
                <p className="text-xs text-[#546E7A]">
                  Track daily meal attendance (Breakfast, Lunch, Dinner), meal subscriptions, and vendor billing.
                </p>
              </div>

              <button
                onClick={() => {
                  setEditingMealId(null);
                  setMealError('');
                  setMealForm({
                    propertyId: pgPropertiesList[0]?.id || '',
                    mealType: 'Breakfast',
                    menu: '',
                    vendor: '',
                    costPerMeal: 0,
                    optedInCount: 0
                  });
                  setIsMealModalOpen(true);
                }}
                className="px-4 py-2 rounded-xl bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition self-start sm:self-auto cursor-pointer"
              >
                <Plus className="h-4 w-4 text-[#a31c1b]" />
                <span>Add Meal Plan</span>
              </button>
            </div>

            {mealError && !isMealModalOpen && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                {mealError}
              </div>
            )}

            {(() => {
              const pgPropIds = new Set(pgPropertiesList.map(p => p.id));
              const scopedPgMeals = pgMeals.filter(m => !m.propertyId || pgPropIds.has(m.propertyId));
              return scopedPgMeals.length === 0 ? (
              <div className="py-10 text-center border border-dashed border-[#D2DDD7] rounded-2xl p-6">
                <Utensils className="h-8 w-8 text-[#D2DDD7] mx-auto mb-2 opacity-50" />
                <h4 className="text-xs font-bold text-[#171717]">No PG Meal Plans Configured</h4>
                <p className="text-[11px] text-[#546E7A] mt-0.5">Meal plans apply only to PG &amp; Co-Living properties (Commercial &amp; Residential do not include meals). Click &ldquo;Add Meal Plan&rdquo; above.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {scopedPgMeals.map((meal) => {
                  const propName = meal.propertyId ? pgPropertiesList.find(p => p.id === meal.propertyId)?.name : undefined;
                  return (
                  <div key={meal.id} className="p-4 rounded-2xl border border-[#D2DDD7] bg-[#ffffff] space-y-3 flex flex-col justify-between hover:shadow-sm transition">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="text-xs font-black text-[#171717]">{meal.mealType}</span>
                          {propName && (
                            <div className="text-[10px] font-medium text-[#546E7A]">{propName}</div>
                          )}
                        </div>
                        <span className="text-[10px] font-bold text-emerald-800 bg-[#E8F0EC] px-2 py-0.5 rounded-md border border-[#D2DDD7] shrink-0">
                          {meal.optedInCount} Students Opted-in
                        </span>
                      </div>
                      <p className="text-xs text-[#171717] leading-relaxed bg-[#F7F8F6] p-3 rounded-xl border border-[#D2DDD7]">
                        {meal.menu}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-[#D2DDD7] space-y-2">
                      <div className="flex items-center justify-between text-[11px] text-[#546E7A]">
                        <div>Vendor: <span className="font-semibold text-[#171717]">{meal.vendor}</span></div>
                        <div className="font-bold text-[#06110c]">₹{meal.costPerMeal}/plate</div>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-1">
                        {confirmDeleteMealId === meal.id ? (
                          <>
                            <span className="text-[10px] font-semibold text-rose-700 mr-auto">Delete plan?</span>
                            <button
                              type="button"
                              disabled={deletingMealId === meal.id}
                              onClick={async () => {
                                setDeletingMealId(meal.id);
                                setMealError('');
                                const res = await deletePgMeal(meal.id);
                                setDeletingMealId(null);
                                if (res.success) {
                                  setConfirmDeleteMealId(null);
                                } else {
                                  setMealError(res.error || 'Failed to delete meal plan.');
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-[11px] font-bold transition cursor-pointer"
                            >
                              {deletingMealId === meal.id ? 'Deleting...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              disabled={deletingMealId === meal.id}
                              onClick={() => setConfirmDeleteMealId(null)}
                              className="px-2.5 py-1 rounded-lg bg-[#E8F0EC] hover:bg-[#DCE8E1] text-[#06110c] text-[11px] font-bold transition cursor-pointer"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMealId(meal.id);
                                setMealError('');
                                setMealForm({
                                  propertyId: meal.propertyId || '',
                                  mealType: meal.mealType,
                                  menu: meal.menu,
                                  vendor: meal.vendor,
                                  costPerMeal: meal.costPerMeal,
                                  optedInCount: meal.optedInCount
                                });
                                setIsMealModalOpen(true);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-[#E8F0EC] hover:bg-[#DCE8E1] text-[#06110c] text-[11px] font-bold transition cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteMealId(meal.id)}
                              className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold transition cursor-pointer"
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  );
                })}
              </div>
              );
            })()}

            {/* Owner Only: PG Tenants Food Opt-In & Opt-Out / Removed Food List */}
            {(activeRole === 'owner' || activeRole === 'admin') && (() => {
              const pgPropIds = new Set(pgPropertiesList.map(p => p.id));
              const pgResidents = tenants.filter(
                t => t.status !== 'Moved Out' && (
                  (t.propertyId && pgPropIds.has(t.propertyId)) ||
                  pgPropertiesList.some(p => p.name.toLowerCase() === String(t.propertyName || '').toLowerCase())
                )
              );
              return (
                <div className="p-4 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7] space-y-2.5">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <div className="text-xs font-extrabold text-[#171717]">PG Residents — Food Subscription Status (Owner View)</div>
                      <div className="text-[10px] text-[#546E7A]">Tracks who opted into food and who removed/opted out of the meal plan.</div>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-[#D2DDD7] text-[#06110c]">
                      {pgResidents.length} Active PG Resident(s)
                    </span>
                  </div>
                  {pgResidents.length === 0 ? (
                    <div className="text-[11px] text-[#546E7A] py-3 text-center">No active PG residents found.</div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                      {pgResidents.map(t => {
                        const optedOut = (t as any).foodOptedIn === false || (t as any).mealStatus === 'OPTED_OUT';
                        return (
                          <div key={t.id} className="p-2.5 rounded-xl bg-white border border-[#D2DDD7] flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-bold text-[#171717] truncate">{t.name}</div>
                              <div className="text-[10px] text-[#546E7A] truncate">{t.propertyName} • Unit {t.unitNumber}</div>
                            </div>
                            <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full shrink-0 ${
                              optedOut ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            }`}>
                              {optedOut ? 'Food Removed' : 'Opted In'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Monthly vendor payout dynamic estimate */}
            {pgMeals.length > 0 && (
              <div className="p-4 rounded-2xl bg-[#E8F0EC] border border-[#D2DDD7] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-[#06110c]">Monthly Mess Vendor Payout Estimate</div>
                  <div className="text-xs text-[#546E7A] mt-0.5">
                    {pgMeals.map(m => `${m.optedInCount} ${m.mealType.toLowerCase()}`).join(' • ')} (Calculated over 30 days)
                  </div>
                </div>
                <div className="text-base font-black text-[#06110c] font-tabular">
                  ₹{pgMeals.reduce((acc, m) => acc + (m.optedInCount * m.costPerMeal * 30), 0).toLocaleString('en-IN')} / month
                </div>
              </div>
            )}

            {/* Daily Food & Menu Items Section */}
            <div className="pt-6 border-t border-[#D2DDD7] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="text-[10px] font-bold text-[#06110c] uppercase tracking-wider bg-[#E8F0EC] px-2.5 py-0.5 rounded-full border border-[#D2DDD7]">
                    Published Food Menu
                  </span>
                  <h3 className="text-base font-extrabold text-[#171717] mt-1">Tenant Daily Food &amp; Mess Items</h3>
                  <p className="text-xs text-[#546E7A]">
                    Published menu items with dietary preferences and live tenant opt-in/opt-out toggles.
                  </p>
                </div>

                <button
                  onClick={() => {
                    setFoodError('');
                    setFoodItemForm({
                      propertyId: pgPropertiesList[0]?.id || '',
                      name: '',
                      category: 'Standard',
                      mealType: 'Breakfast',
                      dietaryTag: 'Vegetarian',
                      price: 0,
                      availableTimings: '07:30 - 10:00 AM',
                      description: ''
                    });
                    setIsFoodModalOpen(true);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition self-start sm:self-auto cursor-pointer"
                >
                  <Plus className="h-4 w-4 text-[#a31c1b]" />
                  <span>Add Food Menu Item</span>
                </button>
              </div>

              {foodError && !isFoodModalOpen && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                  {foodError}
                </div>
              )}

              {foodMenuItems.length === 0 ? (
                <div className="py-8 text-center border border-dashed border-[#D2DDD7] rounded-2xl p-6 bg-[#F7F8F6]">
                  <Utensils className="h-8 w-8 text-[#D2DDD7] mx-auto mb-2 opacity-50" />
                  <h4 className="text-xs font-bold text-[#171717]">No Daily Menu Items Published</h4>
                  <p className="text-[11px] text-[#546E7A] mt-0.5">Click &ldquo;Add Food Menu Item&rdquo; above to publish dishes for breakfast, lunch, or dinner.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {foodMenuItems.map((item) => {
                    const propName = item.propertyId ? pgPropertiesList.find(p => p.id === item.propertyId)?.name : undefined;
                    return (
                    <div key={item.id} className="p-4 rounded-2xl border border-[#D2DDD7] bg-white space-y-2.5 flex flex-col justify-between hover:shadow-sm transition">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <span className="text-xs font-black text-[#171717]">{item.name}</span>
                            {propName && (
                              <div className="text-[10px] font-medium text-[#546E7A]">{propName}</div>
                            )}
                          </div>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border shrink-0 ${
                            item.dietaryTag === 'Vegetarian' 
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200' 
                              : item.dietaryTag === 'Non-Vegetarian'
                                ? 'bg-rose-50 text-rose-800 border-rose-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}>
                            {item.dietaryTag}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#546E7A]">
                          {item.mealType} • <span className="text-[#171717] font-semibold">{item.availableTimings}</span>
                        </div>
                        {item.description && (
                          <p className="text-xs text-[#171717]/80 bg-[#F7F8F6] p-2 rounded-xl border border-[#D2DDD7]">
                            {item.description}
                          </p>
                        )}
                      </div>

                      <div className="pt-2 border-t border-[#D2DDD7] flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-[#06110c] font-tabular">
                          ₹{item.price} / serving
                        </span>
                        {confirmDeleteFoodId === item.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={deletingFoodId === item.id}
                              onClick={async () => {
                                setDeletingFoodId(item.id);
                                setFoodError('');
                                const res = await deleteFoodMenuItem(item.id);
                                setDeletingFoodId(null);
                                if (res.success) {
                                  setConfirmDeleteFoodId(null);
                                } else {
                                  setFoodError(res.error || 'Failed to delete menu item.');
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-[11px] font-bold transition cursor-pointer"
                            >
                              {deletingFoodId === item.id ? 'Deleting...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              disabled={deletingFoodId === item.id}
                              onClick={() => setConfirmDeleteFoodId(null)}
                              className="px-2.5 py-1 rounded-lg bg-[#E8F0EC] hover:bg-[#DCE8E1] text-[#06110c] text-[11px] font-bold transition cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteFoodId(item.id)}
                            className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold transition cursor-pointer"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB: PG BIKE & CAR PARKING (SQLite-backed) */}
      {activeTab === 'PARKING' && (
        <ParkingManagementPanel
          filterMode="PG"
          title="PG Bike & Car Parking Allocation"
          subtitle="Allocate 2-wheeler and car parking slots directly to active PG residents (synced to SQLite & tenant portal)."
        />
      )}

      {/* TAB 4: HOSTEL, STUDENTS & VISITORS */}
      {activeTab === 'HOSTEL' && (
        <div className="space-y-4">
          <div className="bg-white p-5 rounded-3xl border border-[#D2DDD7] space-y-4">
            <div>
              <span className="text-[10px] font-bold text-[#06110c] uppercase tracking-wider bg-[#E8F0EC] px-2.5 py-0.5 rounded-full border border-[#D2DDD7]">
                Hostel Operations &amp; Safety Protocol
              </span>
              <h2 className="text-base font-extrabold text-[#171717] mt-1">Hostel Guardians &amp; Resident Log</h2>
              <p className="text-xs text-[#546E7A]">
                Student guardian records, curfews, emergency contacts, visitor records, and community amenities.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Emergency Contacts Card */}
              <div className="p-4 rounded-2xl border border-[#D2DDD7] bg-[#F7F8F6] space-y-3">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-xs text-[#171717] flex items-center gap-1.5">
                    <ShieldAlert className="h-4 w-4 text-[#06110c]" />
                    <span>Student Guardian Emergency Contacts</span>
                  </div>
                  <button
                    onClick={() => setIsAddGuardianModalOpen(true)}
                    className="px-2.5 py-1 rounded-lg bg-white border border-[#D2DDD7] text-[#06110c] text-[11px] font-bold hover:bg-[#E8F0EC] transition"
                  >
                    + Add Contact
                  </button>
                </div>

                {(() => {
                  const dbEmergencyEntries = tenants
                    .filter(t => t.status !== 'Moved Out' && t.emergencyContact && String(t.emergencyContact).trim().length > 0)
                    .filter(t => activeRole === 'admin' || userOwnedProperties.some(p => p.id === t.propertyId || p.name.toLowerCase() === (t.propertyName || '').toLowerCase()))
                    .map(t => ({
                      id: `db-ec-${t.id}`,
                      studentName: `${t.name} (${t.propertyName} #${t.unitNumber})`,
                      guardianName: 'From Tenant KYC / Connection',
                      phone: String(t.emergencyContact).trim(),
                      status: 'DB Verified'
                    }));
                  const combinedContacts = [...dbEmergencyEntries, ...guardianContacts];

                  if (combinedContacts.length === 0) {
                    return (
                      <div className="p-6 text-center border border-dashed border-[#D2DDD7] rounded-xl bg-white">
                        <p className="text-xs font-semibold text-[#546E7A]">No emergency guardian contacts logged</p>
                        <p className="text-[10px] text-[#78909C] mt-0.5">Tenants add mandatory emergency contacts during eKYC / connection, or click &ldquo;+ Add Contact&rdquo;.</p>
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-2 text-xs">
                      {combinedContacts.map(g => (
                        <div key={g.id} className="p-2.5 rounded-xl bg-white border border-[#D2DDD7] flex justify-between items-center gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-[#171717] truncate">{g.studentName}</div>
                            <div className="text-[10px] text-[#546E7A]">Guardian: {g.guardianName}</div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-mono text-[#171717] font-bold">{g.phone}</div>
                            <div className="text-[10px] text-emerald-800 font-semibold">{g.status}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>

              {/* Visitor Log Card */}
              <div className="p-4 rounded-2xl border border-[#D2DDD7] bg-[#F7F8F6] space-y-3">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-xs text-[#171717] flex items-center gap-1.5">
                    <Users className="h-4 w-4 text-[#06110c]" />
                    <span>Hostel Visitor Log (Biometric Entry)</span>
                  </div>
                  <button
                    onClick={() => setIsLogVisitorModalOpen(true)}
                    className="px-2.5 py-1 rounded-lg bg-white border border-[#D2DDD7] text-[#06110c] text-[11px] font-bold hover:bg-[#E8F0EC] transition"
                  >
                    + Log Visitor
                  </button>
                </div>

                {hostelVisitors.length === 0 ? (
                  <div className="p-6 text-center border border-dashed border-[#D2DDD7] rounded-xl bg-white">
                    <p className="text-xs font-semibold text-[#546E7A]">No visitor entries logged today</p>
                    <p className="text-[10px] text-[#78909C] mt-0.5">Click &ldquo;+ Log Visitor&rdquo; to record biometric guest check-ins.</p>
                  </div>
                ) : (
                  <div className="space-y-2 text-xs">
                    {hostelVisitors.map(v => (
                      <div key={v.id} className="p-2.5 rounded-xl bg-white border border-[#D2DDD7] flex justify-between items-center">
                        <div>
                          <div className="font-bold text-[#171717]">{v.name}</div>
                          <div className="text-[10px] text-[#546E7A]">{v.purpose}</div>
                        </div>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                          v.status === 'Inside Campus' 
                            ? 'bg-[#E8F0EC] text-[#06110c] border border-[#D2DDD7]' 
                            : 'bg-slate-100 text-[#546E7A]'
                        }`}>
                          {v.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Add/Edit Meal Plan */}
      {isMealModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#171717]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-[#D2DDD7] p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#D2DDD7]">
              <h3 className="font-extrabold text-base text-[#171717]">
                {editingMealId ? 'Edit Meal Plan' : 'Add New Meal Plan'}
              </h3>
              <button onClick={() => setIsMealModalOpen(false)} className="text-[#546E7A] hover:text-[#171717]">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setMealError('');
                if (!mealForm.vendor.trim()) {
                  setMealError('Please enter the kitchen / catering vendor name.');
                  return;
                }
                if (Number(mealForm.costPerMeal) <= 0) {
                  setMealError('Cost per plate must be greater than ₹0.');
                  return;
                }
                setIsSavingMeal(true);
                const payload = {
                  propertyId: mealForm.propertyId || undefined,
                  mealType: mealForm.mealType,
                  menu: mealForm.menu.trim(),
                  vendor: mealForm.vendor.trim(),
                  costPerMeal: Number(mealForm.costPerMeal),
                  optedInCount: Math.max(0, Number(mealForm.optedInCount) || 0)
                };
                const res = editingMealId
                  ? await updatePgMeal(editingMealId, payload)
                  : await addPgMeal({ ...payload, date: new Date().toISOString().split('T')[0] });
                setIsSavingMeal(false);
                if (res.success) {
                  setIsMealModalOpen(false);
                } else {
                  setMealError(res.error || 'Failed to save meal plan.');
                }
              }}
              className="space-y-3 text-xs"
            >
              {mealError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-semibold">
                  {mealError}
                </div>
              )}

              {pgPropertiesList.length > 0 && (
                <div>
                  <label className="block text-[#546E7A] font-semibold mb-1">PG Property</label>
                  <select
                    value={mealForm.propertyId}
                    onChange={(e) => setMealForm({ ...mealForm, propertyId: e.target.value })}
                    className="w-full p-2.5 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] font-bold text-[#171717] focus:bg-white focus:outline-none"
                  >
                    <option value="">All My PG Properties</option>
                    {pgPropertiesList.map(p => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[#546E7A] font-semibold mb-1">Meal Timing / Type</label>
                <select
                  value={mealForm.mealType}
                  onChange={(e) => setMealForm({ ...mealForm, mealType: e.target.value as any })}
                  className="w-full p-2.5 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] font-bold text-[#171717] focus:bg-white focus:outline-none"
                >
                  <option value="Breakfast">Breakfast (Morning 7:30 - 9:30 AM)</option>
                  <option value="Lunch">Lunch (Afternoon 12:30 - 2:30 PM)</option>
                  <option value="Dinner">Dinner (Night 7:30 - 9:30 PM)</option>
                  <option value="Snacks">Snacks &amp; Beverages</option>
                </select>
              </div>

              <div>
                <label className="block text-[#546E7A] font-semibold mb-1">Menu Description</label>
                <textarea
                  required
                  rows={3}
                  value={mealForm.menu}
                  onChange={(e) => setMealForm({ ...mealForm, menu: e.target.value })}
                  placeholder="e.g. Idli, Vada, Sambar, Chutney & Coffee"
                  className="w-full p-2.5 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] text-[#171717] font-medium focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#546E7A] font-semibold mb-1">Cost Per Plate (₹)</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={mealForm.costPerMeal || ''}
                    onChange={(e) => setMealForm({ ...mealForm, costPerMeal: Number(e.target.value) })}
                    placeholder="e.g. 65"
                    className="w-full p-2.5 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] font-bold text-[#171717] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[#546E7A] font-semibold mb-1">Students Opted-In</label>
                  <input
                    type="number"
                    min={0}
                    value={mealForm.optedInCount}
                    onChange={(e) => setMealForm({ ...mealForm, optedInCount: Number(e.target.value) })}
                    className="w-full p-2.5 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] font-bold text-[#171717] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[#546E7A] font-semibold mb-1">Catering / Kitchen Vendor</label>
                <input
                  type="text"
                  required
                  value={mealForm.vendor}
                  onChange={(e) => setMealForm({ ...mealForm, vendor: e.target.value })}
                  placeholder="e.g. In-house Kitchen or Vendor Name"
                  className="w-full p-2.5 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] font-bold text-[#171717] focus:bg-white focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={isSavingMeal}
                className="w-full py-3 rounded-full bg-[#06110c] hover:bg-[#171717] disabled:opacity-50 text-white font-bold text-xs transition shadow-xs cursor-pointer"
              >
                {isSavingMeal ? 'Saving to Database...' : (editingMealId ? 'Save Changes' : 'Create Meal Plan')}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add Guardian Contact */}
      {isAddGuardianModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#171717]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-[#D2DDD7] p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#D2DDD7]">
              <h3 className="font-extrabold text-base text-[#171717]">Add Emergency Guardian Contact</h3>
              <button onClick={() => setIsAddGuardianModalOpen(false)} className="text-[#546E7A] hover:text-[#171717]">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setGuardianContacts(prev => [
                  ...prev,
                  {
                    id: `g-${Date.now()}`,
                    studentName: guardianForm.studentName,
                    guardianName: `${guardianForm.guardianName} (${guardianForm.relationship})`,
                    phone: guardianForm.phone,
                    status: 'Verified'
                  }
                ]);
                addNotification('Guardian Contact Added', `Emergency record saved for ${guardianForm.studentName}.`, 'SYSTEM');
                setIsAddGuardianModalOpen(false);
                setGuardianForm({ studentName: '', guardianName: '', relationship: 'Father', phone: '' });
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label className="block text-[#546E7A] font-semibold mb-1">Student &amp; Bed/Room</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Rahul Sharma (Bed 204-A)"
                  value={guardianForm.studentName}
                  onChange={(e) => setGuardianForm({ ...guardianForm, studentName: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] font-bold text-[#171717] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[#546E7A] font-semibold mb-1">Guardian Full Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Manoj Sharma"
                  value={guardianForm.guardianName}
                  onChange={(e) => setGuardianForm({ ...guardianForm, guardianName: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] font-bold text-[#171717] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#546E7A] font-semibold mb-1">Relationship</label>
                  <select
                    value={guardianForm.relationship}
                    onChange={(e) => setGuardianForm({ ...guardianForm, relationship: e.target.value })}
                    className="w-full p-2.5 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] font-bold text-[#171717] focus:bg-white focus:outline-none"
                  >
                    <option value="Father">Father</option>
                    <option value="Mother">Mother</option>
                    <option value="Local Guardian">Local Guardian</option>
                    <option value="Sibling">Sibling</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[#546E7A] font-semibold mb-1">Emergency Phone</label>
                  <input
                    type="tel"
                    required
                    placeholder="+91 98765 43210"
                    value={guardianForm.phone}
                    onChange={(e) => setGuardianForm({ ...guardianForm, phone: e.target.value })}
                    className="w-full p-2.5 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] font-bold text-[#171717] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-full bg-[#06110c] hover:bg-[#171717] text-white font-bold text-xs transition shadow-xs cursor-pointer"
              >
                Save Emergency Contact
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Log Visitor */}
      {isLogVisitorModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#171717]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-[#D2DDD7] p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#D2DDD7]">
              <h3 className="font-extrabold text-base text-[#171717]">Log Campus Visitor</h3>
              <button onClick={() => setIsLogVisitorModalOpen(false)} className="text-[#546E7A] hover:text-[#171717]">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setHostelVisitors(prev => [
                  {
                    id: `v-${Date.now()}`,
                    name: visitorForm.name,
                    purpose: visitorForm.purpose,
                    status: visitorForm.status
                  },
                  ...prev
                ]);
                addNotification('Visitor Pass Generated', `Visitor entry logged for ${visitorForm.name}.`, 'SYSTEM');
                setIsLogVisitorModalOpen(false);
                setVisitorForm({ name: '', purpose: '', status: 'Inside Campus' });
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label className="block text-[#546E7A] font-semibold mb-1">Visitor Full Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Sunita Devi"
                  value={visitorForm.name}
                  onChange={(e) => setVisitorForm({ ...visitorForm, name: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] font-bold text-[#171717] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[#546E7A] font-semibold mb-1">Purpose / Student Visited</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Visiting Ananya (Room 202) • 3:00 PM - 5:30 PM"
                  value={visitorForm.purpose}
                  onChange={(e) => setVisitorForm({ ...visitorForm, purpose: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] font-medium text-[#171717] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[#546E7A] font-semibold mb-1">Current Gate Status</label>
                <select
                  value={visitorForm.status}
                  onChange={(e) => setVisitorForm({ ...visitorForm, status: e.target.value as any })}
                  className="w-full p-2.5 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] font-bold text-[#171717] focus:bg-white focus:outline-none"
                >
                  <option value="Inside Campus">Inside Campus (Biometric Pass Active)</option>
                  <option value="Checked Out">Checked Out</option>
                </select>
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-full bg-[#06110c] hover:bg-[#171717] text-white font-bold text-xs transition shadow-xs cursor-pointer"
              >
                Log Visitor Pass
              </button>
            </form>
          </div>
        </div>
      )}

      {/* UPDATE ROOM SUBMETER MODAL */}
      {isUpdateSubmeterModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-[#D2DDD7] p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-2 border-b border-[#D2DDD7]">
              <div>
                <h3 className="font-extrabold text-base text-[#171717]">Update Room Sub-Meter Reading</h3>
                <p className="text-xs text-[#546E7A]">Set latest kWh reading &amp; split allocation method</p>
              </div>
              <button onClick={() => setIsUpdateSubmeterModalOpen(false)} className="text-[#171717]/70 hover:text-[#171717]">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => {
              e.preventDefault();
              setRoomOverrides(prev => ({
                ...prev,
                [meterModalRoomId]: {
                  submeterReading: Number(meterModalReading) || 0,
                  electricitySplitMethod: meterModalSplitMethod
                }
              }));
              addNotification('Sub-Meter Logged', `Room ${meterModalRoomId} reading updated to ${meterModalReading} kWh (${meterModalSplitMethod} split).`, 'RENT');
              setIsUpdateSubmeterModalOpen(false);
            }} className="space-y-3.5 text-xs">
              <div>
                <label className="text-xs font-bold text-[#171717] block mb-1">Select Room</label>
                <select
                  value={meterModalRoomId}
                  onChange={(e) => {
                    const rNum = e.target.value;
                    setMeterModalRoomId(rNum);
                    const found = activePgRooms.find(r => r.roomNumber === rNum);
                    if (found) {
                      setMeterModalReading(roomOverrides[rNum]?.submeterReading ?? (found.submeterReading || 0));
                      setMeterModalSplitMethod(roomOverrides[rNum]?.electricitySplitMethod ?? (found.electricitySplitMethod || 'Submeter'));
                    }
                  }}
                  className="w-full p-2.5 rounded-xl bg-white border border-[#D2DDD7] text-xs font-bold text-[#171717]"
                >
                  {activePgRooms.map(r => (
                    <option key={r.id} value={r.roomNumber}>
                      Room {r.roomNumber} ({r.sharingType} — Floor {r.floor})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-[#171717] block mb-1">Sub-Meter Reading (kWh)</label>
                  <input
                    type="number"
                    value={meterModalReading}
                    onChange={(e) => setMeterModalReading(Number(e.target.value) || 0)}
                    required
                    className="w-full p-2.5 rounded-xl bg-white border border-[#D2DDD7] text-xs font-bold text-[#171717] font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#171717] block mb-1">Rate per kWh (₹)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={meterModalRate}
                    onChange={(e) => setMeterModalRate(Number(e.target.value) || 8.5)}
                    className="w-full p-2.5 rounded-xl bg-white border border-[#D2DDD7] text-xs font-bold text-[#171717] font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-[#171717] block mb-1">Split Method</label>
                <select
                  value={meterModalSplitMethod}
                  onChange={(e) => setMeterModalSplitMethod(e.target.value as any)}
                  className="w-full p-2.5 rounded-xl bg-white border border-[#D2DDD7] text-xs font-bold text-[#171717]"
                >
                  <option value="Submeter">Submeter (Direct kWh Reading)</option>
                  <option value="Equal">Equal (Evenly divide among building occupants)</option>
                  <option value="Room-level">Room-level (Divided among roommates only)</option>
                </select>
              </div>

              <div className="p-3 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] text-xs space-y-1">
                <span className="text-[#546E7A]">Estimated Monthly Room Charge:</span>
                <div className="text-base font-black text-[#06110c] font-tabular">
                  ₹{Math.round(meterModalReading * meterModalRate).toLocaleString('en-IN')}
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-full bg-[#06110c] text-white text-xs font-black hover:bg-[#06110c] transition shadow-xs cursor-pointer"
              >
                Save Room Sub-Meter Reading
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ADD DAILY FOOD MENU ITEM MODAL */}
      {isFoodModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-[#D2DDD7] p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-2 border-b border-[#D2DDD7]">
              <div>
                <h3 className="font-extrabold text-base text-[#171717]">Publish Food Menu Item</h3>
                <p className="text-xs text-[#546E7A]">Dish details, meal slot &amp; dietary classification</p>
              </div>
              <button onClick={() => setIsFoodModalOpen(false)} className="text-[#171717]/70 hover:text-[#171717]">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={async (e) => {
              e.preventDefault();
              setFoodError('');
              setIsSavingFood(true);
              const res = await addFoodMenuItem({
                propertyId: foodItemForm.propertyId || undefined,
                name: foodItemForm.name.trim(),
                category: foodItemForm.category,
                mealType: foodItemForm.mealType,
                dietaryTag: foodItemForm.dietaryTag,
                price: Number(foodItemForm.price) || 0,
                availableTimings: foodItemForm.availableTimings.trim(),
                description: foodItemForm.description.trim()
              });
              setIsSavingFood(false);
              if (res.success) {
                setIsFoodModalOpen(false);
                setFoodItemForm({
                  propertyId: pgPropertiesList[0]?.id || '',
                  name: '',
                  category: 'Standard',
                  mealType: 'Breakfast',
                  dietaryTag: 'Vegetarian',
                  price: 0,
                  availableTimings: '07:30 - 10:00 AM',
                  description: ''
                });
              } else {
                setFoodError(res.error || 'Failed to publish menu item.');
              }
            }} className="space-y-3.5 text-xs">
              {foodError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-semibold">
                  {foodError}
                </div>
              )}

              {pgPropertiesList.length > 0 && (
                <div>
                  <label className="text-xs font-bold text-[#171717] block mb-1">PG Property</label>
                  <select
                    value={foodItemForm.propertyId}
                    onChange={(e) => setFoodItemForm({ ...foodItemForm, propertyId: e.target.value })}
                    className="w-full p-2.5 rounded-xl bg-white border border-[#D2DDD7] text-xs font-bold text-[#171717]"
                  >
                    <option value="">All My PG Properties</option>
                    {pgPropertiesList.map(p => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="text-xs font-bold text-[#171717] block mb-1">Dish Name</label>
                <input
                  type="text"
                  placeholder="e.g. South Indian Dosa &amp; Vada Combo"
                  value={foodItemForm.name}
                  onChange={(e) => setFoodItemForm({ ...foodItemForm, name: e.target.value })}
                  required
                  className="w-full p-2.5 rounded-xl bg-white border border-[#D2DDD7] text-xs font-bold text-[#171717]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-[#171717] block mb-1">Meal Slot</label>
                  <select
                    value={foodItemForm.mealType}
                    onChange={(e) => setFoodItemForm({ ...foodItemForm, mealType: e.target.value as any })}
                    className="w-full p-2.5 rounded-xl bg-white border border-[#D2DDD7] text-xs font-bold text-[#171717]"
                  >
                    <option value="Breakfast">Breakfast</option>
                    <option value="Lunch">Lunch</option>
                    <option value="Dinner">Dinner</option>
                    <option value="Snacks">Snacks &amp; Beverages</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-[#171717] block mb-1">Dietary Tag</label>
                  <select
                    value={foodItemForm.dietaryTag}
                    onChange={(e) => setFoodItemForm({ ...foodItemForm, dietaryTag: e.target.value as any })}
                    className="w-full p-2.5 rounded-xl bg-white border border-[#D2DDD7] text-xs font-bold text-[#171717]"
                  >
                    <option value="Vegetarian">Vegetarian</option>
                    <option value="Non-Vegetarian">Non-Vegetarian</option>
                    <option value="Jain">Jain / No Onion Garlic</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-[#171717] block mb-1">Price per Plate (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={foodItemForm.price || ''}
                    onChange={(e) => setFoodItemForm({ ...foodItemForm, price: Number(e.target.value) || 0 })}
                    placeholder="e.g. 60"
                    required
                    className="w-full p-2.5 rounded-xl bg-white border border-[#D2DDD7] text-xs font-bold text-[#171717] font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#171717] block mb-1">Serving Timings</label>
                  <input
                    type="text"
                    value={foodItemForm.availableTimings}
                    onChange={(e) => setFoodItemForm({ ...foodItemForm, availableTimings: e.target.value })}
                    className="w-full p-2.5 rounded-xl bg-white border border-[#D2DDD7] text-xs font-bold text-[#171717]"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-[#171717] block mb-1">Description / Accompaniments</label>
                <textarea
                  placeholder="e.g. Served with hot sambar, coconut chutney, and filter coffee"
                  value={foodItemForm.description}
                  onChange={(e) => setFoodItemForm({ ...foodItemForm, description: e.target.value })}
                  rows={2}
                  className="w-full p-2.5 rounded-xl bg-white border border-[#D2DDD7] text-xs text-[#171717]"
                />
              </div>

              <button
                type="submit"
                disabled={isSavingFood}
                className="w-full py-2.5 rounded-full bg-[#06110c] text-white text-xs font-black hover:bg-[#06110c] disabled:opacity-50 transition shadow-xs cursor-pointer"
              >
                {isSavingFood ? 'Saving to Database...' : 'Publish to Food Menu'}
              </button>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}

function X(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M18 6 6 18"/><path d="m6 6 12 12"/>
    </svg>
  );
}
