'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Crown, Users, CheckCircle2, Clock } from 'lucide-react';

interface MemberSub {
  userId: string;
  name: string;
  email: string;
  role: string;
  ekycVerified: boolean;
  planId: string;
  planName: string;
  status: string;
  category: 'PAID' | 'TRIAL' | 'FREE';
  amount: number;
  billingCycle: string;
  daysRemaining: number;
  autoRenew: boolean;
  periodEnd: string;
}

interface SubSummary {
  totalMembers: number;
  paidCount: number;
  trialCount: number;
  freeCount: number;
  totalPaidRevenue: number;
}

export default function AdminSubscriptionsPanel() {
  const [summary, setSummary] = useState<SubSummary | null>(null);
  const [members, setMembers] = useState<MemberSub[]>([]);
  const [filter, setFilter] = useState<'ALL' | 'PAID' | 'TRIAL' | 'FREE'>('ALL');
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    const token = typeof window !== 'undefined'
      ? (sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token'))
      : null;
    if (!token) { setLoading(false); return; }
    try {
      const res = await fetch('/api/admin/subscriptions', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store'
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success && json.data) {
        setSummary(json.data.summary);
        setMembers(Array.isArray(json.data.members) ? json.data.members : []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadData(); }, [loadData]);

  const filtered = filter === 'ALL' ? members : members.filter(m => m.category === filter);

  return (
    <div className="bg-white rounded-3xl border border-[#D2DDD7] p-5 sm:p-6 shadow-sm space-y-4 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EEF2F0] pb-3">
        <div>
          <h3 className="text-sm sm:text-base font-extrabold text-[#171717] flex items-center gap-2">
            <Crown className="h-4 w-4 text-[#a31c1b]" />
            <span>Subscriptions &amp; Member Directory (Admin Only)</span>
          </h3>
          <p className="text-xs text-[#546E7A]">
            Live breakdown of paid subscribers, free trial accounts, and free members from SQLite.
          </p>
        </div>
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] self-start sm:self-auto">
          {(['ALL', 'PAID', 'TRIAL', 'FREE'] as const).map(f => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition ${
                filter === f ? 'bg-[#06110c] text-white' : 'text-[#546E7A] hover:text-[#171717]'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div className="p-3.5 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7]">
            <div className="text-[10px] font-bold uppercase text-[#546E7A] flex items-center gap-1"><Users className="h-3 w-3" /> Total Members</div>
            <div className="text-xl font-black text-[#171717] mt-1 font-tabular">{summary.totalMembers}</div>
          </div>
          <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200">
            <div className="text-[10px] font-bold uppercase text-emerald-800">Paid Subscribers</div>
            <div className="text-xl font-black text-emerald-900 mt-1 font-tabular">{summary.paidCount}</div>
          </div>
          <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200">
            <div className="text-[10px] font-bold uppercase text-amber-800">Free Trial</div>
            <div className="text-xl font-black text-amber-900 mt-1 font-tabular">{summary.trialCount}</div>
          </div>
          <div className="p-3.5 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7]">
            <div className="text-[10px] font-bold uppercase text-[#546E7A]">Free Members</div>
            <div className="text-xl font-black text-[#171717] mt-1 font-tabular">{summary.freeCount}</div>
          </div>
          <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200">
            <div className="text-[10px] font-bold uppercase text-emerald-800">Paid Revenue</div>
            <div className="text-xl font-black text-emerald-900 mt-1 font-tabular">₹{summary.totalPaidRevenue.toLocaleString('en-IN')}</div>
          </div>
        </div>
      )}

      {loading ? (
        <div className="py-8 text-center text-xs text-[#546E7A]">Loading subscriptions...</div>
      ) : filtered.length === 0 ? (
        <div className="py-8 text-center text-xs text-[#546E7A] bg-[#F7F8F6] rounded-2xl border border-dashed border-[#D2DDD7]">
          No members found for this filter.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse min-w-[700px]">
            <thead>
              <tr className="border-b border-[#D2DDD7] text-[10px] font-black uppercase text-[#546E7A]">
                <th className="py-2 pr-3">Member</th>
                <th className="py-2 px-3">Role</th>
                <th className="py-2 px-3">Plan</th>
                <th className="py-2 px-3">Status</th>
                <th className="py-2 px-3 text-right">Amount</th>
                <th className="py-2 px-3">Cycle</th>
                <th className="py-2 pl-3">eKYC</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2F0]">
              {filtered.map(m => (
                <tr key={m.userId} className="hover:bg-[#F7F8F6]">
                  <td className="py-2.5 pr-3">
                    <div className="font-bold text-[#171717]">{m.name}</div>
                    <div className="text-[10px] text-[#546E7A]">{m.email}</div>
                  </td>
                  <td className="py-2.5 px-3 uppercase text-[10px] font-bold text-[#546E7A]">{m.role}</td>
                  <td className="py-2.5 px-3 font-semibold text-[#171717]">{m.planName}</td>
                  <td className="py-2.5 px-3">
                    <span className={`inline-flex items-center gap-1 text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${
                      m.category === 'PAID' ? 'bg-emerald-100 text-emerald-800'
                      : m.category === 'TRIAL' ? 'bg-amber-100 text-amber-800'
                      : 'bg-slate-100 text-slate-700'
                    }`}>
                      {m.category === 'PAID' ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                      {m.category === 'TRIAL' ? `Trial (${m.daysRemaining}d)` : m.category}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold font-tabular">₹{m.amount.toLocaleString('en-IN')}</td>
                  <td className="py-2.5 px-3 text-[#546E7A]">{m.billingCycle}</td>
                  <td className="py-2.5 pl-3">
                    <span className={`text-[10px] font-bold ${m.ekycVerified ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {m.ekycVerified ? 'Verified' : 'Pending'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
