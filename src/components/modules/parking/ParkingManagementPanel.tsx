'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAppState } from '../../../context/AppStateContext';
import { ParkingSlot, ParkingVehicleType } from '../../../types';
import { isPgPropertyType, isCommercialPropertyType } from '../../../lib/occupancy/calculator';
import {
  Car,
  Bike,
  Truck,
  Zap,
  Plus,
  Trash2,
  CheckCircle2,
  UserCheck,
  RefreshCw,
  X
} from 'lucide-react';

interface ParkingManagementPanelProps {
  title?: string;
  subtitle?: string;
  filterMode?: 'ALL' | 'PG' | 'COMMERCIAL' | 'RESIDENTIAL';
}

export default function ParkingManagementPanel({
  title = 'Parking & Vehicle Slot Allocation',
  subtitle = 'Manage Bike, Car, and Heavy Vehicle slots synced directly with SQLite and verified against active tenants.',
  filterMode = 'ALL'
}: ParkingManagementPanelProps) {
  const { currentUser, activeRole, properties, tenants, addNotification } = useAppState();

  const [slots, setSlots] = useState<ParkingSlot[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [selectedPropertyFilter, setSelectedPropertyFilter] = useState<string>('ALL');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<string>('ALL');

  // Add Slot Modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addMode, setAddMode] = useState<'SINGLE' | 'BULK'>('SINGLE');
  const [formPropertyId, setFormPropertyId] = useState('');
  const [formSlotNumber, setFormSlotNumber] = useState('');
  const [formVehicleType, setFormVehicleType] = useState<ParkingVehicleType>('Bike / 2-Wheeler');
  const [formMonthlyFee, setFormMonthlyFee] = useState('0');
  const [formNotes, setFormNotes] = useState('');
  const [formTenantId, setFormTenantId] = useState('');
  const [bulkBike, setBulkBike] = useState('4');
  const [bulkCar, setBulkCar] = useState('2');
  const [bulkHeavy, setBulkHeavy] = useState('0');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Inline Allocation & Delete
  const [allocatingSlotId, setAllocatingSlotId] = useState<string | null>(null);
  const [allocateTenantChoice, setAllocateTenantChoice] = useState<string>('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busySlotId, setBusySlotId] = useState<string | null>(null);

  const getToken = () => {
    if (typeof window === 'undefined') return null;
    return sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token');
  };

  const scopedProperties = useMemo(() => {
    const owned = activeRole === 'admin'
      ? properties
      : properties.filter(p => p.ownerId === currentUser?.id);
    if (filterMode === 'PG') return owned.filter(p => isPgPropertyType(p.type));
    if (filterMode === 'COMMERCIAL') return owned.filter(p => isCommercialPropertyType(p.type));
    if (filterMode === 'RESIDENTIAL') return owned.filter(p => !isPgPropertyType(p.type) && !isCommercialPropertyType(p.type));
    return owned;
  }, [activeRole, properties, currentUser?.id, filterMode]);

  const scopedPropIds = useMemo(() => new Set(scopedProperties.map(p => p.id)), [scopedProperties]);

  const loadSlots = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const token = getToken();
      const res = await fetch('/api/parking', {
        headers: token ? { 'Authorization': `Bearer ${token}` } : undefined,
        cache: 'no-store'
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setError(json.error || 'Failed to load parking slots from database.');
      } else {
        setSlots(Array.isArray(json.data) ? json.data : []);
      }
    } catch {
      setError('Network error while loading parking slots.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSlots();
  }, [loadSlots]);

  useEffect(() => {
    if (!formPropertyId && scopedProperties.length > 0) {
      setFormPropertyId(scopedProperties[0].id);
    }
  }, [scopedProperties, formPropertyId]);

  const visibleSlots = useMemo(() => {
    return slots.filter(s => {
      if (filterMode !== 'ALL' && !scopedPropIds.has(s.propertyId)) return false;
      if (selectedPropertyFilter !== 'ALL' && s.propertyId !== selectedPropertyFilter) return false;
      if (selectedTypeFilter !== 'ALL' && s.vehicleType !== selectedTypeFilter) return false;
      return true;
    });
  }, [slots, filterMode, scopedPropIds, selectedPropertyFilter, selectedTypeFilter]);

  const selectedFormProp = scopedProperties.find(p => p.id === formPropertyId);
  const selectedFormPropAllowsHeavy = selectedFormProp ? isCommercialPropertyType(selectedFormProp.type) : true;
  const tenantsForFormProp = tenants.filter(t => t.propertyId === formPropertyId && t.status !== 'Moved Out');

  const handleSaveSlots = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    if (!formPropertyId) {
      setError('Please select a property.');
      return;
    }

    setIsSubmitting(true);
    try {
      const token = getToken();
      const payload = addMode === 'BULK'
        ? {
            action: 'BULK_GENERATE',
            propertyId: formPropertyId,
            bikeSlots: Number(bulkBike) || 0,
            carSlots: Number(bulkCar) || 0,
            heavyVehicleSlots: selectedFormPropAllowsHeavy ? (Number(bulkHeavy) || 0) : 0,
            monthlyFee: Number(formMonthlyFee) || 0,
            allocationMode: formNotes.trim() || undefined
          }
        : {
            propertyId: formPropertyId,
            slotNumber: formSlotNumber.trim(),
            vehicleType: formVehicleType,
            monthlyFee: Number(formMonthlyFee) || 0,
            notes: formNotes.trim() || undefined,
            allocatedTenantId: formTenantId || undefined
          };

      const res = await fetch('/api/parking', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload)
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setError(json.error || 'Failed to save parking slot(s).');
      } else {
        setFeedback(json.message || 'Parking saved to database.');
        addNotification('Parking Updated', json.message || 'Parking slot saved to database.', 'SYSTEM');
        setIsAddModalOpen(false);
        setFormSlotNumber('');
        setFormTenantId('');
        setFormNotes('');
        await loadSlots();
      }
    } catch {
      setError('Network error while saving parking.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAllocate = async (slot: ParkingSlot) => {
    if (!allocateTenantChoice) {
      setError('Please choose an active tenant to allocate this slot.');
      return;
    }
    setBusySlotId(slot.id);
    setError('');
    setFeedback('');
    try {
      const token = getToken();
      const res = await fetch('/api/parking', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          id: slot.id,
          action: 'ALLOCATE',
          tenantId: allocateTenantChoice
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setError(json.error || 'Failed to allocate parking slot.');
      } else {
        setFeedback(json.message || 'Parking slot allocated.');
        addNotification('Parking Allocated', json.message || `Slot ${slot.slotNumber} allocated.`, 'SYSTEM');
        setAllocatingSlotId(null);
        setAllocateTenantChoice('');
        await loadSlots();
      }
    } catch {
      setError('Network error while allocating parking slot.');
    } finally {
      setBusySlotId(null);
    }
  };

  const handleRelease = async (slot: ParkingSlot) => {
    setBusySlotId(slot.id);
    setError('');
    setFeedback('');
    try {
      const token = getToken();
      const res = await fetch('/api/parking', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ id: slot.id, action: 'RELEASE' })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setError(json.error || 'Failed to release slot.');
      } else {
        setFeedback(json.message || 'Parking slot released.');
        await loadSlots();
      }
    } catch {
      setError('Network error while releasing slot.');
    } finally {
      setBusySlotId(null);
    }
  };

  const handleDelete = async (slotId: string) => {
    setBusySlotId(slotId);
    setError('');
    setFeedback('');
    try {
      const token = getToken();
      const res = await fetch(`/api/parking?id=${encodeURIComponent(slotId)}`, {
        method: 'DELETE',
        headers: token ? { 'Authorization': `Bearer ${token}` } : undefined
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setError(json.error || 'Failed to delete parking slot.');
      } else {
        setFeedback('Parking slot removed from database.');
        setConfirmDeleteId(null);
        await loadSlots();
      }
    } catch {
      setError('Network error while deleting slot.');
    } finally {
      setBusySlotId(null);
    }
  };

  const bikeCount = visibleSlots.filter(s => s.vehicleType === 'Bike / 2-Wheeler').length;
  const carCount = visibleSlots.filter(s => s.vehicleType === 'Car / 4-Wheeler' || s.vehicleType === 'EV Charging').length;
  const heavyCount = visibleSlots.filter(s => s.vehicleType === 'Heavy Vehicle / Truck').length;
  const allocatedCount = visibleSlots.filter(s => s.status === 'Allocated').length;
  const vacantCount = visibleSlots.length - allocatedCount;

  const iconForType = (t: ParkingVehicleType) => {
    if (t === 'Bike / 2-Wheeler') return <Bike className="h-4 w-4 text-emerald-700" />;
    if (t === 'Heavy Vehicle / Truck') return <Truck className="h-4 w-4 text-amber-700" />;
    if (t === 'EV Charging') return <Zap className="h-4 w-4 text-teal-700" />;
    return <Car className="h-4 w-4 text-indigo-700" />;
  };

  return (
    <div className="bg-white p-5 sm:p-6 rounded-3xl border border-[#D2DDD7] space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="text-[10px] font-bold text-sky-800 uppercase tracking-wider bg-sky-50 px-2.5 py-0.5 rounded-full">
            Live SQLite Parking Registry
          </span>
          <h2 className="text-base font-extrabold text-[#171717] mt-1">{title}</h2>
          <p className="text-xs text-[#546E7A]">{subtitle}</p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => void loadSlots()}
            className="p-2 rounded-xl bg-[#E8F0EC] hover:bg-[#DCE8E1] text-[#06110c] transition cursor-pointer"
            title="Refresh from database"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => {
              setError('');
              setAddMode('SINGLE');
              if (scopedProperties.length > 0 && !formPropertyId) {
                setFormPropertyId(scopedProperties[0].id);
              }
              setIsAddModalOpen(true);
            }}
            className="px-4 py-2 rounded-2xl bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Add / Generate Slots</span>
          </button>
        </div>
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
        <div className="p-3 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7]">
          <div className="text-[10px] font-bold text-[#546E7A] uppercase">Total Slots</div>
          <div className="text-lg font-black text-[#171717] mt-0.5">{visibleSlots.length}</div>
        </div>
        <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200">
          <div className="text-[10px] font-bold text-emerald-800 uppercase">Bike / 2W</div>
          <div className="text-lg font-black text-emerald-950 mt-0.5">{bikeCount}</div>
        </div>
        <div className="p-3 rounded-2xl bg-indigo-50/70 border border-indigo-200">
          <div className="text-[10px] font-bold text-indigo-800 uppercase">Car / 4W</div>
          <div className="text-lg font-black text-indigo-950 mt-0.5">{carCount}</div>
        </div>
        <div className="p-3 rounded-2xl bg-amber-50/70 border border-amber-200">
          <div className="text-[10px] font-bold text-amber-800 uppercase">Heavy / Truck</div>
          <div className="text-lg font-black text-amber-950 mt-0.5">{heavyCount}</div>
        </div>
        <div className="p-3 rounded-2xl bg-[#E8F0EC] border border-[#D2DDD7]">
          <div className="text-[10px] font-bold text-[#06110c] uppercase">Allocated</div>
          <div className="text-lg font-black text-[#06110c] mt-0.5">{allocatedCount}</div>
        </div>
        <div className="p-3 rounded-2xl bg-white border border-[#D2DDD7]">
          <div className="text-[10px] font-bold text-[#546E7A] uppercase">Vacant</div>
          <div className="text-lg font-black text-[#171717] mt-0.5">{vacantCount}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <select
          value={selectedPropertyFilter}
          onChange={(e) => setSelectedPropertyFilter(e.target.value)}
          className="px-3 py-1.5 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] font-bold text-[#171717]"
        >
          <option value="ALL">All Properties ({scopedProperties.length})</option>
          {scopedProperties.map(p => (
            <option key={p.id} value={p.id}>{p.name} ({p.type})</option>
          ))}
        </select>

        <select
          value={selectedTypeFilter}
          onChange={(e) => setSelectedTypeFilter(e.target.value)}
          className="px-3 py-1.5 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] font-bold text-[#171717]"
        >
          <option value="ALL">All Vehicle Types</option>
          <option value="Bike / 2-Wheeler">Bike / 2-Wheeler</option>
          <option value="Car / 4-Wheeler">Car / 4-Wheeler</option>
          <option value="Heavy Vehicle / Truck">Heavy Vehicle / Truck</option>
          <option value="EV Charging">EV Charging</option>
        </select>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
          {error}
        </div>
      )}
      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
          {feedback}
        </div>
      )}

      {/* Slots Grid */}
      {isLoading ? (
        <div className="py-10 text-center text-xs text-[#546E7A]">Loading parking slots from SQLite...</div>
      ) : visibleSlots.length === 0 ? (
        <div className="p-10 text-center border border-dashed border-[#D2DDD7] rounded-2xl bg-[#F7F8F6] space-y-1.5">
          <Car className="h-8 w-8 text-[#D2DDD7] mx-auto" />
          <div className="text-xs font-bold text-[#171717]">No parking slots configured yet</div>
          <p className="text-[11px] text-[#546E7A] max-w-md mx-auto">
            Add parking capacity while creating a property, or click &ldquo;Add / Generate Slots&rdquo; above to create Bike, Car, or Heavy Vehicle slots and allocate them to tenants.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {visibleSlots.map(slot => {
            const propTenants = tenants.filter(t => t.propertyId === slot.propertyId && t.status !== 'Moved Out');
            const isAllocating = allocatingSlotId === slot.id;
            const isBusy = busySlotId === slot.id;

            return (
              <div
                key={slot.id}
                className={`p-4 rounded-2xl border space-y-2.5 transition ${
                  slot.status === 'Allocated'
                    ? 'bg-[#E8F0EC]/40 border-emerald-200'
                    : 'bg-white border-[#D2DDD7]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="h-8 w-8 rounded-xl bg-white border border-[#D2DDD7] flex items-center justify-center shrink-0">
                      {iconForType(slot.vehicleType)}
                    </div>
                    <div>
                      <div className="text-xs font-black text-[#171717]">{slot.slotNumber}</div>
                      <div className="text-[10px] font-semibold text-[#546E7A]">{slot.vehicleType}</div>
                    </div>
                  </div>

                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                    slot.status === 'Allocated'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}>
                    {slot.status}
                  </span>
                </div>

                <div className="text-[11px] text-[#546E7A] space-y-0.5">
                  <div>Property: <b className="text-[#171717]">{slot.propertyName || properties.find(p => p.id === slot.propertyId)?.name || slot.propertyId}</b></div>
                  <div>
                    Tariff:{' '}
                    <b className="text-[#171717]">
                      {slot.monthlyFee > 0 ? `₹${slot.monthlyFee.toLocaleString('en-IN')}/mo` : 'Included'}
                    </b>
                  </div>
                  {slot.status === 'Allocated' && (
                    <div className="text-emerald-800 font-semibold flex items-center gap-1 pt-0.5">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {slot.allocatedTenantName} {slot.allocatedUnitNumber ? `(Unit ${slot.allocatedUnitNumber})` : ''}
                      </span>
                    </div>
                  )}
                  {slot.notes && (
                    <div className="text-[10px] text-[#546E7A]">{slot.notes}</div>
                  )}
                </div>

                {/* Inline Allocate UI */}
                {isAllocating && (
                  <div className="p-2.5 rounded-xl bg-white border border-[#D2DDD7] space-y-2 text-xs">
                    <select
                      value={allocateTenantChoice}
                      onChange={(e) => setAllocateTenantChoice(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#F7F8F6] border border-[#D2DDD7] text-xs font-semibold"
                    >
                      <option value="">Select active tenant in this property...</option>
                      {propTenants.map(t => (
                        <option key={t.id} value={t.id}>
                          {t.name} — Unit {t.unitNumber}
                        </option>
                      ))}
                    </select>
                    {propTenants.length === 0 && (
                      <div className="text-[10px] text-amber-800">No active tenants assigned to this property yet.</div>
                    )}
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy || !allocateTenantChoice}
                        onClick={() => void handleAllocate(slot)}
                        className="flex-1 py-1.5 rounded-lg bg-[#06110c] text-white text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                      >
                        {isBusy ? 'Saving...' : 'Confirm Allocation'}
                      </button>
                      <button
                        type="button"
                        onClick={() => { setAllocatingSlotId(null); setAllocateTenantChoice(''); }}
                        className="px-2.5 py-1.5 rounded-lg bg-[#E8F0EC] text-[#06110c] text-[11px] font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {/* Action Row */}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#D2DDD7]">
                  {slot.status === 'Allocated' ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleRelease(slot)}
                      className="px-3 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-[11px] font-bold transition cursor-pointer disabled:opacity-50"
                    >
                      {isBusy ? 'Updating...' : 'Release Slot'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setAllocatingSlotId(slot.id);
                        setAllocateTenantChoice(propTenants[0]?.id || '');
                        setError('');
                      }}
                      className="px-3 py-1 rounded-lg bg-[#06110c] hover:bg-[#171717] text-white text-[11px] font-bold flex items-center gap-1 transition cursor-pointer"
                    >
                      <UserCheck className="h-3 w-3" />
                      <span>Allocate</span>
                    </button>
                  )}

                  {confirmDeleteId === slot.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDelete(slot.id)}
                        className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 rounded-lg bg-[#E8F0EC] text-[#06110c] text-[10px] font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(slot.id)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                      title="Delete Slot"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Bulk Generate Modal */}
      {isAddModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => { if (e.target === e.currentTarget) setIsAddModalOpen(false); }}
        >
          <div className="w-full max-w-md bg-white rounded-3xl p-6 border border-[#D2DDD7] shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#E0E0E0]">
              <h3 className="font-extrabold text-base text-[#171717]">Add / Generate Parking Slots</h3>
              <button onClick={() => setIsAddModalOpen(false)} className="text-[#546E7A] hover:text-[#171717] cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#E8F0EC] text-xs font-bold">
              <button
                type="button"
                onClick={() => setAddMode('SINGLE')}
                className={`py-1.5 rounded-lg transition cursor-pointer ${addMode === 'SINGLE' ? 'bg-[#06110c] text-white' : 'text-[#546E7A]'}`}
              >
                Single Slot
              </button>
              <button
                type="button"
                onClick={() => setAddMode('BULK')}
                className={`py-1.5 rounded-lg transition cursor-pointer ${addMode === 'BULK' ? 'bg-[#06110c] text-white' : 'text-[#546E7A]'}`}
              >
                Bulk Generate
              </button>
            </div>

            <form onSubmit={handleSaveSlots} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-[#171717] mb-1">Property</label>
                <select
                  required
                  value={formPropertyId}
                  onChange={(e) => { setFormPropertyId(e.target.value); setFormTenantId(''); }}
                  className="w-full px-3 py-2 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] font-bold"
                >
                  <option value="">Select property...</option>
                  {scopedProperties.map(p => (
                    <option key={p.id} value={p.id}>{p.name} ({p.type})</option>
                  ))}
                </select>
              </div>

              {addMode === 'SINGLE' ? (
                <>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-bold text-[#171717] mb-1">Slot / Bay Name</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. B-01, C-02, HV-01"
                        value={formSlotNumber}
                        onChange={(e) => setFormSlotNumber(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-[#D2DDD7] font-bold"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-[#171717] mb-1">Vehicle Type</label>
                      <select
                        value={formVehicleType}
                        onChange={(e) => setFormVehicleType(e.target.value as ParkingVehicleType)}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-[#D2DDD7] font-bold"
                      >
                        <option value="Bike / 2-Wheeler">Bike / 2-Wheeler</option>
                        <option value="Car / 4-Wheeler">Car / 4-Wheeler</option>
                        {selectedFormPropAllowsHeavy && (
                          <option value="Heavy Vehicle / Truck">Heavy Vehicle / Truck</option>
                        )}
                        <option value="EV Charging">EV Charging</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-[#171717] mb-1">Allocate to Tenant (Optional)</label>
                    <select
                      value={formTenantId}
                      onChange={(e) => setFormTenantId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#D2DDD7]"
                    >
                      <option value="">Keep Vacant (Allocate later)</option>
                      {tenantsForFormProp.map(t => (
                        <option key={t.id} value={t.id}>{t.name} — Unit {t.unitNumber}</option>
                      ))}
                    </select>
                  </div>
                </>
              ) : (
                <div className={`grid gap-2.5 ${selectedFormPropAllowsHeavy ? 'grid-cols-3' : 'grid-cols-2'}`}>
                  <div>
                    <label className="block font-bold text-[#171717] mb-1">Bike Slots</label>
                    <input
                      type="number"
                      min={0}
                      max={200}
                      value={bulkBike}
                      onChange={(e) => setBulkBike(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#D2DDD7] font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#171717] mb-1">Car Slots</label>
                    <input
                      type="number"
                      min={0}
                      max={200}
                      value={bulkCar}
                      onChange={(e) => setBulkCar(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#D2DDD7] font-bold"
                    />
                  </div>
                  {selectedFormPropAllowsHeavy && (
                    <div>
                      <label className="block font-bold text-[#171717] mb-1">Heavy / Truck</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={bulkHeavy}
                        onChange={(e) => setBulkHeavy(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-[#D2DDD7] font-bold"
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-[#171717] mb-1">Monthly Fee (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={formMonthlyFee}
                    onChange={(e) => setFormMonthlyFee(e.target.value)}
                    placeholder="0 = Included"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#D2DDD7] font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#171717] mb-1">Allocation Note</label>
                  <input
                    type="text"
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    placeholder="e.g. Basement 1"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#D2DDD7]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 rounded-full bg-[#06110c] hover:bg-[#171717] disabled:opacity-50 text-white font-bold text-xs transition cursor-pointer"
              >
                {isSubmitting ? 'Saving to Database...' : (addMode === 'BULK' ? 'Generate Slots in DB' : 'Save Parking Slot')}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
