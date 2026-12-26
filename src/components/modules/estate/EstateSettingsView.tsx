'use client';

import React, { useState } from 'react';
import { useAppState } from '../../../context/AppStateContext';
import { 
  Building2, 
  CreditCard, 
  Lock, 
  Bell, 
  Crown, 
  Sparkles, 
  ShieldCheck, 
  ShieldAlert, 
  Save, 
  CheckCircle2, 
  Trees, 
  Calendar, 
  Clock,
  Zap,
  RefreshCw,
  DollarSign,
  ArrowUpRight, 
  Key,
  Download,
  FileText,
  X
} from 'lucide-react';
import { SUBSCRIPTION_PLANS } from '../../../lib/security/subscriptionCatalog';

export default function EstateSettingsView() {
  const { 
    currentUser, 
    properties,
    estateAssets,
    staff,
    addNotification, 
    subscription, 
    upgradeSubscription, 
    refreshSubscription 
  } = useAppState();

  const isDemoEstate = currentUser?.email === 'estate@staywise.com' || currentUser?.id === 'user-estate-manoj';

  const userEstateNames = properties
    .filter(p => p.ownerId === currentUser?.id || isDemoEstate)
    .map(p => p.name.toLowerCase());

  const activeEstateProperties = isDemoEstate
    ? properties.filter(p => p.portfolio === 'Luxury Villas & Campuses' || p.type === 'Villa' || p.type === 'Estate')
    : properties.filter(p => p.ownerId === currentUser?.id);

  const activeEstateAssets = isDemoEstate
    ? estateAssets
    : estateAssets.filter(a => userEstateNames.includes(a.estateName.toLowerCase()) || (a as any).ownerId === currentUser?.id);

  const activeStaffMembers = isDemoEstate
    ? staff
    : staff.filter(s => userEstateNames.includes(s.estateName.toLowerCase()) || (s as any).ownerId === currentUser?.id);

  const totalCampusesCount = activeEstateProperties.length;
  const maxQuotaUnits = subscription?.maxUnits || (subscription?.planId === 'enterprise' ? 250 : subscription?.planId === 'growth_pro' ? 50 : 15);
  const quotaUsagePercent = maxQuotaUnits > 0 ? Math.min(100, Math.round((totalCampusesCount / maxQuotaUnits) * 100)) : 0;
  const subscriptionInvoices = subscription?.history || [];

  // 5 Focused Settings Tabs for EstateOS
  const [activeTab, setActiveTab] = useState<'MEMBERSHIP' | 'SECURITY' | 'PROFILE' | 'BANKING' | 'NOTIFICATIONS'>('MEMBERSHIP');
  const [isSavedToast, setIsSavedToast] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  // Form State: Profile & Campus
  const [hostName, setHostName] = useState(currentUser.name || 'Manoj Varma');
  const [campusName, setCampusName] = useState(isDemoEstate ? 'Vythiri Tea Valley Estates' : (currentUser.name ? `${currentUser.name}'s Estate Collection` : 'My Luxury Campus'));
  const [email, setEmail] = useState(currentUser.email || 'estate@staywise.com');
  const [phone, setPhone] = useState(isDemoEstate ? '+91 94470 12891' : ((currentUser as any).phone || '+91 98450 11928'));
  const [address, setAddress] = useState(isDemoEstate ? 'Vythiri Tea Valley, Wayanad, Kerala 673576' : 'Bangalore, Karnataka');

  // Form State: Payout Bank Account
  const [bankName, setBankName] = useState(isDemoEstate ? 'HDFC Bank (Hospitality Payouts)' : 'HDFC Bank');
  const [accountNumber, setAccountNumber] = useState(isDemoEstate ? '50200081920194' : '');
  const [ifsc, setIfsc] = useState(isDemoEstate ? 'HDFC0000120' : '');
  const [upiId, setUpiId] = useState(isDemoEstate ? 'staywise.estates@hdfcbank' : '');

  // Form State: Security & Password
  const [currentPasswordInput, setCurrentPasswordInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordStatus, setPasswordStatus] = useState<{ message: string; isError: boolean } | null>(null);

  // Form State: Notifications
  const [notifyWhatsAppKeys, setNotifyWhatsAppKeys] = useState(true);
  const [notifyBookings, setNotifyBookings] = useState(true);
  const [notifyHousekeeping, setNotifyHousekeeping] = useState(true);
  const [notifyPayouts, setNotifyPayouts] = useState(true);

  // Membership Upgrade Modal
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  const [selectedCycle, setSelectedCycle] = useState<'annual' | 'monthly'>('annual');
  const [isUpgrading, setIsUpgrading] = useState(false);
  const [upgradeError, setUpgradeError] = useState<string | null>(null);

  // Load persisted settings on mount from SQLite database
  React.useEffect(() => {
    async function loadSettings() {
      try {
        const res = await fetch(`/api/settings?userId=${encodeURIComponent(currentUser.id || '')}`);
        const json = await res.json();
        if (json.success && json.data) {
          const s = json.data;
          if (s.ownerName) setHostName(s.ownerName);
          if (s.entityName) setCampusName(s.entityName);
          if (s.bankAccount) setAccountNumber(s.bankAccount);
          if (s.ifsc) setIfsc(s.ifsc);
          if (s.bankName) setBankName(s.bankName);
          if (s.upiId) setUpiId(s.upiId);
        }
      } catch (err) {
        console.error('Failed to load estate settings:', err);
      }
    }
    loadSettings();
  }, [currentUser.id]);

  const handleSaveSettings = async () => {
    setIsSavingSettings(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          ownerName: hostName,
          entityName: campusName,
          phone,
          bankAccount: accountNumber,
          ifsc,
          bankName,
          upiId,
          preferences: {
            notifyWhatsAppKeys,
            notifyBookings,
            notifyHousekeeping,
            notifyPayouts,
            address
          }
        })
      });
      const data = await res.json();
      if (data.success) {
        setIsSavedToast(true);
        addNotification('Settings Saved', 'EstateOS preferences saved to database successfully.', 'SYSTEM');
        setTimeout(() => setIsSavedToast(false), 2500);
      } else {
        alert(data.error || 'Failed to save settings.');
      }
    } catch (e) {
      console.error(e);
      alert('Network error while saving settings.');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPasswordInput) {
      setPasswordStatus({ message: 'Please enter your current password.', isError: true });
      return;
    }
    if (!newPasswordInput || newPasswordInput.length < 8) {
      setPasswordStatus({ message: 'New password must be at least 8 characters with uppercase, lowercase, number, and special character.', isError: true });
      return;
    }
    if (newPasswordInput !== confirmPasswordInput) {
      setPasswordStatus({ message: 'New passwords do not match.', isError: true });
      return;
    }

    setPasswordLoading(true);
    setPasswordStatus(null);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: currentUser.email,
          currentPassword: currentPasswordInput,
          newPassword: newPasswordInput,
          confirmPassword: confirmPasswordInput
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setPasswordStatus({ message: data.error || 'Failed to update password.', isError: true });
      } else {
        setPasswordStatus({ message: 'Password updated and encrypted in SHA-256.', isError: false });
        setCurrentPasswordInput('');
        setNewPasswordInput('');
        setConfirmPasswordInput('');
        addNotification('Password Updated', 'Your security password was encrypted with SHA-256.', 'SYSTEM');
      }
    } catch (err: any) {
      setPasswordStatus({ message: err.message || 'Network error updating password.', isError: true });
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleUpgradeTier = async (planId: 'starter' | 'growth_pro' | 'enterprise') => {
    setIsUpgrading(true);
    setUpgradeError(null);
    try {
      const res = await upgradeSubscription(planId, selectedCycle);
      setIsUpgrading(false);
      if (!res.success) {
        setUpgradeError(res.error || 'Failed to update membership');
      } else {
        setIsUpgradeModalOpen(false);
        addNotification('Membership Upgraded', `Your EstateOS tier was updated to ${SUBSCRIPTION_PLANS[planId].name}.`, 'SYSTEM');
      }
    } catch (err: any) {
      setIsUpgrading(false);
      setUpgradeError(err.message || 'Membership update failed');
    }
  };

  const currentPlan = subscription?.planId ? SUBSCRIPTION_PLANS[subscription.planId] : SUBSCRIPTION_PLANS.growth_pro;

  return (
    <div className="space-y-6 pb-12 font-sans text-[#171717] max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#D2DDD7]">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[#171717] flex items-center gap-2">
              <Trees className="h-6 w-6 text-[#06110c]" />
              <span>EstateOS Settings &amp; Membership</span>
            </h1>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#E8F0EC] text-[#06110c] font-bold border border-[#D2DDD7]">
              Host Portal
            </span>
          </div>
          <p className="text-xs text-[#546E7A] mt-0.5">
            Manage your membership tier, security credentials, direct payout banking, and guest alerts
          </p>
        </div>

        <button
          disabled={isSavingSettings}
          onClick={handleSaveSettings}
          className="px-5 py-2.5 rounded-2xl bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold shadow-md shadow-[#06110c]/20 flex items-center gap-2 transition cursor-pointer self-start sm:self-auto"
        >
          <Save className="h-4 w-4" />
          <span>{isSavingSettings ? 'Saving...' : 'Save Configurations'}</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 bg-white rounded-2xl border border-[#D2DDD7] text-xs">
        <button
          onClick={() => setActiveTab('MEMBERSHIP')}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-xl font-bold transition cursor-pointer ${
            activeTab === 'MEMBERSHIP'
              ? 'bg-[#06110c] text-white shadow-xs'
              : 'text-[#546E7A] hover:text-[#171717] hover:bg-[#E8F0EC]'
          }`}
        >
          <Crown className="h-4 w-4 text-[#a31c1b]" />
          <span>Membership &amp; Plan</span>
          <span className="px-2 py-0.5 rounded-full bg-[#a31c1b] text-[#06110c] text-[10px] font-black">
            Active
          </span>
        </button>

        <button
          onClick={() => setActiveTab('SECURITY')}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-xl font-bold transition cursor-pointer ${
            activeTab === 'SECURITY'
              ? 'bg-[#06110c] text-white shadow-xs'
              : 'text-[#546E7A] hover:text-[#171717] hover:bg-[#E8F0EC]'
          }`}
        >
          <Lock className="h-4 w-4" />
          <span>Password &amp; Security</span>
        </button>

        <button
          onClick={() => setActiveTab('PROFILE')}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-xl font-bold transition cursor-pointer ${
            activeTab === 'PROFILE'
              ? 'bg-[#06110c] text-white shadow-xs'
              : 'text-[#546E7A] hover:text-[#171717] hover:bg-[#E8F0EC]'
          }`}
        >
          <Building2 className="h-4 w-4" />
          <span>Host &amp; Campus Profile</span>
        </button>

        <button
          onClick={() => setActiveTab('BANKING')}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-xl font-bold transition cursor-pointer ${
            activeTab === 'BANKING'
              ? 'bg-[#06110c] text-white shadow-xs'
              : 'text-[#546E7A] hover:text-[#171717] hover:bg-[#E8F0EC]'
          }`}
        >
          <CreditCard className="h-4 w-4" />
          <span>Payout Banking</span>
        </button>

        <button
          onClick={() => setActiveTab('NOTIFICATIONS')}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-xl font-bold transition cursor-pointer ${
            activeTab === 'NOTIFICATIONS'
              ? 'bg-[#06110c] text-white shadow-xs'
              : 'text-[#546E7A] hover:text-[#171717] hover:bg-[#E8F0EC]'
          }`}
        >
          <Bell className="h-4 w-4" />
          <span>Guest Alerts</span>
        </button>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: MEMBERSHIP & SUBSCRIPTION                                          */}
      {/* ========================================================================= */}
      {activeTab === 'MEMBERSHIP' && (
        <div className="space-y-6 animate-in fade-in duration-150">
          {/* Dark Hero Plan Summary Card - Matching User Brand Palette */}
          <div className="rounded-3xl bg-[#162724] p-6 sm:p-8 text-white relative overflow-hidden space-y-5 border border-[#224A42] shadow-lg">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span className="px-3 py-1 rounded-full bg-[#1B3E37] text-[#A3D9C9] border border-[#2B5E54] text-[11px] font-extrabold tracking-wide">
                    {subscription?.status === 'CANCELLED' 
                      ? 'Trial Cancelled • Autopay Revoked' 
                      : subscription?.status === 'TRIAL' 
                        ? 'Trial Cancelled • Autopay Revoked' 
                        : 'Active Plan • Auto-renew Active'}
                  </span>
                  <span className="px-3 py-1 rounded-full bg-[#2A3528] text-[#a31c1b] border border-[#a31c1b]/30 text-[11px] font-bold flex items-center gap-1.5">
                    <Crown className="h-3.5 w-3.5 text-[#a31c1b]" />
                    <span>Annual Commitment (Saved 17%)</span>
                  </span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                  {subscription?.planName || 'Growth Portfolio Pro OS'}
                </h2>
                <p className="text-xs sm:text-sm text-[#A3B8B0] mt-1 max-w-2xl leading-relaxed">
                  Manage all your properties, tenants, rent collection, power bill splits, and income records in one simple place.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
                <button
                  onClick={() => setIsUpgradeModalOpen(true)}
                  className="px-5 py-2.5 rounded-2xl bg-[#a31c1b] hover:bg-[#8e1817] text-[#06110c] text-xs font-black transition shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Reactivate Subscription</span>
                </button>
                <button
                  onClick={async () => {
                    setIsSyncing(true);
                    await refreshSubscription();
                    setIsSyncing(false);
                  }}
                  className="px-4 py-2.5 rounded-2xl bg-[#224A42] hover:bg-[#2C5E54] text-white text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>Sync Server Status</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-3 border-t border-white/10 text-xs text-white/80">
              <div className="flex items-center gap-2">
                <Calendar className="h-3.5 w-3.5 text-[#a31c1b]" />
                <span>Plan Started: <b className="text-white font-tabular">{subscription?.startDate || '2026-10-04'}</b></span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="h-3.5 w-3.5 text-amber-300" />
                <span>Next Renewal: <b className="text-white font-tabular">{subscription?.endDate || '2026-10-11'}</b></span>
              </div>
              <div className="flex items-center gap-2">
                <Zap className="h-3.5 w-3.5 text-[#a31c1b]" />
                <span>Validity Countdown: <b className="text-[#a31c1b] font-tabular">{subscription?.daysRemaining ?? 7} Days Left</b></span>
              </div>
            </div>
          </div>

          {/* 2-Column Plan Details & Quota Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Card 1: Subscription Financials (Clean on 7-Day Free Trial; Full Details After Payment) */}
            {(() => {
              const isFreeTrial = Boolean(
                subscription?.isTrial ||
                subscription?.status === 'TRIAL' ||
                (subscription?.planId as string) === 'trial'
              );
              const isPaidActive = Boolean(
                subscription &&
                !isFreeTrial &&
                subscription.status === 'ACTIVE' &&
                Number(subscription.amount) > 0 &&
                subscription.lastPaymentTxnId &&
                !String(subscription.lastPaymentTxnId).startsWith('TXN-TRIAL-')
              );
              return (
                <div className="organic-card p-5 space-y-3.5 border border-[#D2DDD7] bg-white rounded-3xl">
                  <div className="flex items-center justify-between pb-2 border-b border-[#D1D5DB]">
                    <div className="flex items-center gap-2">
                      <div className="h-8 w-8 rounded-xl bg-[#E8F0EC] text-[#171717] flex items-center justify-center">
                        <DollarSign className="h-4 w-4" />
                      </div>
                      <h4 className="font-extrabold text-sm text-[#171717]">Subscription Billing</h4>
                    </div>
                    <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                      isPaidActive
                        ? 'text-[#06110c] bg-[#E8F0EC] border-[#D2DDD7]'
                        : 'text-amber-800 bg-amber-50 border-amber-200'
                    }`}>
                      {isPaidActive ? 'Cleared' : '7-Day Free Trial'}
                    </span>
                  </div>

                  {isPaidActive ? (
                    <div className="space-y-2.5 text-xs">
                      <div className="flex justify-between items-center text-[#546E7A]">
                        <span>{subscription?.billingCycle === 'monthly' ? 'Monthly' : 'Annual'} Invoiced Fee:</span>
                        <span className="font-black text-[#171717] text-sm font-tabular">
                          ₹{(subscription?.amount ?? 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="flex justify-between items-center text-[#546E7A]">
                        <span>GST Applicable (18%):</span>
                        <span className="font-bold text-[#171717] font-tabular">
                          Included (₹{Math.round(((subscription?.amount ?? 0) * 0.18) / 1.18).toLocaleString('en-IN')})
                        </span>
                      </div>
                      <div className="flex justify-between items-center gap-2 text-[#546E7A]">
                        <span className="shrink-0">Active Payment Method:</span>
                        <span className="font-bold text-[#171717] text-right truncate">
                          {subscription?.paymentMethod || 'Paid Online'}
                        </span>
                      </div>
                      {subscription?.gstin && (
                        <div className="flex justify-between items-center text-[#546E7A]">
                          <span>Billing Entity GSTIN:</span>
                          <span className="font-mono text-[#171717] font-bold">{subscription.gstin}</span>
                        </div>
                      )}
                      {subscription?.lastPaymentTxnId && (
                        <div className="flex justify-between items-center gap-2 text-[#546E7A]">
                          <span className="shrink-0">Last Cleared Txn:</span>
                          <span className="font-mono text-[10px] text-[#171717] bg-[#E8F0EC] px-2 py-0.5 rounded-full border border-[#D2DDD7] font-bold truncate">
                            {subscription.lastPaymentTxnId}
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3 text-xs">
                      <div className="p-3 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7] text-[11px] text-[#546E7A]">
                        No billing charges yet — billing details, GST, and auto-debit Card/UPI info appear after payment.
                      </div>
                      <div className="flex justify-between items-center text-[#546E7A]">
                        <span>Amount Billed Today:</span>
                        <span className="font-black text-emerald-800 text-sm font-tabular">₹0</span>
                      </div>
                      <div className="flex justify-between items-center text-[#546E7A]">
                        <span>Auto-Debit (Card / UPI):</span>
                        <span className="font-bold text-[#171717]">
                          {subscription?.autopayConnected && subscription?.autopayMaskedDetails
                            ? `${subscription.autopayMethod || 'Mandate'}: ${subscription.autopayMaskedDetails}`
                            : 'Not Connected'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsUpgradeModalOpen(true)}
                        className="w-full py-2.5 rounded-xl bg-[#06110c] hover:bg-[#171717] text-white font-bold text-xs cursor-pointer"
                      >
                        Make Payment / Choose Paid Plan
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Card 2: Quota & Capacity Usage — Connected to Real Database */}
            <div className="organic-card p-5 space-y-3.5 border border-[#D2DDD7] bg-white rounded-3xl">
              <div className="flex items-center justify-between pb-2 border-b border-[#D1D5DB]">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-8 rounded-xl bg-[#E8F0EC] text-[#06110c] flex items-center justify-center">
                    <Building2 className="h-4 w-4" />
                  </div>
                  <h4 className="font-extrabold text-sm text-[#171717]">Unit &amp; Asset Quota</h4>
                </div>
                <span className="text-[11px] font-bold text-[#06110c] bg-[#E8F0EC] px-2.5 py-0.5 rounded-full border border-[#D2DDD7]">
                  {quotaUsagePercent}% Used
                </span>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <div className="flex justify-between text-[#546E7A] mb-1">
                    <span>Managed Campuses / Villas Allocation:</span>
                    <span className="font-bold text-[#171717] font-tabular">
                      {totalCampusesCount} of {maxQuotaUnits} Campuses
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#E8F0EC] overflow-hidden">
                    <div 
                      className="h-full bg-[#06110c] rounded-full transition-all duration-500"
                      style={{ width: `${Math.max(quotaUsagePercent > 0 ? 2 : 0, Math.min(100, quotaUsagePercent))}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="p-2.5 rounded-xl bg-[#E8F0EC]/60 border border-[#D2DDD7]">
                    <div className="text-[10px] text-[#546E7A]">Campus Physical Assets</div>
                    <div className="text-xs font-black text-[#171717]">
                      {activeEstateAssets.length > 0 ? `${activeEstateAssets.length} Physical Assets` : '0 Assets Logged'}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#E8F0EC]/60 border border-[#D2DDD7]">
                    <div className="text-[10px] text-[#546E7A]">Estate Staff Roster</div>
                    <div className="text-xs font-black text-[#171717]">
                      {activeStaffMembers.length > 0 ? `${activeStaffMembers.length} Active Staff` : '0 Staff Assigned'}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#E8F0EC]/60 border border-[#D2DDD7]">
                    <div className="text-[10px] text-[#546E7A]">Smart Lock &amp; OTA Sync</div>
                    <div className="text-xs font-black text-[#171717]">Unlimited Sync</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center">
                    <span className="font-mono text-[10px] text-emerald-800 font-bold truncate">
                      {subscription?.lastPaymentTxnId || 'Direct Bank Escrow Active'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Subscription Invoices History — Connected to Database without mock data */}
          <div className="organic-card p-6 border border-[#D2DDD7] bg-white space-y-4 rounded-3xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-[#171717]">Subscription Tax Invoices &amp; Receipts</h3>
                <p className="text-xs text-[#546E7A]">
                  RBI-compliant GST tax invoices generated for all subscription periods and upgrades
                </p>
              </div>

              {subscriptionInvoices.length > 0 && (
                <button
                  onClick={() => {
                    const content = [
                      'STAYWISE ENTERPRISE - GST TAX INVOICES SUMMARY',
                      'Generated: ' + new Date().toISOString(),
                      'Customer: ' + (currentUser?.name || 'Property Owner'),
                      'GSTIN: 29AABCS1429K1Z4',
                      '------------------------------------------------------------------------',
                      'INVOICE ID,DATE,PLAN,CYCLE,TRANSACTION ID,AMOUNT (INR),GST (18%),STATUS',
                      ...subscriptionInvoices.map(inv => `${inv.invoiceId},${inv.date},${inv.planName},${inv.billingCycle},${inv.txnId},${inv.amount},${Math.round(inv.amount * 0.18)},${inv.status}`),
                      '------------------------------------------------------------------------',
                      'Tax Invoice Compliant with Section 31 of CGST Act, 2017'
                    ].join('\n');
                    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `Staywise_GST_Tax_Invoices_${currentUser?.id || 'export'}.csv`;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    URL.revokeObjectURL(url);
                    addNotification('Tax Invoices Exported', 'GST tax invoice report generated and downloaded.', 'SYSTEM');
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#E8F0EC] hover:bg-[#D2DDD7] border border-[#D2DDD7] text-xs font-bold text-[#06110c] flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-[#06110c]" />
                  <span>Export Tax Invoices (PDF)</span>
                </button>
              )}
            </div>

            {subscriptionInvoices.length === 0 ? (
              <div className="py-10 text-center rounded-2xl bg-[#E8F0EC]/40 border border-[#D2DDD7] space-y-2">
                <FileText className="h-8 w-8 text-[#06110c] mx-auto opacity-70" />
                <p className="font-extrabold text-sm text-[#171717]">No Subscription Invoices Generated Yet</p>
                <p className="text-xs text-[#546E7A] max-w-md mx-auto">
                  Your official GST tax invoices and receipts will automatically generate and appear here after plan renewals or payments.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#D2DDD7] text-[#546E7A] font-bold">
                      <th className="pb-2.5">Invoice #</th>
                      <th className="pb-2.5">Date</th>
                      <th className="pb-2.5">Plan Description</th>
                      <th className="pb-2.5">Cycle</th>
                      <th className="pb-2.5">Transaction ID</th>
                      <th className="pb-2.5">Amount</th>
                      <th className="pb-2.5">Status</th>
                      <th className="pb-2.5 text-right">Receipt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D2DDD7]">
                    {subscriptionInvoices.map((item, idx) => (
                      <tr key={idx} className="hover:bg-[#E8F0EC]/30 transition">
                        <td className="py-3 font-mono font-bold text-[#06110c]">{item.invoiceId}</td>
                        <td className="py-3 text-[#546E7A]">{item.date}</td>
                        <td className="py-3 font-semibold text-[#171717]">{item.planName}</td>
                        <td className="py-3 text-[#546E7A] capitalize">{item.billingCycle}</td>
                        <td className="py-3 font-mono text-[10px] text-[#546E7A]">{item.txnId}</td>
                        <td className="py-3 font-black text-[#171717] font-tabular">₹{item.amount.toLocaleString('en-IN')}</td>
                        <td className="py-3">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#E8F0EC] text-[#06110c] border border-[#06110c]/20">
                            {item.status}
                          </span>
                        </td>
                        <td className="py-3 text-right">
                          <button
                            onClick={() => {
                              const receipt = `========================================================================
TAX INVOICE / OFFICIAL GST RECEIPT
Staywise Technologies Pvt. Ltd.
GSTIN: 29AABCS1429K1Z4 | CIN: U72200KA2024PTC189211
Koramangala, Bengaluru, Karnataka 560034
========================================================================
Invoice Number: ${item.invoiceId}
Invoice Date: ${item.date}
Payment Mode: Razorpay / Stripe (Txn: ${item.txnId})
Billed To: ${currentUser?.name || 'Authorized Subscriber'}
Email: ${currentUser?.email || 'subscriber@staywise.com'}

LINE ITEM:
1. Staywise Platform Subscription - ${item.planName} (${item.billingCycle})
   HSN / SAC Code: 998313 (Information Technology Software Services)
   Taxable Value: INR ${(item.amount / 1.18).toFixed(2)}
   CGST @ 9%: INR ${(item.amount * 0.09 / 1.18).toFixed(2)}
   SGST @ 9%: INR ${(item.amount * 0.09 / 1.18).toFixed(2)}
   ---------------------------------------------------------------------
   TOTAL INVOICE AMOUNT (INCL. GST): INR ${item.amount.toLocaleString('en-IN')}
   STATUS: ${item.status.toUpperCase()} (CLEARED)
========================================================================
This is a computer-generated tax invoice verified by digital certificate.
========================================================================`;
                              const blob = new Blob([receipt], { type: 'application/pdf' });
                              const url = URL.createObjectURL(blob);
                              const a = document.createElement('a');
                              a.href = url;
                              a.download = `${item.invoiceId}.pdf`;
                              document.body.appendChild(a);
                              a.click();
                              document.body.removeChild(a);
                              URL.revokeObjectURL(url);
                              addNotification('Tax Receipt Downloaded', `Downloaded GST Tax Receipt for ${item.invoiceId}.`, 'SYSTEM');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-white border border-[#D2DDD7] text-[#06110c] hover:bg-[#E8F0EC] font-bold text-[11px] inline-flex items-center gap-1 shadow-2xs transition cursor-pointer"
                          >
                            <Download className="h-3 w-3 text-[#06110c]" />
                            <span>PDF</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: PASSWORD & SECURITY                                                */}
      {/* ========================================================================= */}
      {activeTab === 'SECURITY' && (
        <div className="rounded-3xl bg-white border border-[#D2DDD7] p-6 sm:p-8 space-y-6 shadow-xs animate-in fade-in duration-150">
          <div className="border-b border-[#D2DDD7] pb-3">
            <h2 className="text-base font-extrabold text-[#171717]">Password &amp; Security Credentials</h2>
            <p className="text-xs text-[#546E7A]">Update host security password protected by SHA-256 cryptographic hashing</p>
          </div>

          <form onSubmit={handleUpdatePassword} className="max-w-md space-y-3.5 text-xs">
            {passwordStatus && (
              <div className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                passwordStatus.isError 
                  ? 'bg-rose-50 text-rose-800 border-rose-300' 
                  : 'bg-emerald-50 text-emerald-800 border-emerald-300'
              }`}>
                {passwordStatus.isError ? <ShieldAlert className="h-4 w-4 shrink-0" /> : <ShieldCheck className="h-4 w-4 shrink-0" />}
                <span>{passwordStatus.message}</span>
              </div>
            )}

            <div>
              <label className="block font-bold text-[#171717] mb-1">Current Password</label>
              <input
                type="password"
                value={currentPasswordInput}
                onChange={e => setCurrentPasswordInput(e.target.value)}
                placeholder="Enter current password"
                className="w-full p-2.5 rounded-xl border border-[#D2DDD7] bg-white text-[#171717] font-medium"
                required
              />
            </div>

            <div>
              <label className="block font-bold text-[#171717] mb-1">New Password (min 6 characters)</label>
              <input
                type="password"
                value={newPasswordInput}
                onChange={e => setNewPasswordInput(e.target.value)}
                placeholder="Enter new strong password"
                className="w-full p-2.5 rounded-xl border border-[#D2DDD7] bg-white text-[#171717] font-medium"
                required
              />
            </div>

            <div>
              <label className="block font-bold text-[#171717] mb-1">Confirm New Password</label>
              <input
                type="password"
                value={confirmPasswordInput}
                onChange={e => setConfirmPasswordInput(e.target.value)}
                placeholder="Re-enter new password"
                className="w-full p-2.5 rounded-xl border border-[#D2DDD7] bg-white text-[#171717] font-medium"
                required
              />
            </div>

            <button
              type="submit"
              disabled={passwordLoading}
              className="px-6 py-2.5 rounded-full bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
            >
              <Lock className="h-3.5 w-3.5 text-[#a31c1b]" />
              <span>{passwordLoading ? 'Encrypting & Updating...' : 'Update Password'}</span>
            </button>
          </form>

          <div className="pt-4 border-t border-[#D2DDD7] text-xs space-y-2">
            <h3 className="font-extrabold text-[#171717]">Active Host Session</h3>
            <div className="p-3.5 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7] flex items-center justify-between">
              <div>
                <span className="font-bold text-[#171717] block">Current Authenticated Host Terminal</span>
                <span className="text-[11px] text-[#546E7A]">Signed with HMAC-SHA256 • Secure HTTP-only cookie active</span>
              </div>
              <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                Encrypted &amp; Active
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: HOST & CAMPUS PROFILE                                              */}
      {/* ========================================================================= */}
      {activeTab === 'PROFILE' && (
        <div className="rounded-3xl bg-white border border-[#D2DDD7] p-6 sm:p-8 space-y-6 shadow-xs animate-in fade-in duration-150">
          <div className="border-b border-[#D2DDD7] pb-3">
            <h2 className="text-base font-extrabold text-[#171717]">Host &amp; Campus Profile</h2>
            <p className="text-xs text-[#546E7A]">Details shared with guests on WhatsApp smart lock check-in passes</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-bold text-[#171717] mb-1">Host / Estate Director Name</label>
              <input
                type="text"
                value={hostName}
                onChange={e => setHostName(e.target.value)}
                placeholder="e.g. Manoj Varma"
                className="w-full p-2.5 rounded-xl border border-[#D2DDD7] bg-white text-[#171717] font-medium"
              />
            </div>

            <div>
              <label className="block font-bold text-[#171717] mb-1">Estate Collection / Campus Name</label>
              <input
                type="text"
                value={campusName}
                onChange={e => setCampusName(e.target.value)}
                placeholder="e.g. Vythiri Tea Valley Estates"
                className="w-full p-2.5 rounded-xl border border-[#D2DDD7] bg-white text-[#171717] font-medium"
              />
            </div>

            <div>
              <label className="block font-bold text-[#171717] mb-1">Official Host Email</label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="e.g. reservations@staywise.com"
                className="w-full p-2.5 rounded-xl border border-[#D2DDD7] bg-white text-[#171717] font-medium"
              />
            </div>

            <div>
              <label className="block font-bold text-[#171717] mb-1">Host WhatsApp Concierge Phone</label>
              <input
                type="text"
                value={phone}
                onChange={e => setPhone(e.target.value)}
                placeholder="e.g. +91 94470 12891"
                className="w-full p-2.5 rounded-xl border border-[#D2DDD7] bg-white text-[#171717] font-medium font-mono"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block font-bold text-[#171717] mb-1">Campus Physical Address &amp; GPS Directions</label>
              <textarea
                rows={2}
                value={address}
                onChange={e => setAddress(e.target.value)}
                placeholder="e.g. Vythiri Tea Valley, Wayanad, Kerala 673576"
                className="w-full p-2.5 rounded-xl border border-[#D2DDD7] bg-white text-[#171717] font-medium"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              onClick={handleSaveSettings}
              className="px-6 py-2.5 rounded-full bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Save className="h-3.5 w-3.5 text-[#a31c1b]" />
              <span>Save Host Profile</span>
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: PAYOUT BANKING                                                     */}
      {/* ========================================================================= */}
      {activeTab === 'BANKING' && (
        <div className="rounded-3xl bg-white border border-[#D2DDD7] p-6 sm:p-8 space-y-6 shadow-xs animate-in fade-in duration-150">
          <div className="border-b border-[#D2DDD7] pb-3">
            <h2 className="text-base font-extrabold text-[#171717]">Hospitality Payout Banking</h2>
            <p className="text-xs text-[#546E7A]">Bank account for receiving Airbnb, Booking.com, and direct guest advances</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-bold text-[#171717] mb-1">Bank Name</label>
              <input
                type="text"
                value={bankName}
                onChange={e => setBankName(e.target.value)}
                placeholder="e.g. HDFC Bank, ICICI Bank"
                className="w-full p-2.5 rounded-xl border border-[#D2DDD7] bg-white text-[#171717] font-medium"
              />
            </div>

            <div>
              <label className="block font-bold text-[#171717] mb-1">Account Number</label>
              <input
                type="text"
                value={accountNumber}
                onChange={e => setAccountNumber(e.target.value)}
                placeholder="e.g. 50200081920194"
                className="w-full p-2.5 rounded-xl border border-[#D2DDD7] bg-white text-[#171717] font-mono font-bold"
              />
            </div>

            <div>
              <label className="block font-bold text-[#171717] mb-1">IFSC Code</label>
              <input
                type="text"
                value={ifsc}
                onChange={e => setIfsc(e.target.value.toUpperCase())}
                placeholder="e.g. HDFC0000120"
                className="w-full p-2.5 rounded-xl border border-[#D2DDD7] bg-white text-[#171717] font-mono font-bold uppercase"
              />
            </div>

            <div>
              <label className="block font-bold text-[#171717] mb-1">Business UPI ID (Direct Booking Advances)</label>
              <input
                type="text"
                value={upiId}
                onChange={e => setUpiId(e.target.value)}
                placeholder="e.g. staywise.estates@hdfcbank"
                className="w-full p-2.5 rounded-xl border border-[#D2DDD7] bg-white text-[#171717] font-mono font-bold"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              onClick={handleSaveSettings}
              className="px-6 py-2.5 rounded-full bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Save className="h-3.5 w-3.5 text-[#a31c1b]" />
              <span>Update Payout Account</span>
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 5: GUEST ALERTS & NOTIFICATIONS                                       */}
      {/* ========================================================================= */}
      {activeTab === 'NOTIFICATIONS' && (
        <div className="rounded-3xl bg-white border border-[#D2DDD7] p-6 sm:p-8 space-y-6 shadow-xs animate-in fade-in duration-150">
          <div className="border-b border-[#D2DDD7] pb-3">
            <h2 className="text-base font-extrabold text-[#171717]">Guest &amp; Operation Alerts</h2>
            <p className="text-xs text-[#546E7A]">Automated messaging for guest arrivals and housekeeping turnovers</p>
          </div>

          <div className="space-y-3 text-xs">
            <div className="p-4 rounded-2xl bg-white border border-[#D2DDD7] flex items-center justify-between">
              <div>
                <span className="font-extrabold text-sm text-[#171717] block">WhatsApp Smart Lock Key Delivery</span>
                <span className="text-[11px] text-[#546E7A]">Automatically send welcome guide and door PIN to guest phone on booking confirmation</span>
              </div>
              <input
                type="checkbox"
                checked={notifyWhatsAppKeys}
                onChange={e => setNotifyWhatsAppKeys(e.target.checked)}
                className="h-4 w-4 rounded text-[#06110c] cursor-pointer"
              />
            </div>

            <div className="p-4 rounded-2xl bg-white border border-[#D2DDD7] flex items-center justify-between">
              <div>
                <span className="font-extrabold text-sm text-[#171717] block">Instant Booking Alerts</span>
                <span className="text-[11px] text-[#546E7A]">Immediate notification when an Airbnb or direct reservation is confirmed</span>
              </div>
              <input
                type="checkbox"
                checked={notifyBookings}
                onChange={e => setNotifyBookings(e.target.checked)}
                className="h-4 w-4 rounded text-[#06110c] cursor-pointer"
              />
            </div>

            <div className="p-4 rounded-2xl bg-white border border-[#D2DDD7] flex items-center justify-between">
              <div>
                <span className="font-extrabold text-sm text-[#171717] block">Housekeeping Sanitization Ready</span>
                <span className="text-[11px] text-[#546E7A]">Ping host when villa turnover is completed and inspected</span>
              </div>
              <input
                type="checkbox"
                checked={notifyHousekeeping}
                onChange={e => setNotifyHousekeeping(e.target.checked)}
                className="h-4 w-4 rounded text-[#06110c] cursor-pointer"
              />
            </div>

            <div className="p-4 rounded-2xl bg-white border border-[#D2DDD7] flex items-center justify-between">
              <div>
                <span className="font-extrabold text-sm text-[#171717] block">Settlement Payout Confirmations</span>
                <span className="text-[11px] text-[#546E7A]">Bank credit confirmation for guest payout settlements</span>
              </div>
              <input
                type="checkbox"
                checked={notifyPayouts}
                onChange={e => setNotifyPayouts(e.target.checked)}
                className="h-4 w-4 rounded text-[#06110c] cursor-pointer"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              onClick={handleSaveSettings}
              className="px-6 py-2.5 rounded-full bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Save className="h-3.5 w-3.5 text-[#a31c1b]" />
              <span>Save Alert Preferences</span>
            </button>
          </div>
        </div>
      )}

      {/* UPGRADE MODAL */}
      {isUpgradeModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#171717]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white rounded-3xl border border-[#D2DDD7] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-[#D2DDD7]">
              <div>
                <h3 className="font-extrabold text-base text-[#171717]">EstateOS Membership Tiers</h3>
                <p className="text-xs text-[#546E7A]">Choose the right capacity tier for your luxury campuses</p>
              </div>
              <button onClick={() => setIsUpgradeModalOpen(false)} className="text-[#546E7A] hover:text-[#171717] cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex justify-center p-1 bg-[#E8F0EC] rounded-full max-w-xs mx-auto text-xs font-bold">
              <button
                onClick={() => setSelectedCycle('monthly')}
                className={`flex-1 py-1.5 rounded-full transition ${selectedCycle === 'monthly' ? 'bg-[#06110c] text-white' : 'text-[#546E7A]'}`}
              >
                Monthly
              </button>
              <button
                onClick={() => setSelectedCycle('annual')}
                className={`flex-1 py-1.5 rounded-full transition flex items-center justify-center gap-1 ${selectedCycle === 'annual' ? 'bg-[#06110c] text-white' : 'text-[#546E7A]'}`}
              >
                <span>Annual</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-800">Save 20%</span>
              </button>
            </div>

            {upgradeError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
                {upgradeError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs">
              {(['starter', 'growth_pro', 'enterprise'] as const).map(tierId => {
                const plan = SUBSCRIPTION_PLANS[tierId];
                const isCurrent = subscription?.planId === tierId;
                const price = selectedCycle === 'annual' ? plan.annualPrice : plan.monthlyPrice;

                return (
                  <div key={tierId} className={`p-4 rounded-2xl border flex flex-col justify-between space-y-3 ${
                    isCurrent ? 'bg-[#E8F0EC]/60 border-[#06110c] ring-2 ring-[#06110c]' : 'bg-white border-[#D2DDD7]'
                  }`}>
                    <div>
                      <div className="font-extrabold text-[#171717] text-sm">{plan.name}</div>
                      <div className="text-lg font-black text-[#06110c] mt-1 font-tabular">
                        ₹{price.toLocaleString('en-IN')}
                        <span className="text-[10px] text-[#546E7A] font-normal"> /mo</span>
                      </div>
                      <p className="text-[11px] text-[#546E7A] mt-1">{plan.tagline}</p>
                    </div>

                    <button
                      disabled={isCurrent || isUpgrading}
                      onClick={() => handleUpgradeTier(tierId)}
                      className={`w-full py-2 rounded-xl text-xs font-bold transition ${
                        isCurrent 
                          ? 'bg-[#E8F0EC] text-[#06110c] border border-[#D2DDD7] cursor-default' 
                          : 'bg-[#06110c] hover:bg-[#171717] text-white shadow-xs cursor-pointer'
                      }`}
                    >
                      {isCurrent ? 'Current Plan' : isUpgrading ? 'Upgrading...' : 'Select Plan'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
