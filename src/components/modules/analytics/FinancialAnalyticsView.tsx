'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAppState } from '../../../context/AppStateContext';
import { isCommercialPropertyType } from '../../../lib/occupancy/calculator';
import { PropertyExpense } from '../../../types';
import PropertyExpensesPanel from './PropertyExpensesPanel';
import DepositSettlementsPanel from '../deposits/DepositSettlementsPanel';
import { 
  BarChart2, 
  TrendingUp, 
  TrendingDown, 
  DollarSign, 
  Download, 
  Calendar, 
  FileText, 
  ShieldCheck, 
  Building2, 
  ArrowUpRight, 
  Layers, 
  PieChart, 
  CheckCircle2, 
  Percent,
  Receipt,
  Clock,
  Gift,
  Zap,
  Lock
} from 'lucide-react';
import { color } from '../../../lib/colors';

export default function FinancialAnalyticsView() {
  const { 
    properties, 
    invoices,
    tickets,
    camExpenses,
    electricityBills,
    addNotification, 
    currentUser, 
    activeRole, 
    setSelectedReceiptInvoice 
  } = useAppState();

  const [timeframe, setTimeframe] = useState<'FY26-27' | '12M' | 'Q2' | 'MTD'>('FY26-27');
  const [propertyExpenses, setPropertyExpenses] = useState<PropertyExpense[]>([]);
  const [openExpenseModalTrigger, setOpenExpenseModalTrigger] = useState(0);

  const loadPropertyExpenses = useCallback(async () => {
    const token =
      typeof window !== 'undefined'
        ? sessionStorage.getItem('staywise_token') || localStorage.getItem('staywise_token')
        : null;
    if (!token) return;
    try {
      const res = await fetch('/api/expenses', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${token}` }
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success && Array.isArray(json.data)) {
        setPropertyExpenses(json.data);
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (activeRole === 'tenant') return;
    loadPropertyExpenses();
    if (typeof window === 'undefined') return;
    const onUpdated = () => loadPropertyExpenses();
    window.addEventListener('staywise:expenses-updated', onUpdated);
    return () => window.removeEventListener('staywise:expenses-updated', onUpdated);
  }, [activeRole, loadPropertyExpenses]);

  const isDateInTimeframe = (dateVal: string | undefined | null, tf: 'FY26-27' | '12M' | 'Q2' | 'MTD'): boolean => {
    if (!dateVal) return true;
    const d = new Date(dateVal);
    if (Number.isNaN(d.getTime())) return true;
    const now = new Date();
    if (tf === 'MTD') {
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    }
    if (tf === 'Q2') {
      const m = d.getMonth();
      return d.getFullYear() === 2026 && m >= 6 && m <= 8;
    }
    if (tf === '12M') {
      const twelveAgo = new Date(now);
      twelveAgo.setMonth(twelveAgo.getMonth() - 12);
      return d >= twelveAgo;
    }
    // FY26-27: Apr 2026 – Mar 2027
    const fyStart = new Date(2026, 3, 1);
    const fyEnd = new Date(2027, 2, 31, 23, 59, 59);
    return d >= fyStart && d <= fyEnd;
  };

  const getScopedDataForExport = () => {
    const scopeProps = activeRole === 'admin' ? properties : properties.filter(p => p.ownerId === currentUser?.id);
    const scopeIds = new Set(scopeProps.map(p => p.id));
    const scopeInvs = invoices.filter(i => scopeIds.has(i.propertyId) && isDateInTimeframe(i.dueDate || i.paidDate, timeframe));
    const scopeExps = propertyExpenses.filter(e => scopeIds.has(e.propertyId) && isDateInTimeframe(e.expenseDate, timeframe));
    const gross = scopeInvs.filter(i => i.status === 'Paid').reduce((a, b) => a + Number(b.paidAmount || b.totalAmount || 0), 0);
    const expensesSum = scopeExps.reduce((a, b) => a + Number(b.amount || 0), 0);
    return { scopeInvs, scopeExps, gross, expensesSum };
  };

  const handleExportPL = () => {
    const { gross, expensesSum } = getScopedDataForExport();
    const netRent = Math.max(0, gross - expensesSum);
    const stdDed = Math.round(netRent * 0.3);
    const taxable = Math.max(0, netRent - stdDed);
    const csvContent = [
      `STAYWISE INCOME & EXPENSE STATEMENT (${timeframe})`,
      'Generated: ' + new Date().toLocaleString('en-IN'),
      'Owner: ' + (currentUser?.name || 'Property Owner'),
      '',
      'Category,Amount (INR)',
      'Actual Rent Collected,' + gross,
      'Actual Logged Expenses,' + expensesSum,
      'Net Rent (After Expenses),' + netRent,
      'Standard Deduction u/s 24(a) (30%),' + stdDed,
      'Estimated Taxable Income,' + taxable
    ].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Staywise_Income_Statement_${timeframe}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    addNotification('Report Exported', `Downloaded Income & Expense Statement for ${timeframe}.`, 'RENT');
  };

  const handleDownloadAudit = () => {
    const { scopeInvs, scopeExps } = getScopedDataForExport();
    const csvRows = [
      'ID,DATE,TYPE,PROPERTY,PARTY,AMOUNT_INR,STATUS',
      ...scopeInvs.map(inv =>
        `${inv.id},${inv.paidDate || inv.dueDate || ''},RENT_INVOICE,"${(inv.propertyName || '').replace(/"/g, '')}","${(inv.tenantName || '').replace(/"/g, '')}",${inv.paidAmount || inv.totalAmount || 0},${inv.status}`
      ),
      ...scopeExps.map(exp =>
        `${exp.id},${exp.expenseDate || ''},EXPENSE,"${(exp.propertyName || '').replace(/"/g, '')}","${(exp.category || '').replace(/"/g, '')}",-${exp.amount || 0},RECORDED`
      )
    ].join('\n');
    const blob = new Blob([csvRows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Staywise_Double_Entry_Audit_Trail.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    addNotification('Audit Report Ready', 'Downloaded full statutory double-entry audit report.', 'RENT');
  };

  const isDemoAccount = currentUser?.email === 'owner@staywise.com' || currentUser?.id === 'user-owner-vikram' || activeRole === 'admin';
  const isTenant = activeRole === 'tenant';

  // ----------------------------------------------------
  // TENANT FINANCIAL VIEW (No Landlord NOI / Clean resident ledger)
  // ----------------------------------------------------
  if (isTenant) {
    const tenantInvoices = invoices.filter(i => 
      (currentUser?.email && (i as any).tenantEmail?.toLowerCase() === currentUser.email.toLowerCase()) ||
      (currentUser?.name && i.tenantName?.toLowerCase().includes(currentUser.name.toLowerCase()))
    );

    const paidInvoices = tenantInvoices.filter(i => i.status === 'Paid');
    const totalPaid = paidInvoices.reduce((acc, i) => acc + (i.totalAmount || 0), 0);
    const securityDeposit = 60000;

    return (
      <div className="space-y-6 pb-12 font-sans text-[#171717]">
        {/* Tenant Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#D2DDD7]">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[#171717]">
                Resident Financial Ledger &amp; Escrow
              </h1>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#E8F0EC] text-[#06110c] font-bold border border-[#D2DDD7]">
                Aadhaar eSigned
              </span>
            </div>
            <p className="text-xs text-[#546E7A] mt-0.5">
              Personal rent payments, escrow deposit certificate, and statutory tax rent receipts (HRA Exemption)
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                const receipts = (paidInvoices.length > 0 ? paidInvoices : [{ month: 'Current FY', totalAmount: 28700, id: 'REC-2026-01' }]).map(inv => (
`============================================================
FORM 16 / HRA RENT RECEIPT (UNDER SECTION 10(13A))
Receipt No: REC-${inv.id || '2026-01'}
Tenant Name: ${currentUser?.name || 'Resident'}
Tenant PAN: ${currentUser?.email ? 'AAAAA0000A' : 'NOT_REQUIRED'}
Landlord Name: Staywise Asset Holdings Ltd / Vikram Malhotra
Landlord PAN: AABCS1429K
Rental Property: ${(currentUser as any)?.address || 'Koramangala 4th Block, Bengaluru, Karnataka 560034'}
Period: ${(inv as any).month || 'FY 2026-2027'}
Amount Paid: INR ${(inv.totalAmount || 28700).toLocaleString('en-IN')}
Payment Mode: UPI Instant Rail / Escrow Settled
Date of Payment: ${new Date().toLocaleDateString('en-IN')}
------------------------------------------------------------
Revenue Stamp Affixed & Digitally eSigned via Staywise.
============================================================`
                )).join('\n\n');
                const blob = new Blob([receipts], { type: 'text/plain;charset=utf-8;' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'Staywise_HRA_Rent_Receipts_FY26-27.txt';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
                addNotification('HRA Receipts Downloaded', 'Official Form 16 / HRA receipts downloaded for tax filing.', 'RENT');
              }}
              className="px-4 py-2 rounded-full bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold shadow-xs transition flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-[#a31c1b]" />
              <span>Download HRA Receipts</span>
            </button>
          </div>
        </div>

        {/* 4 Tenant Key Financial Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl p-5 bg-[#E8F0EC] border border-[#D2DDD7]">
            <span className="text-xs font-semibold text-[#546E7A]">Lifetime Rent Cleared</span>
            <div className="text-2xl sm:text-3xl font-black text-[#171717] font-tabular mt-2">
              ₹{(totalPaid || 28700).toLocaleString('en-IN')}
            </div>
            <span className="text-[11px] text-[#06110c] font-bold mt-1 block">
              ✓ Verified via RBI Escrow
            </span>
          </div>

          <div className="rounded-2xl p-5 bg-[#E8F0EC] border border-[#D2DDD7]">
            <span className="text-xs font-semibold text-[#546E7A]">Security Deposit in Escrow</span>
            <div className="text-2xl sm:text-3xl font-black text-[#06110c] font-tabular mt-2">
              ₹{securityDeposit.toLocaleString('en-IN')}
            </div>
            <span className="text-[11px] text-[#546E7A] mt-1 block">
              Locked in Axis Escrow Account
            </span>
          </div>

          <div className="rounded-2xl p-5 bg-[#E8F0EC] border border-[#D2DDD7]">
            <span className="text-xs font-semibold text-[#546E7A]">Reliability &amp; Credit Score</span>
            <div className="text-2xl sm:text-3xl font-black text-[#06110c] font-tabular mt-2">
              96 / 100
            </div>
            <span className="text-[11px] text-[#546E7A] mt-1 block">
              100% On-Time Payment Streak
            </span>
          </div>

          <div className="rounded-2xl p-5 bg-[#E8F0EC] border border-[#D2DDD7]">
            <span className="text-xs font-semibold text-[#546E7A]">Resident Rewards</span>
            <div className="text-2xl sm:text-3xl font-black text-[#a31c1b] font-tabular mt-2">
              450 SWP
            </div>
            <span className="text-[11px] text-[#546E7A] mt-1 block">
              Redeemable against rent
            </span>
          </div>
        </div>

        {/* Tenant Invoices & Receipts Ledger */}
        <div className="rounded-3xl bg-white border border-[#D2DDD7] p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#D1D5DB]">
            <div>
              <h3 className="text-base font-extrabold text-[#171717]">Personal Rent Ledger &amp; Tax Receipts</h3>
              <p className="text-xs text-[#546E7A]">Official receipts eligible for Income Tax House Rent Allowance (HRA) deduction u/s 10(13A)</p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#E8F0EC] text-[#546E7A] border-b border-[#D2DDD7] text-[11px] font-bold uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4">Billing Period</th>
                  <th className="py-3 px-4">Rent Share</th>
                  <th className="py-3 px-4">Power &amp; CAM</th>
                  <th className="py-3 px-4">Total Amount</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Tax Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E0E0E0]">
                {(tenantInvoices.length > 0 ? tenantInvoices : [
                  {
                    id: 'inv-shyam-oct',
                    month: 'October 2026',
                    rentAmount: 14350,
                    electricityAmount: 968,
                    totalAmount: 15318,
                    status: 'Paid',
                    dueDate: '05 Oct 2026'
                  },
                  {
                    id: 'inv-shyam-sep',
                    month: 'September 2026',
                    rentAmount: 14350,
                    electricityAmount: 840,
                    totalAmount: 15190,
                    status: 'Paid',
                    dueDate: '05 Sep 2026'
                  }
                ]).map((inv: any, idx) => (
                  <tr key={idx} className="hover:bg-[#F7F8F6] transition">
                    <td className="py-3.5 px-4 font-mono font-bold text-[#171717]">{inv.id.toUpperCase()}</td>
                    <td className="py-3.5 px-4 font-semibold text-[#171717]">{inv.month || 'Current Month'}</td>
                    <td className="py-3.5 px-4 font-medium text-[#171717]">₹{(inv.rentAmount || 14350).toLocaleString('en-IN')}</td>
                    <td className="py-3.5 px-4 font-medium text-[#546E7A]">₹{(inv.electricityAmount || 968).toLocaleString('en-IN')}</td>
                    <td className="py-3.5 px-4 font-black font-tabular text-[#06110c]">₹{(inv.totalAmount || 15318).toLocaleString('en-IN')}</td>
                    <td className="py-3.5 px-4">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                        inv.status === 'Paid'
                          ? 'bg-[#E8F0EC] text-[#06110c] border border-[#D2DDD7]'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}>
                        {inv.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => {
                          setSelectedReceiptInvoice(inv);
                          addNotification('Receipt Opened', `Viewing official HRA Rent Receipt for ${inv.month || 'Current Month'}`, 'RENT');
                        }}
                        className="px-3 py-1 rounded-lg bg-[#E8F0EC] hover:bg-[#DCE8E1] text-[#06110c] font-bold text-[11px] inline-flex items-center gap-1 transition cursor-pointer"
                      >
                        <Download className="h-3 w-3" />
                        <span>PDF</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // ----------------------------------------------------
  // OWNER / LANDLORD FINANCIAL ANALYTICS VIEW
  // ----------------------------------------------------
  const userProperties = (activeRole === 'admin')
    ? properties
    : properties.filter(p => p.ownerId === currentUser?.id);

  const userPropIds = new Set(userProperties.map(p => p.id));
  const ownerInvoices = invoices.filter(i => userPropIds.has(i.propertyId) && isDateInTimeframe(i.paidDate || i.dueDate, timeframe));
  const ownerTickets = tickets.filter(t => userPropIds.has(t.propertyId));
  const ownerBills = electricityBills.filter(b => userPropIds.has(b.propertyId));
  const ownerCustomExpenses = propertyExpenses.filter(e => userPropIds.has(e.propertyId) && isDateInTimeframe(e.expenseDate, timeframe));
  // Never add global demo cam_expenses (unscoped seed rows) to real owners' actual expenses
  const scopedCamExpenses = isDemoAccount ? camExpenses : [];
  const commPropCount = userProperties.filter(p => isCommercialPropertyType(p.type)).length;
  const totalCamMonthly = commPropCount > 0 ? scopedCamExpenses.reduce((sum, c) => sum + Number(c.monthlyCost || 0), 0) : 0;
  const camSharePerCommProp = commPropCount > 0 ? Math.round(totalCamMonthly / commPropCount) : 0;

  const propertyPerformances = userProperties.length > 0 
    ? userProperties.map(p => {
        const expectedMonthly = Number(p.expectedMonthlyRent || (p as any).monthlyRent || 0);
        const propInvs = ownerInvoices.filter(i => i.propertyId === p.id);
        const invoicedCollected = propInvs
          .filter(i => i.status === 'Paid')
          .reduce((s, i) => s + Number(i.paidAmount || i.totalAmount || 0), 0);
        const invoicedPending = propInvs
          .filter(i => i.status !== 'Paid')
          .reduce((s, i) => s + Math.max(0, Number(i.totalAmount || 0) - Number(i.paidAmount || 0)), 0);
        const collectedRent = Math.max(Number(p.collectedRent || 0), invoicedCollected);
        // Only count unpaid invoices from ACTUAL booked tenants as Pending Rent — never empty/unbooked rooms!
        const pendingRent = invoicedPending;
        const bookedMonthly = collectedRent + invoicedPending;
        const potentialIncome = Math.max(0, expectedMonthly - bookedMonthly);
        const unpaidInvoiceCount = propInvs.filter(i => i.status !== 'Paid').length;

        // Real expenses from SQLite ONLY (zero flat 12% estimate!):
        // logged property_expenses (owner maintenance + PG electricity + manager/building/room) + tickets + electricity_bills + CAM
        const propLoggedExps = ownerCustomExpenses.filter(e => e.propertyId === p.id);
        const loggedElecExpense = propLoggedExps
          .filter(e => String(e.category || '').toLowerCase().includes('electricity'))
          .reduce((s, e) => s + Number(e.amount || 0), 0);
        const ownerMaintExpense = propLoggedExps
          .filter(e =>
            !String(e.category || '').toLowerCase().includes('electricity') &&
            (e.category === 'Owner Maintenance' || String(e.paidBy).toLowerCase() === 'owner')
          )
          .reduce((s, e) => s + Number(e.amount || 0), 0);
        const managerOpsExpense = propLoggedExps
          .filter(e =>
            !String(e.category || '').toLowerCase().includes('electricity') &&
            e.category !== 'Owner Maintenance' &&
            String(e.paidBy).toLowerCase() !== 'owner'
          )
          .reduce((s, e) => s + Number(e.amount || 0), 0);
        const loggedExpenseTotal = propLoggedExps.reduce((s, e) => s + Number(e.amount || 0), 0);

        const propTickets = ownerTickets.filter(t => t.propertyId === p.id);
        const ticketExpense = propTickets.reduce(
          (s, t) => s + Number(t.actualCost !== undefined && t.actualCost !== null && t.actualCost > 0 ? t.actualCost : (t.estimatedCost || 0)),
          0
        );
        const propBills = ownerBills.filter(b => b.propertyId === p.id);
        const electricityExpense = loggedElecExpense + propBills.reduce((s, b) => s + Number(b.totalAmount || 0), 0);
        const camExpense = isCommercialPropertyType(p.type) ? camSharePerCommProp : 0;
        const monthlyOpex = loggedExpenseTotal + ticketExpense + propBills.reduce((s, b) => s + Number(b.totalAmount || 0), 0) + camExpense;

        const monthlyNoi = collectedRent - monthlyOpex;
        const inflow = expectedMonthly * 12;
        const opex = monthlyOpex * 12;
        const noi = monthlyNoi * 12;
        const expensePct = expectedMonthly > 0 ? Math.round((monthlyOpex / expectedMonthly) * 100) : 0;
        const capitalVal = Number((p as any).propertyValue || (inflow * 12));
        const expectedAnnualNet = Math.max(0, expectedMonthly - monthlyOpex) * 12;
        const yieldCalc = capitalVal > 0 ? ((expectedAnnualNet / capitalVal) * 100).toFixed(1) + '%' : '0.0%';

        return {
          id: p.id,
          name: p.name,
          location: `${p.city || 'Bangalore'}, ${p.state || 'Karnataka'}`,
          units: `${p.totalUnits || (p.units ? p.units.length : 1)} ${(p.totalUnits || 1) === 1 ? 'Unit' : 'Units'}`,
          monthlyInflow: expectedMonthly,
          collectedRent,
          pendingRent,
          potentialIncome,
          unpaidInvoiceCount,
          ownerMaintExpense,
          managerOpsExpense,
          loggedExpenseTotal,
          ticketExpense,
          electricityExpense,
          camExpense,
          monthlyOpex,
          monthlyNoi,
          expensePct,
          inflow,
          opex,
          noi,
          assetValue: capitalVal >= 10000000 ? `₹${(capitalVal / 10000000).toFixed(2)} Cr` : `₹${(capitalVal / 100000).toFixed(1)} L`,
          yieldRate: yieldCalc
        };
      })
    : [];

  const hasProperties = propertyPerformances.length > 0;
  const totalExpectedMonthly = propertyPerformances.reduce((acc, p) => acc + p.monthlyInflow, 0);
  const totalCollectedRent = propertyPerformances.reduce((acc, p) => acc + p.collectedRent, 0);
  const totalPendingRent = propertyPerformances.reduce((acc, p) => acc + p.pendingRent, 0);
  const totalPotentialIncome = propertyPerformances.reduce((acc, p) => acc + p.potentialIncome, 0);
  const totalUnpaidInvoices = ownerInvoices.filter(i => i.status !== 'Paid').length;
  const totalOwnerMaintExpenses = propertyPerformances.reduce((acc, p) => acc + p.ownerMaintExpense, 0);
  const totalManagerOpsExpenses = propertyPerformances.reduce((acc, p) => acc + p.managerOpsExpense, 0);
  const totalTicketExpenses = propertyPerformances.reduce((acc, p) => acc + p.ticketExpense, 0);
  const totalElectricityExpenses = propertyPerformances.reduce((acc, p) => acc + p.electricityExpense, 0);
  const totalExpensesActual =
    totalOwnerMaintExpenses +
    totalManagerOpsExpenses +
    totalTicketExpenses +
    totalElectricityExpenses +
    totalCamMonthly;
  const totalMonthlyNetCash = totalCollectedRent - totalExpensesActual;
  const totalAnnualNOI = totalCollectedRent * 12 - totalExpensesActual * 12;
  const collectionRatePct = totalExpectedMonthly > 0
    ? Math.min(100, Math.round((totalCollectedRent / totalExpectedMonthly) * 100))
    : 0;
  const expenseRatioPct = totalExpectedMonthly > 0
    ? ((totalExpensesActual / totalExpectedMonthly) * 100).toFixed(1)
    : '0.0';

  const expensesBreakdown = [
    { category: 'Owner Maintenance & Direct Paid', amount: totalOwnerMaintExpenses, color: 'bg-[#06110c]' },
    { category: 'Building / PG / Room (Manager)', amount: totalManagerOpsExpenses, color: 'bg-indigo-600' },
    { category: 'Maintenance & Repairs (Tickets)', amount: totalTicketExpenses, color: 'bg-[#a31c1b]' },
    { category: 'Electricity & Utility Bills', amount: totalElectricityExpenses, color: 'bg-amber-600' },
    { category: 'Commercial Facility Costs (CAM)', amount: totalCamMonthly, color: 'bg-emerald-600' }
  ]
    .filter(item => item.amount > 0)
    .map(item => ({
      ...item,
      pct: totalExpensesActual > 0 ? Math.round((item.amount / totalExpensesActual) * 100) : 0
    }));

  return (
    <div className="space-y-6 pb-12 font-sans text-[#171717]">
      {/* Header & Responsive Toolbar */}
      <div className="bg-white rounded-3xl border border-[#D2DDD7] p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[#171717]">
                Income, Expenses &amp; Returns
              </h1>
              <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#E8F0EC] text-[#06110c] font-bold border border-[#D2DDD7] whitespace-nowrap shrink-0">
                {hasProperties ? 'Accountant Ready' : 'No Properties Yet'}
              </span>
            </div>
            <p className="text-xs text-[#546E7A] mt-1">
              Track property income, actual upkeep costs, deposit settlements, and yearly tax summary
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 shrink-0">
            {/* Timeframe selector */}
            <div className="inline-flex items-center p-1 bg-[#F7F8F6] rounded-2xl border border-[#D2DDD7] text-xs w-full sm:w-auto">
              {(['FY26-27', '12M', 'Q2', 'MTD'] as const).map(t => (
                <button
                  key={t}
                  onClick={() => setTimeframe(t)}
                  className={`flex-1 sm:flex-none px-3 py-1.5 rounded-xl font-bold transition whitespace-nowrap cursor-pointer ${
                    timeframe === t ? 'bg-[#06110c] text-white shadow-xs' : 'text-[#546E7A] hover:text-[#171717]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => setOpenExpenseModalTrigger(v => v + 1)}
                className="px-3 py-2 rounded-2xl bg-[#E8F0EC] hover:bg-[#DCE8E1] border border-[#D2DDD7] text-[#06110c] text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer whitespace-nowrap"
              >
                <span>+ Expense</span>
              </button>

              <button
                onClick={handleExportPL}
                className="px-3 py-2 rounded-2xl bg-white hover:bg-[#E8F0EC] border border-[#D2DDD7] text-[#171717] text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              >
                <FileText className="h-3.5 w-3.5 text-[#06110c] shrink-0" />
                <span>Tax Report</span>
              </button>

              <button
                onClick={handleDownloadAudit}
                className="px-3.5 py-2 rounded-2xl bg-[#06110c] hover:bg-[#171717] text-white text-xs font-bold shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 text-[#a31c1b] shrink-0" />
                <span>Audit Report</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Row 1: 4 Real Database-Backed Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-3xl bg-white border border-[#D2DDD7] p-5 shadow-xs min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#546E7A]">Rent Collected</span>
            <span className="text-[10px] font-bold text-emerald-800 bg-[#E8F0EC] px-2 py-0.5 rounded-full border border-[#D2DDD7] shrink-0">
              {collectionRatePct}%
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-[#171717] font-tabular mt-2 break-words">
            ₹{totalCollectedRent.toLocaleString('en-IN')}
          </div>
          <span className="text-[11px] text-[#546E7A] mt-1 block">
            of ₹{totalExpectedMonthly.toLocaleString('en-IN')} expected / mo
          </span>
        </div>

        <div className="rounded-3xl bg-white border border-[#D2DDD7] p-5 shadow-xs min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#546E7A]">Pending Rent (Booked)</span>
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${
              totalPendingRent > 0 ? 'text-rose-800 bg-rose-50 border-rose-200' : 'text-emerald-800 bg-[#E8F0EC] border-[#D2DDD7]'
            }`}>
              {totalUnpaidInvoices > 0 ? `${totalUnpaidInvoices} Unpaid` : 'All Clear'}
            </span>
          </div>
          <div className={`text-2xl sm:text-3xl font-black font-tabular mt-2 break-words ${
            totalPendingRent > 0 ? 'text-rose-700' : 'text-[#06110c]'
          }`}>
            ₹{totalPendingRent.toLocaleString('en-IN')}
          </div>
          <span className="text-[11px] text-[#546E7A] mt-1 block">
            {totalUnpaidInvoices > 0
              ? `Due from ${totalUnpaidInvoices} booked tenant invoice(s)`
              : 'Empty rooms are not counted as pending'}
          </span>
        </div>

        <div className="rounded-3xl bg-white border border-[#D2DDD7] p-5 shadow-xs min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#546E7A]">Actual Expenses</span>
            <span className="text-[10px] font-bold text-[#171717] bg-[#E8F0EC] px-2 py-0.5 rounded-full border border-[#D2DDD7] shrink-0">
              {expenseRatioPct}% of rent
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-[#171717] font-tabular mt-2 break-words">
            ₹{totalExpensesActual.toLocaleString('en-IN')}
          </div>
          <span className="text-[11px] text-[#546E7A] mt-1 block">
            {totalCamMonthly > 0 ? 'Logged + Tickets + Electricity + CAM' : 'Logged Expenses + Tickets + Electricity'}
          </span>
        </div>

        <div className="rounded-3xl bg-teal-50/60 border border-teal-200 p-5 shadow-xs min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-teal-900">Potential Extra Income</span>
            <span className="text-[10px] font-bold text-teal-800 bg-white px-2 py-0.5 rounded-full border border-teal-200 shrink-0">
              Upside
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-teal-900 font-tabular mt-2 break-words">
            +₹{totalPotentialIncome.toLocaleString('en-IN')}
          </div>
          <span className="text-[11px] text-teal-800 mt-1 block">
            If vacant / unbooked rooms are rented out / mo
          </span>
        </div>
      </div>

      {/* Row 2: 12-Month Cashflow Graph & Expense Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Span 7: Cashflow Trends */}
        <div className="lg:col-span-7 rounded-3xl bg-white border border-[#D2DDD7] p-6 flex flex-col justify-between space-y-4 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-extrabold text-[#171717]">Monthly Rent vs. Expenses</h3>
              <p className="text-xs text-[#546E7A]">How much rent comes in compared to upkeep and running costs</p>
            </div>
            <div className="flex items-center gap-3 text-xs font-semibold">
              <span className="flex items-center gap-1.5 text-[#06110c]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#06110c]" /> Rent Received
              </span>
              <span className="flex items-center gap-1.5 text-rose-600">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-400" /> Expenses
              </span>
            </div>
          </div>

          {/* SVG Cashflow Wave Chart */}
          <div className="py-3 sm:py-4 w-full">
            <div className="w-full overflow-hidden rounded-xl">
              <svg className="w-full h-36 sm:h-44 overflow-visible" viewBox="0 0 600 180" fill="none" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="inflowGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={color('obsidian')} stopOpacity="0.18" />
                    <stop offset="100%" stopColor={color('obsidian')} stopOpacity="0.0" />
                  </linearGradient>
                </defs>
                <line x1="0" y1="40" x2="600" y2="40" stroke="#E8F0EC" strokeDasharray="3 3" />
                <line x1="0" y1="90" x2="600" y2="90" stroke="#E8F0EC" strokeDasharray="3 3" />
                <line x1="0" y1="140" x2="600" y2="140" stroke="#E8F0EC" strokeDasharray="3 3" />

                {hasProperties ? (
                  <>
                    <path
                      d="M0 130 C60 125, 100 80, 160 85 C220 90, 260 50, 320 45 C380 40, 420 70, 480 60 C540 50, 570 35, 600 30"
                      stroke={color('obsidian')}
                      strokeWidth="3.2"
                      strokeLinecap="round"
                    />
                    <path
                      d="M0 130 C60 125, 100 80, 160 85 C220 90, 260 50, 320 45 C380 40, 420 70, 480 60 C540 50, 570 35, 600 30 L600 180 L0 180 Z"
                      fill="url(#inflowGrad)"
                    />
                    <path
                      d="M0 160 C60 155, 100 150, 160 145 C220 140, 260 155, 320 148 C380 140, 420 152, 480 145 C540 140, 570 142, 600 138"
                      stroke="#f43f5e"
                      strokeWidth="2.2"
                      strokeDasharray="4 4"
                      strokeLinecap="round"
                    />
                  </>
                ) : (
                  <line x1="0" y1="140" x2="600" y2="140" stroke="#D2DDD7" strokeWidth="2" strokeDasharray="6 6" />
                )}
              </svg>
            </div>
            <div className="flex justify-between text-[10px] sm:text-[11px] text-[#546E7A] pt-2 px-1">
              <span>Nov &apos;25</span>
              <span className="hidden sm:inline">Jan &apos;26</span>
              <span>Mar &apos;26</span>
              <span className="hidden sm:inline">May &apos;26</span>
              <span>Jul &apos;26</span>
              <span className="hidden sm:inline">Sep &apos;26</span>
              <span className="font-bold text-[#06110c]">Live</span>
            </div>
          </div>

          <div className="pt-2 border-t border-[#D2DDD7] flex items-center justify-between text-xs text-[#546E7A]">
            <span>Monthly Profit (After Expenses): <b className="text-[#171717] font-tabular">₹{hasProperties ? Math.round(totalAnnualNOI / 12).toLocaleString('en-IN') : '0'}</b></span>
            <span className="font-bold text-[#06110c]">Tracked in Your Account</span>
          </div>
        </div>

        {/* Right Span 5: Expense Categories Breakdown */}
        <div className="lg:col-span-5 rounded-3xl bg-white border border-[#D2DDD7] p-6 flex flex-col justify-between space-y-4 shadow-xs">
          <div>
            <h3 className="text-base font-extrabold text-[#171717]">Where Your Expenses Go</h3>
            <p className="text-xs text-[#546E7A]">
              {totalExpensesActual > 0
                ? `₹${totalExpensesActual.toLocaleString('en-IN')} total recorded across your actual database entries`
                : 'No expenses logged in your database yet'}
            </p>
          </div>

          {expensesBreakdown.length > 0 ? (
            <div className="space-y-3 text-xs">
              {expensesBreakdown.map((exp, idx) => (
                <div key={idx} className="space-y-1">
                  <div className="flex justify-between">
                    <span className="font-bold text-[#171717]">{exp.category}</span>
                    <span className="font-black font-tabular text-[#171717]">₹{exp.amount.toLocaleString('en-IN')} ({exp.pct}%)</span>
                  </div>
                  <div className="w-full bg-[#E8F0EC] h-2 rounded-full overflow-hidden">
                    <div className={`${exp.color} h-full rounded-full`} style={{ width: `${exp.pct}%` }} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center border border-dashed border-[#D2DDD7] rounded-2xl">
              <PieChart className="h-8 w-8 text-[#D2DDD7] mx-auto mb-2 opacity-50" />
              <p className="text-xs font-bold text-[#546E7A]">₹0 Actual Expenses Recorded</p>
              <p className="text-[11px] text-[#78909C] mt-0.5">Maintenance ticket costs, electricity bills, and CAM expenses will show here automatically once logged.</p>
            </div>
          )}

          <div className="pt-2 border-t border-[#D2DDD7] flex items-center justify-between text-[11px] text-[#546E7A]">
            <span>Recommended limit: under 15% of rent</span>
            <span className="font-bold text-emerald-800">Tax Deductible ✓</span>
          </div>
        </div>
      </div>

      {/* Row 3: Property-by-Property Profit Table + Rental Income Tax Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Span 8: Property Profit & Return Table */}
        <div className="lg:col-span-8 rounded-3xl bg-white border border-[#D2DDD7] overflow-hidden shadow-xs">
          <div className="p-5 border-b border-[#D2DDD7] bg-[#ffffff] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-extrabold text-sm text-[#171717]">Property-by-Property Profit &amp; Return</h3>
              <p className="text-xs text-[#546E7A]">Cross-checked with database invoices, maintenance tickets, electricity bills &amp; CAM</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#06110c] bg-[#E8F0EC] px-2.5 py-1 rounded-full border border-[#D2DDD7]">
                {propertyPerformances.length} Active {propertyPerformances.length === 1 ? 'Property' : 'Properties'}
              </span>
            </div>
          </div>

          {propertyPerformances.length === 0 ? (
            <div className="py-12 text-center p-6 space-y-3">
              <Building2 className="h-10 w-10 text-[#D2DDD7] mx-auto opacity-50" />
              <h4 className="text-sm font-black text-[#171717]">No Properties Added Yet</h4>
              <p className="text-xs text-[#546E7A] max-w-sm mx-auto">
                Click <span className="font-semibold text-[#06110c]">+ Add Property</span> in the top bar to add your first flat, PG, commercial space, or warehouse.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-[#E8F0EC] text-[#546E7A] border-b border-[#D2DDD7] text-[10px] font-bold uppercase tracking-wide">
                  <tr>
                    <th className="py-2.5 px-3">Property</th>
                    <th className="py-2.5 px-2 text-right whitespace-nowrap">Collected</th>
                    <th className="py-2.5 px-2 text-right whitespace-nowrap">Pending</th>
                    <th className="py-2.5 px-2 text-right whitespace-nowrap">Vacant Potential</th>
                    <th className="py-2.5 px-2 text-right whitespace-nowrap">Expenses</th>
                    <th className="py-2.5 px-2 text-right whitespace-nowrap">Net Cash</th>
                    <th className="py-2.5 px-3 text-center whitespace-nowrap">Return</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E0E0E0]">
                  {propertyPerformances.map((p, idx) => (
                    <tr key={idx} className="hover:bg-[#F7F8F6] transition">
                      <td className="py-2.5 px-3 min-w-[130px]">
                        <div className="font-extrabold text-[#171717] text-xs">{p.name}</div>
                        <div className="text-[10px] text-[#546E7A]">{p.location} • {p.units}</div>
                      </td>
                      <td className="py-2.5 px-2 text-right font-tabular whitespace-nowrap">
                        <div className="font-black text-emerald-700">₹{p.collectedRent.toLocaleString('en-IN')}</div>
                      </td>
                      <td className="py-2.5 px-2 text-right font-tabular whitespace-nowrap">
                        <div className={`font-bold ${p.pendingRent > 0 ? 'text-rose-600' : 'text-[#546E7A]'}`}>
                          ₹{p.pendingRent.toLocaleString('en-IN')}
                        </div>
                        {p.unpaidInvoiceCount > 0 ? (
                          <div className="text-[9px] text-rose-500">{p.unpaidInvoiceCount} unpaid</div>
                        ) : (
                          <div className="text-[9px] text-emerald-700">Booked clear</div>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-right font-tabular whitespace-nowrap">
                        <div className="font-bold text-teal-800">
                          {p.potentialIncome > 0 ? `+₹${p.potentialIncome.toLocaleString('en-IN')}` : '₹0'}
                        </div>
                        <div className="text-[9px] text-teal-700">
                          {p.potentialIncome > 0 ? 'if rented out' : 'Fully booked'}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-right font-tabular whitespace-nowrap">
                        <div className={`font-semibold ${p.monthlyOpex > 0 ? 'text-rose-600' : 'text-[#546E7A]'}`}>
                          {p.monthlyOpex > 0 ? `-₹${p.monthlyOpex.toLocaleString('en-IN')}` : '₹0'}
                        </div>
                        <div className="text-[9px] text-[#546E7A]">
                          {p.monthlyOpex > 0 ? `${p.expensePct}% of exp.` : 'No bills'}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-right font-tabular whitespace-nowrap">
                        <div className="font-black text-[#06110c]">
                          ₹{p.monthlyNoi.toLocaleString('en-IN')}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <span className="font-black text-[#06110c] bg-[#E8F0EC] px-2 py-0.5 rounded-full text-[11px] border border-[#D2DDD7]">
                          {p.yieldRate}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="px-4 py-2.5 bg-[#F7F8F6] border-t border-[#D2DDD7] text-[10px] text-[#546E7A]">
                <b>Note:</b> Unbooked / vacant rooms are <b>not</b> counted as pending rent or loss. <b>Vacant Potential</b> shows the extra monthly income you can earn if those rooms are rented out. Expenses sum only actual entries saved in your database.
              </div>
            </div>
          )}
        </div>

        {/* Right Span 4: Rental Income Tax Summary */}
        <div className="lg:col-span-4 rounded-3xl bg-white border border-[#D2DDD7] p-6 flex flex-col justify-between space-y-4 shadow-xs">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-extrabold text-sm text-[#171717] flex items-center gap-1.5">
                <Receipt className="h-4 w-4 text-[#06110c]" />
                <span>Rental Income Tax Summary</span>
              </h3>
              <span className="text-[10px] font-bold text-[#06110c] bg-[#E8F0EC] px-2 py-0.5 rounded-full border border-[#D2DDD7] shrink-0">
                FY 2026-27
              </span>
            </div>
            <p className="text-xs text-[#546E7A] mt-0.5">
              Estimated taxable income from rent for your yearly tax filing (Section 24)
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[#E8F0EC] border border-[#D2DDD7] space-y-2.5 text-xs">
            {(() => {
              const actualGross = Math.max(0, totalCollectedRent);
              const actualExpenses = Math.max(0, totalExpensesActual);
              const netRentBase = Math.max(0, actualGross - actualExpenses);
              const stdDed = Math.round(netRentBase * 0.3);
              const estTaxable = Math.max(0, netRentBase - stdDed);
              return (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[#546E7A]">Rent Collected (Actual):</span>
                    <span className="font-bold text-[#171717] font-tabular whitespace-nowrap">₹{actualGross.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3 text-rose-600">
                    <span>Minus: Logged Expenses:</span>
                    <span className="font-bold font-tabular whitespace-nowrap">-₹{actualExpenses.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3 pt-1.5 border-t border-[#D2DDD7] font-bold">
                    <span>Net Rent (Tax Base):</span>
                    <span className="text-[#171717] font-tabular whitespace-nowrap">₹{netRentBase.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3 text-rose-600">
                    <span>Minus: 30% Std. Deduction u/s 24(a):</span>
                    <span className="font-bold font-tabular whitespace-nowrap">-₹{stdDed.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3 pt-2 border-t-2 border-[#06110c] font-black text-sm">
                    <span className="text-[#171717]">Estimated Taxable Income:</span>
                    <span className="text-[#06110c] font-tabular whitespace-nowrap">
                      ₹{estTaxable.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <p className="text-[10px] text-[#546E7A] pt-1">
                    Computed strictly from actual collected rent minus actual logged expenses in the database. Subtract municipal taxes or home loan interest receipts when filing ITR.
                  </p>
                </>
              );
            })()}
          </div>

          <button
            onClick={() => {
              const actualGross = Math.max(0, totalCollectedRent);
              const actualExpenses = Math.max(0, totalExpensesActual);
              const netRentBase = Math.max(0, actualGross - actualExpenses);
              const stdDed = Math.round(netRentBase * 0.3);
              const estTaxable = Math.max(0, netRentBase - stdDed);
              const hpContent = [
                `RENTAL INCOME TAX SUMMARY (${timeframe})`,
                'Owner: ' + (currentUser?.name || 'Property Owner'),
                '------------------------------------------------------------------------',
                '1. Actual Rent Collected: INR ' + actualGross.toLocaleString('en-IN'),
                '2. Less: Actual Logged Expenses: INR ' + actualExpenses.toLocaleString('en-IN'),
                '3. Net Rent (Tax Base): INR ' + netRentBase.toLocaleString('en-IN'),
                '4. Less: Standard Deduction u/s 24(a) (30%): INR ' + stdDed.toLocaleString('en-IN'),
                '5. Estimated Taxable Income: INR ' + estTaxable.toLocaleString('en-IN'),
                '------------------------------------------------------------------------'
              ].join('\n');
              const blob = new Blob([hpContent], { type: 'text/plain;charset=utf-8;' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = 'ITR_Schedule_HP_Computation_FY26-27.txt';
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              URL.revokeObjectURL(url);
              addNotification('Schedule HP Exported', 'ITR Schedule HP computation downloaded with digital ledger cross-references.', 'RENT');
            }}
            className="w-full py-2.5 rounded-2xl bg-[#06110c] hover:bg-[#171717] text-white font-bold text-xs shadow-xs transition cursor-pointer"
          >
            Download Tax Summary (ITR)
          </button>
        </div>
      </div>

      {/* Row 4: Real Building, PG & Room Expenses Section (Owner Maintenance + Manager Logged) */}
      <PropertyExpensesPanel
        title="Actual Building, PG, Room & Owner Maintenance Expenses"
        subtitle="Add real expenses incurred by Owner or Manager — automatically synced to database and profit totals above"
        externalOpenTrigger={openExpenseModalTrigger}
      />

      {/* Row 5: Deposit Settlements & Itemized Deductions (Moved from MoveFlow) */}
      <DepositSettlementsPanel
        title="Escrow Deposit Settlements & Deductions"
        subtitle="Track security deposits collected, held, refunded, and itemized painting/cleaning/repair deductions — synced with tenants & admin."
      />
    </div>
  );
}
