'use client';

import React, { useState, useEffect } from 'react';
import { useAppState } from '../../../context/AppStateContext';
import { CommercialUnit } from '../../../types';
import { isCommercialPropertyType } from '../../../lib/occupancy/calculator';
import ParkingManagementPanel from '../parking/ParkingManagementPanel';
import { 
  Briefcase, 
  Building2, 
  Layers, 
  IndianRupee, 
  QrCode, 
  Car, 
  Wrench, 
  CheckCircle2, 
  Clock, 
  FileText, 
  ShieldCheck, 
  Users, 
  Truck, 
  Search, 
  Plus, 
  ArrowUpRight, 
  Sparkles,
  Zap,
  Printer,
  Trash2,
  LogOut,
  Check
} from 'lucide-react';

export default function CommercialCAMView() {
  const { 
    commercialUnits, 
    camExpenses, 
    commercialVisitors, 
    addCommercialVisitor,
    checkoutCommercialVisitor,
    deleteCommercialVisitor,
    addCamExpense,
    deleteCamExpense,
    addNotification,
    currentUser,
    activeRole,
    properties,
    tenants,
    setPropertyToEdit,
    setIsEditPropertyModalOpen,
    setIsExistingTenantWizardOpen,
    setTenantWizardPrefill
  } = useAppState();

  const [activeTab, setActiveTab] = useState<'UNITS' | 'PARKING'>('UNITS');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUnit, setSelectedUnit] = useState<CommercialUnit | null>(null);

  const isDemoAccount = activeRole === 'admin';

  // Dynamic scoping: Owners only see commercial assets for properties they actually own. Admin sees all.
  const activeCommercialUnits = (activeRole === 'admin')
    ? commercialUnits 
    : commercialUnits.filter(u => {
        const ownerProps = properties.filter(p => p.ownerId === currentUser?.id);
        return ownerProps.some(p => p.id === u.propertyId);
      });

  const commercialProps = (activeRole === 'admin')
    ? properties.filter(p => isCommercialPropertyType(p.type))
    : properties.filter(p => p.ownerId === currentUser?.id && isCommercialPropertyType(p.type));

  // Always derive commercial units from real properties + merge any tenants/commercial_units rows (so rooms NEVER vanish after onboarding!)
  const synthesizedCommUnits: CommercialUnit[] = React.useMemo(() => {
    const units: CommercialUnit[] = [];
    const seenKeys = new Set<string>();
    commercialProps.forEach(prop => {
      const propTenants = tenants.filter(t => t.propertyId === prop.id && t.status !== 'Moved Out');
      const dbUnits = Array.isArray((prop as any).units) ? (prop as any).units : [];
      const count = dbUnits.length > 0 ? dbUnits.length : Math.max(1, prop.totalUnits || 1);
      const baseRentPerUnit = count > 0 ? Math.round((Number(prop.expectedMonthlyRent) || 0) / count) : 0;
      const realMaintPerUnit = count > 0 ? Math.round((Number(prop.maintenanceFee) || 0) / count) : 0;
      const realLockIn = Number((prop as any).lockInPeriodMonths || 0);

      for (let i = 0; i < count; i++) {
        const u = dbUnits[i];
        const floor = Number(u?.floor) || Math.ceil((i + 1) / 2);
        const unitLabel = String(u?.unitNumber || `Suite ${floor}0${(i % 2) + 1}`);
        const key = `${prop.id}:${unitLabel.toLowerCase()}`;
        seenKeys.add(key);
        const assignedTenant = propTenants.find(t => String(t.unitNumber || '').toLowerCase() === unitLabel.toLowerCase()) || undefined;
        const unitArea = Number(u?.areaSqFt || 0);
        const unitRent = assignedTenant ? (Number(assignedTenant.monthlyRent) || Number(u?.rentAmount) || baseRentPerUnit) : (Number(u?.rentAmount) || baseRentPerUnit);

        units.push({
          id: u?.id || `comm-unit-${prop.id}-${i + 1}`,
          propertyId: prop.id,
          unitNumber: unitLabel,
          floor,
          businessName: assignedTenant ? assignedTenant.name : `${prop.name} ${unitLabel}`,
          businessType: String(u?.type || (prop.type === 'Warehouse' ? 'Logistics / Supply Chain' : 'Corporate / Tech Office')),
          areaSqFt: unitArea,
          baseRent: unitRent,
          camRatePerSqFt: unitArea > 0 && realMaintPerUnit > 0 ? Number((realMaintPerUnit / unitArea).toFixed(2)) : 0,
          camAmount: realMaintPerUnit,
          parkingSlots: 0,
          lockInPeriodMonths: realLockIn,
          noticePeriodMonths: 0,
          escalationPercent: 0,
          fitOutStatus: 'Ready for Opening',
          status: assignedTenant ? 'Occupied' : 'Vacant'
        });
      }
    });
    // Also include any commercial_units rows that aren't already represented above
    activeCommercialUnits.forEach(cu => {
      const key = `${cu.propertyId}:${String(cu.unitNumber || '').toLowerCase()}`;
      if (!seenKeys.has(key)) {
        units.push(cu);
      }
    });
    return units;
  }, [activeCommercialUnits, commercialProps, tenants]);

  const [parkingByUnit, setParkingByUnit] = useState<Record<string, number>>({});

  useEffect(() => {
    const token = typeof window !== 'undefined'
      ? (sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token'))
      : null;
    if (!token) return;
    fetch('/api/parking', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
      .then(r => r.json())
      .then(json => {
        if (json?.success && Array.isArray(json.data)) {
          const map: Record<string, number> = {};
          json.data.forEach((slot: any) => {
            if (slot.status === 'ALLOCATED' && slot.unitNumber) {
              const key = `${slot.propertyId}:${String(slot.unitNumber).toLowerCase()}`;
              map[key] = (map[key] || 0) + 1;
            }
          });
          setParkingByUnit(map);
        }
      })
      .catch(() => {});
  }, []);

  const effectiveCommercialUnits = synthesizedCommUnits;

  // Real authoritative CAM expenses only
  const activeCamExpenses = camExpenses;
  const totalCAMMonthlyCost = activeCamExpenses.reduce((acc, curr) => acc + curr.monthlyCost, 0);
  const totalLeasableSqFt = effectiveCommercialUnits.reduce((acc, curr) => acc + curr.areaSqFt, 0);
  const totalOccupiedSqFt = effectiveCommercialUnits.filter(u => u.status === 'Occupied').reduce((acc, curr) => acc + curr.areaSqFt, 0);
  const totalCAMRecovered = effectiveCommercialUnits.filter(u => u.status === 'Occupied').reduce((acc, curr) => acc + curr.camAmount, 0);
  const baseCommercialRent = effectiveCommercialUnits.filter(u => u.status === 'Occupied').reduce((acc, curr) => acc + curr.baseRent, 0);
  const occupiedUnits = effectiveCommercialUnits.filter(u => u.status === 'Occupied');
  const camRecoveryRate = totalCAMMonthlyCost > 0 ? ((totalCAMRecovered / totalCAMMonthlyCost) * 100).toFixed(1) : '0.0';
  const leasedPercent = totalLeasableSqFt > 0 ? ((totalOccupiedSqFt / totalLeasableSqFt) * 100).toFixed(1) : '0.0';
  const totalMonthlyInvoiced = baseCommercialRent;

  return (
    <div className="space-y-6 font-sans">
      
      {/* Top Header & Overview */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 sm:p-6 rounded-3xl border border-[#D2DDD7] shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
              Commercial & CAM OS
            </span>
            <span className="text-xs text-slate-500 font-medium">B2B Leases • Common Area Maintenance</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-[#171717]">
            Commercial Asset & CAM Command Center
          </h1>
          <p className="text-xs text-[#666666]">
            {isDemoAccount 
              ? 'Infovision Commercial Hub • 9,700 sq.ft Leasable Floor Plate • ₹18/sq.ft CAM Rate Pool.' 
              : (effectiveCommercialUnits.length > 0 
                  ? `${totalLeasableSqFt.toLocaleString('en-IN')} sq.ft Commercial Floor Plate • ₹${totalCAMRecovered.toLocaleString('en-IN')} Active CAM Recovery` 
                  : 'Manage corporate B2B leases, CAM cost allocation, and visitor passes.')}
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-[#E8F0EC] border border-[#D2DDD7] self-start md:self-auto overflow-x-auto max-w-full">
          <button
            onClick={() => setActiveTab('UNITS')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 ${
              activeTab === 'UNITS'
                ? 'bg-[#171717] text-white shadow-sm'
                : 'text-[#666666] hover:text-[#171717]'
            }`}
          >
            <Briefcase className="h-3.5 w-3.5" />
            <span>Leases & Units</span>
          </button>
          <button
            onClick={() => setActiveTab('PARKING')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer ${
              activeTab === 'PARKING'
                ? 'bg-[#171717] text-white shadow-sm'
                : 'text-[#666666] hover:text-[#171717]'
            }`}
          >
            <Car className="h-3.5 w-3.5" />
            <span>Parking &amp; Heavy Vehicles</span>
          </button>
        </div>
      </div>

      {/* Top Financial Stat Highlights (Section 12 & 15) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-white border border-[#D2DDD7] shadow-sm">
          <div className="text-[10px] uppercase font-bold text-slate-400">Total Leasable Area</div>
          <div className="text-xl font-black text-slate-900 mt-1">{totalLeasableSqFt.toLocaleString('en-IN')} <span className="text-xs font-normal text-slate-500">Sq. Ft</span></div>
          <div className="text-[10px] text-emerald-700 font-semibold mt-0.5">{totalOccupiedSqFt.toLocaleString('en-IN')} sq.ft ({leasedPercent}%) Leased</div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-[#D2DDD7] shadow-sm">
          <div className="text-[10px] uppercase font-bold text-slate-400">Base Commercial Rent</div>
          <div className="text-xl font-black text-slate-900 mt-1">₹{baseCommercialRent.toLocaleString('en-IN')} <span className="text-xs font-normal text-slate-500">/mo</span></div>
          <div className="text-[10px] text-slate-500 mt-0.5">{occupiedUnits.length} Active Corporate Tenants</div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-amber-200 shadow-sm">
          <div className="text-[10px] uppercase font-bold text-amber-700">Monthly CAM Pool</div>
          <div className="text-xl font-black text-amber-950 mt-1">₹{totalCAMRecovered.toLocaleString('en-IN')}</div>
          <div className="text-[10px] text-amber-700 font-semibold mt-0.5">{camRecoveryRate}% Expense Recovery</div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-indigo-200 shadow-sm">
          <div className="text-[10px] uppercase font-bold text-indigo-700">Total Monthly Invoiced</div>
          <div className="text-xl font-black text-indigo-950 mt-1">₹{totalMonthlyInvoiced.toLocaleString('en-IN')}</div>
          <div className="text-[10px] text-indigo-600 font-medium mt-0.5">+ 18% GST Compliance Tag</div>
        </div>
      </div>

      {/* TAB 1: COMMERCIAL LEASES & UNITS (Sections 12, 13 & 15) */}
      {activeTab === 'UNITS' && (
        <div className="space-y-4">
          {effectiveCommercialUnits.length === 0 ? (
            <div className="bg-white rounded-3xl border border-[#D2DDD7] p-12 text-center shadow-sm">
              <Briefcase className="h-10 w-10 text-[#D2DDD7] mx-auto mb-3 opacity-50" />
              <h3 className="text-sm font-bold text-[#171717]">No commercial units or B2B leases found</h3>
              <p className="text-xs text-[#666666] max-w-sm mx-auto mt-1">
                Commercial office spaces, tech suites, and retail lease agreements registered in your properties will appear here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {effectiveCommercialUnits.map((unit) => {
                const parentProp = properties.find(p => p.id === unit.propertyId);
                return (
                <div 
                  key={unit.id}
                  className="bg-white rounded-3xl border border-[#D2DDD7] p-5 shadow-sm hover:border-[#171717] hover:shadow-md transition space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-extrabold text-[#171717]">{unit.unitNumber}</span>
                        <span className="text-[10px] text-slate-500 font-medium">Floor {unit.floor}</span>
                        {parentProp && (
                          <span className="text-[10px] text-teal-700 font-bold">• {parentProp.name}</span>
                        )}
                      </div>
                      <h3 className="text-base font-black text-slate-900 mt-1">{unit.businessName}</h3>
                      <p className="text-xs text-slate-500">{unit.businessType}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${
                        unit.status === 'Occupied' ? 'bg-emerald-50 text-emerald-700 border-emerald-300' :
                        unit.status === 'Fit-out' ? 'bg-amber-50 text-amber-700 border-amber-300' :
                        'bg-slate-100 text-slate-700 border-slate-300'
                      }`}>
                        {unit.status}
                      </span>
                      {parentProp && (
                        <button
                          type="button"
                          onClick={() => {
                            setPropertyToEdit(parentProp);
                            setIsEditPropertyModalOpen(true);
                          }}
                          className="text-[10px] font-bold px-2.5 py-0.5 rounded-lg bg-[#E8F0EC] hover:bg-[#06110c] text-[#06110c] hover:text-white border border-[#D2DDD7] transition cursor-pointer"
                        >
                          Edit Property
                        </button>
                      )}
                      {unit.status !== 'Occupied' && (
                        <button
                          type="button"
                          onClick={() => {
                            setTenantWizardPrefill?.({
                              propertyId: unit.propertyId,
                              roomNumber: unit.unitNumber,
                              monthlyRent: Number(unit.baseRent || 0),
                              tenancyType: 'Commercial'
                            });
                            setIsExistingTenantWizardOpen(true);
                          }}
                          className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-[#06110c] hover:bg-[#171717] text-white transition cursor-pointer whitespace-nowrap"
                        >
                          + Onboard Tenant
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Lease Breakdown Matrix (Section 15) */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#E8F0EC] p-3 rounded-2xl text-[11px]">
                    <div>
                      <div className="text-[9px] uppercase font-bold text-slate-400">Area</div>
                      <div className="font-extrabold text-slate-800">{unit.areaSqFt.toLocaleString('en-IN')} sq.ft</div>
                    </div>
                    <div>
                      <div className="text-[9px] uppercase font-bold text-slate-400">Base Rent</div>
                      <div className="font-black text-emerald-800">₹{unit.baseRent.toLocaleString('en-IN')}</div>
                    </div>
                    <div>
                      <div className="text-[9px] uppercase font-bold text-slate-400">Deposit (One-Time)</div>
                      {(() => {
                        const matchedDbUnit = Array.isArray((parentProp as any)?.units)
                          ? (parentProp as any).units.find((u: any) => String(u.unitNumber || '').toLowerCase() === String(unit.unitNumber || '').toLowerCase())
                          : null;
                        const oneTimeDeposit = Number(matchedDbUnit?.depositAmount || 0);
                        return (
                          <div className="font-black text-amber-800">₹{oneTimeDeposit.toLocaleString('en-IN')}</div>
                        );
                      })()}
                    </div>
                    <div>
                      <div className="text-[9px] uppercase font-bold text-slate-400">Parking</div>
                      {(() => {
                        const realAllocated = parkingByUnit[`${unit.propertyId}:${String(unit.unitNumber).toLowerCase()}`] || 0;
                        return (
                          <div className={`font-extrabold ${realAllocated > 0 ? 'text-slate-800' : 'text-amber-700'}`}>
                            {realAllocated > 0 ? `${realAllocated} Allocated` : 'Not allocated'}
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  {/* Lease Lock-in (Fetched from DB; mock Notice & Escalation removed) */}
                  <div className="flex items-center justify-between text-xs text-slate-600 border-t border-slate-100 pt-3">
                    <div className="flex items-center gap-3 text-[11px]">
                      <div>
                        Lock-in:{' '}
                        <span className="font-bold text-slate-800">
                          {(() => {
                            const dbLock = Number((parentProp as any)?.lockInPeriodMonths || unit.lockInPeriodMonths || 0);
                            return dbLock > 0 ? `${dbLock} mo` : 'Not set';
                          })()}
                        </span>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-slate-400 block">Monthly Rent</span>
                      <span className="text-sm font-black text-slate-900">
                        ₹{unit.baseRent.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PARKING & HEAVY VEHICLES (SQLite-backed) */}
      {activeTab === 'PARKING' && (
        <ParkingManagementPanel
          filterMode="COMMERCIAL"
          title="Commercial & Warehouse Parking & Heavy Vehicle Bays"
          subtitle="Allocate Bike, Car, and Heavy Vehicle / Truck bays directly to active commercial tenants — synced with SQLite."
        />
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
