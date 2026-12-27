'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useAppState } from '../../../context/AppStateContext';
import { Property, PropertyType, PropertyStatus, PGRoomConfigItem, RoomSharingType } from '../../../types';
import { computePropertyOccupancy } from '../../../lib/occupancy/calculator';
import {
  X,
  Building2,
  MapPin,
  Layers,
  IndianRupee,
  Trash2,
  Save,
  AlertTriangle,
  Upload,
  Image as ImageIcon,
  CheckCircle2,
  Sparkles,
  Plus
} from 'lucide-react';

const isPgPropertyType = (t?: string) => {
  const l = String(t || '').toLowerCase();
  return l.includes('pg') || l.includes('hostel') || l.includes('co-living') || l.includes('coliving') || l.includes('dorm') || l.includes('student housing') || l.includes('working-professional');
};

const bedsCountForSharing = (s?: string): number => {
  if (!s) return 2;
  const m = String(s).match(/(\d+)/);
  if (m) return Math.min(8, Math.max(1, parseInt(m[1], 10)));
  if (String(s).toLowerCase().includes('single')) return 1;
  return 2;
};

const stripLeadingZeros = (raw: string): string => {
  const cleaned = raw.replace(/[^\d]/g, '');
  if (cleaned === '') return '';
  return cleaned.replace(/^0+(?=\d)/, '');
};

const normalizeSharingOption = (s?: string): RoomSharingType => {
  const beds = bedsCountForSharing(s);
  if (beds === 1) return 'Single';
  if (beds === 2) return '2-Sharing';
  if (beds === 3) return '3-Sharing';
  if (beds === 4) return '4-Sharing';
  if (beds === 5) return '5-Sharing';
  return '6-Sharing';
};

const PRESET_PROPERTY_IMAGES = [
  { label: 'Beach Road Luxury', url: '/images/properties/beach-road.jpg' },
  { label: 'Serene Estate Villa', url: '/images/properties/estate-villa.jpg' },
  { label: 'Commercial Tech Park', url: '/images/properties/tech-park.jpg' },
  { label: 'Modern Highrise', url: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=800&q=80' },
  { label: 'Co-Living PG', url: 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=800&q=80' }
];

export default function EditPropertyModal() {
  const {
    isEditPropertyModalOpen,
    setIsEditPropertyModalOpen,
    propertyToEdit,
    setPropertyToEdit,
    updateProperty,
    deleteProperty,
    tenants,
    properties,
    pgRooms,
    pgBeds
  } = useAppState();

  const [formData, setFormData] = useState<Partial<Property>>({});
  const [unitDepositAmount, setUnitDepositAmount] = useState<number>(0);
  const [unitRowsDraft, setUnitRowsDraft] = useState<Array<{
    id?: string;
    unitNumber: string;
    floor: number;
    type: string;
    rentAmount: number;
    depositAmount: number;
    status?: string;
  }>>([]);
  const [pgRoomsDraft, setPgRoomsDraft] = useState<Array<PGRoomConfigItem & { id?: string; occupiedCount?: number }>>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isEditingPg = isPgPropertyType(formData.type || propertyToEdit?.type);

  const realOccupiedUnits = propertyToEdit
    ? computePropertyOccupancy(propertyToEdit, tenants).occupiedUnits
    : 0;

  useEffect(() => {
    if (propertyToEdit) {
      setFormData({
        name: propertyToEdit.name,
        type: propertyToEdit.type,
        portfolio: propertyToEdit.portfolio,
        address: propertyToEdit.address,
        city: propertyToEdit.city,
        state: propertyToEdit.state,
        pincode: propertyToEdit.pincode,
        totalUnits: propertyToEdit.totalUnits,
        occupiedUnits: realOccupiedUnits,
        expectedMonthlyRent: propertyToEdit.expectedMonthlyRent,
        maintenanceFee: propertyToEdit.maintenanceFee || 0,
        status: propertyToEdit.status,
        healthScore: propertyToEdit.healthScore,
        imageUrl: propertyToEdit.imageUrl || '/images/properties/beach-road.jpg'
      });
      const existingUnitDeposit = propertyToEdit.units?.[0]?.depositAmount;
      setUnitDepositAmount(
        existingUnitDeposit !== undefined && existingUnitDeposit !== null
          ? Number(existingUnitDeposit)
          : Math.round((Number(propertyToEdit.expectedMonthlyRent) || 0) / Math.max(1, Number(propertyToEdit.totalUnits) || 1)) * 2
      );
      setUnitRowsDraft(
        Array.isArray(propertyToEdit.units) && propertyToEdit.units.length > 0
          ? [...propertyToEdit.units]
              .sort((a, b) => (Number(a.floor) - Number(b.floor)) || String(a.unitNumber).localeCompare(String(b.unitNumber), undefined, { numeric: true }))
              .map(u => ({
                id: u.id,
                unitNumber: String(u.unitNumber || ''),
                floor: Math.max(1, Number(u.floor) || 1),
                type: String(u.type || propertyToEdit.type || 'Flat'),
                rentAmount: Number(u.rentAmount) || 0,
                depositAmount: Number(u.depositAmount) || 0,
                status: u.status || 'VACANT'
              }))
          : []
      );

      const existingRooms = pgRooms
        .filter(r => r.propertyId === propertyToEdit.id)
        .sort((a, b) => (a.floor - b.floor) || a.roomNumber.localeCompare(b.roomNumber, undefined, { numeric: true }));

      if (existingRooms.length > 0) {
        setPgRoomsDraft(
          existingRooms.map(r => {
            const rBeds = pgBeds.filter(b => b.roomId === r.id);
            const firstBed = rBeds[0];
            const bedCount = rBeds.length || bedsCountForSharing(r.sharingType);
            const rentPerBed = firstBed ? Number(firstBed.monthlyRent) || 0 : Math.round((Number(r.roomRentTotal) || 0) / Math.max(1, bedCount));
            const depositPerBed = firstBed ? Number(firstBed.deposit) || 0 : rentPerBed * 2;
            const occCount = rBeds.filter(b => String(b.status || '').toLowerCase() === 'occupied').length;
            return {
              id: r.id,
              roomNumber: r.roomNumber,
              floor: r.floor,
              sharingType: normalizeSharingOption(r.sharingType),
              rentPerBed,
              depositPerBed,
              ac: firstBed ? Boolean(firstBed.ac) : true,
              attachedBath: firstBed ? Boolean(firstBed.attachedBath) : true,
              foodIncluded: firstBed ? Boolean(firstBed.foodIncluded) : false,
              occupiedCount: occCount
            };
          })
        );
      } else {
        setPgRoomsDraft([]);
      }

      setConfirmDelete(false);
      setSaveError(null);
    }
  }, [propertyToEdit, realOccupiedUnits, pgRooms, pgBeds]);

  const draftTotalPgBeds = pgRoomsDraft.reduce((s, r) => s + bedsCountForSharing(r.sharingType), 0);
  const draftTotalPgRent = pgRoomsDraft.reduce((s, r) => s + bedsCountForSharing(r.sharingType) * (Number(r.rentPerBed) || 0), 0);

  const addEditPgRoom = () => {
    const last = pgRoomsDraft[pgRoomsDraft.length - 1];
    const nextFloor = last ? last.floor : 1;
    const sameFloorCount = pgRoomsDraft.filter(r => r.floor === nextFloor).length;
    const nextNum = `${nextFloor}${String(sameFloorCount + 1).padStart(2, '0')}`;
    const defaultRent = last ? last.rentPerBed : 6500;
    setPgRoomsDraft(prev => [
      ...prev,
      {
        roomNumber: nextNum,
        floor: nextFloor,
        sharingType: last ? last.sharingType : '2-Sharing',
        rentPerBed: defaultRent,
        depositPerBed: defaultRent * 2,
        ac: true,
        attachedBath: true,
        foodIncluded: last ? last.foodIncluded : false,
        occupiedCount: 0
      }
    ]);
  };

  const updateEditPgRoom = (idx: number, patch: Partial<PGRoomConfigItem>) => {
    setPgRoomsDraft(prev => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const removeEditPgRoom = (idx: number) => {
    const target = pgRoomsDraft[idx];
    if (target?.occupiedCount && target.occupiedCount > 0) {
      setSaveError(`Room ${target.roomNumber} has ${target.occupiedCount} occupied bed(s) and cannot be deleted while occupied.`);
      return;
    }
    setPgRoomsDraft(prev => prev.filter((_, i) => i !== idx));
  };

  if (!isEditPropertyModalOpen || !propertyToEdit) return null;

  const handleClose = () => {
    setIsEditPropertyModalOpen(false);
    setPropertyToEdit(null);
    setConfirmDelete(false);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        setFormData(prev => ({ ...prev, imageUrl: reader.result as string }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    const cleanName = formData.name?.trim() || '';
    if (cleanName.length < 3) {
      setSaveError('Property name is required (min 3 characters).');
      return;
    }

    const dupProp = properties.find(
      p =>
        p.id !== propertyToEdit.id &&
        (!propertyToEdit.ownerId || !p.ownerId || p.ownerId === propertyToEdit.ownerId) &&
        (p.name || '').trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (dupProp) {
      setSaveError(`Another property named "${cleanName}" already exists in your portfolio.`);
      return;
    }

    const usePgRooms = isEditingPg && pgRoomsDraft.length > 0;
    if (usePgRooms) {
      const invalidRoom = pgRoomsDraft.find(r => !String(r.roomNumber || '').trim() || Number(r.rentPerBed) <= 0);
      if (invalidRoom) {
        setSaveError('Every PG room must have a valid Room # and Rent/Bed greater than ₹0.');
        return;
      }
    }

    const useCustomUnits = !isEditingPg && unitRowsDraft.length > 0;
    const safeTotalUnits = usePgRooms
      ? Math.max(1, draftTotalPgBeds)
      : useCustomUnits
      ? unitRowsDraft.length
      : (Number(formData.totalUnits) || 1);
    const safeExpectedRent = usePgRooms
      ? Math.max(0, draftTotalPgRent)
      : useCustomUnits
      ? unitRowsDraft.reduce((s, u) => s + (Number(u.rentAmount) || 0), 0)
      : (Number(formData.expectedMonthlyRent) || 0);
    const autoOccupiedUnits = Math.min(safeTotalUnits, realOccupiedUnits);

    setIsSaving(true);
    try {
      const result = await updateProperty(propertyToEdit.id, {
        ...formData,
        name: cleanName,
        totalUnits: safeTotalUnits,
        occupiedUnits: autoOccupiedUnits,
        expectedMonthlyRent: safeExpectedRent,
        maintenanceFee: Math.max(0, Number(formData.maintenanceFee) || 0),
        healthScore: Number(formData.healthScore) || 90,
        imageUrl: formData.imageUrl || propertyToEdit.imageUrl,
        ...(usePgRooms
          ? {
              pgRoomsConfig: pgRoomsDraft.map(({ occupiedCount, ...r }) => r)
            }
          : useCustomUnits
          ? {
              units: unitRowsDraft as any,
              defaultUnitDeposit: Math.max(0, Number(unitDepositAmount) || 0)
            }
          : {
              defaultUnitDeposit: Math.max(0, Number(unitDepositAmount) || 0)
            })
      });

      if (!result?.success) {
        setSaveError(result?.error || 'Failed to update property.');
        return;
      }

      handleClose();
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    setSaveError(null);
    const result = await deleteProperty(propertyToEdit.id);
    if (!result?.success) {
      setSaveError(result?.error || 'Failed to remove property.');
      return;
    }
    handleClose();
  };

  const propertyTypes: PropertyType[] = [
    'Flat',
    'Apartment',
    'PG',
    'Hostel',
    'Co-living',
    'Commercial',
    'Commercial Building',
    'Office',
    'Warehouse',
    'Industrial Property',
    'Studio',
    'Duplex',
    'Shop',
    'Retail Space'
    // Phase 2: 'Farmhouse', 'Villa', 'Independent House', 'Holiday Home', 'Villa Estate' temporarily hidden
  ];

  const propertyStatuses: PropertyStatus[] = [
    'ACTIVE',
    'OCCUPIED',
    'PARTIALLY_OCCUPIED',
    'VACANT',
    'LISTED',
    'UNDER_MAINTENANCE'
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto font-sans">
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl border border-[#D2DDD7] shadow-2xl max-w-2xl w-full overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Header */}
        <div className="p-5 sm:p-6 bg-gradient-to-r from-[#171717] to-[#171717] text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-white/10 flex items-center justify-center text-teal-300">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-teal-400/20 text-teal-300 border border-teal-400/30">
                  Edit Property
                </span>
                <span className="text-xs text-slate-300 truncate max-w-[200px]">{propertyToEdit.portfolio}</span>
              </div>
              <h2 className="text-base sm:text-lg font-black tracking-tight text-white mt-0.5">
                {formData.name || propertyToEdit.name}
              </h2>
            </div>
          </div>

          <button
            onClick={handleClose}
            className="h-8 w-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSave} className="p-5 sm:p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {saveError && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{saveError}</span>
            </div>
          )}

          {/* Property Picture & Cover Section */}
          <div className="p-3.5 rounded-2xl bg-[#ffffff] border border-[#D2DDD7] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold text-[#171717] flex items-center gap-1.5 uppercase tracking-wider">
                <ImageIcon className="h-3.5 w-3.5 text-emerald-600" />
                <span>Property Cover Picture</span>
              </span>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-1 rounded-xl bg-white border border-slate-300 hover:border-[#171717] text-slate-700 font-bold text-xs flex items-center gap-1.5 transition shadow-sm"
              >
                <Upload className="h-3.5 w-3.5 text-[#171717]" />
                <span>Upload New Photo</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleFileUpload}
              />
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3">
              <div className="relative h-20 w-32 rounded-xl overflow-hidden border border-slate-300 bg-slate-100 shrink-0 shadow-inner">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={formData.imageUrl || propertyToEdit.imageUrl || '/images/properties/beach-road.jpg'}
                  alt={formData.name || 'Property'}
                  onError={(e) => {
                    const target = e.currentTarget as HTMLImageElement;
                    if (!target.src.includes('/images/properties/beach-road.jpg')) {
                      target.src = '/images/properties/beach-road.jpg';
                    }
                  }}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="flex-1 w-full space-y-2">
                <input
                  type="text"
                  value={formData.imageUrl || ''}
                  onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
                  placeholder="Or paste an image URL..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#171717] bg-white"
                />

                {/* Preset image pills */}
                <div className="flex flex-wrap gap-1.5 items-center">
                  <span className="text-[10px] text-slate-400 font-bold">Presets:</span>
                  {PRESET_PROPERTY_IMAGES.map((img) => (
                    <button
                      key={img.label}
                      type="button"
                      onClick={() => setFormData({ ...formData, imageUrl: img.url })}
                      className={`text-[10px] px-2 py-0.5 rounded-lg border font-semibold transition ${formData.imageUrl === img.url
                          ? 'bg-[#171717] text-white border-[#171717]'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                    >
                      {img.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Property Name & Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Property / Building Name *
              </label>
              <input
                type="text"
                required
                value={formData.name || ''}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold focus:outline-none focus:border-[#171717] focus:ring-1 focus:ring-[#06110c]"
                placeholder="e.g. Beach Road Luxury Apartments"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Asset Universe Type *
              </label>
              <select
                value={formData.type || 'Apartment'}
                onChange={(e) => setFormData({ ...formData, type: e.target.value as PropertyType })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold focus:outline-none focus:border-[#171717] focus:ring-1 focus:ring-[#06110c] bg-white"
              >
                {propertyTypes.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Portfolio & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Portfolio Group
              </label>
              <input
                type="text"
                value={formData.portfolio || ''}
                onChange={(e) => setFormData({ ...formData, portfolio: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold focus:outline-none focus:border-[#171717] focus:ring-1 focus:ring-[#06110c]"
                placeholder="e.g. Kozhikode Coastal"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Operational Status
              </label>
              <select
                value={formData.status || 'ACTIVE'}
                onChange={(e) => setFormData({ ...formData, status: e.target.value as PropertyStatus })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold focus:outline-none focus:border-[#171717] focus:ring-1 focus:ring-[#06110c] bg-white"
              >
                {propertyStatuses.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Location Fields */}
          <div className="p-3.5 rounded-2xl bg-[#ffffff] border border-[#D2DDD7] space-y-3">
            <span className="text-[11px] font-extrabold text-[#171717] flex items-center gap-1.5 uppercase tracking-wider">
              <MapPin className="h-3.5 w-3.5 text-emerald-600" />
              <span>Location Details</span>
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-3">
                <input
                  type="text"
                  value={formData.address || ''}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#171717] bg-white"
                  placeholder="Street / Area Address"
                />
              </div>
              <div>
                <input
                  type="text"
                  value={formData.city || ''}
                  onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#171717] bg-white"
                  placeholder="City"
                />
              </div>
              <div>
                <input
                  type="text"
                  value={formData.state || ''}
                  onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#171717] bg-white"
                  placeholder="State"
                />
              </div>
              <div>
                <input
                  type="text"
                  value={formData.pincode || ''}
                  onChange={(e) => setFormData({ ...formData, pincode: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#171717] bg-white"
                  placeholder="Pincode"
                />
              </div>
            </div>
          </div>

          {/* Financials & Capacity */}
          <div className="p-3.5 rounded-2xl bg-[#ffffff] border border-[#D2DDD7] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold text-[#171717] flex items-center gap-1.5 uppercase tracking-wider">
                <Layers className="h-3.5 w-3.5 text-teal-600" />
                <span>Units &amp; Revenue Metrics</span>
              </span>
              {isEditingPg && (
                <button
                  type="button"
                  onClick={addEditPgRoom}
                  className="px-2.5 py-1 rounded-xl bg-[#06110c] hover:bg-[#171717] text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer transition"
                >
                  <Plus className="h-3 w-3" />
                  <span>Add Room</span>
                </button>
              )}
            </div>

            {isEditingPg && pgRoomsDraft.length > 0 ? (
              <div className="space-y-3">
                {/* Auto-calculated summary row */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="p-2.5 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7]">
                    <span className="block text-[10px] font-bold text-slate-600">Expected Monthly Rent</span>
                    <span className="text-sm font-black text-[#06110c] font-tabular">
                      ₹{draftTotalPgRent.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7]">
                    <span className="block text-[10px] font-bold text-slate-600">Total Rooms / Beds</span>
                    <span className="text-sm font-black text-[#06110c] font-tabular">
                      {pgRoomsDraft.length} Rooms • {draftTotalPgBeds} Beds
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#E8F0EC]/60 border border-slate-200">
                    <span className="block text-[10px] font-bold text-slate-600">Occupied Units (Auto)</span>
                    <span className="text-sm font-black text-slate-900 font-tabular">
                      {realOccupiedUnits} of {draftTotalPgBeds}
                    </span>
                  </div>
                </div>

                {/* Sharing breakdown pills */}
                <div className="flex flex-wrap gap-1.5 text-[10px]">
                  {Object.entries(
                    pgRoomsDraft.reduce<Record<string, number>>((acc, r) => {
                      acc[r.sharingType] = (acc[r.sharingType] || 0) + 1;
                      return acc;
                    }, {})
                  ).map(([tier, cnt]) => (
                    <span key={tier} className="px-2 py-0.5 rounded-md bg-white border border-[#D2DDD7] font-bold text-[#171717]">
                      {cnt}× {tier}
                    </span>
                  ))}
                </div>

                {/* Room-by-Room Editable Table */}
                <div className="overflow-x-auto max-h-64 border border-[#D2DDD7] rounded-xl">
                  <table className="w-full text-[11px] text-left">
                    <thead className="bg-[#F7F8F6] text-[#546E7A] uppercase text-[9px] sticky top-0 border-b border-[#D2DDD7]">
                      <tr>
                        <th className="py-2 px-2">Room #</th>
                        <th className="py-2 px-2">Floor</th>
                        <th className="py-2 px-2">Sharing</th>
                        <th className="py-2 px-2">Rent/Bed (₹)</th>
                        <th className="py-2 px-2">Deposit/Bed (₹)</th>
                        <th className="py-2 px-2 text-center">AC</th>
                        <th className="py-2 px-2 text-right"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E0E0E0] bg-white">
                      {pgRoomsDraft.map((room, idx) => (
                        <tr key={room.id || idx} className="hover:bg-[#F7F8F6]">
                          <td className="py-1.5 px-2">
                            <input
                              type="text"
                              value={room.roomNumber}
                              onChange={(e) => updateEditPgRoom(idx, { roomNumber: e.target.value })}
                              className="w-16 px-2 py-1 rounded-lg border border-[#D2DDD7] font-bold text-[#171717] text-[11px]"
                            />
                          </td>
                          <td className="py-1.5 px-2">
                            <input
                              type="text"
                              inputMode="numeric"
                              value={room.floor ? String(room.floor) : ''}
                              onChange={(e) => {
                                const clean = stripLeadingZeros(e.target.value);
                                updateEditPgRoom(idx, { floor: clean === '' ? 0 : Math.min(30, parseInt(clean, 10) || 1) });
                              }}
                              onBlur={() => {
                                if (!room.floor || room.floor < 1) updateEditPgRoom(idx, { floor: 1 });
                              }}
                              className="w-12 px-1.5 py-1 rounded-lg border border-[#D2DDD7] font-bold text-[#171717] text-[11px]"
                            />
                          </td>
                          <td className="py-1.5 px-2">
                            <select
                              value={room.sharingType}
                              onChange={(e) => updateEditPgRoom(idx, { sharingType: e.target.value as RoomSharingType })}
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
                            <input
                              type="text"
                              inputMode="numeric"
                              placeholder="e.g. 6500"
                              value={room.rentPerBed === 0 ? '' : String(room.rentPerBed)}
                              onChange={(e) => {
                                const clean = stripLeadingZeros(e.target.value);
                                updateEditPgRoom(idx, { rentPerBed: clean === '' ? 0 : Number(clean) || 0 });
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
                                const clean = stripLeadingZeros(e.target.value);
                                updateEditPgRoom(idx, { depositPerBed: clean === '' ? 0 : Number(clean) || 0 });
                              }}
                              className="w-20 px-2 py-1 rounded-lg border border-[#D2DDD7] font-bold text-[#171717] text-[11px]"
                            />
                          </td>
                          <td className="py-1.5 px-2 text-center">
                            <input
                              type="checkbox"
                              checked={Boolean(room.ac)}
                              onChange={(e) => updateEditPgRoom(idx, { ac: e.target.checked })}
                              className="accent-[#06110c] cursor-pointer"
                            />
                          </td>
                          <td className="py-1.5 px-2 text-right">
                            <button
                              type="button"
                              onClick={() => removeEditPgRoom(idx)}
                              className="p-1 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer disabled:opacity-40"
                              title={room.occupiedCount ? `${room.occupiedCount} bed(s) occupied` : 'Remove room'}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">
                    Expected Monthly Rent (₹)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs">₹</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={formData.expectedMonthlyRent === 0 || formData.expectedMonthlyRent === undefined ? '' : String(formData.expectedMonthlyRent)}
                      onChange={(e) => {
                        const clean = stripLeadingZeros(e.target.value);
                        setFormData({ ...formData, expectedMonthlyRent: clean === '' ? 0 : Number(clean) });
                      }}
                      placeholder="e.g. 30000"
                      className="w-full pl-7 pr-3 py-2 rounded-xl border border-slate-200 text-xs font-black focus:outline-none focus:border-[#171717] bg-white"
                    />
                  </div>
                  {(Number(formData.totalUnits) || 1) > 1 && (Number(formData.expectedMonthlyRent) || 0) > 0 && (
                    <span className="text-[9px] font-bold text-[#546E7A] mt-0.5 block">
                      ₹{Math.round((Number(formData.expectedMonthlyRent) || 0) / Math.max(1, Number(formData.totalUnits) || 1)).toLocaleString('en-IN')}/unit × {Number(formData.totalUnits)}
                    </span>
                  )}
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">
                    Security Deposit / Unit (₹)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs">₹</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={unitDepositAmount === 0 ? '' : String(unitDepositAmount)}
                      onChange={(e) => {
                        const clean = stripLeadingZeros(e.target.value);
                        setUnitDepositAmount(clean === '' ? 0 : Number(clean));
                      }}
                      placeholder="e.g. 50000"
                      className="w-full pl-7 pr-3 py-2 rounded-xl border border-slate-200 text-xs font-bold focus:outline-none focus:border-[#171717] bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">
                    Monthly Maintenance (₹)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs">₹</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={!formData.maintenanceFee ? '' : String(formData.maintenanceFee)}
                      onChange={(e) => {
                        const clean = stripLeadingZeros(e.target.value);
                        setFormData({ ...formData, maintenanceFee: clean === '' ? 0 : Number(clean) });
                      }}
                      placeholder="e.g. 1000"
                      className="w-full pl-7 pr-3 py-2 rounded-xl border border-slate-200 text-xs font-bold focus:outline-none focus:border-[#171717] bg-white"
                    />
                  </div>
                  {(Number(formData.maintenanceFee) || 0) > 0 && (
                    <span className="text-[9px] font-bold text-emerald-700 mt-0.5 block">
                      Total: ₹{((Number(formData.expectedMonthlyRent) || 0) + (Number(formData.maintenanceFee) || 0)).toLocaleString('en-IN')}/mo
                    </span>
                  )}
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-1">
                    Total Units / Suites / Bays
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={formData.totalUnits === 0 || formData.totalUnits === undefined ? '' : String(formData.totalUnits)}
                    onChange={(e) => {
                      const clean = stripLeadingZeros(e.target.value);
                      setFormData({ ...formData, totalUnits: clean === '' ? 0 : Number(clean) });
                    }}
                    placeholder="e.g. 1"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold focus:outline-none focus:border-[#171717] bg-white"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-[10px] font-bold text-slate-500">
                      Occupied Units
                    </label>
                    <span className="text-[9px] font-extrabold text-[#06110c] bg-[#E8F0EC] px-2 py-0.5 rounded border border-[#D2DDD7] whitespace-nowrap">
                      Auto-Calculated
                    </span>
                  </div>
                  <div className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-[#E8F0EC]/60 text-slate-800 flex items-center justify-between gap-2">
                    <span className="whitespace-nowrap">{realOccupiedUnits} / {formData.totalUnits || 1} Occupied</span>
                    <span className="text-[10px] text-slate-500 font-medium whitespace-nowrap">
                      {realOccupiedUnits} active resident{realOccupiedUnits === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Floor-Wise Unit Editor for Residential & Commercial Properties */}
            {!isEditingPg && (() => {
              const floorsMap = new Map<number, Array<{ row: typeof unitRowsDraft[number]; idx: number }>>();
              unitRowsDraft.forEach((row, idx) => {
                const f = Math.max(1, Number(row.floor) || 1);
                if (!floorsMap.has(f)) floorsMap.set(f, []);
                floorsMap.get(f)!.push({ row, idx });
              });
              const sortedFloors = Array.from(floorsMap.entries()).sort((a, b) => a[0] - b[0]);

              return (
                <div className="pt-3 border-t border-slate-200 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-black text-[#171717]">Floor-Wise Rooms / Units Editor ({unitRowsDraft.length})</h4>
                      <p className="text-[10px] text-slate-500">Edit each unit&apos;s room number, floor, BHK/type, rent, and deposit individually.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const last = unitRowsDraft[unitRowsDraft.length - 1];
                        const nextFloor = last ? last.floor : 1;
                        const countOnFloor = unitRowsDraft.filter(r => r.floor === nextFloor).length;
                        setUnitRowsDraft(prev => [
                          ...prev,
                          {
                            unitNumber: `${nextFloor}${String(countOnFloor + 1).padStart(2, '0')}`,
                            floor: nextFloor,
                            type: last ? last.type : String(formData.type || '2 BHK'),
                            rentAmount: last ? last.rentAmount : 0,
                            depositAmount: last ? last.depositAmount : 0,
                            status: 'VACANT'
                          }
                        ]);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[#06110c] text-white text-[11px] font-bold shrink-0 cursor-pointer"
                    >
                      + Add Unit
                    </button>
                  </div>

                  {sortedFloors.length === 0 ? (
                    <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-[11px] text-slate-500">
                      No individual rooms configured yet. Click &ldquo;+ Add Unit&rdquo; above to add rooms floor-wise.
                    </div>
                  ) : (
                    <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                      {sortedFloors.map(([floorNum, entries]) => (
                        <div key={`edit-floor-${floorNum}`} className="p-3 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7] space-y-2">
                          <div className="flex items-center justify-between text-[11px] font-black text-[#06110c]">
                            <span>Floor {floorNum}</span>
                            <span className="text-[10px] font-bold text-[#546E7A]">{entries.length} unit(s)</span>
                          </div>
                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-[11px] min-w-[540px]">
                              <thead className="text-[9px] uppercase text-[#546E7A] border-b border-[#D2DDD7]">
                                <tr>
                                  <th className="py-1 pr-1.5">Unit #</th>
                                  <th className="py-1 px-1.5">Floor</th>
                                  <th className="py-1 px-1.5">Type / BHK</th>
                                  <th className="py-1 px-1.5">Rent (₹)</th>
                                  <th className="py-1 px-1.5">Deposit (₹)</th>
                                  <th className="py-1 pl-1.5 text-right">Del</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#E8F0EC]">
                                {entries.map(({ row, idx }) => (
                                  <tr key={row.id || `unit-row-${idx}`}>
                                    <td className="py-1.5 pr-1.5">
                                      <input
                                        type="text"
                                        value={row.unitNumber}
                                        onChange={e => setUnitRowsDraft(prev => prev.map((r, i) => i === idx ? { ...r, unitNumber: e.target.value } : r))}
                                        className="w-20 px-2 py-1 rounded-lg border border-[#D2DDD7] bg-white font-bold"
                                      />
                                    </td>
                                    <td className="py-1.5 px-1.5">
                                      <input
                                        type="number"
                                        min={1}
                                        value={row.floor}
                                        onChange={e => setUnitRowsDraft(prev => prev.map((r, i) => i === idx ? { ...r, floor: Math.max(1, Number(e.target.value) || 1) } : r))}
                                        className="w-14 px-2 py-1 rounded-lg border border-[#D2DDD7] bg-white font-bold"
                                      />
                                    </td>
                                    <td className="py-1.5 px-1.5">
                                      <select
                                        value={row.type}
                                        onChange={e => setUnitRowsDraft(prev => prev.map((r, i) => i === idx ? { ...r, type: e.target.value } : r))}
                                        className="w-36 px-2 py-1 rounded-lg border border-[#D2DDD7] bg-white font-bold"
                                      >
                                        <option value={row.type}>{row.type}</option>
                                        <option value="1 BHK">1 BHK</option>
                                        <option value="2 BHK">2 BHK</option>
                                        <option value="3 BHK">3 BHK</option>
                                        <option value="4 BHK">4 BHK</option>
                                        <option value="4 BHK Penthouse">4 BHK Penthouse</option>
                                        <option value="Studio">Studio</option>
                                        <option value="Penthouse">Penthouse</option>
                                        <option value="Office Suite">Office Suite</option>
                                        <option value="Shop / Retail">Shop / Retail</option>
                                        <option value="Warehouse Bay">Warehouse Bay</option>
                                      </select>
                                    </td>
                                    <td className="py-1.5 px-1.5">
                                      <input
                                        type="text"
                                        inputMode="numeric"
                                        value={row.rentAmount === 0 ? '' : String(row.rentAmount)}
                                        onChange={e => {
                                          const clean = stripLeadingZeros(e.target.value);
                                          setUnitRowsDraft(prev => prev.map((r, i) => i === idx ? { ...r, rentAmount: clean === '' ? 0 : Number(clean) } : r));
                                        }}
                                        className="w-20 px-2 py-1 rounded-lg border border-[#D2DDD7] bg-white font-bold"
                                      />
                                    </td>
                                    <td className="py-1.5 px-1.5">
                                      <input
                                        type="text"
                                        inputMode="numeric"
                                        value={row.depositAmount === 0 ? '' : String(row.depositAmount)}
                                        onChange={e => {
                                          const clean = stripLeadingZeros(e.target.value);
                                          setUnitRowsDraft(prev => prev.map((r, i) => i === idx ? { ...r, depositAmount: clean === '' ? 0 : Number(clean) } : r));
                                        }}
                                        className="w-20 px-2 py-1 rounded-lg border border-[#D2DDD7] bg-white font-bold"
                                      />
                                    </td>
                                    <td className="py-1.5 pl-1.5 text-right">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (String(row.status || '').toUpperCase() === 'OCCUPIED') {
                                            setSaveError(`Unit ${row.unitNumber} is currently occupied and cannot be deleted.`);
                                            return;
                                          }
                                          setUnitRowsDraft(prev => prev.filter((_, i) => i !== idx));
                                        }}
                                        className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                                        title="Remove unit"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Delete Danger Zone */}
          {confirmDelete ? (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 space-y-2.5 text-xs text-rose-900 animate-in fade-in">
              <div className="flex items-center gap-2 font-black text-rose-700">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>Confirm Property Removal</span>
              </div>
              <p className="text-[11px] text-rose-700">
                Are you sure you want to permanently remove <strong>{propertyToEdit.name}</strong>? All unit configurations and revenue associations in this session will be deleted.
              </p>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleDelete}
                  className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs transition"
                >
                  Yes, Remove Property
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-3 py-1.5 rounded-xl bg-white border border-rose-200 text-slate-700 font-bold text-xs hover:bg-slate-50 transition"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="flex justify-between items-center pt-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="text-xs text-rose-600 hover:text-rose-700 font-bold flex items-center gap-1.5 py-1 px-2 rounded-lg hover:bg-rose-50 transition"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Remove Property</span>
              </button>
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2.5 rounded-xl bg-[#171717] hover:bg-[#171717] text-white text-xs font-black shadow-lg shadow-[#171717]/20 flex items-center gap-2 transition hover:scale-[1.02] active:scale-95 disabled:opacity-60 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
