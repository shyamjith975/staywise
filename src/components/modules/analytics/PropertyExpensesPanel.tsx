'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAppState } from '../../../context/AppStateContext';
import { PropertyExpense, PropertyExpenseCategory } from '../../../types';
import { isPgPropertyType } from '../../../lib/occupancy/calculator';
import { Plus, Trash2, X, Wrench, Receipt, Building2, AlertCircle } from 'lucide-react';

const EXPENSE_CATEGORIES: PropertyExpenseCategory[] = [
  'Owner Maintenance',
  'Electricity Bill (PG / Common)',
  'Repairs & Plumbing',
  'Electrical & Wiring',
  'Painting & Cleaning',
  'Security & Staff Salary',
  'Water / Tanker',
  'Wi-Fi / Internet',
  'Property Tax / Municipal',
  'Insurance',
  'Other Expense'
];

interface PropertyExpensesPanelProps {
  title?: string;
  subtitle?: string;
  externalOpenTrigger?: number;
  defaultCategory?: PropertyExpenseCategory;
  pgOnly?: boolean;
}

export default function PropertyExpensesPanel({
  title = 'Actual Building, PG & Room Expenses',
  subtitle = 'Log real owner maintenance & manager operating expenses straight into your database',
  externalOpenTrigger = 0,
  defaultCategory = 'Owner Maintenance',
  pgOnly = false
}: PropertyExpensesPanelProps) {
  const { properties, pgRooms, tickets, currentUser, activeRole, addNotification } = useAppState();

  const accessibleProperties = useMemo(() => {
    const scoped = (activeRole === 'admin' || activeRole === 'manager')
      ? properties
      : properties.filter(p => p.ownerId === currentUser?.id);
    return pgOnly ? scoped.filter(p => isPgPropertyType(p.type)) : scoped;
  }, [properties, activeRole, currentUser?.id, pgOnly]);

  const accessiblePropIds = useMemo(
    () => new Set(accessibleProperties.map(p => p.id)),
    [accessibleProperties]
  );

  const [expenses, setExpenses] = useState<PropertyExpense[]>([]);
  const [loading, setLoading] = useState(false);
  const [filterPropertyId, setFilterPropertyId] = useState<string>('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [form, setForm] = useState({
    propertyId: '',
    unitOrRoom: '',
    category: defaultCategory as PropertyExpenseCategory,
    title: '',
    amount: '',
    expenseDate: new Date().toISOString().split('T')[0],
    paidBy: activeRole === 'manager' ? 'Manager' : 'Owner',
    vendorName: '',
    paymentMethod: 'UPI',
    notes: ''
  });

  const getToken = () =>
    typeof window !== 'undefined'
      ? sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token')
      : null;

  const loadExpenses = useCallback(async () => {
    const token = getToken();
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch('/api/expenses', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${token}` }
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success && Array.isArray(json.data)) {
        setExpenses(json.data);
      }
    } catch {
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadExpenses();
    if (typeof window === 'undefined') return;
    const handler = () => loadExpenses();
    window.addEventListener('staywise:expenses-updated', handler);
    return () => window.removeEventListener('staywise:expenses-updated', handler);
  }, [loadExpenses]);

  useEffect(() => {
    if (externalOpenTrigger > 0) {
      setFormError(null);
      setForm(prev => ({
        ...prev,
        propertyId: prev.propertyId || accessibleProperties[0]?.id || '',
        paidBy: activeRole === 'manager' ? 'Manager' : 'Owner'
      }));
      setIsModalOpen(true);
    }
  }, [externalOpenTrigger, accessibleProperties, activeRole]);

  const selectedProp = accessibleProperties.find(p => p.id === form.propertyId) || null;
  const availableRoomOptions = useMemo(() => {
    if (!selectedProp) return [] as string[];
    if (isPgPropertyType(selectedProp.type)) {
      return pgRooms
        .filter(r => r.propertyId === selectedProp.id)
        .map(r => `Room ${r.roomNumber}`);
    }
    return (selectedProp.units || []).map(u => `Unit ${u.unitNumber}`);
  }, [selectedProp, pgRooms]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const amountNum = Number(form.amount);
    if (!form.propertyId) {
      setFormError('Please select a property or PG building.');
      return;
    }
    if (form.title.trim().length < 2) {
      setFormError('Please enter what the expense was for.');
      return;
    }
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setFormError('Enter a valid amount greater than ₹0.');
      return;
    }

    const token = getToken();
    if (!token) {
      setFormError('Session expired. Please sign in again.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/expenses', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          propertyId: form.propertyId,
          unitOrRoom: form.unitOrRoom.trim(),
          category: form.category,
          title: form.title.trim(),
          amount: amountNum,
          expenseDate: form.expenseDate,
          paidBy: form.paidBy,
          vendorName: form.vendorName.trim(),
          paymentMethod: form.paymentMethod,
          notes: form.notes.trim()
        })
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setFormError(json?.error || 'Failed to save expense.');
        return;
      }

      addNotification(
        'Expense Saved to Database',
        json.message || `Recorded ₹${amountNum.toLocaleString('en-IN')} expense.`,
        'SYSTEM'
      );
      setIsModalOpen(false);
      setForm({
        propertyId: form.propertyId,
        unitOrRoom: '',
        category: defaultCategory,
        title: '',
        amount: '',
        expenseDate: new Date().toISOString().split('T')[0],
        paidBy: activeRole === 'manager' ? 'Manager' : 'Owner',
        vendorName: '',
        paymentMethod: 'UPI',
        notes: ''
      });
      await loadExpenses();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('staywise:expenses-updated'));
      }
    } catch {
      setFormError('Network error saving expense.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const token = getToken();
    if (!token) return;
    try {
      const res = await fetch(`/api/expenses?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success) {
        setConfirmDeleteId(null);
        addNotification('Expense Removed', 'Expense deleted from database and financial totals.', 'SYSTEM');
        await loadExpenses();
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('staywise:expenses-updated'));
        }
      }
    } catch {}
  };

  const filteredExpenses = useMemo(() => {
    return expenses.filter(e => {
      if (pgOnly && !accessiblePropIds.has(e.propertyId)) return false;
      if (filterPropertyId !== 'ALL' && e.propertyId !== filterPropertyId) return false;
      return true;
    });
  }, [expenses, filterPropertyId, pgOnly, accessiblePropIds]);

  const ownerMaintenanceTickets = useMemo(() => {
    return tickets.filter(t => {
      if (!accessiblePropIds.has(t.propertyId)) return false;
      if (filterPropertyId !== 'ALL' && t.propertyId !== filterPropertyId) return false;
      const cost = Number(t.actualCost !== undefined && t.actualCost !== null && t.actualCost > 0 ? t.actualCost : (t.estimatedCost || 0));
      return cost > 0;
    });
  }, [tickets, accessiblePropIds, filterPropertyId]);

  const ownerExpenseTotal = filteredExpenses
    .filter(e => e.category === 'Owner Maintenance' || String(e.paidBy).toLowerCase() === 'owner')
    .reduce((s, e) => s + Number(e.amount || 0), 0);
  const managerExpenseTotal = filteredExpenses
    .filter(e => String(e.paidBy).toLowerCase() === 'manager')
    .reduce((s, e) => s + Number(e.amount || 0), 0);
  const ticketExpenseTotal = ownerMaintenanceTickets.reduce(
    (s, t) => s + Number(t.actualCost !== undefined && t.actualCost !== null && t.actualCost > 0 ? t.actualCost : (t.estimatedCost || 0)),
    0
  );
  const grandTotal = filteredExpenses.reduce((s, e) => s + Number(e.amount || 0), 0) + ticketExpenseTotal;

  return (
    <div className="rounded-3xl bg-white border border-[#D2DDD7] p-5 sm:p-6 shadow-xs space-y-4">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-[#D2DDD7]">
        <div className="min-w-0">
          <h3 className="text-base font-extrabold text-[#171717] flex items-center gap-2">
            <Receipt className="h-4 w-4 text-[#06110c] shrink-0" />
            <span>{title}</span>
          </h3>
          <p className="text-xs text-[#546E7A] mt-0.5">{subtitle}</p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2 shrink-0 w-full lg:w-auto">
          <select
            value={filterPropertyId}
            onChange={e => setFilterPropertyId(e.target.value)}
            className="w-full sm:w-auto px-3 py-2 rounded-xl bg-[#F7F8F6] border border-[#D2DDD7] text-xs font-bold text-[#171717] whitespace-nowrap"
          >
            <option value="ALL">All Properties ({accessibleProperties.length})</option>
            {accessibleProperties.map(p => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.type})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setForm(prev => ({
                ...prev,
                propertyId: filterPropertyId !== 'ALL' ? filterPropertyId : (prev.propertyId || accessibleProperties[0]?.id || ''),
                paidBy: activeRole === 'manager' ? 'Manager' : 'Owner'
              }));
              setIsModalOpen(true);
            }}
            disabled={accessibleProperties.length === 0}
            className="w-full sm:w-auto px-4 py-2 rounded-full bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Expense</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="p-3 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7]">
          <span className="text-[10px] font-bold text-[#546E7A] block">Owner Maintenance &amp; Paid</span>
          <span className="text-base font-black text-[#171717] font-tabular">₹{ownerExpenseTotal.toLocaleString('en-IN')}</span>
        </div>
        <div className="p-3 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7]">
          <span className="text-[10px] font-bold text-[#546E7A] block">Manager Logged</span>
          <span className="text-base font-black text-[#171717] font-tabular">₹{managerExpenseTotal.toLocaleString('en-IN')}</span>
        </div>
        <div className="p-3 rounded-2xl bg-[#F7F8F6] border border-[#D2DDD7]">
          <span className="text-[10px] font-bold text-[#546E7A] block">Maintenance Tickets</span>
          <span className="text-base font-black text-amber-800 font-tabular">₹{ticketExpenseTotal.toLocaleString('en-IN')}</span>
        </div>
        <div className="p-3 rounded-2xl bg-[#E8F0EC] border border-[#D2DDD7]">
          <span className="text-[10px] font-bold text-[#06110c] block">Total Actual Expenses</span>
          <span className="text-base font-black text-[#06110c] font-tabular">₹{grandTotal.toLocaleString('en-IN')}</span>
        </div>
      </div>

      {/* Combined Real Expenses + Maintenance Tickets Table */}
      {loading ? (
        <div className="py-8 text-center text-xs text-[#546E7A]">Loading real expenses from database...</div>
      ) : filteredExpenses.length === 0 && ownerMaintenanceTickets.length === 0 ? (
        <div className="py-8 px-4 text-center border border-dashed border-[#D2DDD7] rounded-2xl space-y-2">
          <Building2 className="h-8 w-8 text-[#D2DDD7] mx-auto" />
          <p className="text-xs font-bold text-[#546E7A]">No expenses recorded yet</p>
          <p className="text-[11px] text-[#78909C] max-w-sm mx-auto">
            Click <b>+ Add Expense</b> to record actual repairs, owner maintenance, staff salaries, water, or room upkeep. Every entry updates your Financial totals immediately.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto border border-[#D2DDD7] rounded-2xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#E8F0EC] text-[#546E7A] text-[10px] font-bold uppercase tracking-wide border-b border-[#D2DDD7]">
              <tr>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Property / Room</th>
                <th className="py-2.5 px-3">Expense Details</th>
                <th className="py-2.5 px-3">Paid By</th>
                <th className="py-2.5 px-3 text-right">Amount</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E0E0E0] bg-white">
              {filteredExpenses.map(exp => (
                <tr key={exp.id} className="hover:bg-[#F7F8F6]">
                  <td className="py-2.5 px-3 whitespace-nowrap text-[#546E7A] font-medium">{exp.expenseDate}</td>
                  <td className="py-2.5 px-3">
                    <div className="font-bold text-[#171717]">{exp.propertyName}</div>
                    <div className="text-[10px] text-[#546E7A]">
                      {exp.unitOrRoom || 'Whole Building'}
                    </div>
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="font-bold text-[#171717]">{exp.title}</div>
                    <div className="text-[10px] text-[#546E7A] flex flex-wrap gap-1.5 mt-0.5">
                      <span className="px-1.5 py-0.5 rounded bg-[#E8F0EC] text-[#06110c] font-semibold">
                        {exp.category}
                      </span>
                      {exp.vendorName && <span>• {exp.vendorName}</span>}
                      <span>• {exp.paymentMethod}</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      String(exp.paidBy).toLowerCase() === 'manager'
                        ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    }`}>
                      {exp.paidBy}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-black font-tabular text-rose-700 whitespace-nowrap">
                    -₹{Number(exp.amount || 0).toLocaleString('en-IN')}
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    {confirmDeleteId === exp.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDelete(exp.id)}
                          className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(exp.id)}
                        className="p-1 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                        title="Delete Expense"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}

              {ownerMaintenanceTickets.map(t => {
                const cost = Number(t.actualCost !== undefined && t.actualCost !== null && t.actualCost > 0 ? t.actualCost : (t.estimatedCost || 0));
                return (
                  <tr key={`ticket-${t.id}`} className="bg-amber-50/30">
                    <td className="py-2.5 px-3 whitespace-nowrap text-[#546E7A] text-[11px]">
                      {String(t.createdAt || '').split('T')[0] || '—'}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-[#171717]">{t.propertyName}</div>
                      <div className="text-[10px] text-[#546E7A]">{t.unitNumber || 'Common Area'}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-[#171717] flex items-center gap-1">
                        <Wrench className="h-3 w-3 text-amber-700 shrink-0" />
                        <span>{t.title}</span>
                      </div>
                      <div className="text-[10px] text-amber-800 font-semibold mt-0.5">
                        Maintenance Ticket • {t.category} ({t.status})
                      </div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-200">
                        Ticket Cost
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-black font-tabular text-amber-800 whitespace-nowrap">
                      -₹{cost.toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[10px] text-[#546E7A]">Synced</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Expense Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#171717]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white rounded-3xl border border-[#D2DDD7] p-6 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-[#D2DDD7]">
              <div>
                <h3 className="text-base font-extrabold text-[#171717]">Add Real Expense</h3>
                <p className="text-xs text-[#546E7A]">Building, PG, or specific room expense saved to SQLite</p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-[#546E7A] hover:text-[#171717] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#171717] mb-1">Property / Building *</label>
                  <select
                    required
                    value={form.propertyId}
                    onChange={e => setForm({ ...form, propertyId: e.target.value, unitOrRoom: '' })}
                    className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] bg-[#F7F8F6] font-bold"
                  >
                    <option value="">Select Property</option>
                    {accessibleProperties.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.type})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-[#171717] mb-1">Room / Unit (Optional)</label>
                  {availableRoomOptions.length > 0 ? (
                    <select
                      value={form.unitOrRoom}
                      onChange={e => setForm({ ...form, unitOrRoom: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] bg-[#F7F8F6] font-bold"
                    >
                      <option value="">Whole Building / Common</option>
                      {availableRoomOptions.map(opt => (
                        <option key={opt} value={opt}>{opt}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      placeholder="e.g. Room 101 or Whole Building"
                      value={form.unitOrRoom}
                      onChange={e => setForm({ ...form, unitOrRoom: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] bg-[#F7F8F6] font-semibold"
                    />
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#171717] mb-1">Category *</label>
                  <select
                    value={form.category}
                    onChange={e => setForm({ ...form, category: e.target.value as PropertyExpenseCategory })}
                    className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] bg-[#F7F8F6] font-bold"
                  >
                    {EXPENSE_CATEGORIES.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-[#171717] mb-1">Paid By *</label>
                  <select
                    value={form.paidBy}
                    onChange={e => setForm({ ...form, paidBy: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] bg-[#F7F8F6] font-bold"
                  >
                    <option value="Owner">Owner</option>
                    <option value="Manager">Manager</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#171717] mb-1">Expense Title / Work Done *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Bathroom pipe repair, lobby painting, watchman salary"
                  value={form.title}
                  onChange={e => setForm({ ...form, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] bg-[#F7F8F6] font-semibold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-[#171717] mb-1">Amount (₹) *</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    placeholder="e.g. 2500"
                    value={form.amount}
                    onChange={e => setForm({ ...form, amount: e.target.value.replace(/[^0-9.]/g, '') })}
                    className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] bg-[#F7F8F6] font-black"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#171717] mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={form.expenseDate}
                    onChange={e => setForm({ ...form, expenseDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] bg-[#F7F8F6] font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#171717] mb-1">Payment Mode</label>
                  <select
                    value={form.paymentMethod}
                    onChange={e => setForm({ ...form, paymentMethod: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] bg-[#F7F8F6] font-bold"
                  >
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cash">Cash</option>
                    <option value="Card">Card</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#171717] mb-1">Vendor / Worker Name (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Raju Electricals"
                  value={form.vendorName}
                  onChange={e => setForm({ ...form, vendorName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] bg-[#F7F8F6] font-semibold"
                />
              </div>

              <div>
                <label className="block font-bold text-[#171717] mb-1">Notes (Optional)</label>
                <textarea
                  rows={2}
                  placeholder="Bill number or extra details..."
                  value={form.notes}
                  onChange={e => setForm({ ...form, notes: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-[#D2DDD7] bg-[#F7F8F6]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#D2DDD7]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#D2DDD7] font-bold text-[#171717] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-[#06110c] hover:bg-[#171717] text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
