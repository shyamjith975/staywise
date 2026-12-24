'use client';

import React, { useState, useMemo } from 'react';
import { useAppState } from '../../../context/AppStateContext';
import {
  Gift,
  Copy,
  Share2,
  Plus,
  X,
  ArrowRight,
  Trash2,
  CheckCircle2
} from 'lucide-react';

export default function MoveFlowRetentionView() {
  const {
    currentUser,
    referrals,
    addReferral,
    addNotification,
    activeRole,
    setActiveView,
    refreshData
  } = useAppState();

  const isOwner = activeRole !== 'tenant';
  const isAdmin = activeRole === 'admin';

  const userSlug = (currentUser?.name || 'USER').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  const referralCode = isOwner
    ? `OWNER-${userSlug || 'HOST'}-5000`
    : `TENANT-${userSlug || 'RESIDENT'}-2500`;

  const [isSubmitModalOpen, setIsSubmitModalOpen] = useState(false);
  const [referredName, setReferredName] = useState('');
  const [referredEmail, setReferredEmail] = useState('');
  const [referredPhone, setReferredPhone] = useState('');
  const [propertyType, setPropertyType] = useState(isOwner ? 'PG / Co-Living' : 'Residential Flat');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  const getToken = () => {
    if (typeof window === 'undefined') return null;
    return sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token');
  };

  // Real DB-scoped referrals (never mock arrays)
  const userReferrals = useMemo(() => {
    if (isAdmin) return referrals;
    return referrals.filter(
      r => r.referrerUserId === currentUser?.id || (!r.referrerUserId && (currentUser?.id === 'user-owner-vikram' || currentUser?.id === 'user-tenant-shyam'))
    );
  }, [isAdmin, referrals, currentUser?.id]);

  const totalEarned = userReferrals
    .filter(r => r.status === 'Redeemed' || r.status === 'PAID' || r.status === 'Converted')
    .reduce((sum, r) => sum + Number(r.rewardAmount || 0), 0);

  const totalPending = userReferrals
    .filter(r => r.status === 'Pending' || r.status === 'PENDING_MOVE_IN')
    .reduce((sum, r) => sum + Number(r.rewardAmount || 0), 0);

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(referralCode);
    addNotification('Referral Code Copied', `Code "${referralCode}" copied to clipboard!`, 'SYSTEM');
  };

  const handleShareWhatsApp = () => {
    const text = isOwner
      ? `Hey! I manage my rental properties and PGs with Staywise Core. Direct automated UPI collections, sub-meter power billing, and zero broker hassles. Sign up with my referral code ${referralCode}: https://staywise.in/owner/signup?ref=${referralCode}`
      : `Hey! Check out verified homes and PGs on Staywise with zero brokerage and digital escrow deposit protection. Use code ${referralCode}: https://staywise.in/rent?ref=${referralCode}`;
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
  };

  const handleSubmitReferral = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (referredName.trim().length < 2) {
      setError('Please enter the referred person or owner name.');
      return;
    }
    setIsSaving(true);
    try {
      const rewardAmount = isOwner ? 5000 : 2500;
      await addReferral({
        referralCode,
        referredName: referredName.trim(),
        referredEmail: referredEmail.trim() || undefined,
        referredPhone: referredPhone.trim() || undefined,
        propertyType,
        rewardAmount,
        status: 'Pending'
      });
      setIsSubmitModalOpen(false);
      setReferredName('');
      setReferredEmail('');
      setReferredPhone('');
      await refreshData();
    } catch (err: any) {
      setError(err?.message || 'Could not submit referral.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleAdminStatus = async (id: string, status: string) => {
    try {
      const token = getToken();
      const res = await fetch('/api/referrals', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ id, status })
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        addNotification('Referral Updated', `Marked as ${status}.`, 'SYSTEM');
        await refreshData();
      }
    } catch {}
  };

  const handleDeleteReferral = async (id: string) => {
    try {
      const token = getToken();
      const res = await fetch(`/api/referrals?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: token ? { 'Authorization': `Bearer ${token}` } : undefined
      });
      if (res.ok) {
        addNotification('Referral Removed', 'Referral deleted from database.', 'SYSTEM');
        await refreshData();
      }
    } catch {}
  };

  return (
    <div className="space-y-6 font-sans text-[#171717]">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-4 sm:p-6 rounded-3xl border border-[#D2DDD7] shadow-xs">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#E8F0EC] text-[#06110c] border border-[#D2DDD7] whitespace-nowrap">
              {isOwner ? 'Owner Referral Network' : 'Resident Referral Hub'}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-[#171717]">
            {isOwner ? 'Owner Referral Network' : 'Refer Friends & Earn'}
          </h1>
          <p className="text-xs text-[#546E7A]">
            {isOwner
              ? 'Refer fellow property owners to earn ₹5,000 credit. Every referral syncs live with Admin & SQLite.'
              : 'Refer friends looking for verified rooms/flats. Track rewards synced live with Admin.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => { setError(''); setIsSubmitModalOpen(true); }}
            className="px-4 py-2 rounded-2xl bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Submit Referral</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView('reports')}
            className="px-3.5 py-2 rounded-2xl bg-[#E8F0EC] hover:bg-[#DCE8E1] border border-[#D2DDD7] text-[#06110c] text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <span>Deposit Settlements</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Referral Code Card */}
      <div className="p-5 sm:p-6 rounded-3xl bg-[#06110c] text-white space-y-5 shadow-lg border border-[#D2DDD7]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-[10px] uppercase font-bold tracking-widest text-[#a31c1b]">
              {isOwner ? 'YOUR LANDLORD REFERRAL CODE' : 'YOUR TENANT REFERRAL CODE'}
            </div>
            <div className="text-2xl sm:text-3xl font-mono font-black tracking-wider mt-1 text-white break-all">
              {referralCode}
            </div>
            <div className="text-[11px] text-[#E8F0EC] mt-1">
              {isOwner
                ? 'Reward: ₹5,000 / Landlord • Referee gets ₹2,500 onboarding credit'
                : 'Reward: ₹2,500 / Tenant • Referee gets ₹1,000 OFF'}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleCopyCode}
              className="px-4 py-2.5 rounded-2xl bg-white text-[#06110c] hover:bg-[#E8F0EC] font-extrabold text-xs transition flex items-center gap-1.5 cursor-pointer"
            >
              <Copy className="h-4 w-4" />
              <span>Copy</span>
            </button>
            <button
              onClick={handleShareWhatsApp}
              className="px-4 py-2.5 rounded-2xl bg-[#25D366] hover:bg-[#20ba59] text-white font-extrabold text-xs transition flex items-center gap-1.5 cursor-pointer"
            >
              <Share2 className="h-4 w-4" />
              <span>WhatsApp</span>
            </button>
          </div>
        </div>

        {/* Live DB Stats Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-white/15 text-xs">
          <div>
            <span className="text-[10px] text-[#E8F0EC]/80 block">Total Referrals</span>
            <span className="text-lg font-black text-white">{userReferrals.length}</span>
          </div>
          <div>
            <span className="text-[10px] text-[#E8F0EC]/80 block">Approved / Earned</span>
            <span className="text-lg font-black text-emerald-300 font-tabular">₹{totalEarned.toLocaleString('en-IN')}</span>
          </div>
          <div>
            <span className="text-[10px] text-[#a31c1b] block">Pending Payout</span>
            <span className="text-lg font-black text-white font-tabular">₹{totalPending.toLocaleString('en-IN')}</span>
          </div>
          <div>
            <span className="text-[10px] text-[#E8F0EC]/80 block">Payout Mode</span>
            <span className="text-xs font-bold text-white block mt-1 truncate">
              {(currentUser as any)?.upiId || 'Linked Bank / UPI'}
            </span>
          </div>
        </div>
      </div>

      {/* Referral History Table (Live from SQLite) */}
      <div className="bg-white p-4 sm:p-6 rounded-3xl border border-[#D2DDD7] space-y-3 shadow-xs">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-[#171717] flex items-center gap-2">
            <Gift className="h-4 w-4 text-[#a31c1b]" />
            <span>{isAdmin ? 'All Platform Referrals (Admin View)' : 'Your Referral History'}</span>
          </h2>
          <span className="text-[11px] font-bold text-[#546E7A]">{userReferrals.length} records</span>
        </div>

        {userReferrals.length === 0 ? (
          <div className="p-8 text-center rounded-2xl bg-[#F7F8F6] border border-dashed border-[#D2DDD7] space-y-1">
            <CheckCircle2 className="h-7 w-7 text-[#06110c] mx-auto opacity-60" />
            <div className="font-extrabold text-xs text-[#171717]">No Referrals Submitted Yet</div>
            <p className="text-[11px] text-[#546E7A]">Click &ldquo;Submit Referral&rdquo; or share your code on WhatsApp to earn rewards.</p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {userReferrals.map(ref => (
              <div
                key={ref.id}
                className="p-3.5 rounded-2xl border border-[#D2DDD7] bg-[#F7F8F6]/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-bold text-[#171717] flex items-center gap-2 flex-wrap">
                    <span>{ref.referredName}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-white text-[#06110c] border border-[#D2DDD7]">
                      {ref.propertyType}
                    </span>
                    {ref.referrerName && isAdmin && (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-[#E8F0EC] text-[#06110c]">
                        By: {ref.referrerName}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#546E7A] mt-0.5 flex flex-wrap gap-x-2">
                    <span className="font-mono">{ref.referralCode}</span>
                    <span>• {ref.date}</span>
                    {ref.referredPhone && <span>• {ref.referredPhone}</span>}
                    {ref.referredEmail && <span>• {ref.referredEmail}</span>}
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap shrink-0">
                  <span className={`text-[10px] font-extrabold px-2.5 py-1 rounded-full border ${
                    ref.status === 'Converted' || ref.status === 'Redeemed' || ref.status === 'PAID'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : ref.status === 'Rejected'
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-amber-100 text-amber-900 border-amber-200'
                  }`}>
                    {ref.status}
                  </span>
                  <span className="font-black text-[#171717] font-tabular">₹{Number(ref.rewardAmount || 0).toLocaleString('en-IN')}</span>

                  {isAdmin && ref.status !== 'Redeemed' && ref.status !== 'PAID' && (
                    <button
                      type="button"
                      onClick={() => void handleAdminStatus(ref.id, 'Converted')}
                      className="px-2.5 py-1 rounded-lg bg-[#06110c] text-white text-[10px] font-bold cursor-pointer"
                    >
                      Approve
                    </button>
                  )}

                  {(isAdmin || ref.referrerUserId === currentUser?.id) && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteReferral(ref.id)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="Delete referral"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Submit Referral Modal */}
      {isSubmitModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => { if (e.target === e.currentTarget) setIsSubmitModalOpen(false); }}
        >
          <div className="w-full max-w-md bg-white rounded-3xl border border-[#D2DDD7] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#E0E0E0]">
              <div>
                <h3 className="font-extrabold text-base text-[#171717]">Submit New Referral</h3>
                <p className="text-[11px] text-[#546E7A]">Synced to SQLite and visible to Admin for payout approval.</p>
              </div>
              <button onClick={() => setIsSubmitModalOpen(false)} className="text-[#546E7A] hover:text-[#171717] cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmitReferral} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-[#171717] mb-1">Referred Person / Owner Name *</label>
                <input
                  type="text"
                  required
                  value={referredName}
                  onChange={(e) => setReferredName(e.target.value)}
                  placeholder="e.g. Suresh Nair"
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#D2DDD7]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-[#171717] mb-1">Phone Number</label>
                  <input
                    type="tel"
                    value={referredPhone}
                    onChange={(e) => setReferredPhone(e.target.value)}
                    placeholder="+91 98..."
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#D2DDD7]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#171717] mb-1">Email</label>
                  <input
                    type="email"
                    value={referredEmail}
                    onChange={(e) => setReferredEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#D2DDD7]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#171717] mb-1">Property Type</label>
                <select
                  value={propertyType}
                  onChange={(e) => setPropertyType(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#D2DDD7] font-bold"
                >
                  <option value="PG / Co-Living">PG / Co-Living</option>
                  <option value="Residential Flat">Residential Flat</option>
                  <option value="Commercial / Office">Commercial / Office</option>
                  <option value="Warehouse">Warehouse</option>
                </select>
              </div>

              <div className="p-3 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] flex justify-between items-center">
                <span className="text-[#546E7A] font-semibold">Estimated Reward:</span>
                <span className="font-black text-[#06110c] font-tabular">₹{isOwner ? '5,000' : '2,500'}</span>
              </div>

              <button
                type="submit"
                disabled={isSaving}
                className="w-full py-2.5 rounded-full bg-[#06110c] hover:bg-[#171717] disabled:opacity-50 text-white font-bold cursor-pointer"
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
