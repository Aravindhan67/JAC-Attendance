import React, { useState, useEffect } from 'react';
import api from '../api/client';
import StatusBadge from '../components/StatusBadge';
import {
  AnalyticsPanel,
  DonutChartCard,
  HorizontalBarCard,
  CHART_COLORS,
} from '../components/AnalyticsCharts';
import {
  CalendarOff,
  Check,
  X,
  MessageSquare,
  AlertCircle,
  CheckCircle2,
  Filter,
} from 'lucide-react';

export default function AdminLeaves() {
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('pending');
  const [toast, setToast] = useState(null);

  // Review modal state
  const [reviewingLeave, setReviewingLeave] = useState(null); // leave object
  const [decision, setDecision] = useState('approved'); // 'approved' | 'rejected'
  const [adminRemarks, setAdminRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [selectedLeaveIds, setSelectedLeaveIds] = useState([]);
  const [bulkProcessing, setBulkProcessing] = useState(false);

  const fetchLeaves = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/leaves/all?status=${statusFilter}`);
      if (res.data.success) {
        setLeaves(res.data.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeaves();
  }, [statusFilter]);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const handleOpenReview = (leave, action) => {
    setReviewingLeave(leave);
    setDecision(action);
    setAdminRemarks('');
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!reviewingLeave) return;

    setSubmitting(true);
    try {
      const res = await api.put(`/leaves/${reviewingLeave._id}/review`, {
        status: decision,
        adminRemarks,
      });

      if (res.data.success) {
        showToast(`Leave request ${decision} successfully`);
        setReviewingLeave(null);
        fetchLeaves();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update leave', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Toast Notification */}
      {toast && (
        <div
          className={`p-4 rounded-xl flex items-center justify-between text-xs font-semibold shadow-lg transition-all animate-in slide-in-from-top-4 ${
            toast.type === 'error'
              ? 'bg-rose-600 text-white shadow-rose-200'
              : 'bg-emerald-600 text-white shadow-emerald-200'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{toast.message}</span>
          </div>
          <button onClick={() => setToast(null)} className="opacity-80 hover:opacity-100 text-base">✕</button>
        </div>
      )}

      {/* Header & Filter Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[#09090B] tracking-tight">Leave Approvals</h1>
          <p className="text-xs text-[#52525B] mt-0.5 font-medium">
            Review employee time-off requests, check balance, and approve or reject
          </p>
        </div>

        {/* Status Filter Tabs */}
        <div className="flex items-center gap-1 bg-[#FFFFFF] p-1.5 rounded-2xl border border-[#E4E4E7] shadow-warm-sm w-full sm:w-auto overflow-x-auto">
          {['pending', 'approved', 'rejected', 'all'].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`flex-1 sm:flex-none px-3.5 py-1.5 rounded-xl text-xs font-bold capitalize transition-all whitespace-nowrap ${
                statusFilter === tab
                  ? 'bg-[#09090B] text-[#FFFFFF] shadow-warm-sm'
                  : 'text-[#52525B] hover:text-[#09090B] hover:bg-[#F4F4F5]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Monthly Policy Info Strip */}
      <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#52525B] bg-[#FFFFFF] border border-[#E4E4E7] px-4 py-3 rounded-2xl shadow-warm-sm">
        <span className="text-[#09090B] font-black uppercase tracking-wider text-[10px]">Monthly Policy Quotas:</span>
        <span className="bg-[#F4F4F5] text-[#09090B] border border-[#E4E4E7] px-2.5 py-0.5 rounded-lg font-bold">Casual: 1 day/mo</span>
        <span className="bg-[#F4F4F5] text-[#09090B] border border-[#E4E4E7] px-2.5 py-0.5 rounded-lg font-bold">Sick: 2 days/mo</span>
        <span className="bg-[#F4F4F5] text-[#09090B] border border-[#E4E4E7] px-2.5 py-0.5 rounded-lg font-bold">Emergency: 1 day/mo</span>
        <span className="text-[#71717A] text-[10px] ml-auto">All quotas automatically refresh on the 1st of every month</span>
      </div>

      {/* Leave Analysis Graphs */}
      {leaves.length > 0 && (() => {
        const statusCounts = {
          pending: leaves.filter((l) => l.status === 'pending').length,
          approved: leaves.filter((l) => l.status === 'approved').length,
          rejected: leaves.filter((l) => l.status === 'rejected').length,
        };
        const typeMap = {};
        const deptMap = {};
        leaves.forEach((l) => {
          const t = l.leaveType || 'Other';
          typeMap[t] = (typeMap[t] || 0) + 1;
          const d = l.user?.department || 'General';
          deptMap[d] = (deptMap[d] || 0) + 1;
        });
        const typeData = Object.entries(typeMap)
          .map(([label, value]) => ({ label, value, color: CHART_COLORS.ink }))
          .sort((a, b) => b.value - a.value);
        const deptData = Object.entries(deptMap)
          .map(([label, value]) => ({ label, value, color: CHART_COLORS.zinc700 }))
          .sort((a, b) => b.value - a.value)
          .slice(0, 5);

        return (
          <AnalyticsPanel
            title="Leave Analysis Graphs"
            subtitle={`Visual summary of ${leaves.length} leave requests (${statusFilter})`}
          >
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <DonutChartCard
                title="Leave Status Split"
                subtitle="Approval distribution"
                centerLabel="Requests"
                data={[
                  { label: 'Pending', value: statusCounts.pending, color: CHART_COLORS.amber },
                  { label: 'Approved', value: statusCounts.approved, color: CHART_COLORS.emerald },
                  { label: 'Rejected', value: statusCounts.rejected, color: CHART_COLORS.rose },
                ]}
              />
              <HorizontalBarCard
                title="Requests by Leave Type"
                subtitle="Casual, Sick, Emergency & others"
                data={typeData}
              />
              <HorizontalBarCard
                title="Requests by Department"
                subtitle="Top departments requesting time off"
                data={deptData}
              />
            </div>
          </AnalyticsPanel>
        );
      })()}

      {/* Bulk Actions for Pending Leaves */}
      {statusFilter === 'pending' && leaves.length > 0 && (
        <div className="bg-white border border-zinc-200 rounded-2xl px-4 py-3 shadow-warm-sm flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-zinc-800">
            <input
              type="checkbox"
              checked={selectedLeaveIds.length === leaves.length}
              onChange={(e) => {
                if (e.target.checked) setSelectedLeaveIds(leaves.map((l) => l._id));
                else setSelectedLeaveIds([]);
              }}
              className="rounded border-zinc-300"
            />
            <span>
              {selectedLeaveIds.length > 0
                ? `${selectedLeaveIds.length} leave request(s) selected`
                : 'Select all pending leaves for bulk review'}
            </span>
          </div>
          {selectedLeaveIds.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={bulkProcessing}
                onClick={async () => {
                  setBulkProcessing(true);
                  try {
                    const res = await api.post('/leaves/bulk-review', {
                      ids: selectedLeaveIds,
                      status: 'approved',
                    });
                    if (res.data.success) {
                      showToast(res.data.message);
                      setSelectedLeaveIds([]);
                      fetchLeaves();
                    }
                  } catch (err) {
                    showToast('Bulk approve failed', 'error');
                  } finally {
                    setBulkProcessing(false);
                  }
                }}
                className="px-3 py-1.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-bold disabled:opacity-50"
              >
                Approve Selected ({selectedLeaveIds.length})
              </button>
              <button
                type="button"
                disabled={bulkProcessing}
                onClick={async () => {
                  setBulkProcessing(true);
                  try {
                    const res = await api.post('/leaves/bulk-review', {
                      ids: selectedLeaveIds,
                      status: 'rejected',
                    });
                    if (res.data.success) {
                      showToast(res.data.message);
                      setSelectedLeaveIds([]);
                      fetchLeaves();
                    }
                  } catch (err) {
                    showToast('Bulk reject failed', 'error');
                  } finally {
                    setBulkProcessing(false);
                  }
                }}
                className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50"
              >
                Reject Selected ({selectedLeaveIds.length})
              </button>
            </div>
          )}
        </div>
      )}

      {/* Leave Requests: Mobile Card View + Desktop Table */}
      <div className="bg-[#FFFFFF] rounded-3xl border border-[#E4E4E7] shadow-warm-sm overflow-hidden">
        {/* Mobile Card List */}
        <div className="md:hidden divide-y divide-[#E4E4E7]/70">
          {loading ? (
            <div className="py-12 px-4 text-center text-xs text-[#71717A]">
              Loading leave requests...
            </div>
          ) : leaves.length === 0 ? (
            <div className="py-12 px-4 text-center text-xs text-[#71717A]">
              No {statusFilter !== 'all' ? statusFilter : ''} leave requests found.
            </div>
          ) : (
            leaves.map((l) => (
              <div key={l._id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    {l.status === 'pending' && (
                      <input
                        type="checkbox"
                        checked={selectedLeaveIds.includes(l._id)}
                        onChange={(e) => {
                          if (e.target.checked) setSelectedLeaveIds((prev) => [...prev, l._id]);
                          else setSelectedLeaveIds((prev) => prev.filter((id) => id !== l._id));
                        }}
                        className="mt-1 rounded border-zinc-300"
                      />
                    )}
                    <div>
                      <div className="text-sm font-black text-[#09090B]">{l.user?.name || 'Unknown'}</div>
                      <div className="text-[11px] text-[#52525B]">
                        {l.user?.employeeId} • {l.user?.department}
                      </div>
                    </div>
                  </div>
                  <StatusBadge status={l.status} />
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-[#09090B] bg-[#F4F4F5] px-2.5 py-0.5 rounded-lg border border-[#E4E4E7]">
                    {l.leaveType}
                  </span>
                  <span className="text-[11px] font-mono text-[#52525B]">
                    {new Date(l.startDate).toLocaleDateString()} — {new Date(l.endDate).toLocaleDateString()} ({l.totalDays}{' '}
                    {l.totalDays === 1 ? 'day' : 'days'})
                  </span>
                </div>

                <p className="text-xs text-[#52525B] leading-relaxed">{l.reason}</p>

                {l.status === 'pending' ? (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleOpenReview(l, 'approved')}
                      className="flex-1 bg-[#09090B] hover:bg-[#27272A] text-[#FFFFFF] font-bold text-xs py-2 rounded-xl flex items-center justify-center gap-1.5 shadow-warm-sm border border-[#18181B] active:scale-95"
                    >
                      <Check className="w-3.5 h-3.5 text-[#A1A1AA]" />
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenReview(l, 'rejected')}
                      className="flex-1 bg-[#F8ECE9] hover:bg-[#F2D7D2] text-[#8A2418] border border-[#E9C3BC] font-bold text-xs py-2 rounded-xl flex items-center justify-center gap-1.5 active:scale-95"
                    >
                      <X className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </div>
                ) : (
                  <div className="text-[11px] text-[#71717A] italic">
                    Reviewed by {l.reviewedBy?.name || 'Admin'}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F4F5]/70 text-[#52525B] uppercase tracking-wider text-[10px] font-bold border-b border-[#E4E4E7]">
              <tr>
                <th className="py-3.5 px-6">Employee</th>
                <th className="py-3.5 px-4">Leave Type</th>
                <th className="py-3.5 px-4">Dates</th>
                <th className="py-3.5 px-4">Days</th>
                <th className="py-3.5 px-6">Reason</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E4E7]/60">
              {loading ? (
                <tr>
                  <td colSpan="7" className="py-12 text-center text-[#71717A]">
                    Loading leave requests...
                  </td>
                </tr>
              ) : leaves.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-12 text-center text-[#71717A]">
                    No {statusFilter !== 'all' ? statusFilter : ''} leave requests found.
                  </td>
                </tr>
              ) : (
                leaves.map((l) => (
                  <tr key={l._id} className="hover:bg-[#F4F4F5]/40 transition-colors">
                    <td className="py-4 px-6">
                      <div className="font-bold text-[#09090B]">{l.user?.name || 'Unknown'}</div>
                      <div className="text-[11px] text-[#52525B]">
                        {l.user?.employeeId} • {l.user?.department}
                      </div>
                    </td>
                    <td className="py-4 px-4 font-semibold text-[#09090B]">
                      {l.leaveType}
                    </td>
                    <td className="py-4 px-4 text-[#52525B] font-mono text-[11px]">
                      {new Date(l.startDate).toLocaleDateString()} — {new Date(l.endDate).toLocaleDateString()}
                    </td>
                    <td className="py-4 px-4 font-bold text-[#09090B]">
                      {l.totalDays} {l.totalDays === 1 ? 'day' : 'days'}
                    </td>
                    <td className="py-4 px-6 text-[#52525B] max-w-xs truncate">
                      {l.reason}
                    </td>
                    <td className="py-4 px-4">
                      <StatusBadge status={l.status} />
                    </td>
                    <td className="py-4 px-6 text-right">
                      {l.status === 'pending' ? (
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenReview(l, 'approved')}
                            className="bg-[#09090B] hover:bg-[#27272A] text-[#FFFFFF] font-bold text-[11px] px-3.5 py-1.5 rounded-xl flex items-center gap-1 shadow-warm-sm transition-all active:scale-95 border border-[#18181B]"
                          >
                            <Check className="w-3.5 h-3.5 text-[#A1A1AA]" />
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenReview(l, 'rejected')}
                            className="bg-[#F8ECE9] hover:bg-[#F2D7D2] text-[#8A2418] border border-[#E9C3BC] font-bold text-[11px] px-3.5 py-1.5 rounded-xl flex items-center gap-1 transition-all active:scale-95"
                          >
                            <X className="w-3.5 h-3.5" />
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-[#71717A] italic">
                          Reviewed by {l.reviewedBy?.name || 'Admin'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Review Modal */}
      {reviewingLeave && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#09090B]/50 backdrop-blur-sm p-4">
          <div className="bg-[#FFFFFF] rounded-3xl shadow-2xl max-w-md w-full overflow-hidden border border-[#E4E4E7] animate-in fade-in zoom-in-95 duration-200">
            
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E4E4E7] bg-[#FFFFFF]">
              <h3 className="text-base font-bold text-[#09090B]">
                {decision === 'approved' ? 'Approve' : 'Reject'} Leave Request
              </h3>
              <button
                onClick={() => setReviewingLeave(null)}
                className="text-[#71717A] hover:text-[#09090B] p-1.5 rounded-lg hover:bg-[#F4F4F5] transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitReview} className="p-6 space-y-4">
              <div className="p-3.5 bg-[#F4F4F5] rounded-2xl text-xs space-y-1.5 border border-[#E4E4E7]">
                <div>
                  <span className="font-semibold text-[#52525B]">Employee: </span>
                  <span className="font-bold text-[#09090B]">{reviewingLeave.user?.name} ({reviewingLeave.user?.employeeId})</span>
                </div>
                <div>
                  <span className="font-semibold text-[#52525B]">Dates: </span>
                  <span className="font-mono text-[#09090B]">{new Date(reviewingLeave.startDate).toLocaleDateString()} to{' '}
                  {new Date(reviewingLeave.endDate).toLocaleDateString()} ({reviewingLeave.totalDays} days)</span>
                </div>
                <div>
                  <span className="font-semibold text-[#52525B]">Reason: </span>
                  <span className="text-[#09090B]">{reviewingLeave.reason}</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#52525B] mb-1">
                  Admin Remarks / Feedback
                </label>
                <textarea
                  rows={3}
                  value={adminRemarks}
                  onChange={(e) => setAdminRemarks(e.target.value)}
                  placeholder="e.g. Approved. Please ensure handover to team lead..."
                  className="w-full text-xs px-3.5 py-2.5 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl text-[#09090B] placeholder-[#71717A] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#18181B]"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setReviewingLeave(null)}
                  className="px-4 py-2 text-xs font-semibold text-[#52525B] hover:text-[#09090B] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`font-bold text-xs px-5 py-2.5 rounded-xl shadow-warm-sm text-white transition-all active:scale-95 ${
                    decision === 'approved'
                      ? 'bg-[#09090B] hover:bg-[#27272A] border border-[#18181B]'
                      : 'bg-[#18181B] hover:bg-[#27272A] border border-[#27272A]'
                  }`}
                >
                  {submitting
                    ? 'Processing...'
                    : decision === 'approved'
                    ? 'Confirm Approval'
                    : 'Confirm Rejection'}
                </button>
              </div>
            </form>

          </div>
        </div>
      )}

    </div>
  );
}

