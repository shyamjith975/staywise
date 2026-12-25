'use client';

import React, { useState } from 'react';
import { useAppState } from '../../../context/AppStateContext';
import { MaintenanceTicket } from '../../../types';
import {
  Wrench,
  CheckCircle,
  Clock,
  Camera,
  Plus,
  ShieldCheck,
  X
} from 'lucide-react';

export default function MaintenanceList() {
  const {
    tickets,
    properties,
    tenants,
    approveTicket,
    updateTicketStatus,
    setIsCreateTicketOpen,
    activeRole,
    currentUser
  } = useAppState();
  const [selectedTicketForPhotos, setSelectedTicketForPhotos] = useState<MaintenanceTicket | null>(null);
  const [filter, setFilter] = useState<'ALL' | 'OPEN' | 'APPROVAL' | 'COMPLETED'>('ALL');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [costDrafts, setCostDrafts] = useState<Record<string, { estimatedCost: string; actualCost: string }>>({});
  const [costFeedback, setCostFeedback] = useState<string>('');

  // Role-scoped tickets:
  // - Admin: all tenant maintenance requests across the platform
  // - Owner: only requests for properties owned by this owner
  // - Tenant: only their own/room's requests
  const roleFilteredTickets =
    activeRole === 'admin'
      ? tickets
      : activeRole === 'owner'
        ? tickets.filter(t => {
            const ownerProps = properties.filter(p => p.ownerId === currentUser.id);
            const ownerPropIds = ownerProps.map(p => p.id);
            const ownerPropNames = ownerProps.map(p => p.name.toLowerCase());
            return (
              ownerPropIds.includes(t.propertyId) ||
              (t.propertyName && ownerPropNames.includes(t.propertyName.toLowerCase()))
            );
          })
        : activeRole === 'tenant'
          ? tickets.filter(t => {
              const myTenancies = tenants.filter(
                ut =>
                  ut.userId === currentUser.id ||
                  (currentUser.email && ut.email.toLowerCase() === currentUser.email.toLowerCase())
              );
              return (
                myTenancies.some(
                  ut =>
                    ut.propertyId === t.propertyId &&
                    (ut.unitNumber || '').trim().toLowerCase() === (t.unitNumber || '').trim().toLowerCase()
                ) ||
                (currentUser.name && t.tenantName?.toLowerCase().includes(currentUser.name.toLowerCase())) ||
                (currentUser.email && t.tenantName?.toLowerCase().includes(currentUser.email.split('@')[0].toLowerCase()))
              );
            })
          : tickets;

  const filteredTickets = roleFilteredTickets.filter(t => {
    if (filter === 'OPEN') return t.status !== 'Completed' && t.status !== 'Closed';
    if (filter === 'APPROVAL') return t.requiresOwnerApproval && !t.ownerApproved && t.status !== 'Completed';
    if (filter === 'COMPLETED') return t.status === 'Completed';
    return true;
  });

  const handleStatusChange = async (ticketId: string, status: MaintenanceTicket['status']) => {
    setUpdatingId(ticketId);
    try {
      const draft = costDrafts[ticketId];
      const actualVal = draft && draft.actualCost !== '' ? Math.max(0, Number(draft.actualCost) || 0) : undefined;
      await updateTicketStatus(ticketId, status, actualVal);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleSaveTicketCosts = async (ticket: MaintenanceTicket) => {
    const draft = costDrafts[ticket.id] || {
      estimatedCost: String(ticket.estimatedCost || 0),
      actualCost: String(ticket.actualCost || '')
    };
    const est = Math.max(0, Number(draft.estimatedCost) || 0);
    const act = draft.actualCost !== '' ? Math.max(0, Number(draft.actualCost) || 0) : undefined;
    setUpdatingId(ticket.id);
    setCostFeedback('');
    try {
      const token = typeof window !== 'undefined'
        ? (sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token'))
        : null;
      const res = await fetch(`/api/tickets/${ticket.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          estimatedCost: est,
          ...(act !== undefined ? { actualCost: act } : {})
        })
      });
      if (res.ok) {
        setCostFeedback(`Saved costs for #${ticket.ticketNumber} (synced to Financial Analytics & Expenses).`);
        await updateTicketStatus(ticket.id, ticket.status, act);
      }
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6 pb-12 font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#D2DDD7]">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[#171717]">
              {activeRole === 'tenant' ? 'My Maintenance Requests' : 'Tenant Maintenance Requests'}
            </h1>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#E8F0EC] text-[#171717] font-bold border border-[#171717]/20">
              {roleFilteredTickets.length} Requests
            </span>
          </div>
          <p className="text-xs text-[#666666] mt-0.5">
            {activeRole === 'tenant'
              ? 'Raise issues and track live repair status updates from your property owner'
              : 'Review tenant-raised maintenance requests and mark them completed once resolved (synced live to tenant & admin).'}
          </p>
        </div>

        {/* Raise Ticket button strictly for TENANTS only */}
        {activeRole === 'tenant' && (
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setIsCreateTicketOpen(true)}
              className="px-4 py-2.5 rounded-2xl bg-[#171717] hover:bg-[#06110c] text-white font-bold text-xs shadow-md shadow-[#171717]/20 transition flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Raise Issue</span>
            </button>
          </div>
        )}
      </div>

      {/* Filter Bar */}
      {activeRole !== 'tenant' ? (
        <div className="organic-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-[#171717] shrink-0" />
            <div className="text-[#666666]">
              <b className="text-[#171717]">Tenant Requests Only:</b> Issues can only be raised by tenants. Update status or mark requests completed after repairs are done.
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {(['ALL', 'OPEN', 'APPROVAL', 'COMPLETED'] as const).map(f => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  filter === f ? 'bg-[#171717] text-white shadow-sm' : 'bg-[#E8F0EC] text-[#666666] hover:text-[#171717]'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          {(['ALL', 'OPEN', 'COMPLETED'] as const).map(f => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                filter === f ? 'bg-[#171717] text-white shadow-sm' : 'bg-white border border-[#D2DDD7] text-[#666666] hover:text-[#171717]'
              }`}
            >
              {f === 'ALL' ? 'All My Requests' : f}
            </button>
          ))}
        </div>
      )}

      {/* Cost Update Feedback (Owner/Admin only) */}
      {costFeedback && activeRole !== 'tenant' && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
          {costFeedback}
        </div>
      )}

      {/* Tickets List */}
      <div className="space-y-4">
        {filteredTickets.length === 0 ? (
          <div className="organic-card p-10 text-center space-y-2">
            <Wrench className="h-8 w-8 text-[#D2DDD7] mx-auto" />
            <h3 className="text-sm font-bold text-[#171717]">No maintenance requests found</h3>
            <p className="text-xs text-[#666666] max-w-sm mx-auto">
              {activeRole === 'tenant'
                ? 'Need a repair? Click "Raise Issue" above to notify your property owner.'
                : 'Requests raised by your tenants will appear here in real time from the database.'}
            </p>
          </div>
        ) : (
          filteredTickets.map(t => {
            const needsApproval = t.requiresOwnerApproval && !t.ownerApproved && t.status !== 'Completed';
            const isCompleted = t.status === 'Completed' || t.status === 'Closed';
            const isBusy = updatingId === t.id;

            return (
              <div
                key={t.id}
                className={`organic-card p-5 space-y-3 ${
                  isCompleted ? 'border-emerald-200 bg-emerald-50/20' : needsApproval ? 'border-amber-300' : ''
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[11px] text-[#666666] font-semibold">{t.ticketNumber}</span>
                      <h3 className="font-extrabold text-[#171717] text-sm sm:text-base">{t.title}</h3>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#E8F0EC] text-[#666666] font-semibold border border-[#D2DDD7]">
                        {t.category}
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        t.priority === 'Emergency' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'
                      }`}>
                        {t.priority}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#666666] mt-1">
                      {t.propertyName} (Unit {t.unitNumber}) • Tenant: <b className="text-[#171717]">{t.tenantName}</b> • Reported {new Date(t.createdAt).toLocaleDateString('en-IN')}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`text-xs font-bold px-3 py-1 rounded-xl border ${
                      isCompleted
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : t.status === 'In Progress'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-[#E8F0EC] text-[#171717] border-[#171717]/20'
                    }`}>
                      {t.status}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-[#171717] leading-relaxed bg-[#E8F0EC] p-3 rounded-2xl border border-[#D2DDD7]">
                  {t.description}
                </p>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 text-xs border-t border-[#E0E0E0]">
                  <div className="flex flex-wrap items-center gap-2 text-[#666666]">
                    {activeRole !== 'tenant' && (() => {
                      const draft = costDrafts[t.id] || {
                        estimatedCost: String(t.estimatedCost ?? 0),
                        actualCost: t.actualCost !== undefined && t.actualCost !== null ? String(t.actualCost) : ''
                      };
                      return (
                        <div className="flex flex-wrap items-center gap-2 bg-[#F7F8F6] px-2.5 py-1.5 rounded-xl border border-[#D2DDD7]">
                          <label className="flex items-center gap-1 text-[11px] font-semibold">
                            <span>Est ₹</span>
                            <input
                              type="number"
                              min={0}
                              value={draft.estimatedCost}
                              onChange={e =>
                                setCostDrafts(prev => ({
                                  ...prev,
                                  [t.id]: { ...draft, estimatedCost: e.target.value }
                                }))
                              }
                              className="w-20 px-1.5 py-0.5 rounded bg-white border border-[#D2DDD7] font-bold text-[#171717]"
                            />
                          </label>
                          <label className="flex items-center gap-1 text-[11px] font-semibold">
                            <span>Actual ₹</span>
                            <input
                              type="number"
                              min={0}
                              placeholder="0"
                              value={draft.actualCost}
                              onChange={e =>
                                setCostDrafts(prev => ({
                                  ...prev,
                                  [t.id]: { ...draft, actualCost: e.target.value }
                                }))
                              }
                              className="w-20 px-1.5 py-0.5 rounded bg-white border border-[#D2DDD7] font-bold text-[#06110c]"
                            />
                          </label>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleSaveTicketCosts(t)}
                            className="px-2.5 py-0.5 rounded-lg bg-[#06110c] text-white text-[10px] font-bold cursor-pointer disabled:opacity-50"
                          >
                            Save
                          </button>
                        </div>
                      );
                    })()}
                    {t.vendorName && (
                      <span>Assigned: <b className="text-[#171717] font-bold">{t.vendorName}</b></span>
                    )}
                    {isCompleted && t.completedAt && (
                      <span className="text-emerald-700 font-semibold">
                        Completed on {new Date(t.completedAt).toLocaleDateString('en-IN')}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {(t.beforePhotoUrl || t.afterPhotoUrl) && (
                      <button
                        onClick={() => setSelectedTicketForPhotos(t)}
                        className="px-3 py-1.5 rounded-xl bg-[#E8F0EC] hover:bg-[#171717] hover:text-white text-[#171717] font-bold text-[11px] flex items-center gap-1.5 border border-[#D2DDD7] transition cursor-pointer"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        <span>View Photos</span>
                      </button>
                    )}

                    {/* Owner / Manager / Admin actions */}
                    {activeRole !== 'tenant' && !isCompleted && (
                      <>
                        {needsApproval && (
                          <button
                            disabled={isBusy}
                            onClick={() => approveTicket(t.id)}
                            className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs shadow-sm transition flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle className="h-3.5 w-3.5" />
                            <span>Approve (₹{t.estimatedCost.toLocaleString('en-IN')})</span>
                          </button>
                        )}
                        {t.status !== 'In Progress' && (
                          <button
                            disabled={isBusy}
                            onClick={() => void handleStatusChange(t.id, 'In Progress')}
                            className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-[#E8F0EC] border border-[#D2DDD7] text-[#171717] font-bold text-xs transition flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Clock className="h-3.5 w-3.5" />
                            <span>In Progress</span>
                          </button>
                        )}
                        <button
                          disabled={isBusy}
                          onClick={() => void handleStatusChange(t.id, 'Completed')}
                          className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle className="h-3.5 w-3.5" />
                          <span>{isBusy ? 'Saving...' : 'Mark Completed'}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Photo Modal */}
      {selectedTicketForPhotos && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white border border-[#D2DDD7] rounded-3xl shadow-2xl overflow-hidden p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E0E0E0]">
              <div>
                <h3 className="text-base font-extrabold text-[#171717]">Maintenance Photos</h3>
                <p className="text-[11px] text-[#666666]">
                  {selectedTicketForPhotos.ticketNumber} — {selectedTicketForPhotos.title}
                </p>
              </div>
              <button
                onClick={() => setSelectedTicketForPhotos(null)}
                className="text-[#666666] hover:text-[#171717] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {selectedTicketForPhotos.beforePhotoUrl && (
                <div className="space-y-1.5">
                  <span className="text-xs font-bold text-rose-700">Before Repair</span>
                  <div className="h-48 w-full rounded-2xl bg-[#E8F0EC] border border-[#D2DDD7] overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={selectedTicketForPhotos.beforePhotoUrl} alt="Before repair" className="w-full h-full object-cover" />
                  </div>
                </div>
              )}
              {selectedTicketForPhotos.afterPhotoUrl && (
                <div className="space-y-1.5">
                  <span className="text-xs font-bold text-emerald-700">After Repair</span>
                  <div className="h-48 w-full rounded-2xl bg-[#E8F0EC] border border-[#D2DDD7] overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={selectedTicketForPhotos.afterPhotoUrl} alt="After repair" className="w-full h-full object-cover" />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
