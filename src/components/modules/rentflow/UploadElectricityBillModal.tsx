'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useAppState } from '../../../context/AppStateContext';
import { isPgPropertyType } from '../../../lib/occupancy/calculator';
import { 
  Zap, 
  UploadCloud, 
  FileText, 
  X, 
  Send, 
  Building2, 
  Users,
  Trash2,
  Check,
  Loader2,
  Sparkles,
  AlertCircle
} from 'lucide-react';
import { ElectricityBill } from '../../../types';

interface UploadElectricityBillModalProps {
  isOpen: boolean;
  onClose: () => void;
  preselectedUnit?: string | null;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(monthKey: string): string {
  const match = monthKey.match(/^(\d{4})-(\d{2})$/);
  if (!match) return monthKey;
  const idx = Number(match[2]) - 1;
  return `${MONTH_NAMES[idx] || match[2]} ${match[1]}`;
}

function formatDisplayDate(isoDate: string): string {
  if (!isoDate) return '';
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function getDefaultDueDate(): string {
  const now = new Date();
  const due = new Date(now.getFullYear(), now.getMonth(), Math.min(20, now.getDate() + 10));
  return due.toISOString().split('T')[0];
}

export default function UploadElectricityBillModal({
  isOpen,
  onClose,
  preselectedUnit
}: UploadElectricityBillModalProps) {
  const { 
    currentUser,
    activeRole,
    properties, 
    tenants, 
    electricityBills,
    addElectricityBill, 
    addNotification 
  } = useAppState();

  const getToken = () => {
    if (typeof window === 'undefined') return null;
    return sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token');
  };

  // Group active NON-PG tenants by propertyId + unitNumber so every roommate in the room receives the bill
  const roomOptions = useMemo(() => {
    const ownerProps = activeRole === 'admin'
      ? properties
      : properties.filter(p => p.ownerId === currentUser?.id);
    const nonPgPropIds = new Set(ownerProps.filter(p => !isPgPropertyType(p.type)).map(p => p.id));

    const activeTenants = tenants.filter(t => t.status !== 'Moved Out' && nonPgPropIds.has(t.propertyId));
    const groups = new Map<string, {
      key: string;
      propertyId: string;
      propertyName: string;
      unitNumber: string;
      meterNumber: string;
      tenants: typeof activeTenants;
      primaryTenantId: string;
    }>();

    for (const t of activeTenants) {
      const unitNum = (t.unitNumber || '').trim();
      if (!unitNum) continue;
      const key = `${t.propertyId}::${unitNum.toLowerCase()}`;
      const existing = groups.get(key);
      if (existing) {
        existing.tenants.push(t);
      } else {
        const prop = properties.find(p => p.id === t.propertyId);
        groups.set(key, {
          key,
          propertyId: t.propertyId,
          propertyName: prop?.name || t.propertyName || 'Property',
          unitNumber: unitNum,
          meterNumber: `MTR-${unitNum.replace(/\s+/g, '-')}`,
          tenants: [t],
          primaryTenantId: t.id
        });
      }
    }

    return Array.from(groups.values());
  }, [activeRole, currentUser?.id, properties, tenants]);

  const [selectedRoomKey, setSelectedRoomKey] = useState<string>('');
  const [discom, setDiscom] = useState('BESCOM Bangalore');
  const [meterNumber, setMeterNumber] = useState('');
  const [billingMonthKey, setBillingMonthKey] = useState<string>(getCurrentMonthKey());
  const [previousReading, setPreviousReading] = useState<number>(0);
  const [prevReadingSource, setPrevReadingSource] = useState<string>('');
  const [currentReading, setCurrentReading] = useState<number>(0);
  const [ratePerUnit, setRatePerUnit] = useState<number>(8.5);
  const [fixedCharges, setFixedCharges] = useState<number>(150);
  const [dueDateIso, setDueDateIso] = useState<string>(getDefaultDueDate());
  const [notes, setNotes] = useState('');
  const [uploadedFile, setUploadedFile] = useState<{
    name: string;
    size: string;
    mimeType?: string;
    dataUrl?: string;
  } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [parseStatus, setParseStatus] = useState<{ type: 'success' | 'info' | 'error'; message: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // Auto-fetch previous reading & meter number from the latest saved DB bill for a room
  const fetchPreviousBillInfo = (room: (typeof roomOptions)[number] | undefined) => {
    if (!room) return;
    const priorBills = electricityBills
      .filter(b => b.propertyId === room.propertyId && (b.unitNumber || '').trim().toLowerCase() === room.unitNumber.toLowerCase())
      .sort((a, b) => {
        const ka = a.billingMonthKey || a.uploadedAt || '';
        const kb = b.billingMonthKey || b.uploadedAt || '';
        return kb.localeCompare(ka);
      });

    if (priorBills.length > 0) {
      const latest = priorBills[0];
      setPreviousReading(Number(latest.currentReading) || 0);
      setPrevReadingSource(`Auto-fetched from ${latest.billingMonth} bill (${latest.currentReading} kWh)`);
      if (latest.meterNumber) setMeterNumber(latest.meterNumber);
      if (latest.discom) setDiscom(latest.discom);
      if (latest.ratePerUnit > 0) setRatePerUnit(latest.ratePerUnit);
      if (latest.fixedCharges >= 0) setFixedCharges(latest.fixedCharges);
    } else {
      setPreviousReading(0);
      setPrevReadingSource('No previous bill found for this unit — enter opening reading');
      setMeterNumber(room.meterNumber);
    }
  };

  // Sync room selection when modal opens
  useEffect(() => {
    if (!isOpen) return;
    setSubmitError('');
    setParseStatus(null);
    setUploadedFile(null);
    setNotes('');
    setCurrentReading(0);

    if (roomOptions.length === 0) {
      setSelectedRoomKey('');
      return;
    }

    let initial = roomOptions[0];
    if (preselectedUnit) {
      const found = roomOptions.find(r => r.unitNumber.toLowerCase() === preselectedUnit.trim().toLowerCase());
      if (found) initial = found;
    }
    setSelectedRoomKey(initial.key);
    fetchPreviousBillInfo(initial);
  }, [isOpen, preselectedUnit, roomOptions.length]);

  const selectedRoom = roomOptions.find(r => r.key === selectedRoomKey) || roomOptions[0];

  const handleRoomChange = (newKey: string) => {
    setSelectedRoomKey(newKey);
    const matched = roomOptions.find(r => r.key === newKey);
    fetchPreviousBillInfo(matched);
    setCurrentReading(0);
    setSubmitError('');
  };

  const processRealBillFile = async (file: File) => {
    setParseStatus(null);
    setSubmitError('');
    setIsParsing(true);

    try {
      const formData = new FormData();
      formData.append('file', file);
      const token = getToken();
      const res = await fetch('/api/bills/parse', {
        method: 'POST',
        headers: token ? { 'Authorization': `Bearer ${token}` } : undefined,
        body: formData
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setUploadedFile({ name: file.name, size: `${(file.size / 1024).toFixed(1)} KB`, mimeType: file.type });
        setParseStatus({ type: 'error', message: json.error || 'Could not auto-read this file. Please enter readings manually.' });
        return;
      }

      setUploadedFile({
        name: json.fileName || file.name,
        size: json.fileSize || `${(file.size / 1024).toFixed(1)} KB`,
        mimeType: json.mimeType || file.type,
        dataUrl: json.fileDataUrl
      });

      const ext = json.extracted || {};
      if (ext.discom) setDiscom(ext.discom);
      if (ext.billingMonthKey) setBillingMonthKey(ext.billingMonthKey);
      if (ext.meterNumber) setMeterNumber(ext.meterNumber);
      if (ext.previousReading !== undefined) {
        setPreviousReading(Number(ext.previousReading));
        setPrevReadingSource(`Extracted from ${file.name}`);
      }
      if (ext.currentReading !== undefined) {
        setCurrentReading(Number(ext.currentReading));
      }
      if (ext.ratePerUnit !== undefined) setRatePerUnit(Number(ext.ratePerUnit));
      if (ext.fixedCharges !== undefined) setFixedCharges(Number(ext.fixedCharges));
      if (ext.dueDate) setDueDateIso(ext.dueDate);

      setParseStatus({
        type: Array.isArray(json.detectedFields) && json.detectedFields.length > 0 ? 'success' : 'info',
        message: json.message || `${file.name} attached.`
      });
    } catch (err) {
      setUploadedFile({ name: file.name, size: `${(file.size / 1024).toFixed(1)} KB`, mimeType: file.type });
      setParseStatus({ type: 'info', message: `${file.name} attached. Please enter/verify readings below.` });
    } finally {
      setIsParsing(false);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      void processRealBillFile(e.target.files[0]);
    }
    e.target.value = '';
  };

  const unitsConsumed = Math.max(0, Number(currentReading) - Number(previousReading));
  const totalAmount = Math.round(unitsConsumed * Number(ratePerUnit) + Number(fixedCharges));
  const roommateNames = selectedRoom ? selectedRoom.tenants.map(t => t.name) : [];

  const handleSubmit = async (sendWhatsApp: boolean) => {
    setSubmitError('');
    if (!selectedRoom) {
      setSubmitError('Please select a room/unit with at least one active tenant.');
      return;
    }
    if (!billingMonthKey) {
      setSubmitError('Please choose a billing month.');
      return;
    }
    if (Number(currentReading) < Number(previousReading)) {
      setSubmitError(`Current reading (${currentReading}) cannot be less than previous reading (${previousReading}).`);
      return;
    }

    const billingMonthLabel = formatMonthLabel(billingMonthKey);
    const displayDueDate = formatDisplayDate(dueDateIso) || dueDateIso;

    const newBill: ElectricityBill = {
      id: `eb-${Date.now()}`,
      propertyId: selectedRoom.propertyId,
      propertyName: selectedRoom.propertyName,
      unitNumber: selectedRoom.unitNumber,
      tenantId: selectedRoom.primaryTenantId,
      tenantName: roommateNames.join(', '),
      meterNumber: meterNumber || selectedRoom.meterNumber,
      billingMonth: billingMonthLabel,
      billingMonthKey,
      previousReading: Number(previousReading),
      currentReading: Number(currentReading),
      unitsConsumed,
      ratePerUnit: Number(ratePerUnit),
      fixedCharges: Number(fixedCharges),
      totalAmount,
      dueDate: displayDueDate,
      status: 'Due',
      discom,
      attachmentName: uploadedFile?.name || undefined,
      fileSize: uploadedFile?.size || undefined,
      billDocumentUrl: uploadedFile?.dataUrl || undefined,
      uploadedAt: new Date().toISOString(),
      notes: notes.trim() || undefined
    };

    setIsSaving(true);
    const res = await addElectricityBill(newBill);
    setIsSaving(false);

    if (!res.success) {
      setSubmitError(res.error || 'Failed to save electricity bill.');
      return;
    }

    if (sendWhatsApp) {
      const shareText = `*Staywise Official Electricity Bill*\nRoom / Unit: ${selectedRoom.unitNumber} (${selectedRoom.propertyName})\nTenants: ${roommateNames.join(', ')}\nBilling Month: ${billingMonthLabel}\nMeter: ${newBill.meterNumber} (${discom})\nConsumption: ${unitsConsumed} kWh (${previousReading} → ${currentReading} @ ₹${ratePerUnit}/unit)\nFixed Charges: ₹${fixedCharges}\n*Total Payable: ₹${totalAmount.toLocaleString('en-IN')}*\nDue Date: ${displayDueDate}${uploadedFile ? `\nAttached Bill: ${uploadedFile.name}` : ''}\n\nView full bill in your Staywise tenant portal.`;
      const firstPhone = String(selectedRoom.tenants[0]?.phone || '').replace(/[^\d]/g, '');
      const waPhone = firstPhone.length === 10 ? `91${firstPhone}` : firstPhone;
      const whatsappUrl = `https://api.whatsapp.com/send?${waPhone ? `phone=${waPhone}&` : ''}text=${encodeURIComponent(shareText)}`;
      window.open(whatsappUrl, '_blank');
      addNotification('WhatsApp Bill Opened', `Prepared WhatsApp electricity bill for Unit ${selectedRoom.unitNumber} (${roommateNames.join(', ')}).`, 'RENT');
    }

    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="relative w-full max-w-xl bg-white border border-[#D2DDD7] rounded-3xl shadow-2xl p-5 sm:p-6 space-y-5 my-6 max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#E0E0E0]">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center shrink-0">
              <Zap className="h-5 w-5 fill-current" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black tracking-tight text-[#171717]">
                Upload Electricity Bill for Room
              </h2>
              <p className="text-xs text-[#666666]">
                Cross-checked with DB IDs and automatically shared with all tenants in the same room
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 rounded-full text-[#666666] hover:text-[#171717] hover:bg-[#E8F0EC] transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {roomOptions.length === 0 ? (
          <div className="p-8 text-center rounded-2xl bg-[#F7F8F6] border border-dashed border-[#D2DDD7] space-y-2">
            <AlertCircle className="h-8 w-8 text-amber-600 mx-auto" />
            <h3 className="text-sm font-bold text-[#171717]">No Active Non-PG Units Found</h3>
            <p className="text-xs text-[#666666] max-w-sm mx-auto">
              Assign a tenant to a Flat, Commercial, or Warehouse unit first. (For PG properties, record electricity bills as Expenses inside PG &amp; Co-Living → Electricity Expense.)
            </p>
          </div>
        ) : (
          <>
            {/* Step 1: Select Room / Unit */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#171717] uppercase tracking-wider">
                1. Select Property Unit / Room
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={selectedRoomKey}
                  onChange={(e) => handleRoomChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D2DDD7] bg-white text-xs font-bold text-[#171717] focus:outline-none focus:ring-2 focus:ring-[#06110c]"
                >
                  {roomOptions.map((room) => (
                    <option key={room.key} value={room.key}>
                      {room.propertyName} • Unit {room.unitNumber} ({room.tenants.map(t => t.name).join(', ')})
                    </option>
                  ))}
                </select>

                <div className="px-3.5 py-2 rounded-xl bg-[#E8F0EC] border border-[#171717]/20 flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#666666] shrink-0">Meter:</span>
                  <input
                    type="text"
                    value={meterNumber}
                    onChange={(e) => setMeterNumber(e.target.value)}
                    placeholder="MTR-101"
                    className="font-mono font-bold text-[#171717] bg-transparent text-right w-full focus:outline-none"
                  />
                </div>
              </div>

              {selectedRoom && (
                <div className="text-[11px] text-[#546E7A] flex flex-wrap items-center gap-x-2 gap-y-1 px-1">
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="h-3 w-3 text-[#171717]" />
                    <b>{selectedRoom.propertyName}</b>
                  </span>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1 text-emerald-800 font-semibold">
                    <Users className="h-3 w-3" />
                    {roommateNames.length > 1
                      ? `Will notify & share with all ${roommateNames.length} room tenants: ${roommateNames.join(', ')}`
                      : `Assigned Tenant: ${roommateNames.join(', ')}`}
                  </span>
                </div>
              )}
            </div>

            {/* Step 2: Upload Real Discom Bill File */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#171717] uppercase tracking-wider">
                2. Upload Official Discom Bill Document (PDF / Image)
              </label>

              <div
                onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                    void processRealBillFile(e.dataTransfer.files[0]);
                  }
                }}
                className={`relative border-2 border-dashed rounded-2xl p-4 text-center transition ${
                  isDragging ? 'border-[#171717] bg-[#E8F0EC]/50' : 'border-[#D2DDD7] bg-[#F7F8F6] hover:bg-white'
                }`}
              >
                {isParsing ? (
                  <div className="flex flex-col items-center justify-center py-3 space-y-1.5">
                    <Loader2 className="h-7 w-7 text-[#06110c] animate-spin" />
                    <div className="text-xs font-bold text-[#171717]">Reading bill &amp; extracting values...</div>
                  </div>
                ) : uploadedFile ? (
                  <div className="flex items-center justify-between gap-2 bg-white border border-[#D2DDD7] rounded-xl p-3 shadow-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="h-9 w-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                        <FileText className="h-4 w-4" />
                      </div>
                      <div className="text-left min-w-0">
                        <div className="text-xs font-extrabold text-[#171717] truncate">
                          {uploadedFile.name}
                        </div>
                        <div className="text-[10px] text-[#666666]">{uploadedFile.size} • Real File Attached</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <label className="cursor-pointer px-2.5 py-1 rounded-lg bg-[#E8F0EC] hover:bg-[#DCE8E1] text-[#06110c] text-[10px] font-bold">
                        Replace
                        <input
                          type="file"
                          accept=".pdf,.png,.jpg,.jpeg,.txt"
                          onChange={handleFileInputChange}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => { setUploadedFile(null); setParseStatus(null); }}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Remove file"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center space-y-1.5 py-3 cursor-pointer">
                    <input 
                      type="file" 
                      accept=".pdf,.png,.jpg,.jpeg,.txt"
                      onChange={handleFileInputChange}
                      className="hidden"
                    />
                    <UploadCloud className="h-8 w-8 text-[#171717]" />
                    <div className="text-xs font-bold text-[#171717]">
                      Drop real Discom bill PDF or image here, or <span className="underline">browse</span>
                    </div>
                    <div className="text-[10px] text-[#666666]">
                      Supports PDF, PNG, JPG, TXT (Max 10 MB) • Auto-reads embedded bill values
                    </div>
                  </label>
                )}
              </div>

              {parseStatus && (
                <div className={`p-2.5 rounded-xl text-[11px] font-semibold flex items-start gap-2 border ${
                  parseStatus.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : parseStatus.type === 'error'
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : 'bg-amber-50 text-amber-900 border-amber-200'
                }`}>
                  {parseStatus.type === 'success' ? (
                    <Sparkles className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  ) : (
                    <Check className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  )}
                  <span>{parseStatus.message}</span>
                </div>
              )}
            </div>

            {/* Step 3: Meter Readings & Computation */}
            <div className="space-y-2.5">
              <label className="block text-xs font-bold text-[#171717] uppercase tracking-wider">
                3. Readings &amp; Consumption Breakdown
              </label>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs items-end">
                <div>
                  <label className="block text-[#666666] font-semibold mb-1 truncate">Discom Provider</label>
                  <select
                    value={discom}
                    onChange={(e) => setDiscom(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-[#D2DDD7] bg-white font-bold text-[#171717]"
                  >
                    <option value="BESCOM Bangalore">BESCOM</option>
                    <option value="KSEB Kerala">KSEB Kerala</option>
                    <option value="TANGEDCO Chennai">TANGEDCO</option>
                    <option value="BSES Delhi">BSES Delhi</option>
                    <option value="MSEDCL Mumbai">MSEDCL</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[#666666] font-semibold mb-1 truncate">Billing Month</label>
                  <input
                    type="month"
                    value={billingMonthKey}
                    onChange={(e) => setBillingMonthKey(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-[#D2DDD7] bg-white font-bold text-[#171717]"
                  />
                </div>

                <div>
                  <label className="block text-[#666666] font-semibold mb-1 truncate">Prev (kWh)</label>
                  <input
                    type="number"
                    min={0}
                    value={previousReading}
                    onChange={(e) => {
                      setPreviousReading(Number(e.target.value));
                      setPrevReadingSource('Manually edited');
                    }}
                    className="w-full px-2.5 py-2 rounded-xl border border-[#D2DDD7] bg-white font-mono font-bold text-[#171717]"
                  />
                </div>

                <div>
                  <label className="block text-[#666666] font-semibold mb-1 truncate">Current (kWh)</label>
                  <input
                    type="number"
                    min={0}
                    value={currentReading || ''}
                    placeholder="Enter reading"
                    onChange={(e) => setCurrentReading(Number(e.target.value))}
                    className="w-full px-2.5 py-2 rounded-xl border border-[#D2DDD7] bg-white font-mono font-bold text-[#171717]"
                  />
                </div>
              </div>

              {prevReadingSource && (
                <div className="text-[10px] font-semibold text-emerald-700 px-1">
                  {prevReadingSource}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs items-end pt-0.5">
                <div>
                  <label className="block text-[#666666] font-semibold mb-1">Rate / Unit (₹)</label>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    value={ratePerUnit}
                    onChange={(e) => setRatePerUnit(Number(e.target.value))}
                    className="w-full px-2.5 py-2 rounded-xl border border-[#D2DDD7] bg-white font-bold text-[#171717]"
                  />
                </div>

                <div>
                  <label className="block text-[#666666] font-semibold mb-1">Fixed Charges (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={fixedCharges}
                    onChange={(e) => setFixedCharges(Number(e.target.value))}
                    className="w-full px-2.5 py-2 rounded-xl border border-[#D2DDD7] bg-white font-bold text-[#171717]"
                  />
                </div>

                <div>
                  <label className="block text-[#666666] font-semibold mb-1">Due Date</label>
                  <input
                    type="date"
                    value={dueDateIso}
                    onChange={(e) => setDueDateIso(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-[#D2DDD7] bg-white font-bold text-[#171717]"
                  />
                </div>
              </div>

              {/* Computed Summary Banner */}
              <div className="p-3.5 rounded-2xl bg-[#E8F0EC] border border-[#D2DDD7] flex items-center justify-between text-xs">
                <div>
                  <span className="text-[#666666] block">Net Sub-meter Units:</span>
                  <span className="font-extrabold text-[#171717] text-sm font-tabular">
                    {unitsConsumed} kWh
                  </span>
                  <span className="text-[11px] text-[#666666]"> ({unitsConsumed} × ₹{ratePerUnit} + ₹{fixedCharges})</span>
                </div>

                <div className="text-right">
                  <span className="text-[#666666] block text-[11px]">Total Room Due:</span>
                  <span className="text-xl font-black text-[#171717] font-tabular">
                    ₹{totalAmount.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              {/* Optional Note */}
              <div>
                <label className="block text-[#666666] text-[11px] font-semibold mb-1">Split Note / Remark (Visible to All Room Tenants)</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Sub-meter kWh reading verified with caretaker"
                  className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] bg-white text-xs text-[#171717]"
                />
              </div>

              {submitError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                  {submitError}
                </div>
              )}
            </div>
          </>
        )}

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-end gap-2.5 pt-3 border-t border-[#E0E0E0]">
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-2.5 rounded-2xl bg-[#E8F0EC] hover:bg-[#D2DDD7] text-[#171717] text-xs font-bold transition cursor-pointer"
          >
            Cancel
          </button>

          {roomOptions.length > 0 && (
            <>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => void handleSubmit(false)}
                className="w-full sm:w-auto px-4 py-2.5 rounded-2xl bg-white hover:bg-[#E8F0EC] border border-[#D2DDD7] disabled:opacity-50 text-[#171717] text-xs font-bold flex items-center justify-center gap-1.5 transition shadow-sm cursor-pointer"
              >
                <FileText className="h-4 w-4 text-[#171717]" />
                <span>{isSaving ? 'Saving...' : 'Save to Tenant Portal'}</span>
              </button>

              <button
                type="button"
                disabled={isSaving}
                onClick={() => void handleSubmit(true)}
                className="w-full sm:w-auto px-5 py-2.5 rounded-2xl bg-[#171717] hover:bg-[#06110c] disabled:opacity-50 text-white text-xs font-bold shadow-md shadow-[#171717]/20 flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{isSaving ? 'Uploading...' : 'Upload & WhatsApp Room'}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
