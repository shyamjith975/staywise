'use client';

import React, { useEffect, useState } from 'react';
import { useAppState } from '../../../context/AppStateContext';
import { ShieldCheck, FileText, AlertTriangle, Search, Download, CheckCircle2, Clock } from 'lucide-react';

export default function RentProtectHub() {
  const { currentUser, activeRole, properties, addNotification } = useAppState();
  const [applications, setApplications] = useState<any[]>([]);
  const [guarantees, setGuarantees] = useState<any[]>([]);
  const [claims, setClaims] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [searchId, setSearchId] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(false);

  const isAdmin = activeRole === 'admin';
  const isTenant = activeRole === 'tenant';

  const fetchRentProtectData = async () => {
    setLoading(true);
    try {
      const token = typeof window !== 'undefined' ? sessionStorage.getItem('staywise_token') : null;
      const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

      if (isAdmin) {
        const params = new URLSearchParams();
        if (searchId.trim()) params.set('searchId', searchId.trim());
        if (statusFilter) params.set('status', statusFilter);
        const res = await fetch(`/api/rent-protect/admin?${params.toString()}`, { headers });
        const json = await res.json();
        if (json.success) {
          setApplications(json.data.applications || []);
          setGuarantees(json.data.guarantees || []);
          setClaims(json.data.claims || []);
          setAuditLogs(json.data.auditLogs || []);
        }
      } else {
        const [appRes, guarRes, claimRes] = await Promise.all([
          fetch('/api/rent-protect/applications', { headers }),
          fetch('/api/rent-protect/guarantees', { headers }),
          fetch('/api/rent-protect/claims', { headers })
        ]);
        const [aJson, gJson, cJson] = await Promise.all([appRes.json(), guarRes.json(), claimRes.json()]);
        if (aJson.success) setApplications(aJson.data || []);
        if (gJson.success) setGuarantees(gJson.data || []);
        if (cJson.success) setClaims(cJson.data || []);
      }
    } catch (e) {
      console.error('[RentProtectHub] Load error:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRentProtectData();
  }, [activeRole, statusFilter]);

  const handleExportCsv = async () => {
    const token = typeof window !== 'undefined' ? sessionStorage.getItem('staywise_token') : null;
    const res = await fetch('/api/rent-protect/admin?format=csv', {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    if (res.ok) {
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'rent-protect-report.csv';
      a.click();
      addNotification('Report Exported', 'Rent Protect CSV report downloaded.', 'SYSTEM');
    }
  };

  return (
    <div className="space-y-6 font-sans bg-[#F7F8F6] text-[#171717]">
      <div className="bg-white p-6 rounded-3xl border border-[#D2DDD7] shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-[#06110c] text-white">
            <ShieldCheck className="h-3.5 w-3.5 text-[#a31c1b]" />
            Staywise Rent Protect
          </span>
          <h1 className="text-2xl font-black text-[#171717]">
            Third-Party Rental Guarantee &amp; Claims Governance
          </h1>
          <p className="text-xs text-[#546E7A]">
            Integrated with external guarantee partner underwriting. Staywise acts strictly as technology facilitator and never alters partner approvals.
          </p>
        </div>
        <div className="text-right">
          <div className="text-xs font-bold text-[#06110c]">{currentUser?.name || 'Member'}</div>
          <div className="text-[11px] text-[#546E7A] uppercase font-semibold">{activeRole}</div>
        </div>
      </div>

      {!isAdmin && !isTenant && properties.length === 0 && (
        <div className="bg-white p-8 rounded-3xl border border-[#D2DDD7] text-center space-y-2">
          <FileText className="h-8 w-8 text-[#546E7A] mx-auto opacity-50" />
          <h3 className="text-sm font-black text-[#171717]">No Properties Registered Yet</h3>
          <p className="text-xs text-[#546E7A]">Add a residential, commercial, or PG property before initiating a Rent Protect application.</p>
        </div>
      )}

      {isAdmin && (
        <div className="bg-white p-4 rounded-2xl border border-[#D2DDD7] flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 flex-1 min-w-[200px]">
            <Search className="h-4 w-4 text-[#546E7A]" />
            <input
              type="text"
              value={searchId}
              onChange={(e) => setSearchId(e.target.value)}
              placeholder="Search application ID (e.g. rpapp-...)"
              className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] text-xs"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[#D2DDD7] text-xs bg-white font-semibold"
          >
            <option value="">All Statuses</option>
            <option value="NEW">New</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
            <option value="PENDING">Pending</option>
            <option value="ADDITIONAL_DOCS_REQUIRED">Additional Docs Required</option>
            <option value="ISSUED">Issued</option>
          </select>
          <button
            onClick={fetchRentProtectData}
            className="px-4 py-2 rounded-xl bg-[#06110c] text-white text-xs font-bold cursor-pointer"
          >
            Apply Filters
          </button>
          <button
            onClick={handleExportCsv}
            className="px-4 py-2 rounded-xl border border-[#D2DDD7] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-[#D2DDD7]">
          <div className="text-[11px] font-bold text-[#546E7A] uppercase">Applications</div>
          <div className="text-2xl font-black mt-1">{applications.length}</div>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-[#D2DDD7]">
          <div className="text-[11px] font-bold text-[#546E7A] uppercase">Active / Issued Guarantees</div>
          <div className="text-2xl font-black mt-1">{guarantees.filter(g => g.status === 'ACTIVE').length}</div>
        </div>
        <div className="bg-white p-5 rounded-2xl border border-[#D2DDD7]">
          <div className="text-[11px] font-bold text-[#546E7A] uppercase">Protection Claims</div>
          <div className="text-2xl font-black mt-1">{claims.length}</div>
        </div>
      </div>

      {/* Applications Table */}
      <div className="bg-white p-6 rounded-3xl border border-[#D2DDD7] space-y-3">
        <h2 className="text-base font-black">Guarantee Applications</h2>
        {loading ? (
          <div className="text-xs text-[#546E7A] flex items-center gap-2"><Clock className="h-4 w-4" /> Loading Rent Protect records...</div>
        ) : applications.length === 0 ? (
          <div className="text-xs text-[#546E7A] p-4 bg-[#F7F8F6] rounded-xl">No Rent Protect applications recorded in your scope yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-[#D2DDD7] text-[#546E7A] uppercase text-[10px]">
                  <th className="py-2 px-3">App ID</th>
                  <th className="py-2 px-3">Unit</th>
                  <th className="py-2 px-3">Rent</th>
                  <th className="py-2 px-3">Max Cover</th>
                  <th className="py-2 px-3">Partner</th>
                  <th className="py-2 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D2DDD7]/50">
                {applications.map(a => (
                  <tr key={a.id}>
                    <td className="py-2.5 px-3 font-mono font-bold">{a.id}</td>
                    <td className="py-2.5 px-3">{a.unitNumber} ({a.propertyType})</td>
                    <td className="py-2.5 px-3">₹{Number(a.monthlyRent).toLocaleString('en-IN')}</td>
                    <td className="py-2.5 px-3 font-bold">₹{Number(a.maxCoverAmount).toLocaleString('en-IN')}</td>
                    <td className="py-2.5 px-3">{a.partnerProvider}</td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded-full bg-[#E8F0EC] text-[#06110c] font-bold text-[10px]">
                        {a.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Claims Table */}
      {claims.length > 0 && (
        <div className="bg-white p-6 rounded-3xl border border-[#D2DDD7] space-y-3">
          <h2 className="text-base font-black flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-[#a31c1b]" />
            Claims History
          </h2>
          <div className="space-y-2">
            {claims.map(c => (
              <div key={c.id} className="p-3 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] flex items-center justify-between text-xs">
                <div>
                  <span className="font-mono font-bold">{c.id}</span> — {c.description}
                  {c.excessAmount > 0 && (
                    <span className="ml-2 text-[#a31c1b] font-bold">(Excess above limit: ₹{c.excessAmount.toLocaleString('en-IN')})</span>
                  )}
                </div>
                <div className="text-right">
                  <span className="font-black">Claimed ₹{c.claimedAmount.toLocaleString('en-IN')}</span>
                  <span className="ml-2 px-2 py-0.5 rounded-full bg-white border border-[#D2DDD7] font-bold text-[10px]">{c.status}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Admin Audit Logs */}
      {isAdmin && auditLogs.length > 0 && (
        <div className="bg-white p-6 rounded-3xl border border-[#D2DDD7] space-y-3">
          <h2 className="text-base font-black flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-700" />
            Rent Protect Audit Trail
          </h2>
          <div className="space-y-1.5 text-xs">
            {auditLogs.slice(0, 20).map((log: any) => (
              <div key={log.id} className="p-2 rounded-lg bg-[#F7F8F6] font-mono text-[11px] flex justify-between">
                <span>{log.action} • {log.entity_type}:{log.entity_id}</span>
                <span className="text-[#546E7A]">{log.actor_role} ({log.created_at})</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
