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

interface WalletData {
  walletId: string;
  userId: string;
  role: string;
  ownerName: string;
  availableBalance: number;
  yieldBalance: number;
  heldEscrowBalance: number;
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

      {/* Role-Specific Balance Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="p-3.5 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7]">
          <div className="text-[10px] font-bold uppercase text-[#546E7A]">
            {isOwner ? 'Available Payout Balance' : 'Available Refund Balance'}
          </div>
          <div className="text-xl font-black text-[#06110c] font-tabular mt-1">
            ₹{data.availableBalance.toLocaleString('en-IN')}
          </div>
          <div className="text-[10px] text-[#546E7A] mt-0.5">
            Withdrawable to your bank account
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200">
          <div className="text-[10px] font-bold uppercase text-amber-800 flex items-center gap-1">
            <Lock className="h-3 w-3" /> {isOwner ? 'Tenant Deposits Held' : 'My Security Deposit Held'}
          </div>
          <div className="text-xl font-black text-amber-900 font-tabular mt-1">
            ₹{data.heldEscrowBalance.toLocaleString('en-IN')}
          </div>
          <div className="text-[10px] text-amber-800 mt-0.5">
            Locked in escrow until move-out settlement
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200">
          <div className="text-[10px] font-bold uppercase text-emerald-800 flex items-center gap-1">
            <TrendingUp className="h-3 w-3" /> Yield Pool ({data.yieldRatePct > 0 ? `${data.yieldRatePct}% p.a.` : '0% p.a.'})
          </div>
          <div className="text-xl font-black text-emerald-900 font-tabular mt-1">
            ₹{data.yieldBalance.toLocaleString('en-IN')}
          </div>
          <div className="text-[10px] text-emerald-800 mt-0.5">
            {data.yieldRatePct > 0
              ? `Est. return: ₹${data.estAnnualYield.toLocaleString('en-IN')}/yr`
              : 'Admin configures fintech partner rate'}
          </div>
        </div>
      </div>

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
