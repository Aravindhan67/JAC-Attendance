import React from 'react';
import { X, Printer, Building2, Calendar, CheckCircle2 } from 'lucide-react';

export default function PayslipModal({ isOpen, onClose, data, month }) {
  if (!isOpen || !data) return null;

  const formatCurrency = (val) => {
    const num = Number(val) || 0;
    return `₹${num.toLocaleString('en-IN')}`;
  };

  const monthLabel = (() => {
    if (!month) return '';
    const [y, m] = month.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  })();

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-2xl w-full border border-zinc-200 shadow-2xl overflow-hidden my-auto">
        {/* Top Modal Controls (hidden on print) */}
        <div className="px-6 py-4 bg-zinc-950 text-white flex items-center justify-between print:hidden">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-zinc-300" />
            <span className="text-xs font-black uppercase tracking-wider">Monthly Payslip & Attendance Slip</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Payslip Body */}
        <div className="p-6 sm:p-8 space-y-6 bg-white text-zinc-950">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 pb-5">
            <div className="flex items-center gap-3">
              <img src="/logo.jpg" alt="JAC MediaLand" className="w-12 h-12 rounded-xl object-contain bg-zinc-950 p-1" />
              <div>
                <h2 className="text-lg font-black tracking-tight text-zinc-950">JAC MediaLand — Dream Zone</h2>
                <p className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">
                  Workforce Operations & Payroll Statement
                </p>
              </div>
            </div>
            <div className="sm:text-right">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-zinc-100 border border-zinc-200 text-xs font-bold text-zinc-900">
                <Calendar className="w-3.5 h-3.5" />
                {monthLabel}
              </span>
            </div>
          </div>

          {/* Employee Details */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-zinc-50 border border-zinc-200 rounded-2xl p-4 text-xs">
            <div>
              <div className="text-[10px] font-bold uppercase text-zinc-400">Employee Name</div>
              <div className="font-black text-zinc-950 mt-0.5">{data.name}</div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-zinc-400">Employee ID</div>
              <div className="font-mono font-bold text-zinc-950 mt-0.5">{data.employeeId}</div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-zinc-400">Department</div>
              <div className="font-semibold text-zinc-800 mt-0.5">{data.department}</div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-zinc-400">Designation</div>
              <div className="font-semibold text-zinc-800 mt-0.5">{data.designation}</div>
            </div>
          </div>

          {/* Attendance Breakdown */}
          <div>
            <h3 className="text-[11px] font-black uppercase tracking-widest text-zinc-500 mb-2.5">
              Attendance & Hours Summary
            </h3>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
              <div className="p-2.5 rounded-xl border border-zinc-200 bg-white">
                <div className="text-[10px] font-bold text-zinc-400">Present</div>
                <div className="text-base font-black text-zinc-950">{data.presentDays}</div>
              </div>
              <div className="p-2.5 rounded-xl border border-zinc-200 bg-white">
                <div className="text-[10px] font-bold text-zinc-400">Late</div>
                <div className="text-base font-black text-amber-600">{data.lateDays}</div>
              </div>
              <div className="p-2.5 rounded-xl border border-zinc-200 bg-white">
                <div className="text-[10px] font-bold text-zinc-400">Half-Days</div>
                <div className="text-base font-black text-zinc-950">{data.halfDays}</div>
              </div>
              <div className="p-2.5 rounded-xl border border-zinc-200 bg-white">
                <div className="text-[10px] font-bold text-zinc-400">Paid Leave</div>
                <div className="text-base font-black text-emerald-700">{data.paidLeaveDays}</div>
              </div>
              <div className="p-2.5 rounded-xl border border-zinc-200 bg-white">
                <div className="text-[10px] font-bold text-zinc-400">Holidays</div>
                <div className="text-base font-black text-zinc-950">{data.holidaysCount}</div>
              </div>
              <div className="p-2.5 rounded-xl border border-zinc-200 bg-zinc-950 text-white">
                <div className="text-[10px] font-bold text-zinc-400">Payable Days</div>
                <div className="text-base font-black">{data.payableDays}</div>
              </div>
            </div>
          </div>

          {/* Earnings & Deductions */}
          <div className="border border-zinc-200 rounded-2xl overflow-hidden">
            <div className="bg-zinc-50 px-4 py-2.5 border-b border-zinc-200 flex justify-between text-[11px] font-black uppercase tracking-wider text-zinc-600">
              <span>Pay Component</span>
              <span>Amount</span>
            </div>
            <div className="divide-y divide-zinc-100 text-xs">
              <div className="px-4 py-3 flex justify-between">
                <span className="font-semibold text-zinc-700">Monthly Base Salary</span>
                <span className="font-bold text-zinc-950 font-mono">
                  {data.monthlySalary > 0 ? formatCurrency(data.monthlySalary) : 'Not Configured'}
                </span>
              </div>
              <div className="px-4 py-3 flex justify-between">
                <span className="font-semibold text-zinc-700">Per-Day Rate</span>
                <span className="font-bold text-zinc-700 font-mono">
                  {data.perDayRate > 0 ? formatCurrency(data.perDayRate) : '—'}
                </span>
              </div>
              <div className="px-4 py-3 flex justify-between">
                <span className="font-semibold text-zinc-700">Total Logged Hours / Overtime</span>
                <span className="font-bold text-zinc-800 font-mono">
                  {data.totalHours}h ({data.overtimeHours}h OT)
                </span>
              </div>
              <div className="px-4 py-3 flex justify-between text-rose-600">
                <span className="font-semibold">Unpaid / Absence Deductions</span>
                <span className="font-bold font-mono">
                  {data.deductions > 0 ? `- ${formatCurrency(data.deductions)}` : '₹0'}
                </span>
              </div>
              <div className="px-4 py-3.5 bg-zinc-950 text-white flex justify-between items-center">
                <span className="font-black uppercase tracking-wider text-xs flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  Estimated Net Payable
                </span>
                <span className="text-lg font-black font-mono">
                  {data.monthlySalary > 0 ? formatCurrency(data.netPayable) : `${data.payableDays} Days`}
                </span>
              </div>
            </div>
          </div>

          <p className="text-[10px] text-zinc-400 text-center">
            System-generated statement from JAC MediaLand — Dream Zone Workforce Portal.
          </p>
        </div>
      </div>
    </div>
  );
}
