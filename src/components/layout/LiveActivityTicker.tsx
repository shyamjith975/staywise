'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useAppState } from '../../context/AppStateContext';
import { IndianRupee, X } from 'lucide-react';

export default function LiveActivityTicker() {
  const { setSelectedReceiptInvoice, invoices, properties, activeRole, currentUser } = useAppState();

  const [bottomToastIndex, setBottomToastIndex] = useState(0);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());

  // Strictly derive notifications from REAL confirmed paid invoices with exact tenant payment amounts.
  // Never display hardcoded or random collection amounts.
  const confirmedPayments = useMemo(() => {
    if (activeRole === 'tenant') return [];
    const allowedPropIds =
      activeRole === 'admin'
        ? null
        : new Set(
            properties
              .filter(p => p.ownerId === currentUser?.id)
              .map(p => p.id)
          );

    return invoices
      .filter(inv => {
        if (inv.status !== 'Paid') return false;
        const paid = Number(inv.paidAmount) || 0;
        if (paid <= 0) return false;
        if (allowedPropIds && !allowedPropIds.has(inv.propertyId)) return false;
        if (dismissedIds.has(inv.id)) return false;
        return true;
      })
      .map(inv => ({
        invoice: inv,
        id: inv.id,
        name: inv.tenantName || 'Tenant',
        amount: Number(inv.paidAmount),
        unit: inv.unitNumber ? `Unit ${inv.unitNumber}` : inv.propertyName || ''
      }));
  }, [invoices, properties, activeRole, currentUser?.id, dismissedIds]);

  useEffect(() => {
    if (confirmedPayments.length <= 1) return;
    const timer = setInterval(() => {
      setBottomToastIndex(prev => (prev + 1) % confirmedPayments.length);
    }, 7500);
    return () => clearInterval(timer);
  }, [confirmedPayments.length]);

  if (activeRole === 'tenant' || confirmedPayments.length === 0) {
    return null;
  }

  const currentBottom = confirmedPayments[bottomToastIndex % confirmedPayments.length];
  if (!currentBottom) return null;

  return (
    <div className="fixed bottom-20 sm:bottom-24 lg:bottom-6 left-3 sm:left-auto sm:right-6 z-30 animate-in fade-in slide-in-from-bottom-2 duration-300 pointer-events-auto">
      <div className="flex items-center gap-2 sm:gap-3 py-1.5 px-2.5 sm:py-2.5 sm:px-4 rounded-xl sm:rounded-2xl bg-[#0b1722]/95 border border-teal-500/40 shadow-2xl backdrop-blur-md max-w-[240px] sm:max-w-sm">
        <button
          type="button"
          onClick={() => setSelectedReceiptInvoice(currentBottom.invoice)}
          className="flex items-center gap-2 sm:gap-3 text-left overflow-hidden min-w-0 flex-1 cursor-pointer"
          title="View confirmed payment receipt"
        >
          <div className="h-7 w-7 sm:h-9 sm:w-9 rounded-lg sm:rounded-xl bg-teal-500/20 border border-teal-500/40 text-teal-400 flex items-center justify-center shrink-0 shadow-inner">
            <IndianRupee className="h-3.5 w-3.5 sm:h-4 sm:w-4 stroke-[2.5]" />
          </div>

          <div className="text-left overflow-hidden min-w-0 flex-1">
            <div className="flex items-center gap-1 text-[9px] sm:text-[10px] uppercase font-bold tracking-wider text-teal-400 truncate">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
              <span>Rent Confirmed</span>
            </div>
            <div className="text-xs sm:text-sm font-black text-white font-tabular truncate">
              ₹{currentBottom.amount.toLocaleString('en-IN')}
              <span className="text-[10px] text-slate-400 font-normal hidden sm:inline"> from {currentBottom.name.split(' ')[0]}</span>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDismissedIds(prev => {
              const next = new Set(prev);
              next.add(currentBottom.id);
              return next;
            });
          }}
          className="h-7 w-7 sm:h-8 sm:w-8 rounded-full bg-white/10 hover:bg-white/25 active:scale-95 text-slate-300 hover:text-white flex items-center justify-center shrink-0 transition"
          aria-label="Close banner"
          title="Close banner"
        >
          <X className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
        </button>
      </div>
    </div>
  );
}
