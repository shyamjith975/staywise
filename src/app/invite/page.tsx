'use client';

import React, { useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { 
  Building2, 
  CheckCircle2, 
  ShieldCheck, 
  Fingerprint,
  ArrowRight, 
  Lock, 
  Mail, 
  User, 
  Phone, 
  CreditCard,
  Sparkles,
  AlertCircle,
  Loader2
} from 'lucide-react';
import { color } from '../../lib/colors';

function InviteContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const propertyId = searchParams.get('propertyId') || 'prop-beach-road';
  const propertyName = searchParams.get('propertyName') || 'Beach Road Luxury Apartments';
  const unitNumber = searchParams.get('unitNumber') || '304';
  const monthlyRent = Number(searchParams.get('rent')) || 25000;
  const deposit = Number(searchParams.get('deposit')) || 50000;
  const initialName = searchParams.get('name') || '';
  const initialEmail = searchParams.get('email') || '';
  const initialPhone = searchParams.get('phone') || '';
  const ownerEmail = searchParams.get('ownerEmail') || 'owner@staywise.com';
  const tenancyType = searchParams.get('type') || 'PG';
  const roomSharing = searchParams.get('sharing') || '';
  const bedCode = searchParams.get('bedCode') || '';
  const companyName = searchParams.get('companyName') || '';
  const isCoTenant = searchParams.get('isCoTenant') === 'true';
  const includeFoodPlan = tenancyType === 'PG' && searchParams.get('includeFoodPlan') === 'true';
  const isDepositAlreadyPaid = searchParams.get('depositPaid') === 'true';

  const [name, setName] = useState(initialName);
  const [email, setEmail] = useState(initialEmail);
  const [phone, setPhone] = useState(initialPhone);
  const [emergencyContact, setEmergencyContact] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAccount, setBankAccount] = useState('');
  const [ifsc, setIfsc] = useState('');
  const [upiId, setUpiId] = useState('');
  const [autopayMethod, setAutopayMethod] = useState<'UPI_AUTOPAY' | 'CARD' | 'BANK_MANDATE'>('UPI_AUTOPAY');
  const [autopayDetails, setAutopayDetails] = useState('');
  const [autopayConsent, setAutopayConsent] = useState(false);
  const [rentProtectionOpted, setRentProtectionOpted] = useState(false);
  const [verifyingBank, setVerifyingBank] = useState(false);
  const [pennyDropRef, setPennyDropRef] = useState('');
  const [bankVerifyError, setBankVerifyError] = useState<string | null>(null);
  const [inviteStep, setInviteStep] = useState<1 | 2 | 3>(1);
  const [checkingKyc, setCheckingKyc] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleNextStepFromAccount = () => {
    setError(null);
    if (!name.trim() || !email.trim() || !email.includes('@')) {
      setError('Please enter your full name and valid email address.');
      return;
    }
    if (phone.replace(/\D/g, '').length < 10) {
      setError('Please enter a valid 10-digit primary mobile number.');
      return;
    }
    if (emergencyContact.replace(/\D/g, '').length < 10) {
      setError('Please enter a valid 10-digit emergency contact number.');
      return;
    }
    if (!password || password.length < 6) {
      setError('Please create an account password (minimum 6 characters).');
      return;
    }
    if (password !== confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }
    setInviteStep(2);
  };

  const handleNextStepFromKyc = async () => {
    setError(null);
    const rawAadhaar = aadhaarNumber.replace(/[\s-]/g, '').trim();
    const rawPan = panNumber.trim().toUpperCase();
    if (!/^\d{12}$/.test(rawAadhaar)) {
      setError('Mandatory eKYC: Please enter a valid 12-digit Indian Aadhaar number.');
      return;
    }
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(rawPan)) {
      setError('Mandatory eKYC: Please enter a valid 10-character PAN (e.g. ABCDE1234F).');
      return;
    }
    setCheckingKyc(true);
    try {
      const cRes = await fetch('/api/auth/check-kyc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ aadhaarNumber: rawAadhaar, panNumber: rawPan, email: email.trim().toLowerCase() })
      });
      const cData = await cRes.json();
      if (!cRes.ok || !cData?.success) {
        setError(cData?.error || 'This Aadhaar or PAN is already registered in the database.');
        return;
      }
      setInviteStep(3);
    } catch {
      setError('Network error while cross-checking Aadhaar & PAN with the database.');
    } finally {
      setCheckingKyc(false);
    }
  };

  const handleAcceptInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inviteStep === 1) {
      handleNextStepFromAccount();
      return;
    }
    if (inviteStep === 2) {
      await handleNextStepFromKyc();
      return;
    }
    setError(null);

    const rawAadhaar = aadhaarNumber.replace(/[\s-]/g, '').trim();
    if (!/^\d{12}$/.test(rawAadhaar)) {
      setError('Mandatory eKYC: Please enter a valid 12-digit Indian Aadhaar number.');
      return;
    }
    const rawPan = panNumber.trim().toUpperCase();
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(rawPan)) {
      setError('Mandatory eKYC: Please enter a valid 10-character PAN (e.g. ABCDE1234F).');
      return;
    }
    const cleanPhoneDigits = phone.replace(/\D/g, '');
    if (cleanPhoneDigits.length < 10) {
      setError('Please enter a valid 10-digit primary mobile number.');
      return;
    }
    const cleanEmergencyDigits = emergencyContact.replace(/\D/g, '');
    if (cleanEmergencyDigits.length < 10) {
      setError('Please enter a valid 10-digit emergency contact number.');
      return;
    }
    if (!password || password.length < 6) {
      setError('Please create an account password (minimum 6 characters).');
      return;
    }
    if (password !== confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }
    if (!pennyDropRef || !autopayConsent) {
      setError('Mandatory: Please connect your bank account, complete the ₹1 verification test, and enable Auto-Debit.');
      return;
    }

    setLoading(true);

    try {
      // 1. Authoritatively onboard / activate tenant & eKYC in SQLite database
      const res = await fetch('/api/tenants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inviteAcceptance: true,
          isCoTenant,
          name: name.trim() || 'Resident',
          email: email.trim(),
          phone: phone.trim(),
          emergencyContact: emergencyContact.trim(),
          propertyId,
          propertyName,
          unitNumber,
          monthlyRent,
          deposit,
          depositStatus: isDepositAlreadyPaid ? 'PAID' : 'PENDING',
          password,
          confirmPassword,
          aadhaarNumber,
          panNumber: rawPan,
          bankName: bankName.trim(),
          bankAccount: bankAccount.replace(/\s/g, '').trim(),
          ifsc: ifsc.trim().toUpperCase(),
          upiId: upiId.trim(),
          autopayMethod,
          autopayDetails: autopayMethod === 'UPI_AUTOPAY' ? upiId.trim() : autopayDetails.trim(),
          autopayEnabled: true,
          pennyDropRef,
          rentProtectionOpted,
          tenancyType,
          leaseStart: new Date().toISOString().split('T')[0],
          leaseEnd: '2027-09-30',
          rentDueDate: 5,
          hasFood: includeFoodPlan,
          roomSharing: roomSharing || (isCoTenant ? '2_Sharing' : 'Single'),
          bedCode: bedCode || undefined,
          companyName: companyName || undefined
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to accept invitation.');
      }

      // 2. Perform direct login to establish active tenant session
      const loginRes = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password, role: 'tenant' })
      });
      const loginData = await loginRes.json();

      if (typeof window !== 'undefined') {
        const tenantUser = {
          ...(loginData.user || {
            id: data.data?.tenant?.userId || `user-tenant-${Date.now().toString().slice(-4)}`,
            email: email.trim(),
            name: name.trim(),
            role: 'tenant',
            roleLabel: 'Tenant / Resident',
            avatar: '👨‍🎓',
            title: `Resident • Apt ${unitNumber}`,
            description: `${propertyName} • Lease Active`
          }),
          ekycVerified: true,
          aadhaarNumber,
          panNumber: rawPan
        };

        if (loginData.token) {
          sessionStorage.setItem('staywise_token', loginData.token);
          localStorage.setItem('staywise_token', loginData.token);
        }
        sessionStorage.setItem('staywise_is_authenticated', 'true');
        sessionStorage.setItem('staywise_active_role', 'tenant');
        sessionStorage.setItem('staywise_active_view', 'dashboard');
        sessionStorage.setItem('staywise_current_user', JSON.stringify(tenantUser));
        localStorage.setItem('staywise_active_role', 'tenant');
        localStorage.setItem('staywise_current_user', JSON.stringify(tenantUser));
        localStorage.setItem(
          `staywise_tenant_ekyc_${tenantUser.id || tenantUser.email}`,
          JSON.stringify({ verified: true, aadhaar: aadhaarNumber, pan: rawPan, verifiedAt: new Date().toISOString() })
        );
      }

      setSuccess(true);
      setTimeout(() => {
        window.location.href = '/?role=tenant&view=dashboard';
      }, 1000);
    } catch (err: any) {
      setError(err.message || 'Unable to connect lease. Please verify your details.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#06110c] text-white flex flex-col justify-between p-4 sm:p-8 font-sans selection:bg-[#a31c1b] selection:text-white">
      {/* Background Glow */}
      <div className="absolute inset-0 bg-radial from-[#112421]/60 via-[#06110c] to-[#06110c] pointer-events-none" />

      {/* Header */}
      <header className="relative z-10 max-w-4xl mx-auto w-full flex items-center justify-between pb-6 border-b border-[#1D3D37]">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-full bg-[#06110c] text-[#a31c1b] border border-[#a31c1b]/40 flex items-center justify-center font-black text-sm shadow-md">
            ✦
          </div>
          <span className="font-extrabold text-lg tracking-tight text-white">
            Staywise<span className="text-[#a31c1b]">.</span>
          </span>
        </div>
        <div className="flex items-center gap-2 text-xs font-bold text-emerald-400 bg-emerald-950/60 border border-emerald-500/30 px-3 py-1 rounded-full">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>Official Verified Lease Invitation</span>
        </div>
      </header>

      {/* Main Container */}
      <main className="relative z-10 max-w-lg mx-auto w-full py-8 space-y-6">
        
        {/* Eyebrow */}
        <div className="text-center space-y-1.5">
          <span className="text-[11px] font-black uppercase tracking-widest text-[#a31c1b]">
            DIGITAL TENANCY ONBOARDING
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            You&apos;re Invited to Connect<span className="text-[#a31c1b]">.</span>
          </h1>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Your landlord <b className="text-white">{ownerEmail}</b> has authorized your tenancy for Unit <b className="text-white">{unitNumber}</b>.
          </p>
        </div>

        {/* Lease Summary Card */}
        <div className="p-5 rounded-3xl bg-[#112421]/90 border border-[#1D3D37] space-y-3.5 shadow-xl">
          <div className="flex items-start justify-between">
            <div className="space-y-0.5">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Property &amp; Unit</span>
              <h2 className="text-base font-extrabold text-white">{propertyName}</h2>
              <p className="text-xs text-emerald-400 font-bold">
                Unit {unitNumber} • {tenancyType} {isCoTenant ? '(Shared Roommate)' : ''}
              </p>
            </div>
            <div className="h-10 w-10 rounded-2xl bg-white/5 border border-[#1D3D37] flex items-center justify-center text-white">
              <Building2 className="h-5 w-5 text-[#a31c1b]" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#1D3D37]">
            <div className="p-3 rounded-2xl bg-[#06110c]/60 border border-[#1D3D37]">
              <span className="text-[10px] text-slate-400 block font-semibold">Agreed Monthly Rent</span>
              <span className="text-base font-black text-white">₹{monthlyRent.toLocaleString('en-IN')}</span>
              <span className="text-[9px] text-slate-400 block">Due 5th of every month</span>
            </div>
            <div className="p-3 rounded-2xl bg-[#06110c]/60 border border-[#1D3D37]">
              <span className="text-[10px] text-slate-400 block font-semibold">Security Deposit</span>
              <span className="text-base font-black text-emerald-400">
                {deposit > 0 ? `₹${deposit.toLocaleString('en-IN')}` : (isCoTenant ? 'Shared w/ Primary' : '₹0')}
              </span>
              <span className="text-[9px] text-slate-400 block">
                {isDepositAlreadyPaid
                  ? 'Marked as Already Paid by Owner ✓'
                  : (deposit > 0 ? 'Mandatory Payment on Onboarding' : 'Standard Shared Lease')}
              </span>
            </div>
          </div>
        </div>

        {/* Acceptance Form */}
        {success ? (
          <div className="p-6 rounded-3xl bg-emerald-950/80 border border-emerald-500/40 text-center space-y-3 animate-in fade-in">
            <CheckCircle2 className="h-12 w-12 text-emerald-400 mx-auto" />
            <h3 className="text-lg font-black text-white">Tenancy Successfully Connected!</h3>
            <p className="text-xs text-slate-300">
              Entering your personal Resident Portal... Unit <b>{unitNumber}</b> has been linked to your account.
            </p>
          </div>
        ) : (
          <form onSubmit={handleAcceptInvite} className="space-y-4">
            {/* 3-Step Onboarding Progress Strip */}
            <div className="p-2.5 rounded-2xl bg-[#0a1f18] border border-[#1D3D37]">
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span className={inviteStep === 1 ? 'text-white font-black' : inviteStep > 1 ? 'text-emerald-400' : 'text-slate-500'}>
                  {inviteStep > 1 ? '✓' : '1.'} Account
                </span>
                <span className="h-0.5 flex-1 mx-2 bg-[#23534B]" />
                <span className={inviteStep === 2 ? 'text-white font-black' : inviteStep > 2 ? 'text-emerald-400' : 'text-slate-500'}>
                  {inviteStep > 2 ? '✓' : '2.'} eKYC
                </span>
                <span className="h-0.5 flex-1 mx-2 bg-[#23534B]" />
                <span className={inviteStep === 3 ? 'text-white font-black' : 'text-slate-500'}>
                  3. Bank &amp; Auto-Debit
                </span>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-2xl bg-rose-950/60 border border-rose-500/40 text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-3">
              {inviteStep === 1 && (
                <>
              <div className="rounded-2xl bg-[#112421]/90 border border-[#1D3D37] p-3 relative">
                <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">Your Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Shyam Sundar"
                  className="w-full bg-transparent text-sm font-bold text-white outline-none pr-8"
                />
                <User className="absolute right-3.5 top-5 h-4 w-4 text-slate-400 pointer-events-none" />
              </div>

              <div className="rounded-2xl bg-[#112421]/90 border border-[#1D3D37] p-3 relative">
                <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">Your Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. tenant@staywise.com"
                  className="w-full bg-transparent text-sm font-bold text-white outline-none pr-8"
                />
                <Mail className="absolute right-3.5 top-5 h-4 w-4 text-slate-400 pointer-events-none" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-2xl bg-[#112421]/90 border border-[#1D3D37] p-3 relative">
                  <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">Primary Phone (WhatsApp) *</label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98450 11928"
                    className="w-full bg-transparent text-sm font-bold text-white outline-none pr-8"
                  />
                  <Phone className="absolute right-3.5 top-5 h-4 w-4 text-slate-400 pointer-events-none" />
                </div>

                <div className="rounded-2xl bg-[#112421]/90 border border-[#1D3D37] p-3 relative">
                  <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">Emergency Contact Number *</label>
                  <input
                    type="tel"
                    required
                    value={emergencyContact}
                    onChange={(e) => setEmergencyContact(e.target.value)}
                    placeholder="+91 98450 99887 (Family)"
                    className="w-full bg-transparent text-sm font-bold text-white outline-none pr-8"
                  />
                  <Phone className="absolute right-3.5 top-5 h-4 w-4 text-slate-400 pointer-events-none" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-2xl bg-[#112421]/90 border border-[#1D3D37] p-3 relative">
                  <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">Create Account Password *</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="w-full bg-transparent text-sm font-bold text-white outline-none pr-8 font-mono"
                  />
                  <Lock className="absolute right-3.5 top-5 h-4 w-4 text-slate-400 pointer-events-none" />
                </div>

                <div className="rounded-2xl bg-[#112421]/90 border border-[#1D3D37] p-3 relative">
                  <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">Confirm Password *</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full bg-transparent text-sm font-bold text-white outline-none pr-8 font-mono"
                  />
                  <Lock className="absolute right-3.5 top-5 h-4 w-4 text-slate-400 pointer-events-none" />
                </div>
              </div>
                </>
              )}

              {/* Step 2: Mandatory Resident eKYC Verification */}
              {inviteStep === 2 && (
              <div className="p-3.5 rounded-2xl bg-[#0b1b18] border border-[#23534B] space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-400">
                    <Fingerprint className="h-4 w-4" />
                    <span>Mandatory eKYC Verification</span>
                  </div>
                  <span className="text-[9px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-300 border border-emerald-700/50">
                    UIDAI &amp; PAN
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl bg-[#112421] border border-[#1D3D37] p-2.5">
                    <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">Aadhaar Number (12 Digits)</label>
                    <input
                      type="text"
                      required
                      maxLength={14}
                      value={aadhaarNumber}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, '').slice(0, 12);
                        setAadhaarNumber(digits.replace(/(\d{4})/g, '$1 ').trim());
                      }}
                      placeholder="XXXX XXXX XXXX"
                      className="w-full bg-transparent text-xs font-bold text-white outline-none font-mono"
                    />
                  </div>
                  <div className="rounded-xl bg-[#112421] border border-[#1D3D37] p-2.5">
                    <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">PAN Card (10 Characters)</label>
                    <input
                      type="text"
                      required
                      maxLength={10}
                      value={panNumber}
                      onChange={(e) => setPanNumber(e.target.value.toUpperCase().trim())}
                      placeholder="ABCDE1234F"
                      className="w-full bg-transparent text-xs font-bold text-white outline-none font-mono uppercase"
                    />
                  </div>
                </div>
              </div>
              )}

              {/* Step 3: Mandatory Bank Account, ₹1 Test Verification & Auto-Debit */}
              {inviteStep === 3 && (
              <div className="p-3.5 rounded-2xl bg-[#0b1b18] border border-[#23534B] space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-300">
                    <CreditCard className="h-4 w-4" />
                    <span>Mandatory Bank &amp; Auto-Debit Setup</span>
                  </div>
                  <span className={`text-[9px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                    pennyDropRef
                      ? 'bg-emerald-950 text-emerald-300 border-emerald-600'
                      : 'bg-amber-950 text-amber-300 border-amber-700/60'
                  }`}>
                    {pennyDropRef ? 'Verified ₹1 ✓' : '₹1 Test Required'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="rounded-xl bg-[#112421] border border-[#1D3D37] p-2.5">
                    <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">Bank Name *</label>
                    <input
                      type="text"
                      required
                      value={bankName}
                      onChange={(e) => { setBankName(e.target.value); setPennyDropRef(''); }}
                      placeholder="e.g. HDFC Bank / SBI"
                      className="w-full bg-transparent text-xs font-bold text-white outline-none"
                    />
                  </div>
                  <div className="rounded-xl bg-[#112421] border border-[#1D3D37] p-2.5">
                    <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">IFSC Code *</label>
                    <input
                      type="text"
                      required
                      maxLength={11}
                      value={ifsc}
                      onChange={(e) => { setIfsc(e.target.value.toUpperCase().trim()); setPennyDropRef(''); }}
                      placeholder="HDFC0001234"
                      className="w-full bg-transparent text-xs font-bold text-white outline-none font-mono uppercase"
                    />
                  </div>
                </div>

                <div className="rounded-xl bg-[#112421] border border-[#1D3D37] p-2.5">
                  <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">Bank Account Number (9–18 Digits) *</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={bankAccount}
                    onChange={(e) => { setBankAccount(e.target.value.replace(/\D/g, '').slice(0, 18)); setPennyDropRef(''); }}
                    placeholder="Enter bank account number"
                    className="w-full bg-transparent text-xs font-bold text-white outline-none font-mono"
                  />
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    { id: 'UPI_AUTOPAY', label: 'UPI AutoPay' },
                    { id: 'CARD', label: 'Card' },
                    { id: 'BANK_MANDATE', label: 'eNACH Bank' }
                  ] as const).map(m => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => { setAutopayMethod(m.id); setPennyDropRef(''); }}
                      className={`py-1.5 px-2 rounded-lg border text-[10px] font-bold cursor-pointer ${
                        autopayMethod === m.id
                          ? 'bg-emerald-600 text-white border-emerald-500'
                          : 'bg-[#112421] text-slate-300 border-[#1D3D37]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {autopayMethod === 'UPI_AUTOPAY' ? (
                  <div className="rounded-xl bg-[#112421] border border-[#1D3D37] p-2.5">
                    <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">UPI ID for Auto-Debit *</label>
                    <input
                      type="text"
                      required
                      value={upiId}
                      onChange={(e) => { setUpiId(e.target.value.trim()); setPennyDropRef(''); }}
                      placeholder="name@okhdfcbank"
                      className="w-full bg-transparent text-xs font-bold text-white outline-none"
                    />
                  </div>
                ) : (
                  <div className="rounded-xl bg-[#112421] border border-[#1D3D37] p-2.5">
                    <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">
                      {autopayMethod === 'CARD' ? 'Card Last 4 Digits *' : 'eNACH Mandate Reference *'}
                    </label>
                    <input
                      type="text"
                      required
                      value={autopayDetails}
                      onChange={(e) => { setAutopayDetails(e.target.value); setPennyDropRef(''); }}
                      placeholder={autopayMethod === 'CARD' ? '4242' : 'ENACH-2026-001'}
                      className="w-full bg-transparent text-xs font-bold text-white outline-none font-mono"
                    />
                  </div>
                )}

                <label className="flex items-start gap-2 text-[10px] text-slate-200 cursor-pointer pt-0.5">
                  <input
                    type="checkbox"
                    checked={autopayConsent}
                    onChange={(e) => setAutopayConsent(e.target.checked)}
                    className="mt-0.5 accent-emerald-500"
                  />
                  <span>
                    I authorize mandatory <b>Auto-Debit</b> so security deposit &amp; monthly rent can be collected automatically (refunds return to this bank).
                  </span>
                </label>

                <label className="flex items-start gap-2 text-[10px] text-emerald-200 p-2 rounded-xl bg-emerald-950/40 border border-emerald-800/50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rentProtectionOpted}
                    onChange={(e) => setRentProtectionOpted(e.target.checked)}
                    className="mt-0.5 accent-emerald-400"
                  />
                  <span>
                    <b>Optional: Enable Rent &amp; Deposit Protection</b> — opt in to Staywise Rent Protect coverage for this lease.
                  </span>
                </label>

                {bankVerifyError && (
                  <div className="p-2 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-300 text-[10px]">
                    {bankVerifyError}
                  </div>
                )}

                <button
                  type="button"
                  disabled={verifyingBank || Boolean(pennyDropRef)}
                  onClick={async () => {
                    setBankVerifyError(null);
                    setVerifyingBank(true);
                    try {
                      const vRes = await fetch('/api/tenants/verify-bank', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          bankName,
                          bankAccount,
                          ifsc,
                          upiId,
                          autopayMethod,
                          autopayDetails,
                          autopayConsent,
                          rentProtectionOpted
                        })
                      });
                      const vData = await vRes.json();
                      if (!vRes.ok || !vData?.success) {
                        setBankVerifyError(vData?.error || 'Bank verification failed.');
                        return;
                      }
                      setPennyDropRef(vData.data.verificationRef);
                    } catch {
                      setBankVerifyError('Network error during ₹1 verification test.');
                    } finally {
                      setVerifyingBank(false);
                    }
                  }}
                  className={`w-full py-2.5 rounded-xl text-xs font-black transition cursor-pointer ${
                    pennyDropRef
                      ? 'bg-emerald-900/70 text-emerald-200 border border-emerald-500/50 cursor-default'
                      : 'bg-amber-400 hover:bg-amber-300 text-[#06110c]'
                  }`}
                >
                  {verifyingBank
                    ? 'Running ₹1 Verification Test...'
                    : pennyDropRef
                    ? `✓ Bank Verified via ₹1 Test (${pennyDropRef}) • Auto-Debit ON`
                    : 'Verify Bank Account (₹1 Test - Sandbox) & Enable Auto-Debit'}
                </button>
                <p className="text-[9px] text-slate-400 leading-tight">
                  Sandbox note: ₹1 test verification simulates a penny-drop check locally — no real bank debit occurs.
                </p>
              </div>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              {inviteStep > 1 && (
                <button
                  type="button"
                  onClick={() => { setError(null); setInviteStep((inviteStep - 1) as 1 | 2 | 3); }}
                  className="px-5 py-3.5 rounded-full bg-white/10 hover:bg-white/15 text-white text-xs font-bold border border-[#1D3D37] transition cursor-pointer"
                >
                  Back
                </button>
              )}
              {inviteStep < 3 ? (
                <button
                  type="button"
                  disabled={checkingKyc}
                  onClick={inviteStep === 1 ? handleNextStepFromAccount : handleNextStepFromKyc}
                  className="flex-1 py-3.5 px-6 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black border border-emerald-400 transition cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <span>
                    {inviteStep === 1
                      ? 'Next: Mandatory eKYC'
                      : checkingKyc
                      ? 'Checking Database...'
                      : 'Next: Bank & ₹1 Verification'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={loading || !pennyDropRef || !autopayConsent}
                  className="flex-1 py-3.5 px-6 rounded-full bg-[#06110c] hover:bg-[#171717] text-white text-xs font-black border border-[#23534B] shadow-xl shadow-[#06110c]/80 transition cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin text-[#a31c1b]" />
                      <span>Connecting Tenancy &amp; Bank...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4 text-[#a31c1b]" />
                      <span>Complete Registration &amp; Enter Portal</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              )}
            </div>
          </form>
        )}

      </main>

      {/* Footer */}
      <footer className="relative z-10 max-w-4xl mx-auto w-full pt-6 border-t border-[#1D3D37] flex items-center justify-between text-xs text-slate-500">
        <div>&copy; 2026 Staywise OS • Verified Tenant Onboarding</div>
        <div className="font-mono text-slate-400">Unit: {unitNumber}</div>
      </footer>
    </div>
  );
}

export default function InvitePage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-[#06110c] text-white flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#a31c1b]" />
      </div>
    }>
      <InviteContent />
    </Suspense>
  );
}

