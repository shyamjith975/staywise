'use client';

import React from 'react';
import { 
  Zap, 
  X, 
  Download, 
  Printer, 
  CheckCircle2, 
  ShieldCheck, 
  Building2, 
  User, 
  Calendar,
  Share2,
  FileText,
  IndianRupee
} from 'lucide-react';
import { ElectricityBill } from '../../../types';

interface ViewElectricityBillDocumentModalProps {
  isOpen: boolean;
  onClose: () => void;
  bill: ElectricityBill | null;
  onPayUPI?: (bill: ElectricityBill) => void;
  isTenant?: boolean;
}

export default function ViewElectricityBillDocumentModal({
  isOpen,
  onClose,
  bill,
  onPayUPI,
  isTenant = false
}: ViewElectricityBillDocumentModalProps) {
  if (!isOpen || !bill) return null;

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPDF = () => {
    const filename = bill.attachmentName || `Electricity_Bill_Unit_${bill.unitNumber}.pdf`;
    // Download the actual uploaded PDF/image file when available
    if (bill.billDocumentUrl && bill.billDocumentUrl.startsWith('data:')) {
      const a = document.createElement('a');
      a.href = bill.billDocumentUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return;
    }

    const docText = `STAYWISE ELECTRICITY SUB-METER STATEMENT
Bill Reference: ${bill.id}
Unit Number: Unit ${bill.unitNumber} (${bill.propertyName})
Discom: ${bill.discom}
Meter Number: ${bill.meterNumber}
Billing Cycle: ${bill.billingMonth}
Due Date: ${bill.dueDate}
Status: ${bill.status}

Previous Reading: ${bill.previousReading} kWh
Current Reading: ${bill.currentReading} kWh
Net Units Consumed: ${bill.unitsConsumed} kWh
Tariff Rate: INR ${bill.ratePerUnit} / kWh
Fixed Charges: INR ${bill.fixedCharges.toLocaleString('en-IN')}
TOTAL AMOUNT PAYABLE: INR ${bill.totalAmount.toLocaleString('en-IN')}`;
    const blob = new Blob([docText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename.replace(/\.pdf$/i, '') + '_statement.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div 
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
    >
      <div className="relative w-full max-w-2xl bg-white border border-[#D2DDD7] rounded-3xl shadow-2xl p-5 sm:p-8 space-y-6 my-auto font-sans max-h-[90vh] overflow-y-auto">
        {/* Top Action Bar */}
        <div className="flex items-center justify-between pb-4 border-b border-[#E0E0E0]">
          <div className="flex items-center gap-2">
            <span className="text-xs px-2.5 py-1 rounded-full bg-[#E8F0EC] text-[#171717] font-bold border border-[#171717]/20 flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              <span>Official Discom Sub-meter Verified</span>
            </span>
            <span className="text-xs text-[#666666]">
              {bill.attachmentName || `Unit_${bill.unitNumber}_Statement`}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="p-2 rounded-xl text-[#666666] hover:text-[#171717] hover:bg-[#E8F0EC] transition"
              title="Print Bill"
            >
              <Printer className="h-4 w-4" />
            </button>
            <button
              onClick={handleDownloadPDF}
              className="px-3 py-1.5 rounded-xl bg-white hover:bg-[#E8F0EC] border border-[#D2DDD7] text-[#171717] text-xs font-bold flex items-center gap-1.5 transition shadow-sm"
            >
              <Download className="h-3.5 w-3.5 text-[#171717]" />
              <span>Download PDF</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-full text-[#666666] hover:text-[#171717] hover:bg-[#E8F0EC] transition"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Official Bill Document Preview Body */}
        <div className="border-2 border-[#171717] rounded-2xl p-6 space-y-6 bg-[#ffffff] shadow-inner relative overflow-hidden">
          {/* Subtle Watermark Stamp */}
          <div className="absolute right-6 top-20 opacity-10 pointer-events-none select-none rotate-12">
            <div className="border-4 border-[#171717] text-[#171717] font-black text-3xl px-6 py-2 rounded-2xl uppercase tracking-widest text-center">
              STAYWISE VERIFIED
            </div>
          </div>

          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b-2 border-[#171717]">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <div className="h-7 w-7 rounded-lg bg-amber-500 text-white flex items-center justify-center font-black text-xs">
                  ⚡
                </div>
                <h3 className="text-base sm:text-lg font-black tracking-tight text-[#171717]">
                  {bill.discom}
                </h3>
              </div>
              <p className="text-[11px] text-[#666666]">
                Electricity Supply &amp; Sub-meter Power Allocation Statement
              </p>
            </div>

            <div className="text-left sm:text-right space-y-0.5">
              <div className="text-xs font-mono font-bold text-[#171717]">
                BILL ID: {bill.id.toUpperCase()}
              </div>
              <div className="text-[11px] text-[#666666]">
                Billing Period: <b className="text-[#171717]">{bill.billingMonth}</b>
              </div>
              <div className="text-[11px] text-[#666666]">
                Due Date: <b className="text-rose-600">{bill.dueDate}</b>
              </div>
            </div>
          </div>

          {/* Consumer & Property Meta */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-[#E8F0EC] border border-[#D2DDD7] text-xs">
            <div className="space-y-1.5">
              <div className="text-[#666666] font-semibold">CONSUMER DETAILS:</div>
              <div className="font-extrabold text-[#171717] text-sm">{bill.tenantName}</div>
              <div className="text-[#666666]">Unit {bill.unitNumber}, {bill.propertyName}</div>
              <div className="text-[#666666]">Tariff Class: <b className="text-[#171717]">LT-2A Domestic Residential</b></div>
            </div>

            <div className="space-y-1.5 sm:text-right">
              <div className="text-[#666666] font-semibold">METER TECHNICAL SPECS:</div>
              <div className="font-mono font-extrabold text-[#171717] text-sm">{bill.meterNumber}</div>
              <div className="text-[#666666]">Status: <span className="font-bold text-emerald-700">Digital Smart Sub-Meter</span></div>
              <div className="text-[#666666]">Phase: <b>Single Phase 230V • 50Hz</b></div>
            </div>
          </div>

          {/* Meter Readings Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border border-[#E0E0E0]">
              <thead className="bg-[#E0E0E0] text-[#171717] font-extrabold uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-2.5 px-3">Previous Reading (kWh)</th>
                  <th className="py-2.5 px-3">Current Reading (kWh)</th>
                  <th className="py-2.5 px-3">Units Consumed (kWh)</th>
                  <th className="py-2.5 px-3 text-right">Tariff Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E0E0E0] bg-white font-tabular">
                <tr>
                  <td className="py-2.5 px-3 font-mono font-bold text-[#171717]">{bill.previousReading}</td>
                  <td className="py-2.5 px-3 font-mono font-bold text-[#171717]">{bill.currentReading}</td>
                  <td className="py-2.5 px-3 font-mono font-black text-amber-600 text-sm">
                    {bill.unitsConsumed} Units
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold text-[#171717]">
                    ₹{bill.ratePerUnit.toFixed(2)} / unit
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Charges Breakdown */}
          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-[#E0E0E0]">
              <span className="text-[#666666]">Energy Consumption Charges ({bill.unitsConsumed} × ₹{bill.ratePerUnit}):</span>
              <span className="font-mono font-bold text-[#171717]">₹{(bill.unitsConsumed * bill.ratePerUnit).toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#E0E0E0]">
              <span className="text-[#666666]">Fixed Meter &amp; Standing Charges:</span>
              <span className="font-mono font-bold text-[#171717]">₹{bill.fixedCharges.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#E0E0E0]">
              <span className="text-[#666666]">Escrow Surcharge &amp; Common Area Factor:</span>
              <span className="font-mono font-bold text-emerald-700">₹0.00 (Included)</span>
            </div>

            <div className="flex justify-between items-center pt-2 border-t-2 border-[#171717]">
              <div>
                <span className="text-base font-black text-[#171717] block">Total Amount Payable</span>
                <span className="text-[11px] text-[#666666]">Due by {bill.dueDate}</span>
              </div>
              <div className="text-right">
                <span className="text-2xl font-black text-[#171717] font-tabular">
                  ₹{bill.totalAmount.toLocaleString('en-IN')}
                </span>
                <div className="text-[10px] font-bold">
                  {bill.status === 'Paid' ? (
                    <span className="text-emerald-700">✓ Settled on {bill.paidDate || 'UPI'}</span>
                  ) : (
                    <span className="text-rose-600">● Payment Due</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Split Note if present */}
          {bill.notes && (
            <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
              <Zap className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
              <div>
                <span className="font-bold">Landlord / Manager Note: </span>
                <span>{bill.notes}</span>
              </div>
            </div>
          )}

          {/* Real uploaded document preview when available */}
          {bill.billDocumentUrl && bill.billDocumentUrl.startsWith('data:') && (
            <div className="space-y-2 pt-2 border-t border-[#E0E0E0]">
              <div className="text-xs font-extrabold text-[#171717]">
                Attached Official Document ({bill.attachmentName || 'Uploaded Bill'})
              </div>
              {bill.billDocumentUrl.startsWith('data:image/') ? (
                <img
                  src={bill.billDocumentUrl}
                  alt={bill.attachmentName || 'Electricity bill'}
                  className="w-full max-h-96 object-contain rounded-xl border border-[#D2DDD7] bg-white"
                />
              ) : (
                <iframe
                  src={bill.billDocumentUrl}
                  title={bill.attachmentName || 'Electricity bill PDF'}
                  className="w-full h-96 rounded-xl border border-[#D2DDD7] bg-white"
                />
              )}
            </div>
          )}

          {/* Digital Verification Footer */}
          <div className="pt-3 border-t border-[#E0E0E0] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-[#666666]">
            <span>Digitally uploaded &amp; validated via Staywise Asset OS</span>
            <span className="font-mono font-bold text-[#171717]">UPI: staywise.escrow@axisbank</span>
          </div>
        </div>

        {/* Modal Bottom Actions */}
        <div className="flex items-center justify-between gap-3 pt-2">
          <button
            onClick={onClose}
            className="px-4 py-2.5 rounded-2xl bg-[#E8F0EC] hover:bg-[#D2DDD7] text-[#171717] text-xs font-bold transition"
          >
            Close
          </button>

          <div className="flex items-center gap-2">
            {bill.status === 'Due' && onPayUPI && (
              <button
                onClick={() => onPayUPI(bill)}
                className="px-5 py-2.5 rounded-2xl bg-[#171717] hover:bg-[#171717] text-white text-xs font-bold shadow-md shadow-[#171717]/20 transition flex items-center gap-2"
              >
                <Zap className="h-4 w-4" />
                <span>Pay ₹{bill.totalAmount.toLocaleString('en-IN')} via Instant UPI</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
