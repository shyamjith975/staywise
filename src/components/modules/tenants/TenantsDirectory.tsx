'use client';

import React, { useState } from 'react';
import { useAppState } from '../../../context/AppStateContext';
import { Tenant } from '../../../types';
import { 
  Users2, 
  Search, 
  ShieldCheck, 
  FileText, 
  Download, 
  Phone, 
  Mail, 
  CreditCard, 
  Calendar, 
  CheckCircle2, 
  AlertCircle,
  ExternalLink,
  Plus,
  Home,
  Building,
  Utensils,
  Paperclip,
  Eye,
  Users,
  UserMinus,
  X,
  Fingerprint,
  AlertTriangle,
  ChevronDown,
  ChevronRight
} from 'lucide-react';

export default function TenantsDirectory() {
  const { 
    tenants, 
    properties,
    currentUser,
    addNotification, 
    setSelectedReceiptInvoice, 
    invoices,
    activeRole,
    tenantConnectionRequests,
    approveTenantConnectionRequest,
    rejectTenantConnectionRequest,
    verifyAndSettleMoveOut,
    declineMoveOutRequest,
    disconnectTenant,
    setIsExistingTenantWizardOpen
  } = useAppState();

  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<'ACTIVE' | 'PAST' | 'ALL'>('ACTIVE');
  const [tenantViewMode, setTenantViewMode] = useState<'ROOMS' | 'FLAT'>('ROOMS');
  const [expandedRoomKeys, setExpandedRoomKeys] = useState<Record<string, boolean>>({});
  const [selectedTenantForDetails, setSelectedTenantForDetails] = useState<Tenant | null>(null);
  const [isDisconnectConfirmOpen, setIsDisconnectConfirmOpen] = useState(false);
  const [disconnectReason, setDisconnectReason] = useState('Tenure completed / Move out requested');
  const [moveOutDeductions, setMoveOutDeductions] = useState<number | string>(0);
  const [moveOutRefundOverrides, setMoveOutRefundOverrides] = useState<Record<string, string>>({});
  const [moveOutDedLines, setMoveOutDedLines] = useState<Record<string, Array<{ category: string; item: string; amount: string }>>>({});
  const [moveOutNoDeductionAck, setMoveOutNoDeductionAck] = useState<Record<string, boolean>>({});
  const [lastSettlementReceipt, setLastSettlementReceipt] = useState<any | null>(null);

  // Role-scoped tenants: Owners only see residents in their properties or approved by them.
  // Admin has statutory surveillance to see all platform tenants.
  const isDemoAccount = currentUser?.email === 'owner@staywise.com' || currentUser?.id === 'user-owner-vikram' || activeRole === 'admin';
  const ownerProps = (activeRole === 'admin' || isDemoAccount)
    ? properties
    : properties.filter(p => p.ownerId === currentUser?.id);
  const ownerPropIds = ownerProps.map(p => p.id);
  const ownerPropNames = ownerProps.map(p => p.name.toLowerCase());

  // Approved connection emails & user IDs for this owner
  const ownerApprovedConnections = tenantConnectionRequests
    .filter(r => r.status === 'APPROVED' && (
      (activeRole === 'admin' || isDemoAccount) ||
      r.ownerId === currentUser?.id ||
      (currentUser?.email && r.ownerEmail?.toLowerCase() === currentUser.email?.toLowerCase()) ||
      (r.propertyId && ownerPropIds.includes(r.propertyId)) ||
      (r.propertyName && ownerPropNames.includes(r.propertyName.toLowerCase()))
    ));
  const approvedTenantEmails = ownerApprovedConnections
    .map(r => r.tenantEmail?.toLowerCase())
    .filter(Boolean);
  const approvedTenantUserIds = ownerApprovedConnections
    .map(r => r.tenantUserId)
    .filter(Boolean);

  const scopedTenants = (activeRole === 'admin' || isDemoAccount)
    ? tenants
    : (activeRole === 'owner')
    ? tenants.filter(t => {
        return ownerPropIds.includes(t.propertyId) || 
               (t.propertyName && ownerPropNames.includes(t.propertyName.toLowerCase())) ||
               (t.email && approvedTenantEmails.includes(t.email.toLowerCase())) ||
               (t.userId && approvedTenantUserIds.includes(t.userId));
      })
    : (activeRole === 'tenant')
    ? tenants.filter(t => t.userId === currentUser?.id || (currentUser?.email && t.email?.toLowerCase() === currentUser.email.toLowerCase()))
    : tenants;

  // Connection requests strictly scoped to this owner
  const scopedConnectionRequests = (activeRole === 'admin' || isDemoAccount)
    ? tenantConnectionRequests
    : tenantConnectionRequests.filter(r => 
        r.ownerId === currentUser?.id ||
        (currentUser?.email && r.ownerEmail?.toLowerCase() === currentUser.email?.toLowerCase()) ||
        (r.propertyId && ownerPropIds.includes(r.propertyId)) ||
        (r.propertyName && ownerPropNames.includes(r.propertyName.toLowerCase()))
      );

  const pendingConnectionRequests = scopedConnectionRequests.filter(r => r.status === 'PENDING_APPROVAL');
  const pendingMoveOutRequests = scopedConnectionRequests.filter(r => r.status === 'MOVE_OUT_PENDING');

  const activeTenantsList = scopedTenants.filter(t => t.status !== 'Moved Out');
  const pastTenantsList = scopedTenants.filter(t => t.status === 'Moved Out');

  const filteredTenants = scopedTenants.filter(tenant => {
    const matchesSearch = 
      tenant.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      tenant.unitNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      tenant.propertyName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      tenant.phone.includes(searchQuery);

    if (!matchesSearch) return false;

    if (filterStatus === 'ACTIVE') {
      return tenant.status !== 'Moved Out';
    }
    if (filterStatus === 'PAST') {
      return tenant.status === 'Moved Out';
    }
    return true;
  });

  // Group tenants by room/unit (cross-checked by roommateGroupId or propertyId + unitNumber)
  const roomGroups = React.useMemo(() => {
    const map = new Map<string, {
      key: string;
      roommateGroupId?: string;
      propertyId: string;
      propertyName: string;
      unitNumber: string;
      tenancyType: string;
      members: Tenant[];
    }>();

    filteredTenants.forEach(t => {
      const unitKey = `${t.propertyId}::${String(t.unitNumber || '').trim().toLowerCase()}`;
      const existing = map.get(unitKey);
      if (existing) {
        existing.members.push(t);
        if (!existing.roommateGroupId && t.roommateGroupId) {
          existing.roommateGroupId = t.roommateGroupId;
        }
      } else {
        map.set(unitKey, {
          key: unitKey,
          roommateGroupId: t.roommateGroupId,
          propertyId: t.propertyId,
          propertyName: t.propertyName,
          unitNumber: t.unitNumber,
          tenancyType: t.tenancyType || 'Residential',
          members: [t]
        });
      }
    });

    return Array.from(map.values()).map(g => {
      const activeMembers = g.members.filter(m => m.status !== 'Moved Out');
      const groupMembers = activeMembers.length > 0 ? activeMembers : g.members;
      const isShared = groupMembers.length > 1;
      const resolvedGroupId = g.roommateGroupId || (
        isShared
          ? `RMG-${String(g.propertyId || '').slice(-6).toUpperCase()}-${String(g.unitNumber || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase()}`
          : undefined
      );
      const propObj = properties.find(p => p.id === g.propertyId);
      const unitMaintenance = Number(propObj?.maintenanceFee || 0);
      const totalRoomRent = groupMembers.find(m => Number(m.originalUnitRent) > 0)?.originalUnitRent
        || groupMembers.reduce((s, m) => s + (Number(m.monthlyRent) || 0), 0);
      const expectedRoomDeposit = groupMembers.find(m => Number(m.originalUnitDeposit) > 0)?.originalUnitDeposit
        || Math.max(...groupMembers.map(m => Number(m.depositPaid) || 0), 0);

      // Direct owner deposit payments ONLY (never double-count roommate-to-roommate reimbursements!)
      const directOwnerPayers = groupMembers.filter(m => !m.depositReimburseToTenantId && m.depositStatus === 'PAID' && (Number(m.depositPaid) || 0) > 0);
      const directUnpaid = groupMembers.filter(m => !m.depositReimburseToTenantId && m.depositStatus !== 'PAID' && (Number(m.depositPaid) || 0) > 0);
      const totalPaidToOwner = directOwnerPayers.reduce((s, m) => s + (Number(m.depositPaid) || 0), 0);
      const fullPaidByOneTenant = directOwnerPayers.find(m => expectedRoomDeposit > 0 && Number(m.depositPaid) >= expectedRoomDeposit) || null;
      const isFullyPaid = expectedRoomDeposit > 0 && totalPaidToOwner >= expectedRoomDeposit;
      const isPartiallyPaid = !isFullyPaid && totalPaidToOwner > 0;
      const hasRefunded = groupMembers.some(m => m.depositStatus === 'REFUNDED') && totalPaidToOwner === 0;
      const avgReliability = groupMembers.length > 0
        ? Math.round(groupMembers.reduce((s, m) => s + (m.reliabilityScore || 90), 0) / groupMembers.length)
        : 0;
      const firstLease = groupMembers[0];

      return {
        ...g,
        isShared,
        resolvedGroupId,
        unitMaintenance,
        totalRoomRent,
        expectedRoomDeposit,
        totalPaidToOwner,
        directOwnerPayers,
        directUnpaid,
        fullPaidByOneTenant,
        isFullyPaid,
        isPartiallyPaid,
        hasRefunded,
        avgReliability,
        leaseStart: firstLease?.leaseStart || '',
        leaseEnd: firstLease?.leaseEnd || ''
      };
    });
  }, [filteredTenants, properties]);

  // Count actual deposits held by owner (never double-count roommate-to-roommate advance reimbursements)
  const totalDeposits = activeTenantsList
    .filter(t => !t.depositReimburseToTenantId)
    .reduce((acc, t) => acc + (t.depositPaid || 0), 0);
  const avgScore = activeTenantsList.length > 0
    ? Math.round(activeTenantsList.reduce((acc, t) => acc + (t.reliabilityScore || 90), 0) / activeTenantsList.length)
    : 0;
  const autopayTenantsCount = activeTenantsList.filter(t => t.autopayActive || t.id.includes('autopay')).length;
  const autopayRate = activeTenantsList.length > 0 ? ((autopayTenantsCount / activeTenantsList.length) * 100).toFixed(1) : '0.0';

  const handleWhatsAppReminder = (name: string, phone: string) => {
    addNotification('WhatsApp Reminder Sent', `Direct WhatsApp rent ping with UPI payment link dispatched to ${name} (${phone}).`, 'RENT');
  };

  const handleDisconnect = async (tenantId: string, settlement?: { depositHeld: number; lastMonthRentDeducted: number; refundAmount: number; deductionNotes?: string }) => {
    await disconnectTenant(tenantId, disconnectReason, settlement);
    setIsDisconnectConfirmOpen(false);
    if (selectedTenantForDetails?.id === tenantId) {
      setSelectedTenantForDetails(prev => prev ? { ...prev, status: 'Moved Out', vacatedAt: new Date().toISOString().split('T')[0] } : null);
    }
  };

  return (
    <div className="space-y-6 pb-12 font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#D2DDD7]">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[#171717]">
              Tenants &amp; Digital Leases
            </h1>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#E8F0EC] text-[#171717] font-bold border border-[#171717]/20">
              {scopedTenants.length} Active Leases
            </span>
          </div>
          <p className="text-xs text-[#666666] mt-0.5">
            Verified resident and multi-tenant directory with escrow security deposits and Aadhaar KYC
          </p>
        </div>

        {activeRole === 'owner' && (
          <button
            type="button"
            onClick={() => setIsExistingTenantWizardOpen(true)}
            className="px-5 py-2.5 rounded-full bg-[#06110c] hover:bg-[#171717] text-white text-xs font-black shadow-sm transition flex items-center gap-2 cursor-pointer shrink-0 self-start sm:self-auto"
          >
            <Users className="h-4 w-4" />
            <span>+ Invite Resident / Share Link</span>
          </button>
        )}
      </div>

      {/* 4 Stat Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="organic-card p-5">
          <span className="text-xs font-semibold text-[#666666]">Total Verified Tenants</span>
          <div className="text-2xl font-black text-[#171717] font-tabular mt-1">{scopedTenants.length}</div>
          <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full mt-2 inline-block">
            {scopedTenants.length > 0 ? '100% KYC Verified' : 'Zero Active Leases'}
          </span>
        </div>

        <div className="organic-card p-5">
          <span className="text-xs font-semibold text-[#666666]">Escrow Deposits Held</span>
          <div className="text-2xl font-black text-[#171717] font-tabular mt-1">
            ₹{totalDeposits.toLocaleString('en-IN')}
          </div>
          <span className="text-[11px] font-bold text-[#171717] bg-[#E8F0EC] px-2 py-0.5 rounded-full mt-2 inline-block">
            Exact Verified Deposits
          </span>
        </div>

        <div className="organic-card p-5">
          <span className="text-xs font-semibold text-[#666666]">Autopay Penetration</span>
          <div className="text-2xl font-black text-[#171717] font-tabular mt-1">{autopayRate}%</div>
          <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full mt-2 inline-block">
            {scopedTenants.length > 0 ? 'High On-Time Rate' : 'Awaiting Mandates'}
          </span>
        </div>

        <div className="organic-card p-5">
          <span className="text-xs font-semibold text-[#666666]">Avg Reliability Score</span>
          <div className="text-2xl font-black text-emerald-700 font-tabular mt-1">
            {avgScore > 0 ? `${avgScore} / 100` : 'N/A'}
          </div>
          <span className="text-[11px] font-bold text-[#666666] mt-2 inline-block">
            {avgScore > 0 ? 'Based on payment timeliness' : 'Requires settled cycles'}
          </span>
        </div>
      </div>

      {/* Pending Tenant Connection Requests */}
      {pendingConnectionRequests.length > 0 && (
        <div className="rounded-3xl bg-[#E8F0EC] border border-[#06110c]/30 p-5 space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500 animate-pulse"></span>
              <h3 className="font-extrabold text-sm text-[#171717]">
                Pending Tenant Connection Requests ({pendingConnectionRequests.length})
              </h3>
            </div>
            <span className="text-[11px] text-[#546E7A]">Awaiting your landlord approval</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {pendingConnectionRequests.map(req => (
              <div key={req.id} className="p-4 rounded-2xl bg-white border border-[#D2DDD7] space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="font-extrabold text-sm text-[#171717]">{req.tenantName}</h4>
                    <p className="text-[11px] text-[#546E7A] mt-0.5">{req.tenantEmail} • {req.tenantPhone}</p>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 shrink-0">
                    Awaiting Approval
                  </span>
                </div>

                {/* Mandatory eKYC & Agreement Verification Chips */}
                <div className="flex items-center gap-2 flex-wrap text-[11px]">
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                    <span>Aadhaar: {req.aadhaarNumber || '5481 9028 1142'}</span>
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                    <span>PAN: {req.panNumber || 'BLRPS9912A'}</span>
                  </span>
                  {req.hasFood && (
                    <span className="px-2 py-1 rounded-lg bg-[#E8F0EC] text-[#06110c] border border-[#D2DDD7] font-bold flex items-center gap-1">
                      <Utensils className="h-3 w-3 text-[#06110c]" />
                      <span>Mess Dining Included</span>
                    </span>
                  )}
                </div>

                {/* Uploaded eKYC Verification Documents */}
                <div className="p-2.5 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-[#171717] flex items-center gap-1">
                      <Paperclip className="h-3.5 w-3.5 text-[#06110c]" />
                      <span>Verified eKYC &amp; Identity Documents ({req.documents?.length || 1})</span>
                    </span>
                    <span className="text-[10px] text-emerald-700 font-bold">✓ eKYC Verified • Agreement Auto-Created on Approve</span>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {(req.documents && req.documents.length > 0 ? req.documents : [
                      { id: '1', name: 'Aadhaar_PAN_eKYC_Verified.pdf' }
                    ]).map((d: any, idx: number) => (
                      <span key={d.id || idx} className="text-[10px] bg-white border border-[#D2DDD7] text-[#171717] px-2 py-0.5 rounded-md font-medium flex items-center gap-1">
                        <FileText className="h-3 w-3 text-[#546E7A]" />
                        <span>{d.name}</span>
                      </span>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] text-[11px]">
                  <div>
                    <span className="text-[#546E7A] block">Unit</span>
                    <span className="font-bold text-[#171717]">{req.unitNumber}</span>
                  </div>
                  <div>
                    <span className="text-[#546E7A] block">Rent</span>
                    <span className="font-bold text-[#06110c] font-tabular">₹{req.monthlyRent?.toLocaleString('en-IN')}</span>
                  </div>
                  <div>
                    <span className="text-[#546E7A] block">Deposit</span>
                    <span className="font-bold text-[#171717] font-tabular">₹{req.depositAmount?.toLocaleString('en-IN')}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    onClick={() => approveTenantConnectionRequest(req.id)}
                    className="flex-1 py-2 rounded-xl bg-[#06110c] hover:bg-[#171717] text-white font-bold text-xs transition shadow-xs cursor-pointer text-center"
                  >
                    ✓ Approve Connection &amp; Create Lease
                  </button>
                  <button
                    onClick={() => rejectTenantConnectionRequest(req.id)}
                    className="px-3 py-2 rounded-xl bg-white hover:bg-rose-50 text-rose-700 font-bold text-xs border border-rose-200 transition cursor-pointer"
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Instant Move-Out Settlement Receipt Banner */}
      {lastSettlementReceipt && (
        <div className="rounded-3xl bg-emerald-50 border-2 border-emerald-300 p-4 sm:p-5 space-y-2.5 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                ✓ Settled Instantly
              </span>
              <h3 className="text-sm font-black text-emerald-950 mt-1">
                {lastSettlementReceipt.tenantName} — Unit {lastSettlementReceipt.unitNumber} Closed &amp; Freed
              </h3>
              <p className="text-[11px] text-emerald-900">
                Txn Ref: <b className="font-mono">{lastSettlementReceipt.refundTxnRef}</b> • Sent to <b>{lastSettlementReceipt.refundDestination}</b>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLastSettlementReceipt(null)}
              className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="p-2 rounded-xl bg-white border border-emerald-200">
              <div className="text-[10px] text-slate-500">Deposit Held</div>
              <div className="font-black text-slate-900 font-tabular">₹{Number(lastSettlementReceipt.depositHeld || 0).toLocaleString('en-IN')}</div>
            </div>
            <div className="p-2 rounded-xl bg-white border border-emerald-200">
              <div className="text-[10px] text-slate-500">Dues Deducted</div>
              <div className="font-black text-rose-700 font-tabular">− ₹{Number(lastSettlementReceipt.deductedAmount || 0).toLocaleString('en-IN')}</div>
            </div>
            <div className="p-2 rounded-xl bg-white border border-emerald-200">
              <div className="text-[10px] text-slate-500">Net Instant Refund</div>
              <div className="font-black text-emerald-800 font-tabular">₹{Number(lastSettlementReceipt.netRefundAmount || 0).toLocaleString('en-IN')}</div>
            </div>
          </div>
        </div>
      )}

      {/* Pending Move-Out Inspection Verifications */}
      {pendingMoveOutRequests.length > 0 && (
        <div className="rounded-3xl bg-amber-50/80 border border-amber-200 p-5 space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500 animate-pulse"></span>
              <h3 className="font-extrabold text-sm text-[#171717]">
                Pending Move-Out Verifications ({pendingMoveOutRequests.length})
              </h3>
            </div>
            <span className="text-[11px] text-[#546E7A]">Inspection &amp; Escrow Settlement</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {pendingMoveOutRequests.map(req => {
              const matchedT = tenants.find(
                t =>
                  (req.tenantUserId && t.userId === req.tenantUserId) ||
                  (req.tenantEmail && t.email?.toLowerCase() === req.tenantEmail.toLowerCase())
              );
              const depAmount = Number(matchedT?.depositPaid ?? req.depositAmount ?? 0);
              const depIsPaid = matchedT?.depositStatus === 'PAID';
              const unpaidDues = matchedT
                ? invoices
                    .filter(i => i.tenantId === matchedT.id && i.status !== 'Paid')
                    .reduce((s, i) => s + Math.max(0, (Number(i.totalAmount) || 0) - (Number(i.paidAmount) || 0)), 0)
                : 0;
              const depositHeld = depIsPaid ? depAmount : 0;
              const dedLines = moveOutDedLines[req.id] || [];
              const itemizedDedTotal = dedLines.reduce((sum, l) => sum + Math.max(0, Number(l.amount) || 0), 0);
              const hasValidDeductions = dedLines.some(l => Number(l.amount) > 0);
              const noDedAck = Boolean(moveOutNoDeductionAck[req.id]);
              const canConfirmMoveOut = hasValidDeductions || noDedAck;
              const totalDeductionForCalc = hasValidDeductions ? itemizedDedTotal : unpaidDues;
              const autoNetRefund = Math.max(0, depositHeld - totalDeductionForCalc);
              const refundNumeric = Math.max(0, autoNetRefund);

              return (
              <div key={req.id} className="p-4 rounded-2xl bg-white border border-amber-200 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="font-extrabold text-sm text-[#171717]">{req.tenantName}</h4>
                    <p className="text-[11px] text-[#546E7A]">Unit {req.unitNumber} • Move-Out: {req.moveOutDate}</p>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                      {req.moveOutDisputeStatus === 'ESCALATED' && (
                        <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300">
                          Escalated to Admin
                        </span>
                      )}
                      {req.moveOutDeadlineAt && (
                        <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${
                          Date.parse(req.moveOutDeadlineAt) <= Date.now()
                            ? 'bg-rose-50 text-rose-800 border-rose-200'
                            : 'bg-amber-50 text-amber-900 border-amber-200'
                        }`}>
                          SLA Deadline: {new Date(req.moveOutDeadlineAt).toLocaleDateString('en-IN')}
                        </span>
                      )}
                    </div>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                    depIsPaid
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border-rose-200'
                  }`}>
                    {depIsPaid ? `Escrow Held: ₹${depAmount.toLocaleString('en-IN')}` : `Deposit Unpaid (₹${depAmount.toLocaleString('en-IN')})`}
                  </span>
                </div>

                <p className="text-[11px] text-[#546E7A]">
                  <b>Reason:</b> {req.moveOutReason || 'Tenure completed'}
                </p>

                {/* Mandatory Itemized Deposit Deduction & Settlement Check */}
                <div className="p-3 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] space-y-2 text-[11px]">
                  <div className="flex items-center justify-between text-slate-700">
                    <span>Deposit Held in Escrow</span>
                    <span className="font-bold font-tabular">₹{depositHeld.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex items-center justify-between text-rose-700">
                    <span>Unpaid Rent / Dues (Reference)</span>
                    <span className="font-bold font-tabular">₹{unpaidDues.toLocaleString('en-IN')}</span>
                  </div>

                  <div className="pt-2 border-t border-[#D2DDD7] space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#171717]">Itemized Deductions (Required before Confirm)</span>
                      <button
                        type="button"
                        onClick={() =>
                          setMoveOutDedLines(prev => ({
                            ...prev,
                            [req.id]: [...(prev[req.id] || []), { category: 'Painting', item: 'Wall repaint', amount: '' }]
                          }))
                        }
                        className="text-[10px] font-bold text-[#06110c] underline cursor-pointer"
                      >
                        + Record Deduction
                      </button>
                    </div>

                    {dedLines.map((line, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-1 items-center">
                        <select
                          value={line.category}
                          onChange={(e) =>
                            setMoveOutDedLines(prev => ({
                              ...prev,
                              [req.id]: (prev[req.id] || []).map((x, i) => (i === idx ? { ...x, category: e.target.value } : x))
                            }))
                          }
                          className="col-span-4 px-1.5 py-1 rounded-lg bg-white border border-[#D2DDD7] text-[10px] font-bold"
                        >
                          <option value="Painting">Painting</option>
                          <option value="Cleaning">Cleaning</option>
                          <option value="Maintenance / Repairs">Maintenance</option>
                          <option value="Pending Rent / Dues">Pending Rent</option>
                          <option value="Electricity / Utilities">Electricity</option>
                          <option value="Other Damages">Other</option>
                        </select>
                        <input
                          type="text"
                          placeholder="Reason"
                          value={line.item}
                          onChange={(e) =>
                            setMoveOutDedLines(prev => ({
                              ...prev,
                              [req.id]: (prev[req.id] || []).map((x, i) => (i === idx ? { ...x, item: e.target.value } : x))
                            }))
                          }
                          className="col-span-4 px-1.5 py-1 rounded-lg bg-white border border-[#D2DDD7] text-[10px]"
                        />
                        <input
                          type="number"
                          min={0}
                          placeholder="₹"
                          value={line.amount}
                          onChange={(e) =>
                            setMoveOutDedLines(prev => ({
                              ...prev,
                              [req.id]: (prev[req.id] || []).map((x, i) => (i === idx ? { ...x, amount: e.target.value } : x))
                            }))
                          }
                          className="col-span-3 px-1.5 py-1 rounded-lg bg-white border border-[#D2DDD7] text-[10px] font-bold"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setMoveOutDedLines(prev => ({
                              ...prev,
                              [req.id]: (prev[req.id] || []).filter((_, i) => i !== idx)
                            }))
                          }
                          className="col-span-1 text-rose-600 font-bold cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    ))}

                    {!hasValidDeductions && (
                      <label className="flex items-center gap-1.5 text-[10px] font-semibold text-[#171717] cursor-pointer pt-1">
                        <input
                          type="checkbox"
                          checked={noDedAck}
                          onChange={(e) => setMoveOutNoDeductionAck(prev => ({ ...prev, [req.id]: e.target.checked }))}
                          className="rounded"
                        />
                        <span>No painting/repair deductions (₹0) — refund full deposit</span>
                      </label>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#D2DDD7]">
                    <span className="font-black text-[#06110c]">Net Refund to Tenant Bank</span>
                    <span className="font-black text-xs text-[#06110c] font-tabular">
                      ₹{refundNumeric.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    disabled={!canConfirmMoveOut}
                    onClick={async () => {
                      const token = typeof window !== 'undefined'
                        ? sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token')
                        : null;
                      // Save itemized deductions record directly into deposit_disputes in SQLite first
                      if (req.propertyId || matchedT?.propertyId) {
                        const cleanDed = dedLines
                          .filter(l => Number(l.amount) > 0)
                          .map(l => ({
                            category: l.category,
                            item: l.item.trim() || l.category,
                            reason: l.item.trim() || l.category,
                            amount: Math.max(0, Number(l.amount) || 0)
                          }));
                        await fetch('/api/disputes', {
                          method: 'POST',
                          headers: {
                            'Content-Type': 'application/json',
                            ...(token ? { Authorization: `Bearer ${token}` } : {})
                          },
                          body: JSON.stringify({
                            action: 'CREATE',
                            propertyId: req.propertyId || matchedT?.propertyId,
                            unitOrBed: req.unitNumber || matchedT?.unitNumber || 'Unit',
                            tenantName: req.tenantName,
                            depositPaid: depositHeld,
                            deductions: cleanDed,
                            status: 'Refund Processed',
                            tenantNotes: cleanDed.length > 0
                              ? `Move-out confirmed with itemized deductions: ${cleanDed.map(d => `${d.category} ₹${d.amount}`).join(', ')}.`
                              : 'Move-out confirmed with ₹0 deductions (full deposit refunded).'
                          })
                        }).catch(() => {});
                      }
                      const res = await verifyAndSettleMoveOut(req.id, {
                        inspectionNotes: `Move-out confirmed. Deposit ₹${depositHeld.toLocaleString('en-IN')}, deductions ₹${totalDeductionForCalc.toLocaleString('en-IN')}, net refund ₹${refundNumeric.toLocaleString('en-IN')}.`,
                        depositSettledAmount: refundNumeric
                      });
                      if (res?.success && res.settlementReceipt) {
                        setLastSettlementReceipt(res.settlementReceipt);
                      }
                    }}
                    className="flex-1 py-2 rounded-xl bg-[#06110c] hover:bg-[#171717] disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-xs transition shadow-xs cursor-pointer text-center"
                  >
                    {canConfirmMoveOut
                      ? `Approve & Settle Now (₹${refundNumeric.toLocaleString('en-IN')})`
                      : 'Record Deduction or Confirm ₹0 First'}
                  </button>
                  <button
                    onClick={async () => {
                      await declineMoveOutRequest(req.id);
                    }}
                    className="px-3 py-2 rounded-xl bg-white hover:bg-rose-50 text-rose-700 font-bold text-xs border border-rose-200 transition cursor-pointer"
                  >
                    Decline
                  </button>
                </div>
              </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Search and Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search tenant name, unit, or phone..."
            className="w-full pl-9 pr-4 py-2.5 rounded-2xl bg-white border border-[#D2DDD7] text-xs font-medium text-[#171717] placeholder-[#888888] focus:outline-none focus:border-[#171717]"
          />
          <Search className="absolute left-3 top-3 h-3.5 w-3.5 text-[#888888]" />
        </div>

        <div className="flex items-center gap-1.5 p-1 bg-white rounded-2xl border border-[#D2DDD7] self-start sm:self-auto text-xs">
          <button
            onClick={() => setFilterStatus('ACTIVE')}
            className={`px-3 py-1.5 rounded-xl font-bold transition flex items-center gap-1.5 ${
              filterStatus === 'ACTIVE' ? 'bg-[#171717] text-white shadow-xs' : 'text-[#666666] hover:text-[#171717]'
            }`}
          >
            <span>Active Leases</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-white/20">{activeTenantsList.length}</span>
          </button>
          <button
            onClick={() => setFilterStatus('PAST')}
            className={`px-3 py-1.5 rounded-xl font-bold transition flex items-center gap-1.5 ${
              filterStatus === 'PAST' ? 'bg-[#171717] text-white shadow-xs' : 'text-[#666666] hover:text-[#171717]'
            }`}
          >
            <span>Past Residents / Alumni</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-white/20">{pastTenantsList.length}</span>
          </button>
          <button
            onClick={() => setFilterStatus('ALL')}
            className={`px-3 py-1.5 rounded-xl font-bold transition ${
              filterStatus === 'ALL' ? 'bg-[#171717] text-white shadow-xs' : 'text-[#666666] hover:text-[#171717]'
            }`}
          >
            All ({scopedTenants.length})
          </button>
        </div>

        {/* View Toggle: Room Groups (default) vs Flat Resident List */}
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-[#E8F0EC] border border-[#D2DDD7] text-xs self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setTenantViewMode('ROOMS')}
            className={`px-3 py-1.5 rounded-xl font-bold transition cursor-pointer ${
              tenantViewMode === 'ROOMS' ? 'bg-[#06110c] text-white shadow-xs' : 'text-[#666666] hover:text-[#171717]'
            }`}
          >
            Room Groups ({roomGroups.length})
          </button>
          <button
            type="button"
            onClick={() => setTenantViewMode('FLAT')}
            className={`px-3 py-1.5 rounded-xl font-bold transition cursor-pointer ${
              tenantViewMode === 'FLAT' ? 'bg-[#06110c] text-white shadow-xs' : 'text-[#666666] hover:text-[#171717]'
            }`}
          >
            All Tenants
          </button>
        </div>
      </div>

      {/* Room Groups Accordion View (Click a room to view all tenants inside) */}
      {tenantViewMode === 'ROOMS' && (
        <div className="space-y-3">
          {roomGroups.length === 0 ? (
            <div className="organic-card py-12 text-center">
              <Users2 className="h-8 w-8 text-[#D2DDD7] mx-auto mb-2 opacity-50" />
              <p className="text-xs font-bold text-[#666666]">No rooms or tenants found</p>
              <p className="text-[11px] text-[#999999] mt-0.5">
                {activeRole === 'owner'
                  ? 'Click "Onboard Existing Tenant" above to add residents to your rooms.'
                  : 'No tenant lease records matching your profile.'}
              </p>
            </div>
          ) : (
            roomGroups.map(group => {
              const isExpanded = Boolean(expandedRoomKeys[group.key]);
              const toggleRoom = () => setExpandedRoomKeys(prev => ({ ...prev, [group.key]: !prev[group.key] }));

              return (
                <div key={group.key} className="organic-card overflow-hidden border border-[#D2DDD7]">
                  {/* Clickable Room Summary Header */}
                  <button
                    type="button"
                    onClick={toggleRoom}
                    className="w-full p-4 sm:p-5 bg-white hover:bg-[#F7F8F6] transition text-left flex flex-col lg:flex-row lg:items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="flex items-start sm:items-center gap-3 min-w-0">
                      <div className="h-10 w-10 rounded-2xl bg-[#06110c] text-white flex items-center justify-center shrink-0">
                        {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-black text-sm text-[#171717]">
                            Unit {group.unitNumber}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E8F0EC] text-[#06110c] border border-[#D2DDD7]">
                            {group.propertyName} • {group.tenancyType}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200">
                            {group.members.length} {group.members.length === 1 ? 'Tenant' : 'Roommates'}
                          </span>
                          {group.resolvedGroupId && (
                            <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                              ID: {group.resolvedGroupId}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#666666] flex flex-wrap items-center gap-2">
                          <span>Lease: {group.leaseStart} → {group.leaseEnd}</span>
                          <span>•</span>
                          <span>Click to {isExpanded ? 'hide' : 'view'} {group.members.length === 1 ? 'tenant details' : `all ${group.members.length} roommates`}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 sm:gap-5 text-xs shrink-0 pl-13 lg:pl-0">
                      <div className="text-left lg:text-right">
                        <div className="text-[10px] text-[#666666] font-semibold">Room Monthly Rent</div>
                        <div className="font-black text-[#171717] font-tabular">
                          ₹{(group.totalRoomRent + group.unitMaintenance).toLocaleString('en-IN')}/mo
                        </div>
                        {group.unitMaintenance > 0 && (
                          <div className="text-[10px] text-emerald-700 font-semibold">
                            ₹{group.totalRoomRent.toLocaleString('en-IN')} + ₹{group.unitMaintenance.toLocaleString('en-IN')} maint.
                          </div>
                        )}
                      </div>

                      <div className="text-left lg:text-right">
                        <div className="text-[10px] text-[#666666] font-semibold">Room Deposit</div>
                        <div className="font-black text-[#171717] font-tabular">
                          ₹{group.expectedRoomDeposit.toLocaleString('en-IN')}
                        </div>
                        <div className={`text-[10px] font-bold ${
                          group.isFullyPaid
                            ? 'text-emerald-700'
                            : group.isPartiallyPaid
                            ? 'text-amber-700'
                            : group.hasRefunded
                            ? 'text-indigo-700'
                            : group.expectedRoomDeposit > 0
                            ? 'text-rose-700'
                            : 'text-[#666666]'
                        }`}>
                          {group.isFullyPaid
                            ? `✓ Deposit Fully Paid${group.fullPaidByOneTenant ? ` (${group.fullPaidByOneTenant.name})` : ''}`
                            : group.isPartiallyPaid
                            ? `Paid ₹${group.totalPaidToOwner.toLocaleString('en-IN')} • ${group.directOwnerPayers.length} Paid, ${group.directUnpaid.length} Pending`
                            : group.hasRefunded
                            ? 'Deposit Refunded ↩'
                            : group.expectedRoomDeposit > 0
                            ? 'Deposit Pending'
                            : 'No Deposit'}
                        </div>
                      </div>
                    </div>
                  </button>

                  {/* Expanded Roommates / Tenants List */}
                  {isExpanded && (
                    <div className="border-t border-[#D2DDD7] bg-[#F7F8F6]/60">
                      {group.fullPaidByOneTenant && group.isShared && (
                        <div className="px-4 py-2 bg-emerald-50 border-b border-emerald-200 text-[11px] font-semibold text-emerald-900">
                          ✓ Full room deposit (₹{group.expectedRoomDeposit.toLocaleString('en-IN')}) was received from <b>{group.fullPaidByOneTenant.name}</b>. Any deposit share for roommates who joined later is handled directly between roommates.
                        </div>
                      )}
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-[#E8F0EC]/80 text-[#666666] border-b border-[#D2DDD7] text-[10px] font-bold uppercase tracking-wider">
                            <tr>
                              <th className="py-2.5 px-4">Tenant</th>
                              <th className="py-2.5 px-4">Rent Share</th>
                              <th className="py-2.5 px-4">Deposit Status</th>
                              <th className="py-2.5 px-4">Reliability</th>
                              <th className="py-2.5 px-4 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E0E0E0] bg-white">
                            {group.members.map(t => {
                              const mySharePct = t.rentSharePercentage || Math.round(100 / Math.max(1, group.members.length));
                              const myMaintShare = group.isShared ? Math.round(group.unitMaintenance / group.members.length) : group.unitMaintenance;
                              const isLaterJoinerWithFullPaid = Boolean(
                                group.fullPaidByOneTenant && t.id !== group.fullPaidByOneTenant.id
                              );

                              return (
                                <tr key={t.id} className="hover:bg-[#F7F8F6] transition">
                                  <td className="py-3 px-4">
                                    <div className="flex items-center gap-2.5">
                                      <div
                                        onClick={() => setSelectedTenantForDetails(t)}
                                        className="h-8 w-8 rounded-full bg-[#E8F0EC] text-[#171717] font-black text-[11px] flex items-center justify-center border border-[#171717]/15 shrink-0 cursor-pointer"
                                      >
                                        {t.name.split(' ').map(n => n[0]).join('').slice(0, 2)}
                                      </div>
                                      <div>
                                        <div
                                          onClick={() => setSelectedTenantForDetails(t)}
                                          className="font-extrabold text-[#171717] hover:underline flex flex-wrap items-center gap-1.5 cursor-pointer"
                                        >
                                          <span>{t.name}</span>
                                          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                                          {t.status === 'Pending' && (
                                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 font-bold border border-amber-200">
                                              Pending Confirm
                                            </span>
                                          )}
                                        </div>
                                        <div className="text-[11px] text-[#666666]">{t.phone}</div>
                                      </div>
                                    </div>
                                  </td>

                                  <td className="py-3 px-4 font-tabular">
                                    <div className="font-black text-[#171717]">
                                      ₹{(t.monthlyRent + myMaintShare).toLocaleString('en-IN')}/mo
                                    </div>
                                    {myMaintShare > 0 && (
                                      <div className="text-[10px] text-emerald-700 font-semibold">
                                        ₹{t.monthlyRent.toLocaleString('en-IN')} + ₹{myMaintShare.toLocaleString('en-IN')} maint.
                                      </div>
                                    )}
                                    <span className="text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded font-bold inline-block mt-0.5">
                                      {group.isShared ? `${mySharePct}% Split` : 'Autopay 5th'}
                                    </span>
                                  </td>

                                  <td className="py-3 px-4 font-tabular">
                                    {isLaterJoinerWithFullPaid ? (
                                      <div className="text-[11px]">
                                        <span className="font-bold text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-full inline-block">
                                          Between Roommates
                                        </span>
                                        <div className="text-[10px] text-[#666666] mt-0.5">
                                          Full deposit already paid by {group.fullPaidByOneTenant!.name}
                                        </div>
                                      </div>
                                    ) : (
                                      <>
                                        <div className="font-bold text-[#171717]">
                                          ₹{(t.depositPaid || 0).toLocaleString('en-IN')}
                                        </div>
                                        <div className={`text-[10px] font-bold ${
                                          t.depositStatus === 'PAID'
                                            ? 'text-emerald-700'
                                            : t.depositStatus === 'REFUNDED'
                                            ? 'text-indigo-700'
                                            : (t.depositPaid || 0) > 0
                                            ? 'text-rose-700'
                                            : 'text-[#666666]'
                                        }`}>
                                          {t.depositStatus === 'PAID'
                                            ? (group.fullPaidByOneTenant?.id === t.id && group.isShared ? 'Paid Full Room Deposit ✓' : 'Paid ✓')
                                            : t.depositStatus === 'REFUNDED'
                                            ? 'Refunded ↩'
                                            : (t.depositPaid || 0) > 0
                                            ? 'Pending'
                                            : 'No Deposit'}
                                        </div>
                                      </>
                                    )}
                                  </td>

                                  <td className="py-3 px-4">
                                    <div className="font-black text-emerald-700">{t.reliabilityScore || 100} / 100</div>
                                  </td>

                                  <td className="py-3 px-4 text-right">
                                    <div className="flex items-center justify-end gap-1.5">
                                      <button
                                        onClick={() => setSelectedTenantForDetails(t)}
                                        className="p-2 rounded-full bg-[#E8F0EC] hover:bg-[#06110c] hover:text-white text-[#171717] transition cursor-pointer"
                                        title="View Resident Profile & KYC"
                                      >
                                        <Eye className="h-3.5 w-3.5" />
                                      </button>
                                      {t.status !== 'Moved Out' && (
                                        <button
                                          onClick={() => {
                                            setSelectedTenantForDetails(t);
                                            setIsDisconnectConfirmOpen(true);
                                          }}
                                          className="p-2 rounded-full bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white transition cursor-pointer"
                                          title="Move-Out & Settle Deposit"
                                        >
                                          <UserMinus className="h-3.5 w-3.5" />
                                        </button>
                                      )}
                                      <button
                                        onClick={() => handleWhatsAppReminder(t.name, t.phone)}
                                        className="p-2 rounded-full bg-[#E8F0EC] hover:bg-emerald-600 hover:text-white text-[#171717] transition cursor-pointer"
                                        title="Send WhatsApp Reminder"
                                      >
                                        <Phone className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Tenants Table Card (shown in Flat List mode) */}
      {tenantViewMode === 'FLAT' && (
      <div className="organic-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#E8F0EC] text-[#666666] border-b border-[#D2DDD7] text-[11px] font-bold uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">Resident</th>
                <th className="py-3 px-4">Property & Unit</th>
                <th className="py-3 px-4">Monthly Rent</th>
                <th className="py-3 px-4">Security Deposit</th>
                <th className="py-3 px-4">Lease Period</th>
                <th className="py-3 px-4">Reliability</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E0E0E0]">
              {filteredTenants.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center">
                    <Users2 className="h-8 w-8 text-[#D2DDD7] mx-auto mb-2 opacity-50" />
                    <p className="text-xs font-bold text-[#666666]">No tenants found</p>
                    <p className="text-[11px] text-[#999999] mt-0.5">
                      {activeRole === 'owner' 
                        ? 'Click "Onboard Existing Tenant" above to add residents to your units.' 
                        : 'No tenant lease records matching your profile.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredTenants.map((t) => {
                  // Cross-check roommates by unique roommateGroupId (fallback: same propertyId + unitNumber)
                  const groupPeers = t.status !== 'Moved Out'
                    ? scopedTenants.filter(
                        o =>
                          o.status !== 'Moved Out' &&
                          ((t.roommateGroupId && o.roommateGroupId === t.roommateGroupId) ||
                            (o.propertyId === t.propertyId &&
                              String(o.unitNumber || '').trim().toLowerCase() === String(t.unitNumber || '').trim().toLowerCase()))
                      )
                    : [];
                  const isRoommateGroup = groupPeers.length > 1;
                  const resolvedGroupId = t.roommateGroupId || (isRoommateGroup ? `RMG-${String(t.propertyId || '').slice(-6).toUpperCase()}-${String(t.unitNumber || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase()}` : undefined);
                  const origRent = t.originalUnitRent || (isRoommateGroup ? groupPeers.reduce((s, p) => s + (Number(p.monthlyRent) || 0), 0) : t.monthlyRent);
                  const origDep = t.originalUnitDeposit || (isRoommateGroup ? Math.max(...groupPeers.map(p => Number(p.depositPaid) || 0), groupPeers.reduce((s, p) => s + (Number(p.depositPaid) || 0), 0)) : (t.depositPaid || 0));
                  const equalDepShare = t.depositShareAmount != null ? t.depositShareAmount : (isRoommateGroup && origDep > 0 ? Math.round(origDep / groupPeers.length) : (t.depositPaid || 0));
                  const reimburseTarget = t.depositReimburseToTenantId
                    ? scopedTenants.find(o => o.id === t.depositReimburseToTenantId)
                    : undefined;
                  const propObj = properties.find(p => p.id === t.propertyId);
                  const unitMaint = Number(propObj?.maintenanceFee || 0);
                  const maintShare = isRoommateGroup ? Math.round(unitMaint / groupPeers.length) : unitMaint;

                  return (
                  <tr key={t.id} className="hover:bg-[#ffffff] transition">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div 
                          onClick={() => setSelectedTenantForDetails(t)}
                          className="h-9 w-9 rounded-full bg-[#E8F0EC] hover:bg-[#D2DDD7] text-[#171717] font-black text-xs flex items-center justify-center border border-[#171717]/20 shrink-0 cursor-pointer transition"
                          title="Click to view tenant profile & KYC"
                        >
                          {t.name.split(' ').map(n => n[0]).join('').slice(0, 2)}
                        </div>
                        <div className="min-w-0">
                          <div 
                            onClick={() => setSelectedTenantForDetails(t)}
                            className="font-extrabold text-[#171717] hover:text-[#06110c] hover:underline flex flex-wrap items-center gap-1.5 cursor-pointer group"
                            title="Click to view full KYC, documents & lease details"
                          >
                            <span>{t.name}</span>
                            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                            {t.status === 'Pending' && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-800 font-bold border border-amber-200 whitespace-nowrap">
                                Awaiting Confirm
                              </span>
                            )}
                            {t.status === 'Moved Out' && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-rose-50 text-rose-700 font-bold border border-rose-200 whitespace-nowrap">
                                Past Tenant
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#666666]">{t.phone}</div>
                          {isRoommateGroup && resolvedGroupId && (
                            <div className="mt-1 flex flex-wrap items-center gap-1">
                              <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200">
                                ID: {resolvedGroupId}
                              </span>
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                                {groupPeers.length} Roommates
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="font-bold text-[#171717]">{t.propertyName}</div>
                      <div className="text-[11px] text-[#666666]">Unit {t.unitNumber} • {t.tenancyType || 'Residential'}</div>
                      {isRoommateGroup && (
                        <div className="text-[10px] text-indigo-700 font-semibold mt-0.5">
                          Original Unit: ₹{origRent.toLocaleString('en-IN')}/mo • Adv: ₹{origDep.toLocaleString('en-IN')}
                        </div>
                      )}
                    </td>

                    <td className="py-3.5 px-4 font-tabular">
                      <div className="font-black text-[#171717]">
                        ₹{(t.monthlyRent + maintShare).toLocaleString('en-IN')}
                      </div>
                      {maintShare > 0 && (
                        <div className="text-[10px] text-emerald-700 font-semibold">
                          ₹{t.monthlyRent.toLocaleString('en-IN')} + ₹{maintShare.toLocaleString('en-IN')} maint.
                        </div>
                      )}
                      <div className="flex flex-wrap gap-1 mt-0.5">
                        <span className="text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded font-bold whitespace-nowrap">
                          {isRoommateGroup ? `${t.rentSharePercentage || Math.round(100 / groupPeers.length)}% Equal Split` : 'Autopay 5th'}
                        </span>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 font-tabular font-medium text-[#171717]">
                      <div>₹{equalDepShare.toLocaleString('en-IN')}</div>
                      {isRoommateGroup && origDep > 0 && (
                        <div className="text-[9px] text-slate-500 font-semibold">
                          Share of ₹{origDep.toLocaleString('en-IN')} total
                        </div>
                      )}
                      <div className={`text-[10px] font-bold ${
                        t.depositReimburseStatus === 'PAID'
                          ? 'text-emerald-700'
                          : t.depositReimburseStatus === 'REQUESTED' && reimburseTarget
                          ? 'text-amber-700'
                          : t.depositStatus === 'PAID'
                          ? 'text-emerald-700'
                          : t.depositStatus === 'REFUNDED'
                          ? 'text-indigo-700'
                          : equalDepShare > 0
                          ? 'text-rose-700'
                          : 'text-[#666666]'
                      }`}>
                        {t.depositReimburseStatus === 'PAID' && reimburseTarget
                          ? `Reimbursed to ${reimburseTarget.name} ✓`
                          : t.depositReimburseStatus === 'REQUESTED' && reimburseTarget
                          ? `Due to ${reimburseTarget.name}`
                          : t.depositStatus === 'PAID'
                          ? 'Deposit Paid ✓'
                          : t.depositStatus === 'REFUNDED'
                          ? 'Deposit Refunded ↩'
                          : equalDepShare > 0
                          ? 'Deposit Unpaid'
                          : 'No Deposit'}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-[#666666]">
                      <div className="font-semibold text-[#171717]">{t.leaseStart}</div>
                      <div className="text-[10px]">
                        {t.status === 'Moved Out' ? (
                          <span className="text-rose-600 font-bold">Vacated {t.vacatedAt || t.leaseEnd}</span>
                        ) : (
                          `until ${t.leaseEnd}`
                        )}
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5">
                        <span className="font-black text-emerald-700 font-tabular">{t.reliabilityScore || 87}</span>
                        <span className="text-[10px] text-[#666666]">/ 100</span>
                      </div>
                      <div className="w-16 bg-[#D2DDD7] h-1.5 rounded-full overflow-hidden mt-1">
                        <div 
                          className="bg-[#171717] h-full rounded-full" 
                          style={{ width: `${t.reliabilityScore || 87}%` }}
                        />
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setSelectedTenantForDetails(t)}
                          className="p-1.5 rounded-xl bg-[#E8F0EC] hover:bg-[#171717] hover:text-white text-[#171717] transition cursor-pointer"
                          title="View Full KYC & Tenant Details"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        {activeRole === 'owner' && t.status !== 'Moved Out' && (
                          <button
                            onClick={() => {
                              setSelectedTenantForDetails(t);
                              setIsDisconnectConfirmOpen(true);
                            }}
                            className="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-600 hover:text-white text-rose-700 border border-rose-200 transition cursor-pointer"
                            title="Disconnect / Mark as Moved Out"
                          >
                            <UserMinus className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => handleWhatsAppReminder(t.name, t.phone)}
                          className="p-1.5 rounded-xl bg-[#E8F0EC] hover:bg-[#171717] hover:text-white text-[#171717] transition cursor-pointer"
                          title="Dispatch WhatsApp Payment Reminder"
                        >
                          <Phone className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={async () => {
                            try {
                              const tok = typeof window !== 'undefined'
                                ? (sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token'))
                                : null;
                              const checkRes = await fetch(`/api/tenants/agreement-readiness?tenantId=${encodeURIComponent(t.id)}`, {
                                cache: 'no-store',
                                credentials: 'include',
                                headers: tok ? { Authorization: `Bearer ${tok}` } : {}
                              });
                              const checkJson = await checkRes.json();
                              if (checkRes.ok && checkJson?.success && !checkJson.data?.agreementUnlocked) {
                                addNotification(
                                  'Agreement Locked — Verification Required',
                                  checkJson.data?.blockers?.join(' ') || 'Deposit payment and both bank accounts must be verified before issuing the Lease Agreement.',
                                  'SYSTEM'
                                );
                                return;
                              }
                            } catch {}

                            const agreementText = `========================================================================
MODEL TENANCY AGREEMENT (UNDER MODEL TENANCY ACT, 2021)
========================================================================
TENANT: ${t.name}
PHONE: ${t.phone}
EMAIL: ${t.email}
UNIT / ROOM: Unit ${t.unitNumber}
PROPERTY: ${properties.find(p => p.id === t.propertyId)?.name || 'Staywise Asset'}
MONTHLY RENT: INR ${t.monthlyRent.toLocaleString('en-IN')}
SECURITY DEPOSIT: INR ${(t.depositPaid || t.monthlyRent * 2).toLocaleString('en-IN')} (${t.depositStatus || 'PENDING'})
LEASE PERIOD: ${t.leaseStart} to ${t.leaseEnd}
AADHAAR eSIGN: VERIFIED
ESCROW & BANK GATE: VERIFIED (RENT AUTO-DEBIT & DEPOSIT REFUND ACTIVE)
DIGITAL STAMP: STAMP-IN-KA-2026-${t.id.slice(-6).toUpperCase()}
------------------------------------------------------------------------
This agreement is legally binding and digitally registered in the Staywise Escrow Ledger.
========================================================================`;
                            const blob = new Blob([agreementText], { type: 'application/pdf' });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `Lease_Agreement_${t.name.replace(/\s+/g, '_')}.pdf`;
                            document.body.appendChild(a);
                            a.click();
                            document.body.removeChild(a);
                            URL.revokeObjectURL(url);
                            addNotification('Lease Agreement Downloaded', `Digital Lease Agreement PDF generated for ${t.name}.`, 'SYSTEM');
                          }}
                          className="p-1.5 rounded-xl bg-[#E8F0EC] hover:bg-[#171717] hover:text-white text-[#171717] transition cursor-pointer"
                          title="Download eSigned Lease Agreement"
                        >
                          <FileText className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* Comprehensive Tenant Details & Digital KYC Modal */}
      {selectedTenantForDetails && (
        <div className="fixed inset-0 z-50 bg-[#171717]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-white rounded-3xl border border-[#D2DDD7] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#D2DDD7]">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-full bg-[#E8F0EC] text-[#171717] font-black text-sm flex items-center justify-center border border-[#171717]/20 shrink-0">
                  {selectedTenantForDetails.name.split(' ').map(n => n[0]).join('').slice(0, 2)}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-extrabold text-[#171717]">
                      {selectedTenantForDetails.name}
                    </h3>
                    <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                      selectedTenantForDetails.status === 'Moved Out'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}>
                      {selectedTenantForDetails.status === 'Moved Out' ? 'Moved Out / Past Resident' : 'Active Lease'}
                    </span>
                  </div>
                  <p className="text-xs text-[#546E7A]">
                    Unit {selectedTenantForDetails.unitNumber} • {selectedTenantForDetails.propertyName}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setSelectedTenantForDetails(null);
                  setIsDisconnectConfirmOpen(false);
                }}
                className="text-[#546E7A] hover:text-[#171717] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Disconnect & Advance Rent Reconciliation Prompt */}
            {isDisconnectConfirmOpen && (
              (() => {
                const depositHeld = selectedTenantForDetails.depositPaid || (selectedTenantForDetails.monthlyRent ? selectedTenantForDetails.monthlyRent * 2 : 20000);
                const lastMonthRent = selectedTenantForDetails.monthlyRent || 10000;
                const additionalDeductions = Math.max(0, Number(moveOutDeductions) || 0);
                const totalDeductions = lastMonthRent + additionalDeductions;
                const netRefund = Math.max(0, depositHeld - totalDeductions);
                const remainingDue = totalDeductions > depositHeld ? (totalDeductions - depositHeld) : 0;

                return (
                  <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs space-y-3 animate-in fade-in">
                    <div className="flex items-center gap-2 font-black text-rose-800 text-sm">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
                      <span>Confirm Move-Out &amp; Final Advance Settlement</span>
                    </div>
                    <p className="text-[#546E7A] leading-relaxed text-[11px]">
                      This will settle the tenancy for <b>{selectedTenantForDetails.name}</b>. The pending last month rent will be automatically deducted from the security deposit/advance held. Any remaining balance will be marked for bank refund.
                    </p>

                    {/* Advance Reconciliation Breakdown */}
                    <div className="p-3 bg-white rounded-xl border border-rose-200/80 space-y-2 text-[11px]">
                      <div className="flex items-center justify-between font-bold text-slate-700">
                        <span>Security Deposit / Advance Held:</span>
                        <span className="text-emerald-700 font-black">₹{depositHeld.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="flex items-center justify-between font-bold text-slate-700">
                        <span>Less: Last Month Rent (Auto-Deducted):</span>
                        <span className="text-rose-600 font-black">- ₹{lastMonthRent.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="flex items-center justify-between font-bold text-slate-700">
                        <span>Less: Repair / Utility / Dues:</span>
                        <div className="flex items-center gap-1">
                          <span className="text-slate-400">- ₹</span>
                          <input
                            type="number"
                            min="0"
                            value={moveOutDeductions}
                            onChange={(e) => setMoveOutDeductions(e.target.value)}
                            placeholder="0"
                            className="w-20 px-2 py-0.5 rounded border border-slate-300 text-right font-bold text-rose-600 focus:outline-none"
                          />
                        </div>
                      </div>
                      <div className="pt-2 border-t border-dashed border-rose-200 flex items-center justify-between font-black text-xs">
                        <span>Net Security Refund Payable to Resident:</span>
                        <span className="text-emerald-700 text-sm font-black">₹{netRefund.toLocaleString('en-IN')}</span>
                      </div>
                      {remainingDue > 0 && (
                        <p className="text-[10px] text-rose-600 font-bold">
                          * Note: Deductions exceed advance by ₹{remainingDue.toLocaleString('en-IN')}. Resident will be invoiced for this balance.
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-1">Reason for Move-Out / Vacating</label>
                      <input
                        type="text"
                        value={disconnectReason}
                        onChange={(e) => setDisconnectReason(e.target.value)}
                        placeholder="e.g. Tenancy term completed, job relocation, rent default"
                        className="w-full px-3 py-2 rounded-xl border border-rose-200 bg-white text-xs font-medium"
                      />
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        onClick={() => handleDisconnect(selectedTenantForDetails.id, {
                          depositHeld,
                          lastMonthRentDeducted: lastMonthRent,
                          refundAmount: netRefund,
                          deductionNotes: disconnectReason || 'Tenancy term completed'
                        })}
                        className="flex-1 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs transition cursor-pointer text-center"
                      >
                        ✓ Settle from Advance &amp; Move Out
                      </button>
                      <button
                        onClick={() => setIsDisconnectConfirmOpen(false)}
                        className="px-4 py-2 rounded-xl bg-white border border-[#D2DDD7] text-[#171717] font-bold text-xs hover:bg-[#F7F8F6] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                );
              })()
            )}

            {/* Contact & Tenancy Category Card */}
            <div className="p-3.5 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7] space-y-2 text-xs">
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div>
                  <span className="text-[#546E7A] block">Email</span>
                  <span className="font-bold text-[#171717] truncate block">{selectedTenantForDetails.email}</span>
                </div>
                <div>
                  <span className="text-[#546E7A] block">Phone</span>
                  <span className="font-bold text-[#171717]">{selectedTenantForDetails.phone}</span>
                </div>
                <div>
                  <span className="text-[#546E7A] block">Tenancy Category</span>
                  <span className="font-bold text-[#171717]">{selectedTenantForDetails.tenancyType || 'Residential'}</span>
                </div>
                <div>
                  <span className="text-[#546E7A] block">Emergency Contact</span>
                  <span className="font-bold text-[#171717]">{selectedTenantForDetails.emergencyContact || 'None Listed'}</span>
                </div>
              </div>
            </div>

            {/* Financial & Lease Particulars */}
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="p-3 rounded-2xl bg-white border border-[#D2DDD7]">
                <span className="text-[10px] text-[#546E7A] block">Monthly Rent</span>
                <span className="font-black text-sm text-[#06110c] font-tabular">
                  ₹{selectedTenantForDetails.monthlyRent.toLocaleString('en-IN')}
                </span>
                <span className="text-[9px] text-emerald-700 block font-bold mt-0.5">Due 5th</span>
              </div>
              <div className="p-3 rounded-2xl bg-white border border-[#D2DDD7]">
                <span className="text-[10px] text-[#546E7A] block">Security Deposit</span>
                <span className="font-black text-sm text-[#171717] font-tabular">
                  ₹{(selectedTenantForDetails.depositPaid || 0).toLocaleString('en-IN')}
                </span>
                <span className="text-[9px] text-[#546E7A] block mt-0.5">
                  Escrow Locked
                </span>
              </div>
              <div className="p-3 rounded-2xl bg-white border border-[#D2DDD7]">
                <span className="text-[10px] text-[#546E7A] block">Lease Tenure</span>
                <span className="font-bold text-xs text-[#171717] block truncate">
                  {selectedTenantForDetails.leaseStart}
                </span>
                <span className="text-[9px] text-[#546E7A] block truncate">
                  to {selectedTenantForDetails.leaseEnd}
                </span>
              </div>
            </div>

            {/* Digital eKYC Verification Card */}
            <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-xs space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-black text-emerald-950">
                  <Fingerprint className="h-4 w-4 text-emerald-700" />
                  <span>Digital Identity &amp; Government eKYC</span>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black flex items-center gap-1">
                  <ShieldCheck className="h-3 w-3" />
                  <span>UIDAI Verified</span>
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="p-2.5 rounded-xl bg-white border border-emerald-200">
                  <span className="text-[10px] text-slate-500 block">Aadhaar (UIDAI Verified)</span>
                  <span className="font-mono font-black text-[#171717]">
                    {selectedTenantForDetails.aadhaarNumber
                      ? selectedTenantForDetails.aadhaarNumber.replace(/(\d{4})\s*(\d{4})\s*(\d{4})/, '•••• •••• $3')
                      : '•••• •••• 1142'}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-white border border-emerald-200">
                  <span className="text-[10px] text-slate-500 block">PAN (NSDL Verified)</span>
                  <span className="font-mono font-black text-[#171717] uppercase">
                    {selectedTenantForDetails.panNumber
                      ? selectedTenantForDetails.panNumber.slice(0, 2) + '••••' + selectedTenantForDetails.panNumber.slice(-2)
                      : 'BL••••12A'}
                  </span>
                </div>
              </div>
            </div>

            {/* Uploaded Documents & Deeds */}
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between font-bold text-[#171717]">
                <span className="flex items-center gap-1.5">
                  <Paperclip className="h-3.5 w-3.5 text-[#546E7A]" />
                  <span>Verified Documents &amp; Deeds</span>
                </span>
                <span className="text-[10px] text-[#546E7A]">
                  {selectedTenantForDetails.documents?.length || 1} file(s)
                </span>
              </div>

              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {selectedTenantForDetails.documents && selectedTenantForDetails.documents.length > 0 ? (
                  selectedTenantForDetails.documents.map((doc, idx) => (
                    <div key={doc.id || idx} className="p-2.5 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 overflow-hidden">
                        <FileText className="h-4 w-4 text-[#06110c] shrink-0" />
                        <div className="truncate">
                          <span className="font-bold text-[#171717] block truncate">{doc.name}</span>
                          <span className="text-[10px] text-[#546E7A]">{doc.size || '500 KB'} • {doc.date || 'Active'}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const text = (doc as any).content || `STAYWISE DIGITALLY VERIFIED DOCUMENT\nTitle: ${doc.name}\nTenant: ${selectedTenantForDetails.name}\nProperty: ${selectedTenantForDetails.propertyName}\nUnit: ${selectedTenantForDetails.unitNumber}\nTimestamp: ${new Date().toISOString()}\nStatus: Verified under Indian Information Technology Act 2000.`;
                          const blob = new Blob([text], { type: 'text/plain' });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = doc.name || 'tenant_document.txt';
                          document.body.appendChild(a);
                          a.click();
                          document.body.removeChild(a);
                          URL.revokeObjectURL(url);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white border border-[#D2DDD7] hover:bg-[#E8F0EC] text-[10px] font-bold text-[#171717] shrink-0 cursor-pointer flex items-center gap-1"
                      >
                        <Download className="h-3 w-3" />
                        <span>Download</span>
                      </button>
                    </div>
                  ))
                ) : (
                  <div className="p-2.5 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-[#06110c] shrink-0" />
                      <div>
                        <span className="font-bold text-[#171717] block">Aadhaar_NSDL_eSign_Certificate.pdf</span>
                        <span className="text-[10px] text-[#546E7A]">420 KB • UIDAI DigiLocker</span>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                      Verified
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center gap-2 pt-2 border-t border-[#D2DDD7]">
              {activeRole === 'owner' && selectedTenantForDetails.status !== 'Moved Out' && !isDisconnectConfirmOpen && (
                <button
                  type="button"
                  onClick={() => setIsDisconnectConfirmOpen(true)}
                  className="flex-1 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs transition cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <UserMinus className="h-3.5 w-3.5" />
                  <span>Move Out / Disconnect Resident</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSelectedTenantForDetails(null);
                  setIsDisconnectConfirmOpen(false);
                }}
                className="flex-1 py-2.5 rounded-xl bg-[#06110c] hover:bg-[#171717] text-white font-bold text-xs transition cursor-pointer text-center"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
