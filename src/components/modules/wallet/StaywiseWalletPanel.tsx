'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useAppState } from '../../../context/AppStateContext';
import { Wallet, ArrowDownToLine, ArrowUpFromLine, TrendingUp, Lock, CheckCircle2, Landmark } from 'lucide-react';

interface WalletTxn {
  id: string;
  walletId?: string;
  type: string;
  amount: number;
  direction: 'CREDIT' | 'DEBIT';
  status: string;
  referenceId: string;
  note: string;
  createdAt: string;
}

interface BankDetails {
  holderName: string;
  bankName: string;
  accountMasked: string;
  ifsc: string;
}

interface DeductionRecord {
  id: string;
  propertyName: string;
  unitOrBed: string;
  tenantName: string;
  depositPaid: number;
  totalDeducted: number;
  refundAmount: number;
  status: string;
  deductions: Array<{ item: string; amount: number; category?: string }>;
  createdAt: string;
}

interface WalletData {
  walletId: string;
  userId: string;
  role: string;
  ownerName: string;
  availableBalance: number;
  yieldBalance: number;
  heldEscrowBalance: number;
  depositRefunded: number;
  depositDeducted: number;
  deductionHistory?: DeductionRecord[];
  rentCollectedTotal: number;
  totalWithdrawn: number;
  yieldRatePct: number;
  estAnnualYield: number;
  hasVerifiedBank: boolean;
  bankDetails: BankDetails | null;
  transactions: WalletTxn[];
}

export default function StaywiseWalletPanel({ standalone = false }: { standalone?: boolean }) {
  const { activeRole, addNotification, setActiveView } = useAppState();
  const [data, setData] = useState<WalletData | null>(null);
  const [mode, setMode] = useState<'withdraw' | 'deposit' | 'yield'>('withdraw');
  const [amtInput, setAmtInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const getToken = () =>
    typeof window !== 'undefined'
      ? (sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token'))
      : null;

  const loadWallet = useCallback(async () => {
    const token = getToken();
    if (!token) return;
    try {
      const res = await fetch('/api/wallet', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store'
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success && json.data) {
        setData(json.data);
      }
    } catch {}
  }, []);

  useEffect(() => {
    void loadWallet();
  }, [loadWallet, activeRole]);

  const handleAction = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(amtInput);
    if (!Number.isFinite(amount) || amount <= 0) {
      setMsg({ type: 'err', text: 'Enter a valid amount greater than ₹0.' });
      return;
    }
    const action = mode === 'deposit' ? 'DEPOSIT' : mode === 'yield' ? 'ALLOCATE_YIELD' : 'WITHDRAW';
    setBusy(true);
    setMsg(null);
    try {
      const token = getToken();
      const res = await fetch('/api/wallet', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ action, amount })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setMsg({ type: 'err', text: json.error || 'Wallet action failed.' });
      } else {
        setAmtInput('');
        setMsg({ type: 'ok', text: json.message });
        addNotification('Staywise Wallet Updated', json.message, 'RENT');
        await loadWallet();
      }
    } finally {
      setBusy(false);
    }
  };

  if (!data) {
    return standalone ? (
      <div className="bg-white rounded-3xl border border-[#D2DDD7] p-8 text-center text-xs text-[#546E7A]">
        Loading your personal wallet...
      </div>
    ) : null;
  }

  const isOwner = data.role === 'owner' || activeRole === 'owner';
  const isTenant = data.role === 'tenant' || activeRole === 'tenant';

  return (
    <div className="bg-white rounded-3xl border border-[#D2DDD7] p-5 sm:p-6 shadow-xs space-y-4">
      {/* Header with Unique Wallet ID */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#EEF2F0] pb-3">
        <div className="flex items-center gap-2.5">
          <div className="h-10 w-10 rounded-2xl bg-[#06110c] text-white flex items-center justify-center shrink-0">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <h3 className={`${standalone ? 'text-lg sm:text-xl' : 'text-sm sm:text-base'} font-extrabold text-[#171717]`}>
              {isOwner ? 'Owner Payout & Escrow Wallet' : isTenant ? 'My Resident Wallet' : 'Platform Governance Wallet'}
            </h3>
            <p className="text-[11px] text-[#546E7A]">
              {isOwner
                ? 'Unique owner wallet for rent payouts, deposits held across your properties, bank withdrawals, and yield allocation.'
                : 'Unique tenant wallet for your security deposit escrow, refunds, bank withdrawals, and optional yield.'}
            </p>
          </div>
        </div>
        <div className="text-left sm:text-right shrink-0">
          <div className="text-[10px] font-bold uppercase text-[#546E7A]">Unique Wallet ID</div>
          <div className="font-mono text-xs font-black px-2.5 py-1 rounded-lg bg-[#E8F0EC] text-[#06110c] border border-[#D2DDD7]">
            {data.walletId}
          </div>
        </div>
      </div>

      {/* Role-Specific Sections */}
      {isTenant ? (
        /* Tenant: Strictly Deposit Held, Refunded, Deducted & Holding in Wallet */
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200">
            <div className="text-[10px] font-bold uppercase text-amber-800 flex items-center gap-1">
              <Lock className="h-3 w-3" /> Deposit Held
            </div>
            <div className="text-xl font-black text-amber-900 font-tabular mt-1">
              ₹{data.heldEscrowBalance.toLocaleString('en-IN')}
            </div>
            <div className="text-[10px] text-amber-800 mt-0.5">Locked in escrow</div>
          </div>

          <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200">
            <div className="text-[10px] font-bold uppercase text-emerald-800">Deposit Refunded</div>
            <div className="text-xl font-black text-emerald-900 font-tabular mt-1">
              ₹{Number(data.depositRefunded || 0).toLocaleString('en-IN')}
            </div>
            <div className="text-[10px] text-emerald-800 mt-0.5">Returned on move-out</div>
          </div>

          <div className="p-3.5 rounded-2xl bg-rose-50/70 border border-rose-200">
            <div className="text-[10px] font-bold uppercase text-rose-800">Deposit Deducted</div>
            <div className="text-xl font-black text-rose-900 font-tabular mt-1">
              ₹{Number(data.depositDeducted || 0).toLocaleString('en-IN')}
            </div>
            <div className="text-[10px] text-rose-800 mt-0.5">Painting / repairs / dues</div>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7]">
            <div className="text-[10px] font-bold uppercase text-[#546E7A]">Holding in Wallet</div>
            <div className="text-xl font-black text-[#06110c] font-tabular mt-1">
              ₹{(data.availableBalance + data.yieldBalance).toLocaleString('en-IN')}
            </div>
            <div className="text-[10px] text-[#546E7A] mt-0.5">
              Avail: ₹{data.availableBalance.toLocaleString('en-IN')} • Yield: ₹{data.yieldBalance.toLocaleString('en-IN')}
            </div>
          </div>
        </div>
      ) : (
        /* Owner / Admin: 2 Separate Sections — Rent Wallet & Deposit Escrow Wallet */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
          <div className="p-4 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase text-[#06110c]">1. Rent Payout Wallet</span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">Withdrawable</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <div className="p-3 rounded-xl bg-white border border-[#D2DDD7]">
                <div className="text-[10px] font-bold uppercase text-[#546E7A]">Available Balance</div>
                <div className="text-lg font-black text-[#06110c] font-tabular mt-0.5">₹{data.availableBalance.toLocaleString('en-IN')}</div>
              </div>
              <div className="p-3 rounded-xl bg-white border border-[#D2DDD7]">
                <div className="text-[10px] font-bold uppercase text-[#546E7A]">Total Rent Collected</div>
                <div className="text-lg font-black text-emerald-800 font-tabular mt-0.5">₹{data.rentCollectedTotal.toLocaleString('en-IN')}</div>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-amber-50/50 border border-amber-200 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase text-amber-900 flex items-center gap-1">
                <Lock className="h-3 w-3" /> 2. Deposit Escrow Wallet
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">Locked Escrow</span>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-1">
              <div className="p-2.5 rounded-xl bg-white border border-amber-200">
                <div className="text-[9px] font-bold uppercase text-amber-800">Deposits Held</div>
                <div className="text-base font-black text-amber-900 font-tabular mt-0.5">₹{data.heldEscrowBalance.toLocaleString('en-IN')}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-white border border-rose-200">
                <div className="text-[9px] font-bold uppercase text-rose-700">Deducted (Repairs)</div>
                <div className="text-base font-black text-rose-800 font-tabular mt-0.5">₹{Number(data.depositDeducted || 0).toLocaleString('en-IN')}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-white border border-emerald-200">
                <div className="text-[9px] font-bold uppercase text-emerald-800">Yield ({data.yieldRatePct}%)</div>
                <div className="text-base font-black text-emerald-900 font-tabular mt-0.5">₹{data.yieldBalance.toLocaleString('en-IN')}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Linked Bank Account Details (Strictly this user's own account) */}
      <div className="p-4 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="flex items-start gap-2.5 min-w-0">
          <Landmark className="h-4 w-4 text-[#06110c] shrink-0 mt-0.5" />
          <div className="min-w-0">
            <div className="font-extrabold text-[#171717]">My Linked Bank Account</div>
            {data.bankDetails ? (
              <div className="text-[11px] text-[#546E7A] mt-0.5 space-y-0.5">
                <div>
                  <b className="text-[#171717]">{data.bankDetails.bankName}</b> • {data.bankDetails.accountMasked}
                </div>
                <div>
                  Holder: {data.bankDetails.holderName || data.ownerName}
                  {data.bankDetails.ifsc ? ` • IFSC: ${data.bankDetails.ifsc}` : ''}
                </div>
              </div>
            ) : (
              <div className="text-[11px] text-amber-800 mt-0.5">
                No verified bank account linked to wallet {data.walletId} yet.
              </div>
            )}
          </div>
        </div>
        {!data.hasVerifiedBank && (
          <button
            type="button"
            onClick={() => setActiveView('dashboard')}
            className="px-3 py-1.5 rounded-xl bg-[#06110c] text-white text-[11px] font-bold shrink-0 cursor-pointer"
          >
            Connect Bank
          </button>
        )}
      </div>

      {/* Action Mode Tabs: Withdraw / Deposit / Yield */}
      <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-[#E8F0EC] border border-[#D2DDD7] w-fit">
        {[
          { id: 'withdraw', label: 'Withdraw to Bank', icon: <ArrowDownToLine className="h-3.5 w-3.5" /> },
          { id: 'deposit', label: 'Deposit / Add Funds', icon: <ArrowUpFromLine className="h-3.5 w-3.5" /> },
          { id: 'yield', label: 'Move to Yield Pool', icon: <TrendingUp className="h-3.5 w-3.5" /> }
        ].map(tab => (
          <button
            key={tab.id}
            type="button"
            onClick={() => { setMode(tab.id as any); setMsg(null); }}
            className={`px-3 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer ${
              mode === tab.id ? 'bg-[#06110c] text-white shadow-xs' : 'text-[#546E7A] hover:text-[#171717]'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {msg && (
        <div className={`p-2.5 rounded-xl text-xs font-semibold border ${
          msg.type === 'ok'
            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
            : 'bg-rose-50 text-rose-700 border-rose-200'
        }`}>
          {msg.text}
        </div>
      )}

      <form onSubmit={handleAction} className="flex flex-col sm:flex-row gap-2.5">
        <input
          type="number"
          min="1"
          step="1"
          value={amtInput}
          onChange={e => setAmtInput(e.target.value)}
          placeholder={
            mode === 'deposit'
              ? 'Amount to deposit into wallet (₹)'
              : mode === 'yield'
              ? 'Amount to allocate into yield pool (₹)'
              : 'Amount to withdraw to bank (₹)'
          }
          className="flex-1 px-3 py-2.5 rounded-xl border border-[#D2DDD7] text-xs font-bold"
        />
        <button
          type="submit"
          disabled={busy || (mode === 'withdraw' && !data.hasVerifiedBank)}
          className="px-5 py-2.5 rounded-xl bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <span>
            {mode === 'deposit'
              ? 'Add Funds to Wallet'
              : mode === 'yield'
              ? `Allocate (${data.yieldRatePct > 0 ? `${data.yieldRatePct}% p.a.` : '0% p.a.'})`
              : data.hasVerifiedBank
              ? 'Withdraw to Bank'
              : 'Connect Bank First'}
          </span>
        </button>
      </form>

      {/* Owner-Only Permanent Deposit Deduction & Repair Reserve Log */}
      {isOwner && (
        <div className="p-4 rounded-2xl bg-rose-50/40 border border-rose-200 space-y-2.5 text-xs">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <div className="font-extrabold text-[#171717]">Deposit Deductions &amp; Repair Reserve Log (Owner Only)</div>
              <div className="text-[10px] text-[#546E7A]">Permanent history of every amount deducted from tenant deposits for repairs, painting, cleaning, or dues.</div>
            </div>
            <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
              Total Deducted: ₹{Number(data.depositDeducted || 0).toLocaleString('en-IN')}
            </span>
          </div>
          {!data.deductionHistory || data.deductionHistory.length === 0 ? (
            <div className="py-4 text-center text-[11px] text-[#546E7A] bg-white rounded-xl border border-dashed border-rose-200">
              No deposit deductions recorded yet.
            </div>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {data.deductionHistory.map(rec => (
                <div key={rec.id} className="p-3 rounded-xl bg-white border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="font-bold text-[#171717]">
                      {rec.tenantName} • {rec.propertyName} ({rec.unitOrBed})
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-[10px]">
                      {rec.deductions.map((d, idx) => (
                        <span key={idx} className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-800 border border-rose-200 font-bold">
                          {d.item}: ₹{d.amount.toLocaleString('en-IN')}
                        </span>
                      ))}
                    </div>
                    <div className="text-[10px] text-[#546E7A]">
                      {rec.createdAt ? new Date(rec.createdAt).toLocaleDateString('en-IN') : ''} • Status: {rec.status}
                    </div>
                  </div>
                  <div className="text-left sm:text-right shrink-0">
                    <div className="font-black text-rose-700 font-tabular">Deducted: ₹{rec.totalDeducted.toLocaleString('en-IN')}</div>
                    <div className="text-[10px] font-bold text-emerald-800 font-tabular">Refunded: ₹{rec.refundAmount.toLocaleString('en-IN')}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Transaction History */}
      <div className="space-y-1.5 pt-2 border-t border-[#EEF2F0]">
        <div className="text-[10px] font-black uppercase text-[#546E7A]">
          Transaction History • {data.walletId}
        </div>
        {data.transactions.length === 0 ? (
          <div className="py-5 text-center text-xs text-[#546E7A] bg-[#F7F8F6] rounded-2xl border border-dashed border-[#D2DDD7]">
            No transactions recorded for {data.walletId} yet.
          </div>
        ) : (
          <div className="divide-y divide-[#EEF2F0] text-xs max-h-64 overflow-y-auto">
            {data.transactions.map(tx => (
              <div key={tx.id} className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-[#171717] truncate flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3 text-emerald-600 shrink-0" />
                    <span>{tx.note || tx.type}</span>
                  </div>
                  <div className="text-[10px] text-[#546E7A]">
                    {new Date(tx.createdAt).toLocaleString('en-IN')}
                    {tx.referenceId ? ` • Ref: ${tx.referenceId}` : ''}
                  </div>
                </div>
                <span className={`font-black font-tabular shrink-0 ${
                  tx.direction === 'CREDIT' ? 'text-emerald-700' : 'text-rose-700'
                }`}>
                  {tx.direction === 'CREDIT' ? '+' : '-'}₹{tx.amount.toLocaleString('en-IN')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
