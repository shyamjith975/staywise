'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useAppState } from '../../../context/AppStateContext';
import { Wallet, ArrowDownToLine, TrendingUp, Lock, CheckCircle2, Landmark } from 'lucide-react';

interface WalletTxn {
  id: string;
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
  availableBalance: number;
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
  const [withdrawAmt, setWithdrawAmt] = useState('');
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

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(withdrawAmt);
    if (!Number.isFinite(amount) || amount <= 0) {
      setMsg({ type: 'err', text: 'Enter a valid withdrawal amount.' });
      return;
    }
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
        body: JSON.stringify({ action: 'WITHDRAW', amount })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setMsg({ type: 'err', text: json.error || 'Withdrawal failed.' });
      } else {
        setWithdrawAmt('');
        setMsg({ type: 'ok', text: json.message });
        addNotification('Wallet Withdrawal', json.message, 'RENT');
        await loadWallet();
      }
    } finally {
      setBusy(false);
    }
  };

  if (!data) {
    return standalone ? (
      <div className="bg-white rounded-3xl border border-[#D2DDD7] p-8 text-center text-xs text-[#546E7A]">
        Loading wallet details...
      </div>
    ) : null;
  }

  const isOwnerOrAdmin = activeRole === 'owner' || activeRole === 'admin';

  return (
    <div className="bg-white rounded-3xl border border-[#D2DDD7] p-5 sm:p-6 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#EEF2F0] pb-3">
        <div className="flex items-center gap-2.5">
          <div className="h-10 w-10 rounded-2xl bg-[#06110c] text-white flex items-center justify-center shrink-0">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <h3 className={`${standalone ? 'text-lg sm:text-xl' : 'text-sm sm:text-base'} font-extrabold text-[#171717]`}>
              Staywise Wallet
            </h3>
            <p className="text-[11px] text-[#546E7A]">
              {isOwnerOrAdmin
                ? 'View wallet balance, linked bank account details, withdraw available funds, and track held escrow deposits.'
                : 'View your wallet balance, linked bank account details, deposit held in escrow, and withdraw available refunds.'}
            </p>
          </div>
        </div>
      </div>

      {/* Balance Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="p-3.5 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7]">
          <div className="text-[10px] font-bold uppercase text-[#546E7A]">Available Wallet Balance</div>
          <div className="text-xl font-black text-[#06110c] font-tabular mt-1">
            ₹{data.availableBalance.toLocaleString('en-IN')}
          </div>
          <div className="text-[10px] text-[#546E7A] mt-0.5">
            Ready to withdraw to linked bank
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200">
          <div className="text-[10px] font-bold uppercase text-amber-800 flex items-center gap-1">
            <Lock className="h-3 w-3" /> Held in Escrow (Deposits)
          </div>
          <div className="text-xl font-black text-amber-900 font-tabular mt-1">
            ₹{data.heldEscrowBalance.toLocaleString('en-IN')}
          </div>
          <div className="text-[10px] text-amber-800 mt-0.5">
            Locked until move-out settlement
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200">
          <div className="text-[10px] font-bold uppercase text-emerald-800 flex items-center gap-1">
            <TrendingUp className="h-3 w-3" /> Fintech Partner Return
          </div>
          <div className="text-xl font-black text-emerald-900 font-tabular mt-1">
            {data.yieldRatePct > 0 ? `${data.yieldRatePct}% p.a.` : 'Not configured'}
          </div>
          <div className="text-[10px] text-emerald-800 mt-0.5">
            {data.yieldRatePct > 0
              ? `Est. ₹${data.estAnnualYield.toLocaleString('en-IN')}/yr on held balance`
              : 'Configured by Admin via partner API'}
          </div>
        </div>
      </div>

      {/* Linked Bank Account Details */}
      <div className="p-4 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="flex items-start gap-2.5 min-w-0">
          <Landmark className="h-4 w-4 text-[#06110c] shrink-0 mt-0.5" />
          <div className="min-w-0">
            <div className="font-extrabold text-[#171717]">Linked Bank Account</div>
            {data.bankDetails ? (
              <div className="text-[11px] text-[#546E7A] mt-0.5 space-y-0.5">
                <div>
                  <b className="text-[#171717]">{data.bankDetails.bankName}</b> • {data.bankDetails.accountMasked}
                </div>
                <div>
                  Holder: {data.bankDetails.holderName || 'Account Holder'}
                  {data.bankDetails.ifsc ? ` • IFSC: ${data.bankDetails.ifsc}` : ''}
                </div>
              </div>
            ) : (
              <div className="text-[11px] text-amber-800 mt-0.5">
                No verified bank account linked yet. Link your bank account to withdraw funds.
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

      {msg && (
        <div className={`p-2.5 rounded-xl text-xs font-semibold border ${
          msg.type === 'ok'
            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
            : 'bg-rose-50 text-rose-700 border-rose-200'
        }`}>
          {msg.text}
        </div>
      )}

      {/* Withdraw Form (Available for BOTH Owner and Tenant) */}
      <form onSubmit={handleWithdraw} className="flex flex-col sm:flex-row gap-2.5 pt-1">
        <input
          type="number"
          min="1"
          step="1"
          value={withdrawAmt}
          onChange={e => setWithdrawAmt(e.target.value)}
          placeholder="Amount to withdraw to bank (₹)"
          className="flex-1 px-3 py-2.5 rounded-xl border border-[#D2DDD7] text-xs font-bold"
        />
        <button
          type="submit"
          disabled={busy || !data.hasVerifiedBank}
          className="px-5 py-2.5 rounded-xl bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <ArrowDownToLine className="h-3.5 w-3.5" />
          <span>{data.hasVerifiedBank ? 'Withdraw to Bank' : 'Connect Bank First'}</span>
        </button>
      </form>

      {/* Transaction History */}
      <div className="space-y-1.5 pt-2 border-t border-[#EEF2F0]">
        <div className="text-[10px] font-black uppercase text-[#546E7A]">Wallet Transaction History</div>
        {data.transactions.length === 0 ? (
          <div className="py-5 text-center text-xs text-[#546E7A] bg-[#F7F8F6] rounded-2xl border border-dashed border-[#D2DDD7]">
            No wallet transactions yet.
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
