/**
 * Browser-safe occupancy & capacity calculator for all Staywise property types:
 * - PG / Hostel / Co-living: tracks occupied beds vs total beds (1 bed = 1 occupant)
 * - Flats / Apartments / Villas: tracks distinct occupied units AND occupant capacity by BHK/bedrooms
 * - Commercial / Office / Warehouse: tracks distinct occupied suites/bays AND active partners/occupants
 */

export interface OccupancyUnitInput {
  type?: string;
  bedrooms?: number;
  unitNumber?: string;
  status?: string;
}

export interface OccupancyPropertyInput {
  id?: string;
  type?: string;
  totalUnits?: number;
  occupiedUnits?: number;
  activeOccupantsCount?: number;
  totalCapacity?: number;
  units?: OccupancyUnitInput[];
}

export interface OccupancyTenantInput {
  propertyId?: string;
  unitNumber?: string;
  status?: string;
}

export interface ComputedOccupancy {
  isPg: boolean;
  isCommercial: boolean;
  occupiedUnits: number;
  totalUnits: number;
  vacantUnits: number;
  activeOccupants: number;
  totalCapacity: number;
  unitLabel: 'Beds' | 'Suites' | 'Units';
  occupantLabel: 'Residents' | 'Partners' | 'Tenants';
  occupancyPct: number;
  capacityPct: number;
  shortLabel: string;
  detailLabel: string;
}

export function isPgPropertyType(propertyType?: string): boolean {
  const lower = String(propertyType || '').toLowerCase();
  return (
    lower.includes('pg') ||
    lower.includes('hostel') ||
    lower.includes('co-living') ||
    lower.includes('coliving') ||
    lower.includes('dorm') ||
    lower.includes('student housing') ||
    lower.includes('working-professional') ||
    lower.includes('shared room')
  );
}

export function isCommercialPropertyType(propertyType?: string): boolean {
  const lower = String(propertyType || '').toLowerCase();
  if (isPgPropertyType(lower)) return false;
  return (
    lower.includes('commercial') ||
    lower.includes('office') ||
    lower.includes('shop') ||
    lower.includes('retail') ||
    lower.includes('showroom') ||
    lower.includes('restaurant') ||
    lower.includes('mall') ||
    lower.includes('business centre') ||
    lower.includes('coworking') ||
    lower.includes('clinic') ||
    lower.includes('school') ||
    lower.includes('warehouse') ||
    lower.includes('godown') ||
    lower.includes('industrial') ||
    lower.includes('factory') ||
    lower.includes('workshop') ||
    lower.includes('business park') ||
    lower.includes('logistics park')
  );
}

export function normalizeUnitKey(raw?: string): string {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^(unit|flat|room|suite|apt|apartment|bed|bay|shop|no\.?)\s*#?\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned;
}

export function parseSharingCapacity(text?: string): number | null {
  const s = String(text || '').toLowerCase();
  if (!s) return null;
  const numMatch = s.match(/(\d+)\s*[- ]?\s*(sharing|share|bed|seater|sharing)/i);
  if (numMatch) {
    const n = parseInt(numMatch[1], 10);
    if (Number.isFinite(n) && n > 0) return Math.min(20, n);
  }
  if (s.includes('single')) return 1;
  if (s.includes('double')) return 2;
  if (s.includes('triple')) return 3;
  if (s.includes('quad')) return 4;
  return null;
}

export function getDefaultCapacityPerUnit(propertyType?: string): number {
  const lower = String(propertyType || '').toLowerCase();
  if (isPgPropertyType(lower)) return 1; // 1 person per bed
  if (isCommercialPropertyType(lower)) return 2; // default 2 partners/occupants per suite/bay
  if (
    lower.includes('studio') ||
    lower.includes('1 rk') ||
    lower.includes('1rk') ||
    lower === 'room'
  ) {
    return 1;
  }
  if (
    lower.includes('villa') ||
    lower.includes('estate') ||
    lower.includes('independent house') ||
    lower.includes('farmhouse') ||
    lower.includes('duplex') ||
    lower.includes('resort')
  ) {
    return 4;
  }
  // Flat / Apartment / Residential default (typical 2 BHK accommodates min 2 tenants)
  return 2;
}

export function getUnitPersonCapacity(
  unit?: OccupancyUnitInput,
  propertyType?: string
): number {
  if (isPgPropertyType(propertyType)) {
    const sharingCap = parseSharingCapacity(unit?.type);
    return sharingCap ?? 1;
  }

  if (unit?.bedrooms && Number(unit.bedrooms) > 0) {
    return Math.min(20, Math.max(1, Math.round(Number(unit.bedrooms))));
  }

  const uType = String(unit?.type || '').toLowerCase();
  const bhkMatch = uType.match(/(\d+)\s*bhk/i);
  if (bhkMatch) {
    const n = parseInt(bhkMatch[1], 10);
    if (Number.isFinite(n) && n > 0) return Math.min(20, n);
  }

  if (uType.includes('1 rk') || uType.includes('1rk') || uType.includes('studio')) {
    return 1;
  }
  if (uType.includes('penthouse')) {
    return 4;
  }
  const sharingCap = parseSharingCapacity(uType);
  if (sharingCap) return sharingCap;

  return getDefaultCapacityPerUnit(propertyType);
}

export function computePropertyOccupancy(
  prop: OccupancyPropertyInput,
  activeTenants?: OccupancyTenantInput[],
  pgBedStats?: { totalBeds?: number; occupiedBeds?: number }
): ComputedOccupancy {
  const isPg = isPgPropertyType(prop.type);
  const isCommercial = isCommercialPropertyType(prop.type);

  const unitLabel: 'Beds' | 'Suites' | 'Units' = isPg
    ? 'Beds'
    : isCommercial
    ? 'Suites'
    : 'Units';
  const occupantLabel: 'Residents' | 'Partners' | 'Tenants' = isPg
    ? 'Residents'
    : isCommercial
    ? 'Partners'
    : 'Tenants';

  const units = Array.isArray(prop.units) ? prop.units : [];
  const rawTotalUnits = Math.max(0, Number(prop.totalUnits || 0));
  const totalUnits =
    isPg && pgBedStats?.totalBeds && pgBedStats.totalBeds > 0
      ? Math.max(rawTotalUnits, pgBedStats.totalBeds)
      : rawTotalUnits;

  const filteredTenants = Array.isArray(activeTenants)
    ? activeTenants.filter(t => {
        if (t.status && t.status === 'Moved Out') return false;
        if (prop.id && t.propertyId && t.propertyId !== prop.id) return false;
        return true;
      })
    : null;

  let occupiedUnits = Math.max(0, Number(prop.occupiedUnits || 0));
  let activeOccupants = Math.max(
    0,
    prop.activeOccupantsCount != null
      ? Number(prop.activeOccupantsCount)
      : occupiedUnits
  );

  if (isPg && pgBedStats && typeof pgBedStats.occupiedBeds === 'number') {
    occupiedUnits = Math.max(0, pgBedStats.occupiedBeds);
    activeOccupants =
      filteredTenants && filteredTenants.length > 0
        ? Math.max(filteredTenants.length, occupiedUnits)
        : occupiedUnits;
  } else if (filteredTenants !== null) {
    activeOccupants = filteredTenants.length;
    if (isPg) {
      occupiedUnits = filteredTenants.length;
    } else {
      const distinctUnits = new Set<string>();
      filteredTenants.forEach((t, idx) => {
        const key = normalizeUnitKey(t.unitNumber);
        distinctUnits.add(key || `__blank_${idx}`);
      });
      occupiedUnits = distinctUnits.size;
    }
  }

  // Compute total occupant capacity across all units
  let totalCapacity = 0;
  if (isPg) {
    totalCapacity = totalUnits;
  } else if (prop.totalCapacity && prop.totalCapacity > 0) {
    totalCapacity = Number(prop.totalCapacity);
  } else if (units.length > 0) {
    const unitCapSum = units.reduce(
      (sum, u) => sum + getUnitPersonCapacity(u, prop.type),
      0
    );
    const missingUnits = Math.max(0, totalUnits - units.length);
    const defaultCap = getDefaultCapacityPerUnit(prop.type);
    totalCapacity = unitCapSum + missingUnits * defaultCap;
  } else {
    totalCapacity = totalUnits * getDefaultCapacityPerUnit(prop.type);
  }

  if (totalCapacity < activeOccupants) {
    totalCapacity = activeOccupants;
  }

  const safeOccupiedUnits = totalUnits > 0 ? Math.min(totalUnits, occupiedUnits) : occupiedUnits;
  const vacantUnits = Math.max(0, totalUnits - safeOccupiedUnits);
  const occupancyPct = totalUnits > 0 ? Math.round((safeOccupiedUnits / totalUnits) * 100) : 0;
  const capacityPct = totalCapacity > 0 ? Math.round((activeOccupants / totalCapacity) * 100) : 0;

  const shortLabel = `${safeOccupiedUnits}/${totalUnits} ${unitLabel} Occupied`;
  let detailLabel = '';
  if (isPg) {
    detailLabel = `${safeOccupiedUnits}/${totalUnits} Beds Occupied`;
  } else if (isCommercial) {
    detailLabel =
      activeOccupants > 0
        ? `${activeOccupants} ${activeOccupants === 1 ? 'Partner' : 'Partners'} • ${activeOccupants}/${totalCapacity} Cap.`
        : `0/${totalCapacity} Partner Cap.`;
  } else {
    detailLabel = `${activeOccupants}/${totalCapacity} Capacity`;
  }

  return {
    isPg,
    isCommercial,
    occupiedUnits: safeOccupiedUnits,
    totalUnits,
    vacantUnits,
    activeOccupants,
    totalCapacity,
    unitLabel,
    occupantLabel,
    occupancyPct,
    capacityPct,
    shortLabel,
    detailLabel
  };
}
