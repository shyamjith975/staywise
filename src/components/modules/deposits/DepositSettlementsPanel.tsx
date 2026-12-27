'use client';

import React, { useState, useMemo } from 'react';
import { useAppState } from '../../../context/AppStateContext';
import { DepositSettlementDispute } from '../../../types';
import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Trash2,
  X,
  Paintbrush,
  Wrench,
  Sparkles,
  Receipt,
  Zap,
  FileText
} from 'lucide-react';

const DEDUCTION_CATEGORIES = [
  'Painting',
  'Cleaning',
  'Maintenance / Repairs',
  'Pending Rent / Dues',
  'Electricity / Utilities',
  'Other Damages'
] as const;

type DeductionCategory = typeof DEDUCTION_CATEGORIES[number];

function inferCategory(label: string): DeductionCategory {
  const l = label.toLowerCase();
  if (l.includes('paint') || l.includes('wall') || l.includes('putty')) return 'Painting';
  if (l.includes('clean') || l.includes('deep clean') || l.includes('sanitiz')) return 'Cleaning';
  if (l.includes('electric') || l.includes('kseb') || l.includes('bescom') || l.includes('power') || l.includes('water') || l.includes('utility')) return 'Electricity / Utilities';
  if (l.includes('rent') || l.includes('due') || l.includes('arrears') || l.includes('unpaid')) return 'Pending Rent / Dues';
  if (l.includes('repair') || l.includes('maint') || l.includes('plumb') || l.includes('lock') || l.includes('ac')) return 'Maintenance / Repairs';
  return 'Other Damages';
}

function categoryIcon(cat: DeductionCategory) {
  switch (cat) {
    case 'Painting': return <Paintbrush className="h-3.5 w-3.5 text-indigo-700" />;
    case 'Cleaning': return <Sparkles className="h-3.5 w-3.5 text-teal-700" />;
    case 'Maintenance / Repairs': return <Wrench className="h-3.5 w-3.5 text-amber-700" />;
    case 'Pending Rent / Dues': return <Receipt className="h-3.5 w-3.5 text-rose-700" />;
    case 'Electricity / Utilities': return <Zap className="h-3.5 w-3.5 text-orange-700" />;
    default: return <FileText className="h-3.5 w-3.5 text-slate-700" />;
  }
}

interface DepositSettlementsPanelProps {
  title?: string;
  subtitle?: string;
  compact?: boolean;
}

export default function DepositSettlementsPanel({
  title = 'Deposit Collected, Refunded & Deductions',
  subtitle = 'Live tracking of security deposits collected, held, refunded, and itemized deductions (Painting, Cleaning, Maintenance & Dues).',
  compact = false
}: DepositSettlementsPanelProps) {
  const {
    currentUser,
    activeRole,
    properties,
    tenants,
    depositDisputes,
    resolveDepositDispute,
    addNotification,
    refreshData
  } = useAppState();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [depositTableTab, setDepositTableTab] = useState<'PAID' | 'PENDING'>('PAID');
  const [selectedTenantId, setSelectedTenantId] = useState('');
  const [depositPaidInput, setDepositPaidInput] = useState('');
  const [deductionLines, setDeductionLines] = useState<Array<{ category: DeductionCategory; item: string; amount: string }>>([
    { category: 'Painting', item: 'Wall repaint & touch-up', amount: '' }
  ]);
  const [settlementStatus, setSettlementStatus] = useState<DepositSettlementDispute['status']>('Pending Review');
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const getToken = () => {
    if (typeof window === 'undefined') return null;
    return sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token');
  };

  const scopedProperties = useMemo(
    () => (activeRole === 'admin' ? properties : properties.filter(p => p.ownerId === currentUser?.id)),
    [activeRole, properties, currentUser?.id]
  );
  const scopedPropIds = useMemo(() => new Set(scopedProperties.map(p => p.id)), [scopedProperties]);

  const scopedTenants = useMemo(() => {
    if (activeRole === 'admin') return tenants;
    if (activeRole === 'tenant') {
      return tenants.filter(
        t => t.userId === currentUser?.id || (currentUser?.email && t.email.toLowerCase() === currentUser.email.toLowerCase())
      );
    }
    return tenants.filter(t => scopedPropIds.has(t.propertyId));
  }, [activeRole, tenants, currentUser?.id, currentUser?.email, scopedPropIds]);

  const scopedSettlements = useMemo(() => {
    if (activeRole === 'admin') return depositDisputes;
    if (activeRole === 'tenant') {
      return depositDisputes.filter(
        d =>
          scopedTenants.some(t => t.name && d.tenantName && t.name.toLowerCase() === d.tenantName.toLowerCase()) ||
          (currentUser?.name && d.tenantName?.toLowerCase().includes(currentUser.name.toLowerCase()))
      );
    }
    return depositDisputes.filter(d => d.propertyId && scopedPropIds.has(d.propertyId));
  }, [activeRole, depositDisputes, scopedTenants, scopedPropIds, currentUser?.name]);

  // Aggregate STRICTLY from actually PAID/REFUNDED deposits — never mix unpaid/PENDING into Financial totals!
  const paidTenantsList = useMemo(
    () => scopedTenants.filter(t => t.depositStatus === 'PAID' || t.depositStatus === 'REFUNDED'),
    [scopedTenants]
  );
  const pendingTenantsList = useMemo(
    () => scopedTenants.filter(t => t.depositStatus !== 'PAID' && t.depositStatus !== 'REFUNDED' && Number(t.depositPaid || 0) > 0),
    [scopedTenants]
  );

  const stats = useMemo(() => {
    // Only PAID / REFUNDED tenants count as collected cash
    const totalCollected = paidTenantsList.reduce((sum, t) => sum + Number(t.depositPaid || 0), 0);
    const totalPendingUnpaid = pendingTenantsList.reduce((sum, t) => sum + Number(t.depositPaid || 0), 0);

    // Track tenants that have an explicit settlement record so we ALWAYS use net refund (after deductions), never gross depositPaid!
    const settledTenantKeys = new Set(
      scopedSettlements
        .filter(s => s.status === 'Refund Processed' || s.status === 'SETTLED_REFUNDED' || s.status === 'Agreed')
        .map(s => `${String(s.propertyId || '').toLowerCase()}:${String(s.tenantName || '').toLowerCase()}`)
    );

    // Paid tenants marked REFUNDED who do NOT have an explicit settlement record (no deductions logged)
    const fallbackTenantRefunded = paidTenantsList
      .filter(t =>
        t.depositStatus === 'REFUNDED' &&
        !settledTenantKeys.has(`${String(t.propertyId || '').toLowerCase()}:${String(t.name || '').toLowerCase()}`)
      )
      .reduce((sum, t) => sum + Number(t.depositPaid || 0), 0);

    let totalDeductions = 0;
    let settlementRefunded = 0;
    let pendingSettlementCount = 0;
    const categoryTotals: Record<DeductionCategory, number> = {
      'Painting': 0,
      'Cleaning': 0,
      'Maintenance / Repairs': 0,
      'Pending Rent / Dues': 0,
      'Electricity / Utilities': 0,
      'Other Damages': 0
    };

    for (const s of scopedSettlements) {
      const isRefunded = s.status === 'Refund Processed' || s.status === 'SETTLED_REFUNDED' || s.status === 'Agreed';
      if (isRefunded) {
        settlementRefunded += Number(s.proposedRefund || 0);
      } else {
        pendingSettlementCount++;
      }
      for (const d of s.deductions || []) {
        const amt = Number(d.amount || 0);
        if (amt <= 0) continue;
        totalDeductions += amt;
        const cat = (DEDUCTION_CATEGORIES as readonly string[]).includes(d.category || '')
          ? (d.category as DeductionCategory)
          : inferCategory(`${d.item || ''} ${d.reason || ''}`);
        categoryTotals[cat] += amt;
      }
    }

    const totalRefunded = settlementRefunded + fallbackTenantRefunded;
    const activePaidHeld = paidTenantsList
      .filter(t => t.depositStatus === 'PAID' && t.status !== 'Moved Out')
      .reduce((sum, t) => sum + Number(t.depositPaid || 0), 0);

    return {
      totalCollected,
      currentlyHeld: Math.max(0, activePaidHeld),
      totalRefunded,
      totalDeductions,
      totalPendingUnpaid,
      pendingSettlementCount,
      categoryTotals
    };
  }, [paidTenantsList, pendingTenantsList, scopedSettlements]);

  const handleOpenModal = () => {
    setFormError('');
    const first = scopedTenants[0];
    setSelectedTenantId(first?.id || '');
    setDepositPaidInput(first ? String(first.depositPaid || 0) : '');
    setDeductionLines([{ category: 'Painting', item: 'Wall repaint & touch-up', amount: '' }]);
    setSettlementStatus('Pending Review');
    setNotes('');
    setIsModalOpen(true);
  };

  const handleCreateSettlement = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const tenant = scopedTenants.find(t => t.id === selectedTenantId);
    if (!tenant) {
      setFormError('Please select a tenant.');
      return;
    }

    const cleanDeductions = deductionLines
      .map(l => ({
        category: l.category,
        item: l.item.trim() || l.category,
        reason: l.item.trim() || l.category,
        amount: Math.max(0, Number(l.amount) || 0)
      }))
      .filter(l => l.amount > 0);

    setIsSaving(true);
    try {
      const token = getToken();
      const res = await fetch('/api/disputes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          action: 'CREATE',
          propertyId: tenant.propertyId,
          unitOrBed: tenant.unitNumber || 'Unit',
          tenantName: tenant.name,
          depositPaid: Math.max(0, Number(depositPaidInput) || 0),
          deductions: cleanDeductions,
          status: settlementStatus,
          tenantNotes: notes.trim()
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setFormError(json.error || 'Failed to save deposit settlement.');
        return;
      }
      addNotification('Deposit Settlement Saved', json.message || 'Settlement recorded in database.', 'RENT');
      setIsModalOpen(false);
      await refreshData();
    } catch {
      setFormError('Network error while saving settlement.');
    } finally {
      setIsSaving(false);
    }
  };

  const modalDeposit = Math.max(0, Number(depositPaidInput) || 0);
  const modalTotalDed = deductionLines.reduce((sum, l) => sum + (Math.max(0, Number(l.amount) || 0)), 0);
  const modalNetRefund = Math.max(0, modalDeposit - modalTotalDed);

  return (
    <div className="bg-white rounded-3xl border border-[#D2DDD7] p-4 sm:p-6 space-y-5 shadow-xs">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#E8F0EC] text-[#06110c] border border-[#D2DDD7] whitespace-nowrap">
              Deposit &amp; Escrow Ledger
            </span>
          </div>
          <h3 className="text-base font-extrabold text-[#171717] mt-1">{title}</h3>
          <p className="text-xs text-[#546E7A] mt-0.5">{subtitle}</p>
        </div>

        {activeRole !== 'tenant' && (
          <button
            type="button"
            onClick={handleOpenModal}
            className="px-4 py-2 rounded-2xl bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition shrink-0 self-start sm:self-auto cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Record Settlement / Deduction</span>
          </button>
        )}
      </div>

      {/* 5 Key Summary KPIs — Paid cash strictly separated from Unpaid / Pending */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="p-3.5 sm:p-4 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7]">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#546E7A]">Paid Collected</div>
          <div className="text-lg sm:text-xl font-black text-[#171717] font-tabular mt-1">
            ₹{stats.totalCollected.toLocaleString('en-IN')}
          </div>
          <div className="text-[10px] text-[#546E7A] mt-0.5">{paidTenantsList.length} paid/settled record(s)</div>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-[#E8F0EC]/70 border border-[#D2DDD7]">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#06110c]">Currently Held</div>
          <div className="text-lg sm:text-xl font-black text-[#06110c] font-tabular mt-1">
            ₹{stats.currentlyHeld.toLocaleString('en-IN')}
          </div>
          <div className="text-[10px] text-[#546E7A] mt-0.5">Active paid deposits</div>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200">
          <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">Total Refunded</div>
          <div className="text-lg sm:text-xl font-black text-emerald-900 font-tabular mt-1">
            ₹{stats.totalRefunded.toLocaleString('en-IN')}
          </div>
          <div className="text-[10px] text-emerald-700 mt-0.5">Returned to tenants</div>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-rose-50/70 border border-rose-200">
          <div className="text-[10px] font-bold uppercase tracking-wider text-rose-800">Total Deducted</div>
          <div className="text-lg sm:text-xl font-black text-rose-900 font-tabular mt-1">
            ₹{stats.totalDeductions.toLocaleString('en-IN')}
          </div>
          <div className="text-[10px] text-rose-700 mt-0.5">Painting, repairs &amp; dues</div>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-amber-50/70 border border-amber-200 col-span-2 md:col-span-1">
          <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800">Pending / Unpaid</div>
          <div className="text-lg sm:text-xl font-black text-amber-900 font-tabular mt-1">
            ₹{stats.totalPendingUnpaid.toLocaleString('en-IN')}
          </div>
          <div className="text-[10px] text-amber-700 mt-0.5">{pendingTenantsList.length} unpaid tenant(s)</div>
        </div>
      </div>

      {/* Category Breakdown Grid (Painting, Cleaning, Maintenance, Pending Rent, Electricity, Other) */}
      <div className="p-4 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7] space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-extrabold text-[#171717]">Deductions Breakdown by Reason</h4>
          <span className="text-[11px] font-bold text-[#546E7A]">
            {stats.pendingSettlementCount} pending settlement(s)
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
          {DEDUCTION_CATEGORIES.map(cat => {
            const amt = stats.categoryTotals[cat];
            const pct = stats.totalDeductions > 0 ? Math.round((amt / stats.totalDeductions) * 100) : 0;
            return (
              <div key={cat} className="p-3 rounded-xl bg-white border border-[#D2DDD7] space-y-1.5">
                <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#546E7A]">
                  {categoryIcon(cat)}
                  <span className="truncate">{cat}</span>
                </div>
                <div className="text-sm font-black text-[#171717] font-tabular">
                  ₹{amt.toLocaleString('en-IN')}
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#E8F0EC] overflow-hidden">
                  <div className="h-full rounded-full bg-[#06110c]" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Separate Paid/Settled vs Pending/Unpaid Deposit Tables */}
      {!compact && (paidTenantsList.length > 0 || pendingTenantsList.length > 0) && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h4 className="text-xs font-extrabold text-[#171717]">Tenant-wise Deposit Status</h4>
            <div className="inline-flex items-center p-1 bg-[#F7F8F6] rounded-xl border border-[#D2DDD7] text-[11px] font-bold self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setDepositTableTab('PAID')}
                className={`px-3 py-1 rounded-lg transition cursor-pointer whitespace-nowrap ${
                  depositTableTab === 'PAID' ? 'bg-[#06110c] text-white' : 'text-[#546E7A]'
                }`}
              >
                Paid &amp; Refunded ({paidTenantsList.length})
              </button>
              <button
                type="button"
                onClick={() => setDepositTableTab('PENDING')}
                className={`px-3 py-1 rounded-lg transition cursor-pointer whitespace-nowrap ${
                  depositTableTab === 'PENDING' ? 'bg-amber-600 text-white' : 'text-[#546E7A]'
                }`}
              >
                Pending / Unpaid ({pendingTenantsList.length})
              </button>
            </div>
          </div>

          {(() => {
            const rows = depositTableTab === 'PAID' ? paidTenantsList : pendingTenantsList;
            if (rows.length === 0) {
              return (
                <div className="p-6 text-center rounded-2xl bg-[#F7F8F6] border border-dashed border-[#D2DDD7] text-xs text-[#546E7A]">
                  {depositTableTab === 'PAID'
                    ? 'No paid or refunded deposits recorded yet. Unpaid deposits are listed in the Pending / Unpaid tab.'
                    : 'No pending or unpaid deposits right now.'}
                </div>
              );
            }
            return (
              <div className="overflow-x-auto rounded-2xl border border-[#D2DDD7]">
                <table className="w-full text-left text-xs min-w-[600px]">
                  <thead className="bg-[#E8F0EC] text-[#546E7A] text-[10px] font-bold uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3">Tenant</th>
                      <th className="py-2.5 px-3">Property &amp; Unit</th>
                      <th className="py-2.5 px-3 text-right">{depositTableTab === 'PAID' ? 'Deposit Paid' : 'Deposit Due'}</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Tenancy</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E0E0E0] bg-white">
                    {rows.map(t => (
                      <tr key={t.id} className="hover:bg-[#F7F8F6]">
                        <td className="py-2.5 px-3 font-bold text-[#171717]">{t.name}</td>
                        <td className="py-2.5 px-3 text-[#546E7A]">
                          {properties.find(p => p.id === t.propertyId)?.name || t.propertyName || 'Property'} • {t.unitNumber}
                        </td>
                        <td className="py-2.5 px-3 text-right font-black font-tabular text-[#171717]">
                          ₹{Number(t.depositPaid || 0).toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            t.depositStatus === 'PAID'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : t.depositStatus === 'REFUNDED'
                                ? 'bg-blue-50 text-blue-800 border-blue-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}>
                            {t.depositStatus || 'PENDING'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-[11px] text-[#546E7A]">{t.status || 'Active'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })()}
        </div>
      )}

      {/* Settlement & Dispute Records */}
      <div className="space-y-3">
        <h4 className="text-xs font-extrabold text-[#171717]">
          Move-Out Deposit Settlements &amp; Itemized Deductions ({scopedSettlements.length})
        </h4>
        {scopedSettlements.length === 0 ? (
          <div className="p-8 text-center rounded-2xl bg-[#F7F8F6] border border-dashed border-[#D2DDD7] space-y-1">
            <CheckCircle2 className="h-7 w-7 text-[#06110c] mx-auto opacity-70" />
            <div className="text-xs font-bold text-[#171717]">No deposit deductions or pending settlements</div>
            <p className="text-[11px] text-[#546E7A]">
              Record painting, cleaning, repair deductions, and final refunds when a tenant moves out.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {scopedSettlements.map(s => {
              const totalDed = (s.deductions || []).reduce((sum, d) => sum + Number(d.amount || 0), 0);
              const isSettled = s.status === 'Refund Processed' || s.status === 'SETTLED_REFUNDED' || s.status === 'Agreed';
              return (
                <div key={s.id} className="p-4 rounded-2xl border border-[#D2DDD7] bg-[#F7F8F6]/70 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                          isSettled
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-amber-100 text-amber-900 border-amber-200'
                        }`}>
                          {s.status}
                        </span>
                        <span className="text-[10px] font-mono text-[#546E7A]">{s.id}</span>
                      </div>
                      <div className="text-sm font-extrabold text-[#171717] mt-1">
                        {s.tenantName} <span className="font-normal text-[#546E7A]">• {s.propertyName} ({s.unitOrBed})</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 text-xs sm:text-right">
                      <div>
                        <span className="text-[10px] text-[#546E7A] block">Deposit Paid</span>
                        <span className="font-black text-[#171717] font-tabular">₹{Number(s.depositPaid || 0).toLocaleString('en-IN')}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-rose-700 block">Deducted</span>
                        <span className="font-black text-rose-700 font-tabular">-₹{totalDed.toLocaleString('en-IN')}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-emerald-700 block">Net Refund</span>
                        <span className="font-black text-emerald-800 font-tabular">₹{Number(s.proposedRefund || 0).toLocaleString('en-IN')}</span>
                      </div>
                    </div>
                  </div>

                  {(s.deductions || []).length > 0 && (
                    <div className="bg-white rounded-xl border border-[#D2DDD7] divide-y divide-[#E0E0E0] text-xs">
                      {s.deductions.map((d, idx) => {
                        const label = d.item || d.reason || d.category || 'Deduction';
                        const cat = (DEDUCTION_CATEGORIES as readonly string[]).includes(d.category || '')
                          ? (d.category as DeductionCategory)
                          : inferCategory(label);
                        return (
                          <div key={idx} className="px-3 py-2 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              {categoryIcon(cat)}
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#E8F0EC] text-[#06110c] shrink-0">
                                {cat}
                              </span>
                              <span className="text-[#171717] truncate">{label}</span>
                            </div>
                            <span className="font-bold text-rose-700 font-tabular shrink-0">
                              -₹{Number(d.amount || 0).toLocaleString('en-IN')}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {s.tenantNotes && (
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span>{s.tenantNotes}</span>
                    </div>
                  )}

                  {activeRole !== 'tenant' && !isSettled && (
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => resolveDepositDispute(s.id, 'Refund Processed')}
                        className="px-4 py-1.5 rounded-xl bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>Approve &amp; Mark Refunded</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Record Deduction / Refund Settlement Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          onClick={(e) => { if (e.target === e.currentTarget) setIsModalOpen(false); }}
        >
          <div className="w-full max-w-lg bg-white rounded-3xl border border-[#D2DDD7] p-5 sm:p-6 shadow-2xl space-y-4 my-auto max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-[#E0E0E0]">
              <div>
                <h3 className="text-base font-extrabold text-[#171717]">Record Deposit Settlement &amp; Deductions</h3>
                <p className="text-[11px] text-[#546E7A]">Itemize painting, cleaning, repair, or pending dues before refunding.</p>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="text-[#546E7A] hover:text-[#171717] cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                {formError}
              </div>
            )}

            <form onSubmit={handleCreateSettlement} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-[#171717] mb-1">Select Tenant</label>
                <select
                  required
                  value={selectedTenantId}
                  onChange={(e) => {
                    const tid = e.target.value;
                    setSelectedTenantId(tid);
                    const found = scopedTenants.find(t => t.id === tid);
                    if (found) setDepositPaidInput(String(found.depositPaid || 0));
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] font-bold"
                >
                  <option value="">Choose tenant...</option>
                  {scopedTenants.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.name} — {properties.find(p => p.id === t.propertyId)?.name || t.propertyName} (Unit {t.unitNumber})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#171717] mb-1">Deposit Collected (₹)</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={depositPaidInput}
                    onChange={(e) => setDepositPaidInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#D2DDD7] font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#171717] mb-1">Settlement Status</label>
                  <select
                    value={settlementStatus}
                    onChange={(e) => setSettlementStatus(e.target.value as DepositSettlementDispute['status'])}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#D2DDD7] font-bold"
                  >
                    <option value="Pending Review">Pending Review</option>
                    <option value="Agreed">Agreed</option>
                    <option value="Refund Processed">Refund Processed</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-[#171717]">Itemized Deductions</label>
                  <button
                    type="button"
                    onClick={() => setDeductionLines(prev => [...prev, { category: 'Maintenance / Repairs', item: '', amount: '' }])}
                    className="text-[11px] font-bold text-[#06110c] underline cursor-pointer"
                  >
                    + Add Deduction Line
                  </button>
                </div>

                {deductionLines.map((line, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                    <select
                      value={line.category}
                      onChange={(e) => setDeductionLines(prev => prev.map((x, i) => i === idx ? { ...x, category: e.target.value as DeductionCategory } : x))}
                      className="col-span-4 px-2 py-2 rounded-lg bg-[#F7F8F6] border border-[#D2DDD7] text-[11px] font-bold"
                    >
                      {DEDUCTION_CATEGORIES.map(c => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Description"
                      value={line.item}
                      onChange={(e) => setDeductionLines(prev => prev.map((x, i) => i === idx ? { ...x, item: e.target.value } : x))}
                      className="col-span-4 px-2 py-2 rounded-lg bg-white border border-[#D2DDD7] text-[11px]"
                    />
                    <input
                      type="number"
                      min={0}
                      placeholder="₹"
                      value={line.amount}
                      onChange={(e) => setDeductionLines(prev => prev.map((x, i) => i === idx ? { ...x, amount: e.target.value } : x))}
                      className="col-span-3 px-2 py-2 rounded-lg bg-white border border-[#D2DDD7] text-[11px] font-bold"
                    />
                    <button
                      type="button"
                      onClick={() => setDeductionLines(prev => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 flex justify-center text-rose-600 hover:bg-rose-50 p-1 rounded cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="p-3 rounded-2xl bg-[#E8F0EC] border border-[#D2DDD7] flex items-center justify-between text-xs">
                <div>
                  <span className="text-[#546E7A] block text-[10px]">Total Deductions</span>
                  <span className="font-black text-rose-700 font-tabular">-₹{modalTotalDed.toLocaleString('en-IN')}</span>
                </div>
                <div className="text-right">
                  <span className="text-[#546E7A] block text-[10px]">Net Refund to Tenant</span>
                  <span className="text-base font-black text-[#06110c] font-tabular">₹{modalNetRefund.toLocaleString('en-IN')}</span>
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#171717] mb-1">Remark / Note (Optional)</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Verified during move-out inspection"
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#D2DDD7]"
                />
              </div>

              <button
                type="submit"
                disabled={isSaving}
                className="w-full py-2.5 rounded-full bg-[#06110c] hover:bg-[#171717] disabled:opacity-50 text-white font-bold text-xs cursor-pointer"
              >
                {isSaving ? 'Saving...' : 'Save'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
