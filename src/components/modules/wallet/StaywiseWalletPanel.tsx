'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useAppState } from '../../../context/AppStateContext';
import { Wallet, ArrowDownToLine, ArrowUpFromLine, TrendingUp, Lock, CheckCircle2, Landmark, RotateCcw, Users } from 'lucide-react';

interface WalletTxn {
  id: string;
  walletId?: string;
  userName?: string;
  userRole?: string;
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

interface AdminWalletSummary {
  walletId: string;
  userId: string;
  name: string;
  email: string;
  role: string;
  availableBalance: number;
  heldEscrowBalance: number;
  yieldBalance: number;
  totalWithdrawn: number;
  rentCollected: number;
}

interface AdminOverview {
  totals: {
    walletCount: number;
    totalAvailable: number;
    totalEscrowHeld: number;
    totalYieldPool: number;
    totalWithdrawn: number;
  };
  wallets: AdminWalletSummary[];
  transactions: WalletTxn[];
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
  rentCollectedTotal: number;
  totalWithdrawn: number;
  yieldRatePct: number;
  estAnnualYield: number;
  hasVerifiedBank: boolean;
  bankDetails: BankDetails | null;
  adminOverview?: AdminOverview | null;
  transactions: WalletTxn[];
}

export default function StaywiseWalletPanel({ standalone = false }: { standalone?: boolean }) {
  const { activeRole, addNotification, setActiveView } = useAppState();
  const [data, setData] = useState<WalletData | null>(null);
  const [mode, setMode] = useState<'withdraw' | 'deposit' | 'yield' | 'redeem'>('withdraw');
  const [yieldPlan, setYieldPlan] = useState<'MONTHLY' | 'YEARLY'>('MONTHLY');
  const [amtInput, setAmtInput] = useState('');
  const [bankRefInput, setBankRefInput] = useState('');
  const [bankConfirmChecked, setBankConfirmChecked] = useState(false);
  const [yieldRateInput, setYieldRateInput] = useState('');
  const [adminRoleFilter, setAdminRoleFilter] = useState<'ALL' | 'owner' | 'tenant'>('ALL');
  const [adminSortBy, setAdminSortBy] = useState<'role' | 'name' | 'available' | 'escrow' | 'yield'>('role');
  const [isEditingBank, setIsEditingBank] = useState(false);
  const [bankForm, setBankForm] = useState({
    holderName: '',
    bankName: '',
    accountNumber: '',
    confirmAccountNumber: '',
    ifsc: ''
  });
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
        setYieldRateInput(String(json.data.yieldRatePct ?? 0));
      }
    } catch {}
  }, []);

  useEffect(() => {
    void loadWallet();
  }, [loadWallet, activeRole]);

  const handleSaveYieldRate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const token = getToken();
      const res = await fetch('/api/wallet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ action: 'SET_YIELD_RATE', yieldRatePct: Number(yieldRateInput || 0) })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setMsg({ type: 'err', text: json.error || 'Could not update yield rate.' });
      } else {
        setMsg({ type: 'ok', text: json.message });
        await loadWallet();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSaveBankDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    const acct = bankForm.accountNumber.replace(/\D/g, '');
    const confirmAcct = bankForm.confirmAccountNumber.replace(/\D/g, '');
    const ifsc = bankForm.ifsc.trim().toUpperCase();
    if (!bankForm.bankName.trim() || acct.length < 9 || acct.length > 18) {
      setMsg({ type: 'err', text: 'Enter a valid Bank Name and Account Number (9–18 digits).' });
      return;
    }
    if (acct !== confirmAcct) {
      setMsg({ type: 'err', text: 'Account Number and Confirm Account Number do not match.' });
      return;
    }
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) {
      setMsg({ type: 'err', text: 'Enter a valid 11-character IFSC code (e.g. HDFC0001234).' });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const token = getToken();
      const masked = `•••• •••• ${acct.slice(-4)}`;
      const res = await fetch('/api/settings', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          userId: data?.userId,
          ownerName: bankForm.holderName.trim() || data?.ownerName || '',
          bankName: bankForm.bankName.trim(),
          bankAccount: acct,
          ifsc,
          preferences: {
            ownerBankAccounts: [
              {
                id: `bank-${Date.now()}`,
                bankName: bankForm.bankName.trim(),
                accountNumber: masked,
                ifsc,
                holderName: bankForm.holderName.trim() || data?.ownerName || 'Property Owner',
                status: 'Verified',
                isPrimary: true
              }
            ]
          }
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setMsg({ type: 'err', text: json.error || 'Could not update bank account.' });
      } else {
        setIsEditingBank(false);
        setBankForm({ holderName: '', bankName: '', accountNumber: '', confirmAccountNumber: '', ifsc: '' });
        setMsg({ type: 'ok', text: `Payout bank account updated (${bankForm.bankName.trim()} ${masked}).` });
        addNotification('Bank Account Updated', `Payout account changed to ${bankForm.bankName.trim()} (${masked}).`, 'SYSTEM');
        await loadWallet();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleAction = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(amtInput);
    if (!Number.isFinite(amount) || amount <= 0) {
      setMsg({ type: 'err', text: 'Enter a valid amount greater than ₹0.' });
      return;
    }
    if ((mode === 'withdraw' || mode === 'deposit') && !bankConfirmChecked) {
      setMsg({ type: 'err', text: `Please confirm the bank ${mode === 'withdraw' ? 'credit/payout' : 'deposit'} checkbox before continuing.` });
      return;
    }

    const action =
      mode === 'deposit' ? 'DEPOSIT'
      : mode === 'yield' ? 'ALLOCATE_YIELD'
      : mode === 'redeem' ? 'REDEEM_YIELD'
      : 'WITHDRAW';

    setBusy(true);
    setMsg(null);
    try {
      const token = getToken();
      const res = await fetch('/api/wallet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          action,
          amount,
          yieldPlan,
          bankConfirmed: bankConfirmChecked,
          bankReference: bankRefInput.trim() || undefined
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setMsg({ type: 'err', text: json.error || 'Wallet action failed.' });
      } else {
        setAmtInput('');
        setBankRefInput('');
        setBankConfirmChecked(false);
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
        Loading wallet details...
      </div>
    ) : null;
  }

  const isAdmin = data.role === 'admin' || activeRole === 'admin';
  const isTenant = data.role === 'tenant' || activeRole === 'tenant';

  // =========================================================================
  // ADMIN READ-ONLY PLATFORM WALLET & ESCROW SURVEILLANCE (NO WITHDRAW/REDEEM)
  // =========================================================================
  if (isAdmin) {
    const overview = data.adminOverview;
    const totals = overview?.totals || { walletCount: 0, totalAvailable: 0, totalEscrowHeld: 0, totalYieldPool: 0, totalWithdrawn: 0 };
    const wallets = (overview?.wallets || [])
      .filter(w => adminRoleFilter === 'ALL' || w.role === adminRoleFilter)
      .slice()
      .sort((a, b) => {
        if (adminSortBy === 'name') return a.name.localeCompare(b.name);
        if (adminSortBy === 'available') return b.availableBalance - a.availableBalance;
        if (adminSortBy === 'escrow') return b.heldEscrowBalance - a.heldEscrowBalance;
        if (adminSortBy === 'yield') return b.yieldBalance - a.yieldBalance;
        return a.role.localeCompare(b.role) || b.availableBalance - a.availableBalance;
      });
    const allTxns = overview?.transactions || [];

    return (
      <div className="space-y-5 font-sans text-[#171717]">
        <div className="bg-white rounded-3xl border border-[#D2DDD7] p-5 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-2xl bg-[#06110c] text-white flex items-center justify-center shrink-0">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-[#171717]">Admin Wallet &amp; Escrow Governance</h2>
              <p className="text-xs text-[#546E7A]">
                Read-only surveillance of all Owner and Tenant wallet balances, escrow deposits, yield pools, and payouts.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveYieldRate} className="flex items-center gap-2 shrink-0">
            <label className="text-[11px] font-bold text-[#546E7A] whitespace-nowrap">Yield Rate (% p.a.)</label>
            <input
              type="number"
              min="0"
              max="20"
              step="0.1"
              value={yieldRateInput}
              onChange={e => setYieldRateInput(e.target.value)}
              className="w-20 px-2.5 py-1.5 rounded-xl border border-[#D2DDD7] text-xs font-bold font-mono"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-3.5 py-1.5 rounded-xl bg-[#06110c] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              Update Rate
            </button>
          </form>
        </div>

        {msg && (
          <div className={`p-3 rounded-2xl text-xs font-semibold border ${
            msg.type === 'ok' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'
          }`}>
            {msg.text}
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div className="bg-white rounded-2xl border border-[#D2DDD7] p-4 shadow-xs">
            <div className="text-[10px] font-bold uppercase text-[#546E7A]">Total Wallets</div>
            <div className="text-2xl font-black text-[#171717] mt-1 font-tabular">{totals.walletCount}</div>
          </div>
          <div className="bg-white rounded-2xl border border-[#D2DDD7] p-4 shadow-xs">
            <div className="text-[10px] font-bold uppercase text-[#546E7A]">Available Balances</div>
            <div className="text-xl font-black text-[#06110c] mt-1 font-tabular">₹{totals.totalAvailable.toLocaleString('en-IN')}</div>
          </div>
          <div className="bg-amber-50/70 rounded-2xl border border-amber-200 p-4 shadow-xs">
            <div className="text-[10px] font-bold uppercase text-amber-800">Escrow Held</div>
            <div className="text-xl font-black text-amber-900 mt-1 font-tabular">₹{totals.totalEscrowHeld.toLocaleString('en-IN')}</div>
          </div>
          <div className="bg-emerald-50/70 rounded-2xl border border-emerald-200 p-4 shadow-xs">
            <div className="text-[10px] font-bold uppercase text-emerald-800">Total Yield Pool</div>
            <div className="text-xl font-black text-emerald-900 mt-1 font-tabular">₹{totals.totalYieldPool.toLocaleString('en-IN')}</div>
          </div>
          <div className="bg-white rounded-2xl border border-[#D2DDD7] p-4 shadow-xs">
            <div className="text-[10px] font-bold uppercase text-[#546E7A]">Total Withdrawn</div>
            <div className="text-xl font-black text-rose-800 mt-1 font-tabular">₹{totals.totalWithdrawn.toLocaleString('en-IN')}</div>
          </div>
        </div>

        {/* All Owner & Tenant Wallets Table */}
        <div className="bg-white rounded-3xl border border-[#D2DDD7] p-5 sm:p-6 shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-[#171717] flex items-center gap-2">
              <Users className="h-4 w-4 text-[#06110c]" />
              <span>All Owner &amp; Tenant Wallets ({wallets.length})</span>
            </h3>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="flex items-center gap-1 p-0.5 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7]">
                {([
                  { id: 'ALL', label: 'All' },
                  { id: 'owner', label: 'Owners' },
                  { id: 'tenant', label: 'Tenants' }
                ] as const).map(f => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setAdminRoleFilter(f.id)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                      adminRoleFilter === f.id ? 'bg-[#06110c] text-white' : 'text-[#546E7A]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <select
                value={adminSortBy}
                onChange={e => setAdminSortBy(e.target.value as any)}
                className="px-2.5 py-1 rounded-xl border border-[#D2DDD7] bg-white text-[11px] font-bold text-[#171717]"
              >
                <option value="role">Sort: Role (Owner/Tenant)</option>
                <option value="name">Sort: Name (A–Z)</option>
                <option value="available">Sort: Available Balance</option>
                <option value="escrow">Sort: Escrow Held</option>
                <option value="yield">Sort: Yield Pool</option>
              </select>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse min-w-[700px]">
              <thead>
                <tr className="border-b border-[#D2DDD7] text-[10px] font-black uppercase text-[#546E7A]">
                  <th className="py-2.5 pr-3">Wallet ID</th>
                  <th className="py-2.5 px-3">User</th>
                  <th className="py-2.5 px-3">Role</th>
                  <th className="py-2.5 px-3 text-right">Available</th>
                  <th className="py-2.5 px-3 text-right">Escrow Held</th>
                  <th className="py-2.5 px-3 text-right">Yield Pool</th>
                  <th className="py-2.5 pl-3 text-right">Withdrawn</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F0]">
                {wallets.map(w => (
                  <tr key={w.userId} className="hover:bg-[#F7F8F6]">
                    <td className="py-2.5 pr-3 font-mono font-bold text-[#06110c]">{w.walletId}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-[#171717]">{w.name}</div>
                      <div className="text-[10px] text-[#546E7A]">{w.email}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${
                        w.role === 'owner' ? 'bg-[#E8F0EC] text-[#06110c]' : 'bg-blue-50 text-blue-800'
                      }`}>
                        {w.role}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold font-tabular">₹{w.availableBalance.toLocaleString('en-IN')}</td>
                    <td className="py-2.5 px-3 text-right font-bold font-tabular text-amber-800">₹{w.heldEscrowBalance.toLocaleString('en-IN')}</td>
                    <td className="py-2.5 px-3 text-right font-bold font-tabular text-emerald-800">₹{w.yieldBalance.toLocaleString('en-IN')}</td>
                    <td className="py-2.5 pl-3 text-right font-bold font-tabular text-rose-700">₹{w.totalWithdrawn.toLocaleString('en-IN')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* All Platform Wallet Transactions */}
        <div className="bg-white rounded-3xl border border-[#D2DDD7] p-5 sm:p-6 shadow-xs space-y-3">
          <h3 className="text-sm font-extrabold text-[#171717]">Platform Wallet Transactions ({allTxns.length})</h3>
          {allTxns.length === 0 ? (
            <div className="py-6 text-center text-xs text-[#546E7A] bg-[#F7F8F6] rounded-2xl border border-dashed border-[#D2DDD7]">
              No wallet transactions recorded yet across the platform.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[680px]">
                <thead>
                  <tr className="border-b border-[#D2DDD7] text-[10px] font-black uppercase text-[#546E7A]">
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 px-3">Wallet / User</th>
                    <th className="py-2 px-3">Type</th>
                    <th className="py-2 px-3">Description</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 pl-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F0]">
                  {allTxns.map(tx => (
                    <tr key={tx.id} className="hover:bg-[#F7F8F6]">
                      <td className="py-2 pr-3 whitespace-nowrap text-[#546E7A]">{new Date(tx.createdAt).toLocaleString('en-IN')}</td>
                      <td className="py-2 px-3">
                        <div className="font-bold text-[#171717]">{tx.userName}</div>
                        <div className="text-[10px] font-mono text-[#546E7A]">{tx.walletId}</div>
                      </td>
                      <td className="py-2 px-3 font-bold text-[10px] uppercase">{tx.type.replace(/_/g, ' ')}</td>
                      <td className="py-2 px-3 text-[#546E7A]">{tx.note}</td>
                      <td className="py-2 px-3">
                        <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${
                          tx.status === 'PENDING_BANK_CONFIRM' ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800'
                        }`}>
                          {tx.status === 'PENDING_BANK_CONFIRM' ? 'Pending Bank Credit' : tx.status}
                        </span>
                      </td>
                      <td className={`py-2 pl-3 text-right font-black font-tabular ${
                        tx.direction === 'CREDIT' ? 'text-emerald-700' : 'text-rose-700'
                      }`}>
                        {tx.direction === 'CREDIT' ? '+' : '-'}₹{tx.amount.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // OWNER & TENANT PERSONAL WALLET VIEW
  // =========================================================================
  const yieldTxns = data.transactions.filter(t => t.type === 'YIELD_ALLOCATION' || t.type === 'YIELD_REDEEM' || t.type === 'YIELD_CREDIT');
  const estMonthlyReturn = data.yieldRatePct > 0 ? Math.round((data.yieldBalance * data.yieldRatePct) / 100 / 12) : 0;
  const estYearlyReturn = data.yieldRatePct > 0 ? Math.round((data.yieldBalance * data.yieldRatePct) / 100) : 0;

  return (
    <div className="bg-white rounded-3xl border border-[#D2DDD7] p-5 sm:p-6 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#EEF2F0] pb-3">
        <div className="flex items-center gap-2.5">
          <div className="h-10 w-10 rounded-2xl bg-[#06110c] text-white flex items-center justify-center shrink-0">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <h3 className={`${standalone ? 'text-lg sm:text-xl' : 'text-sm sm:text-base'} font-extrabold text-[#171717]`}>
              {isTenant ? 'My Resident Wallet' : 'Owner Payout & Escrow Wallet'}
            </h3>
            <p className="text-[11px] text-[#546E7A]">
              {isTenant
                ? 'Track your deposit held, refunded, deducted, wallet balance, and optional fixed yield.'
                : 'Manage rent payouts, held escrow deposits, bank withdrawals, and fixed yield returns.'}
            </p>
          </div>
        </div>
      </div>

      {isTenant ? (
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
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="p-2.5 rounded-xl bg-white border border-amber-200">
                <div className="text-[9px] font-bold uppercase text-amber-800">Deposits Held</div>
                <div className="text-base font-black text-amber-900 font-tabular mt-0.5">₹{data.heldEscrowBalance.toLocaleString('en-IN')}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-white border border-emerald-200">
                <div className="text-[9px] font-bold uppercase text-emerald-800">Yield Pool ({data.yieldRatePct}%)</div>
                <div className="text-base font-black text-emerald-900 font-tabular mt-0.5">₹{data.yieldBalance.toLocaleString('en-IN')}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="p-4 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7] space-y-3 text-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <Landmark className="h-4 w-4 text-[#06110c] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="font-extrabold text-[#171717]">My Linked Bank Account</div>
              {data.bankDetails ? (
                <div className="text-[11px] text-[#546E7A] mt-0.5 space-y-0.5">
                  <div><b className="text-[#171717]">{data.bankDetails.bankName}</b> • {data.bankDetails.accountMasked}</div>
                  <div>Holder: {data.bankDetails.holderName || data.ownerName}{data.bankDetails.ifsc ? ` • IFSC: ${data.bankDetails.ifsc}` : ''}</div>
                </div>
              ) : (
                <div className="text-[11px] text-amber-800 mt-0.5">No verified bank account linked yet.</div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setIsEditingBank(v => !v);
              setBankForm({
                holderName: data.bankDetails?.holderName || data.ownerName || '',
                bankName: data.bankDetails?.bankName || '',
                accountNumber: '',
                confirmAccountNumber: '',
                ifsc: data.bankDetails?.ifsc || ''
              });
              setMsg(null);
            }}
            className="px-3 py-1.5 rounded-xl bg-[#06110c] text-white text-[11px] font-bold shrink-0 cursor-pointer"
          >
            {isEditingBank ? 'Cancel' : data.hasVerifiedBank ? 'Change Bank Account' : 'Connect Bank'}
          </button>
        </div>

        {isEditingBank && (
          <form onSubmit={handleSaveBankDetails} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-[#D2DDD7]">
            <input
              type="text"
              required
              placeholder="Account Holder Name"
              value={bankForm.holderName}
              onChange={e => setBankForm(prev => ({ ...prev, holderName: e.target.value }))}
              className="px-3 py-2 rounded-xl border border-[#D2DDD7] bg-white font-semibold"
            />
            <input
              type="text"
              required
              placeholder="Bank Name (e.g. HDFC Bank)"
              value={bankForm.bankName}
              onChange={e => setBankForm(prev => ({ ...prev, bankName: e.target.value }))}
              className="px-3 py-2 rounded-xl border border-[#D2DDD7] bg-white font-semibold"
            />
            <input
              type="text"
              inputMode="numeric"
              required
              placeholder="Account Number (9–18 digits)"
              value={bankForm.accountNumber}
              onChange={e => setBankForm(prev => ({ ...prev, accountNumber: e.target.value.replace(/\D/g, '') }))}
              className="px-3 py-2 rounded-xl border border-[#D2DDD7] bg-white font-mono font-bold"
            />
            <input
              type="text"
              inputMode="numeric"
              required
              placeholder="Confirm Account Number"
              value={bankForm.confirmAccountNumber}
              onChange={e => setBankForm(prev => ({ ...prev, confirmAccountNumber: e.target.value.replace(/\D/g, '') }))}
              className="px-3 py-2 rounded-xl border border-[#D2DDD7] bg-white font-mono font-bold"
            />
            <input
              type="text"
              required
              maxLength={11}
              placeholder="IFSC Code (e.g. HDFC0001234)"
              value={bankForm.ifsc}
              onChange={e => setBankForm(prev => ({ ...prev, ifsc: e.target.value.toUpperCase() }))}
              className="px-3 py-2 rounded-xl border border-[#D2DDD7] bg-white font-mono font-bold uppercase"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Saving...' : 'Save Bank Account'}
            </button>
          </form>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-[#E8F0EC] border border-[#D2DDD7] w-fit">
        {[
          { id: 'withdraw', label: 'Withdraw to Bank', icon: <ArrowDownToLine className="h-3.5 w-3.5" /> },
          { id: 'deposit', label: 'Deposit Funds', icon: <ArrowUpFromLine className="h-3.5 w-3.5" /> },
          { id: 'yield', label: 'Move to Yield', icon: <TrendingUp className="h-3.5 w-3.5" /> },
          { id: 'redeem', label: 'Return to Main Balance', icon: <RotateCcw className="h-3.5 w-3.5" /> }
        ].map(tab => (
          <button
            key={tab.id}
            type="button"
            onClick={() => { setMode(tab.id as any); setMsg(null); setBankConfirmChecked(false); }}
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
          msg.type === 'ok' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'
        }`}>
          {msg.text}
        </div>
      )}

      <form onSubmit={handleAction} className="space-y-2.5 text-xs">
        {mode === 'yield' && (
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-[#546E7A]">Fixed Yield Plan:</span>
            {(['MONTHLY', 'YEARLY'] as const).map(plan => (
              <button
                key={plan}
                type="button"
                onClick={() => setYieldPlan(plan)}
                className={`px-3 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                  yieldPlan === plan ? 'bg-emerald-700 text-white border-emerald-700' : 'bg-white text-[#171717] border-[#D2DDD7]'
                }`}
              >
                {plan === 'MONTHLY' ? 'Monthly Fixed' : 'Yearly Fixed'}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="number"
            min="1"
            step="1"
            value={amtInput}
            onChange={e => setAmtInput(e.target.value)}
            placeholder={
              mode === 'deposit' ? 'Amount to deposit into wallet (₹)'
              : mode === 'yield' ? 'Amount to allocate to yield (₹)'
              : mode === 'redeem' ? `Return from yield (max ₹${data.yieldBalance.toLocaleString('en-IN')})`
              : 'Amount to withdraw to bank (₹)'
            }
            className="flex-1 px-3 py-2.5 rounded-xl border border-[#D2DDD7] text-xs font-bold"
          />
          {(mode === 'withdraw' || mode === 'deposit') && (
            <input
              type="text"
              value={bankRefInput}
              onChange={e => setBankRefInput(e.target.value)}
              placeholder="Optional bank UTR / note"
              className="sm:w-52 px-3 py-2.5 rounded-xl border border-[#D2DDD7] text-xs"
            />
          )}
          <button
            type="submit"
            disabled={busy || (mode === 'withdraw' && !data.hasVerifiedBank) || (mode === 'redeem' && data.yieldBalance <= 0)}
            className="px-5 py-2.5 rounded-xl bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <span>
              {mode === 'deposit' ? 'Confirm Deposit'
              : mode === 'yield' ? `Allocate (${yieldPlan === 'YEARLY' ? 'Yearly' : 'Monthly'})`
              : mode === 'redeem' ? 'Return to Balance'
              : data.hasVerifiedBank ? 'Confirm Withdrawal' : 'Connect Bank First'}
            </span>
          </button>
        </div>

        {(mode === 'withdraw' || mode === 'deposit') && (
          <label className="flex items-center gap-2 text-[11px] text-[#546E7A] cursor-pointer">
            <input type="checkbox" checked={bankConfirmChecked} onChange={e => setBankConfirmChecked(e.target.checked)} className="rounded border-[#D2DDD7]" />
            <span>
              {mode === 'withdraw'
                ? 'I confirm payout transfer to my linked bank account (pending bank credit confirmation).'
                : 'I confirm this deposit was transferred from my verified bank account.'}
            </span>
          </label>
        )}
      </form>

      <div className="p-4 rounded-2xl bg-emerald-50/40 border border-emerald-200 space-y-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-extrabold text-[#171717]">Fixed Yield Summary &amp; Statement</div>
            <div className="text-[10px] text-[#546E7A]">
              Partner Rate: <b>{data.yieldRatePct}% p.a.</b> • In Yield Pool: <b>₹{data.yieldBalance.toLocaleString('en-IN')}</b>
            </div>
          </div>
          <div className="flex items-center gap-2 text-[10px] font-bold">
            <span className="px-2 py-0.5 rounded-full bg-white border border-emerald-200 text-emerald-800">Monthly Est.: ₹{estMonthlyReturn.toLocaleString('en-IN')}</span>
            <span className="px-2 py-0.5 rounded-full bg-white border border-emerald-200 text-emerald-800">Yearly Est.: ₹{estYearlyReturn.toLocaleString('en-IN')}</span>
          </div>
        </div>
        {yieldTxns.length === 0 ? (
          <div className="text-[11px] text-[#546E7A] py-2">No yield allocations or redemptions yet.</div>
        ) : (
          <div className="divide-y divide-emerald-100 max-h-40 overflow-y-auto">
            {yieldTxns.map(tx => (
              <div key={tx.id} className="py-1.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-[#171717] truncate">{tx.note}</div>
                  <div className="text-[10px] text-[#546E7A]">{new Date(tx.createdAt).toLocaleString('en-IN')}</div>
                </div>
                <span className={`font-black font-tabular shrink-0 ${tx.type === 'YIELD_REDEEM' || tx.type === 'YIELD_CREDIT' ? 'text-emerald-700' : 'text-[#06110c]'}`}>
                  {tx.type === 'YIELD_REDEEM' || tx.type === 'YIELD_CREDIT' ? '+' : ''}₹{tx.amount.toLocaleString('en-IN')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-1.5 pt-2 border-t border-[#EEF2F0]">
        <div className="text-[10px] font-black uppercase text-[#546E7A]">Transaction History</div>
        {data.transactions.length === 0 ? (
          <div className="py-5 text-center text-xs text-[#546E7A] bg-[#F7F8F6] rounded-2xl border border-dashed border-[#D2DDD7]">
            No transactions recorded yet.
          </div>
        ) : (
          <div className="divide-y divide-[#EEF2F0] text-xs max-h-64 overflow-y-auto">
            {data.transactions.map(tx => {
              const showRealRef = tx.referenceId && !/^(BANK|DEP|YLD)-\d{10,}/.test(tx.referenceId);
              return (
                <div key={tx.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-[#171717] truncate flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3 text-emerald-600 shrink-0" />
                      <span>{tx.note || tx.type}</span>
                    </div>
                    <div className="text-[10px] text-[#546E7A]">
                      {new Date(tx.createdAt).toLocaleString('en-IN')}
                      {tx.status === 'PENDING_BANK_CONFIRM' ? ' • Pending Bank Credit' : ''}
                      {showRealRef ? ` • UTR: ${tx.referenceId}` : ''}
                    </div>
                  </div>
                  <span className={`font-black font-tabular shrink-0 ${tx.direction === 'CREDIT' ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {tx.direction === 'CREDIT' ? '+' : '-'}₹{tx.amount.toLocaleString('en-IN')}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
