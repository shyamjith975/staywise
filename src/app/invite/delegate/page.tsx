'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { ShieldCheck, CheckCircle2, AlertCircle, Lock } from 'lucide-react';

function DelegateInviteInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get('token') || '';

  const [invite, setInvite] = useState<{
    name: string;
    email: string;
    phone?: string;
    role: string;
    ownerName?: string;
    permissions: string[];
    status: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!token) {
      setError('Missing invite token. Please ask the property owner to resend your invite link.');
      setLoading(false);
      return;
    }
    fetch(`/api/delegates/accept?token=${encodeURIComponent(token)}`, { cache: 'no-store' })
      .then(r => r.json())
      .then(json => {
        if (json?.success && json.data) {
          setInvite(json.data);
        } else {
          setError(json?.error || 'Invalid or expired invite link.');
        }
      })
      .catch(() => setError('Failed to verify invite link.'))
      .finally(() => setLoading(false));
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/delegates/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password, confirmPassword })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setError(json.error || 'Could not create account.');
      } else {
        setDone(true);
      }
    } catch {
      setError('Network error while activating account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8F6] flex items-center justify-center p-4 font-sans">
      <div className="w-full max-w-md bg-white rounded-3xl border border-[#D2DDD7] p-6 sm:p-8 shadow-xl space-y-5">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-2xl bg-[#06110c] text-white flex items-center justify-center">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-black text-[#171717]">Staywise Delegate Invite</h1>
            <p className="text-xs text-[#546E7A]">Activate your authorized team account</p>
          </div>
        </div>

        {loading ? (
          <div className="py-8 text-center text-xs text-[#546E7A]">Verifying your invite link...</div>
        ) : done ? (
          <div className="space-y-4 text-center py-4">
            <CheckCircle2 className="h-12 w-12 text-emerald-600 mx-auto" />
            <div className="space-y-1">
              <h2 className="text-base font-extrabold text-[#171717]">Account Activated!</h2>
              <p className="text-xs text-[#546E7A]">
                Your account for <b>{invite?.email}</b> is ready with your assigned permissions.
              </p>
            </div>
            <button
              onClick={() => router.push('/')}
              className="w-full py-3 rounded-2xl bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold cursor-pointer"
            >
              Go to Sign In
            </button>
          </div>
        ) : error && !invite ? (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        ) : invite ? (
          <>
            <div className="p-4 rounded-2xl bg-[#E8F0EC] border border-[#D2DDD7] text-xs space-y-2">
              <div className="text-[#546E7A]">
                Invited by <b className="text-[#171717]">{invite.ownerName || 'Property Owner'}</b> as{' '}
                <b className="text-[#06110c]">{invite.role}</b>
              </div>
              <div className="font-bold text-[#171717]">{invite.name} ({invite.email})</div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {(invite.permissions || []).map(p => (
                  <span key={p} className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white text-[#06110c] border border-[#D2DDD7]">
                    {p}
                  </span>
                ))}
              </div>
              <div className="text-[10px] text-amber-900 pt-1 flex items-center gap-1">
                <Lock className="h-3 w-3 shrink-0" />
                <span>Withdrawals and payout bank changes remain owner-only.</span>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                {error}
              </div>
            )}

            {invite.status === 'Active' ? (
              <div className="space-y-3 text-center">
                <p className="text-xs text-[#546E7A]">This invite has already been activated. Sign in to access your dashboard.</p>
                <button
                  onClick={() => router.push('/')}
                  className="w-full py-3 rounded-2xl bg-[#06110c] text-white text-xs font-bold cursor-pointer"
                >
                  Sign In
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
                <div>
                  <label className="block font-bold text-[#171717] mb-1">Set Password *</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#D2DDD7]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#171717] mb-1">Confirm Password *</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#D2DDD7]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-2xl bg-[#06110c] hover:bg-[#171717] disabled:opacity-50 text-white font-bold text-xs cursor-pointer"
                >
                  {submitting ? 'Activating Account...' : 'Create Manager Account'}
                </button>
              </form>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}

export default function DelegateInvitePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F7F8F6] flex items-center justify-center text-xs text-[#546E7A]">Loading invite...</div>}>
      <DelegateInviteInner />
    </Suspense>
  );
}
