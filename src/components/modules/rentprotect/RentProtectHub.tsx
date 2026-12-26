'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useAppState } from '../../../context/AppStateContext';
import { ShieldCheck, CheckCircle2, Clock, KeyRound, Search, AlertCircle, Users, ShieldAlert } from 'lucide-react';

interface TenantProtectionRow {
  tenantId: string;
  userId: string;
  name: string;
  email: string;
  propertyName: string;
  unitNumber: string;
  protectionActive: boolean;
  ekycVerified: boolean;
  bankVerified: boolean;
  backgroundConsent: boolean;
  cibilChecked: boolean;
  rentalScore: number;
}

interface TenantVerificationSummary {
  ekycVerified: boolean;
  bankVerified: boolean;
  autopayEnabled: boolean;
  backgroundConsent: boolean;
  agreementSigned: boolean;
  cibilChecked: boolean;
  paidInvoices: number;
  overdueInvoices: number;
  complete: boolean;
}

export default function RentProtectHub() {
  const { activeRole, addNotification } = useAppState();
  const isAdmin = activeRole === 'admin';
  const isTenant = activeRole === 'tenant';
  const isOwner = activeRole === 'owner';

  const [protectionActive, setProtectionActive] = useState(false);
  const [apiKeyConfigured, setApiKeyConfigured] = useState(false);
  const [apiKeyMasked, setApiKeyMasked] = useState('');
  const [providerName, setProviderName] = useState('CIBIL / Credit Bureau Partner');
  const [rentalScore, setRentalScore] = useState(0);
  const [lastCibil, setLastCibil] = useState<any>(null);
  const [tenantProtections, setTenantProtections] = useState<TenantProtectionRow[]>([]);
  const [tenantVerification, setTenantVerification] = useState<TenantVerificationSummary | null>(null);

  const [apiKeyInput, setApiKeyInput] = useState('');
  const [panInput, setPanInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const getToken = () =>
    typeof window !== 'undefined'
      ? (sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token'))
      : null;

  const loadConfig = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const res = await fetch('/api/rent-protect/config', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store'
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success && json.data) {
        setProtectionActive(Boolean(json.data.protectionActive));
        setApiKeyConfigured(Boolean(json.data.apiKeyConfigured));
        setApiKeyMasked(json.data.apiKeyMasked || '');
        setProviderName(json.data.providerName || 'CIBIL / Credit Bureau Partner');
        setRentalScore(Number(json.data.rentalScore || 0));
        setLastCibil(json.data.lastCibilResult || null);
        setTenantProtections(Array.isArray(json.data.tenantProtections) ? json.data.tenantProtections : []);
        setTenantVerification(json.data.tenantVerification || null);
      }
    } catch {
      // keep existing UI state on transient error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig, activeRole]);

  const handleToggleProtection = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const token = getToken();
      const next = !protectionActive;
      const res = await fetch('/api/rent-protect/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ action: 'TOGGLE_PROTECTION', enabled: next })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setFeedback({ type: 'error', text: json.error || 'Could not update protection status.' });
      } else {
        setProtectionActive(next);
        setFeedback({ type: 'success', text: json.message });
        addNotification('Rent Protection Updated', json.message, 'SYSTEM');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSaveApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const token = getToken();
      const res = await fetch('/api/rent-protect/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ action: 'SAVE_API_KEY', apiKey: apiKeyInput.trim(), providerName })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setFeedback({ type: 'error', text: json.error || 'Failed to save API key.' });
      } else {
        setApiKeyConfigured(true);
        setApiKeyMasked(json.apiKeyMasked);
        setApiKeyInput('');
        setFeedback({ type: 'success', text: json.message });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCheckCibil = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const token = getToken();
      const res = await fetch('/api/rent-protect/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ action: 'CHECK_CIBIL', pan: panInput.trim().toUpperCase() })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setFeedback({ type: 'error', text: json.error || 'CIBIL check failed.' });
      } else {
        setLastCibil(json.data);
        setFeedback({ type: 'success', text: json.data.message });
        await loadConfig();
      }
    } finally {
      setBusy(false);
    }
  };

  const activatedCount = tenantProtections.filter(t => t.protectionActive).length;
  const kycVerifiedCount = tenantProtections.filter(t => t.ekycVerified).length;

  return (
    <div className="space-y-6 font-sans text-[#171717]">
      {/* Header */}
      <div className="bg-white p-5 sm:p-6 rounded-3xl border border-[#D2DDD7] shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-[#06110c] text-white">
            <ShieldCheck className="h-3.5 w-3.5 text-[#a31c1b]" />
            Rent Protect &amp; Rental Guarantee
          </span>
          <h1 className="text-xl sm:text-2xl font-black text-[#171717]">
            {isTenant
              ? 'My Rent Protection & Eligibility'
              : isAdmin
              ? 'Rent Protect API & Platform Coverage'
              : 'Tenant Rent Protection Dashboard'}
          </h1>
          <p className="text-xs text-[#546E7A]">
            {isTenant
              ? 'Activate or deactivate Rent Protection, check your CIBIL eligibility, and review your tenant verification status.'
              : isAdmin
              ? 'Configure the third-party CIBIL / Guarantee API key and monitor tenant protection activation across the platform.'
              : 'Read-only overview showing which of your active tenants have activated Rent Protection. Activation and CIBIL checks are completed directly by tenants.'}
          </p>
        </div>

        {isTenant && (
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="text-right">
              <div className="text-[10px] font-bold uppercase text-[#546E7A]">Rental Score</div>
              <div className="text-lg font-black text-[#06110c] font-tabular">{rentalScore} / 100</div>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleToggleProtection()}
              className={`px-4 py-2.5 rounded-2xl text-xs font-bold transition cursor-pointer disabled:opacity-50 ${
                protectionActive
                  ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200'
                  : 'bg-[#06110c] hover:bg-[#171717] text-white'
              }`}
            >
              {protectionActive ? 'Deactivate Protection' : 'Activate Protection'}
            </button>
          </div>
        )}
      </div>

      {feedback && (
        <div className={`p-3 rounded-2xl text-xs font-semibold border ${
          feedback.type === 'success'
            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
            : 'bg-rose-50 text-rose-700 border-rose-200'
        }`}>
          {feedback.text}
        </div>
      )}

      {/* Admin Only: 3rd-Party API Key Configuration */}
      {isAdmin && (
        <form onSubmit={handleSaveApiKey} className="bg-white rounded-3xl border border-[#D2DDD7] p-5 sm:p-6 space-y-3 text-xs shadow-xs">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2 font-extrabold text-sm text-[#171717]">
              <KeyRound className="h-4 w-4 text-[#06110c]" />
              <span>Third-Party CIBIL / Guarantee API Key</span>
            </div>
            <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
              apiKeyConfigured ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}>
              {apiKeyConfigured ? `Configured (${apiKeyMasked})` : 'Not Configured'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input value={providerName} onChange={e => setProviderName(e.target.value)} placeholder="Provider Name" className="px-3 py-2 rounded-xl border border-[#D2DDD7]" />
            <input type="password" required value={apiKeyInput} onChange={e => setApiKeyInput(e.target.value)} placeholder="Enter live API key" className="px-3 py-2 rounded-xl border border-[#D2DDD7] font-mono" />
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl bg-[#06110c] text-white font-bold cursor-pointer disabled:opacity-50">
              Save API Key
            </button>
          </div>
        </form>
      )}

      {/* Tenant Only: CIBIL Score Eligibility Check */}
      {isTenant && (
        <>
          <form onSubmit={handleCheckCibil} className="bg-white rounded-3xl border border-[#D2DDD7] p-5 sm:p-6 space-y-3 text-xs shadow-xs">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-[#171717]">CIBIL Score &amp; Eligibility Check</h2>
                <p className="text-[11px] text-[#546E7A]">
                  Provider: <b>{providerName}</b> • {apiKeyConfigured ? 'API Key Connected' : 'Awaiting Admin API Key'}
                </p>
              </div>
              <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                protectionActive ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-[#F7F8F6] text-[#546E7A] border-[#D2DDD7]'
              }`}>
                {protectionActive ? 'Protection Active' : 'Protection Inactive'}
              </span>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="h-3.5 w-3.5 text-[#546E7A] absolute left-3 top-2.5" />
                <input
                  type="text"
                  maxLength={10}
                  required
                  value={panInput}
                  onChange={e => setPanInput(e.target.value.toUpperCase())}
                  placeholder="Enter 10-character PAN (e.g. ABCDE1234F)"
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#D2DDD7] font-mono uppercase"
                />
              </div>
              <button type="submit" disabled={busy} className="px-5 py-2 rounded-xl bg-[#06110c] text-white font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap">
                Check Eligibility
              </button>
            </div>
            {lastCibil && (
              <div className="p-3 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] text-[11px] flex items-start gap-2">
                <AlertCircle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <b>PAN {lastCibil.pan}:</b> {lastCibil.message}
                </div>
              </div>
            )}
          </form>

          {tenantVerification && (
            <div className="bg-white rounded-3xl border border-[#D2DDD7] p-5 sm:p-6 space-y-3 shadow-xs">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h2 className="text-sm font-extrabold text-[#171717]">My Tenant Verification Status</h2>
                  <p className="text-[11px] text-[#546E7A]">Complete Identity KYC and Bank Verification to unlock full dashboard access.</p>
                </div>
                <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${
                  tenantVerification.complete
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}>
                  {tenantVerification.complete ? 'Mandatory Steps Complete' : 'Verification Pending'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                {[
                  { label: 'Identity / KYC', ok: tenantVerification.ekycVerified, desc: tenantVerification.ekycVerified ? 'Aadhaar & PAN verified' : 'Pending KYC submission' },
                  { label: 'Bank & Auto-Debit', ok: tenantVerification.bankVerified, desc: tenantVerification.bankVerified ? 'Bank account linked' : 'Pending bank verification' },
                  { label: 'Agreement e-Signed', ok: tenantVerification.agreementSigned, desc: tenantVerification.agreementSigned ? 'Lease agreement linked' : 'Not attached yet' },
                  { label: 'Background Consent', ok: tenantVerification.backgroundConsent, desc: tenantVerification.backgroundConsent ? 'Consent granted' : 'Not granted yet' },
                  { label: 'CIBIL / Financial Check', ok: tenantVerification.cibilChecked, desc: tenantVerification.cibilChecked ? 'Check submitted' : 'Not checked yet' },
                  { label: 'Payment Track Record', ok: tenantVerification.paidInvoices > 0 && tenantVerification.overdueInvoices === 0, desc: `${tenantVerification.paidInvoices} paid • ${tenantVerification.overdueInvoices} overdue` }
                ].map(item => (
                  <div
                    key={item.label}
                    className={`p-3 rounded-2xl border flex items-start gap-2.5 ${
                      item.ok ? 'bg-emerald-50/60 border-emerald-200' : 'bg-[#F7F8F6] border-[#D2DDD7]'
                    }`}
                  >
                    {item.ok ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                    ) : (
                      <Clock className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className="font-bold text-[#171717]">{item.label}</div>
                      <div className="text-[10px] text-[#546E7A] mt-0.5">{item.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Owner & Admin Dashboard: Which Tenants Activated Rent Protection */}
      {(isOwner || isAdmin) && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-2xl border border-[#D2DDD7] p-4 shadow-xs">
              <div className="text-[10px] font-bold uppercase text-[#546E7A]">Active Tenants</div>
              <div className="text-2xl font-black text-[#171717] mt-1 font-tabular">{tenantProtections.length}</div>
            </div>
            <div className="bg-emerald-50/70 rounded-2xl border border-emerald-200 p-4 shadow-xs">
              <div className="text-[10px] font-bold uppercase text-emerald-800">Protection Activated</div>
              <div className="text-2xl font-black text-emerald-900 mt-1 font-tabular">{activatedCount}</div>
            </div>
            <div className="bg-white rounded-2xl border border-[#D2DDD7] p-4 shadow-xs">
              <div className="text-[10px] font-bold uppercase text-[#546E7A]">Not Activated Yet</div>
              <div className="text-2xl font-black text-amber-800 mt-1 font-tabular">{Math.max(0, tenantProtections.length - activatedCount)}</div>
            </div>
            <div className="bg-white rounded-2xl border border-[#D2DDD7] p-4 shadow-xs">
              <div className="text-[10px] font-bold uppercase text-[#546E7A]">eKYC Verified Tenants</div>
              <div className="text-2xl font-black text-[#06110c] mt-1 font-tabular">{kycVerifiedCount}</div>
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-[#D2DDD7] p-5 sm:p-6 space-y-4 shadow-xs">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#06110c]" />
                <h2 className="text-sm font-extrabold text-[#171717]">
                  {isAdmin ? 'All Tenants — Rent Protection Status' : 'My Tenants — Rent Protection Status'}
                </h2>
              </div>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#E8F0EC] text-[#06110c]">
                {activatedCount} / {tenantProtections.length} Activated
              </span>
            </div>

            {loading ? (
              <div className="py-8 text-center text-xs text-[#546E7A]">Loading tenant protection status...</div>
            ) : tenantProtections.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#546E7A] bg-[#F7F8F6] rounded-2xl border border-dashed border-[#D2DDD7]">
                No active tenants found. Once tenants connect and activate Rent Protection, they will appear here.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse min-w-[640px]">
                  <thead>
                    <tr className="border-b border-[#D2DDD7] text-[10px] font-black uppercase text-[#546E7A]">
                      <th className="py-2.5 pr-3">Tenant</th>
                      <th className="py-2.5 px-3">Property &amp; Unit</th>
                      <th className="py-2.5 px-3">Protection Status</th>
                      <th className="py-2.5 px-3">Tenant eKYC</th>
                      <th className="py-2.5 px-3">Bank Linked</th>
                      <th className="py-2.5 pl-3 text-right">Rental Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F0]">
                    {tenantProtections.map(row => (
                      <tr key={row.tenantId} className="hover:bg-[#F7F8F6]/70">
                        <td className="py-3 pr-3">
                          <div className="font-bold text-[#171717]">{row.name}</div>
                          <div className="text-[10px] text-[#546E7A]">{row.email}</div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-[#171717]">{row.propertyName}</div>
                          <div className="text-[10px] text-[#546E7A]">Unit {row.unitNumber}</div>
                        </td>
                        <td className="py-3 px-3">
                          {row.protectionActive ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              <CheckCircle2 className="h-3 w-3" /> Active
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#F7F8F6] text-[#546E7A] border border-[#D2DDD7]">
                              <ShieldAlert className="h-3 w-3" /> Not Activated
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            row.ekycVerified ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                          }`}>
                            {row.ekycVerified ? 'Verified' : 'Pending'}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            row.bankVerified ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                          }`}>
                            {row.bankVerified ? 'Linked' : 'Pending'}
                          </span>
                        </td>
                        <td className="py-3 pl-3 text-right font-black font-tabular text-[#06110c]">
                          {row.rentalScore} / 100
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
    </div>
  );
}
