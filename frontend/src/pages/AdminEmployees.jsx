import React, { useState, useEffect } from 'react';
import api from '../api/client';
import StatusBadge from '../components/StatusBadge';
import IndividualReportModal from '../components/IndividualReportModal';
import ManualCheckInModal from '../components/ManualCheckInModal';
import {
  AnalyticsPanel,
  DonutChartCard,
  HorizontalBarCard,
  CHART_COLORS,
} from '../components/AnalyticsCharts';
import {
  Users,
  UserPlus,
  Search,
  Edit,
  Trash2,
  CheckCircle2,
  AlertCircle,
  X,
  Lock,
  Mail,
  Briefcase,
  Clock,
  FileSpreadsheet,
  Filter,
  UserCheck,
} from 'lucide-react';

export default function AdminEmployees() {
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState(null);
  const [toast, setToast] = useState(null);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reportModalData, setReportModalData] = useState({ isOpen: false, employee: null });
  const [manualModal, setManualModal] = useState({ isOpen: false, employee: null });

  // Form fields
  const [formData, setFormData] = useState({
    employeeId: '',
    name: '',
    email: '',
    personalEmail: '',
    password: '',
    department: 'Full Stack Development',
    designation: 'Full Stack Developer',
    role: 'employee',
    phone: '',
    shiftStartTime: '09:30',
    shiftEndTime: '18:30',
    monthlySalary: '',
    monthlyExceptionLimit: 3,
    casualLeaveLimit: 1,
    sickLeaveLimit: 2,
    emergencyLeaveLimit: 1,
  });

  const fetchEmployees = async (dept = departmentFilter) => {
    setLoading(true);
    try {
      let url = `/employees?search=${encodeURIComponent(search)}`;
      if (dept && dept !== 'All') {
        url += `&department=${encodeURIComponent(dept)}`;
      }
      const res = await api.get(url);
      if (res.data.success) {
        setEmployees(res.data.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEmployees();
  }, []);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const handleOpenCreate = () => {
    setEditingEmployee(null);
    setFormData({
      employeeId: `JAC-${Math.floor(100 + Math.random() * 900)}`,
      name: '',
      email: '',
      personalEmail: '',
      password: '',
      department: 'Full Stack Development',
      designation: 'Full Stack Developer',
      role: 'employee',
      phone: '',
      shiftStartTime: '09:30',
      shiftEndTime: '18:30',
      monthlySalary: '',
      monthlyExceptionLimit: 3,
      casualLeaveLimit: 1,
      sickLeaveLimit: 2,
      emergencyLeaveLimit: 1,
    });
    setFormError('');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (emp) => {
    setEditingEmployee(emp);
    setFormData({
      employeeId: emp.employeeId,
      name: emp.name,
      email: emp.email,
      personalEmail: emp.personalEmail || '',
      password: '', // blank if unchanged
      department: emp.department || 'Full Stack Development',
      designation: emp.designation || 'Full Stack Developer',
      role: emp.role || 'employee',
      phone: emp.phone || '',
      shiftStartTime: emp.shiftStartTime || '09:30',
      shiftEndTime: emp.shiftEndTime || '18:30',
      monthlySalary: emp.monthlySalary || '',
      monthlyExceptionLimit: emp.monthlyExceptionLimit ?? 3,
      casualLeaveLimit: emp.casualLeaveLimit ?? 1,
      sickLeaveLimit: emp.sickLeaveLimit ?? 2,
      emergencyLeaveLimit: emp.emergencyLeaveLimit ?? 1,
      status: emp.status || 'active',
    });
    setFormError('');
    setIsModalOpen(true);
  };

  const handleSubmitForm = async (e) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);

    try {
      if (editingEmployee) {
        const payload = { ...formData };
        if (!payload.password) delete payload.password;
        await api.put(`/employees/${editingEmployee._id}`, payload);
        showToast('Employee updated successfully');
      } else {
        if (!formData.password) {
          setFormError('Password is required for new employees');
          setSubmitting(false);
          return;
        }
        await api.post('/employees', formData);
        showToast('New employee registered successfully');
      }

      setIsModalOpen(false);
      fetchEmployees();
    } catch (err) {
      if (err.response?.status === 403) {
        setFormError(
          'Admin access required. Please log in with an Administrator account (e.g. JAC-001) to edit staff, or update your own Personal Gmail on your Profile page.'
        );
      } else {
        setFormError(err.response?.data?.message || 'Failed to save employee');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Are you sure you want to remove employee "${name}"?`)) {
      return;
    }
    try {
      await api.delete(`/employees/${id}`);
      showToast('Employee removed successfully');
      fetchEmployees();
    } catch (err) {
      showToast(err.response?.data?.message || 'Delete failed', 'error');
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

      {/* Header & Action Buttons */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[#09090B] tracking-tight">Staff Management</h1>
          <p className="text-xs text-[#52525B] mt-0.5 font-medium">
            Add team members, assign shift timings, and view individual attendance records
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap lg:flex-nowrap items-center gap-2.5 w-full lg:w-auto shrink-0">
          {/* Manual Attendance Check-In */}
          <button
            type="button"
            onClick={() => setManualModal({ isOpen: true, employee: null })}
            className="bg-[#FFFFFF] hover:bg-[#F4F4F5] text-[#09090B] text-xs font-bold px-3.5 py-2.5 rounded-xl shadow-warm-sm flex items-center justify-center gap-2 transition-all active:scale-95 border border-[#E4E4E7] whitespace-nowrap"
          >
            <UserCheck className="w-4 h-4 text-[#09090B] shrink-0" />
            Manual Check-In
          </button>

          {/* Individual Employee Attendance Viewer */}
          <button
            type="button"
            onClick={() => setReportModalData({ isOpen: true, employee: null })}
            className="bg-[#09090B] hover:bg-[#27272A] text-[#FFFFFF] text-xs font-bold px-3.5 py-2.5 rounded-xl shadow-warm-sm flex items-center justify-center gap-2 transition-all active:scale-95 border border-[#18181B] whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#A1A1AA] shrink-0" />
            Individual Attendance
          </button>

          {/* Add Employee Button */}
          <button
            type="button"
            onClick={handleOpenCreate}
            className="col-span-2 sm:col-span-1 bg-[#18181B] hover:bg-[#27272A] text-[#FFFFFF] text-xs font-bold px-4 py-2.5 rounded-xl shadow-warm-sm flex items-center justify-center gap-2 transition-all active:scale-95 border border-[#27272A] whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4 stroke-[2.5] shrink-0" />
            Add Employee
          </button>
        </div>
      </div>

      {/* Search & Department Filter Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full">
        <div className="bg-[#FFFFFF] p-2.5 rounded-2xl border border-[#E4E4E7] shadow-warm-sm flex items-center gap-2 flex-1">
          <Search className="w-4 h-4 text-[#71717A] ml-1.5 shrink-0" />
          <input
            type="text"
            placeholder="Search employees by name, ID or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && fetchEmployees()}
            className="w-full text-xs text-[#09090B] placeholder-[#71717A] bg-transparent focus:outline-none"
          />
          <button
            type="button"
            onClick={() => fetchEmployees()}
            className="bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#09090B] text-xs px-3.5 py-1.5 rounded-xl font-bold transition-colors shrink-0"
          >
            Search
          </button>
        </div>

        <div className="flex items-center gap-2 bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl px-3.5 py-2.5 text-xs shadow-warm-sm sm:w-64 shrink-0">
          <Filter className="w-3.5 h-3.5 text-[#52525B] shrink-0" />
          <select
            value={departmentFilter}
            onChange={(e) => {
              const selectedDept = e.target.value;
              setDepartmentFilter(selectedDept);
              fetchEmployees(selectedDept);
            }}
            className="w-full bg-transparent text-[#09090B] font-semibold focus:outline-none cursor-pointer"
          >
            <option value="All">All Departments</option>
            <option value="Business Development (BDA)">Business Development (BDA)</option>
            <option value="Business Development">Business Development</option>
            <option value="Full Stack Development">Full Stack Development</option>
            <option value="UI/UX Design">UI/UX Design</option>
            <option value="Frontend Development">Frontend Development</option>
            <option value="Backend Development">Backend Development</option>
            <option value="Mobile App Development">Mobile App Development</option>
            <option value="QA & Testing">QA & Testing</option>
            <option value="DevOps & Cloud">DevOps & Cloud</option>
            <option value="IT & Tech Support">IT & Tech Support</option>
            <option value="Administration">Administration</option>
            <option value="Project Management">Project Management</option>
            <option value="Digital Marketing">Digital Marketing</option>
          </select>
        </div>
      </div>

      {/* Staff Analysis Graphs */}
      {employees.length > 0 && (() => {
        const deptMap = {};
        const shiftMap = {};
        employees.forEach((emp) => {
          const dept = emp.department || 'General';
          deptMap[dept] = (deptMap[dept] || 0) + 1;
          const shift = `${emp.shiftStartTime || '09:30'} - ${emp.shiftEndTime || '18:30'}`;
          shiftMap[shift] = (shiftMap[shift] || 0) + 1;
        });
        const deptData = Object.entries(deptMap)
          .map(([label, value]) => ({ label, value, color: CHART_COLORS.ink }))
          .sort((a, b) => b.value - a.value);
        const shiftData = Object.entries(shiftMap)
          .map(([label, value]) => ({ label, value, color: CHART_COLORS.zinc700 }))
          .sort((a, b) => b.value - a.value)
          .slice(0, 5);
        const activeCount = employees.filter((e) => e.status === 'active').length;
        const inactiveCount = employees.length - activeCount;

        return (
          <AnalyticsPanel
            title="Staff Directory Analysis Graphs"
            subtitle={`Workforce distribution across ${employees.length} team members`}
          >
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <HorizontalBarCard
                title="Headcount by Department"
                subtitle="Staff per department"
                data={deptData}
              />
              <DonutChartCard
                title="Account Status Mix"
                subtitle={`${employees.filter((e) => e.role === 'admin').length} Admins · ${employees.filter((e) => e.role !== 'admin').length} Employees`}
                centerLabel="Staff"
                data={[
                  { label: 'Active', value: activeCount, color: CHART_COLORS.emerald },
                  { label: 'Inactive', value: inactiveCount, color: CHART_COLORS.zinc300 },
                ]}
              />
              <HorizontalBarCard
                title="Shift Timings Distribution"
                subtitle="Configured studio shifts"
                data={shiftData}
              />
            </div>
          </AnalyticsPanel>
        );
      })()}

      {/* Employees Directory: Mobile Card View + Desktop Table */}
      <div className="bg-[#FFFFFF] rounded-3xl border border-[#E4E4E7] shadow-warm-sm overflow-hidden">
        {/* Mobile Card List */}
        <div className="md:hidden divide-y divide-[#E4E4E7]/70">
          {loading ? (
            <div className="py-12 px-4 text-center text-xs text-[#71717A]">
              Loading staff directory...
            </div>
          ) : employees.length === 0 ? (
            <div className="py-12 px-4 text-center text-xs text-[#71717A]">
              No employees found. Click "Add Employee" to register staff.
            </div>
          ) : (
            employees.map((emp) => (
              <div key={emp._id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono text-xs font-extrabold text-[#09090B] bg-[#F4F4F5] px-2 py-0.5 rounded-md border border-[#E4E4E7]">
                        {emp.employeeId}
                      </span>
                      <span className="text-sm font-black text-[#09090B]">{emp.name}</span>
                      {emp.role === 'admin' && (
                        <span className="text-[10px] px-2 py-0.5 bg-[#09090B] text-[#FFFFFF] rounded-full font-bold">
                          Admin
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#52525B] mt-1">{emp.email}</div>
                    {emp.personalEmail && (
                      <div className="text-[10px] text-[#71717A]">Personal: {emp.personalEmail}</div>
                    )}
                  </div>
                  <StatusBadge status={emp.status} />
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#52525B]">
                  <span className="font-semibold text-[#09090B]">{emp.department}</span>
                  <span>•</span>
                  <span>{emp.designation}</span>
                  <span>•</span>
                  <span className="font-mono">{emp.shiftStartTime} – {emp.shiftEndTime}</span>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1 border-t border-[#E4E4E7]/60">
                  <button
                    type="button"
                    onClick={() => setManualModal({ isOpen: true, employee: emp })}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold text-[#09090B] bg-[#F4F4F5] hover:bg-[#E4E4E7] rounded-lg transition-colors"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    Check-In
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportModalData({ isOpen: true, employee: emp })}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold text-[#09090B] bg-[#F4F4F5] hover:bg-[#E4E4E7] rounded-lg transition-colors"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Excel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(emp)}
                    className="p-1.5 text-[#52525B] hover:text-[#09090B] bg-[#F4F4F5]/60 hover:bg-[#F4F4F5] rounded-lg transition-colors"
                    title="Edit Employee"
                  >
                    <Edit className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(emp._id, emp.name)}
                    className="p-1.5 text-[#71717A] hover:text-[#B84030] bg-[#F8ECE9]/70 hover:bg-[#F8ECE9] rounded-lg transition-colors"
                    title="Delete Employee"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F4F5]/70 text-[#52525B] uppercase tracking-wider text-[10px] font-bold border-b border-[#E4E4E7]">
              <tr>
                <th className="py-3.5 px-6">Employee ID</th>
                <th className="py-3.5 px-4">Name & Email</th>
                <th className="py-3.5 px-4">Department</th>
                <th className="py-3.5 px-4">Designation</th>
                <th className="py-3.5 px-4">Shift Timings</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E4E7]/60">
              {loading ? (
                <tr>
                  <td colSpan="7" className="py-12 text-center text-[#71717A]">
                    Loading staff directory...
                  </td>
                </tr>
              ) : employees.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-12 text-center text-[#71717A]">
                    No employees found. Click "Add Employee" to register staff.
                  </td>
                </tr>
              ) : (
                employees.map((emp) => (
                  <tr key={emp._id} className="hover:bg-[#F4F4F5]/40 transition-colors">
                    <td className="py-4 px-6 font-mono font-bold text-[#09090B]">
                      {emp.employeeId}
                    </td>
                    <td className="py-4 px-4">
                      <div className="font-bold text-[#09090B] flex items-center gap-1.5">
                        {emp.name}
                        {emp.role === 'admin' && (
                          <span className="text-[10px] px-2 py-0.5 bg-[#F4F4F5] text-[#09090B] border border-[#E4E4E7] rounded-full font-bold">
                            Admin
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#52525B]">{emp.email}</div>
                      {emp.personalEmail && (
                        <div className="text-[10px] text-[#71717A]">Personal: {emp.personalEmail}</div>
                      )}
                    </td>
                    <td className="py-4 px-4 text-[#09090B] font-medium">
                      {emp.department}
                    </td>
                    <td className="py-4 px-4 text-[#52525B]">
                      {emp.designation}
                    </td>
                    <td className="py-4 px-4 text-[#52525B] font-mono text-[11px] whitespace-nowrap">
                      {emp.shiftStartTime} – {emp.shiftEndTime}
                    </td>
                    <td className="py-4 px-4">
                      <StatusBadge status={emp.status} />
                    </td>
                    <td className="py-4 px-6 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {/* Quick Manual Check-In Button */}
                        <button
                          type="button"
                          onClick={() => setManualModal({ isOpen: true, employee: emp })}
                          className="p-1.5 text-[#09090B] hover:text-[#27272A] hover:bg-[#F4F4F5] rounded-lg transition-colors"
                          title={`Record Manual Attendance for ${emp.name}`}
                        >
                          <UserCheck className="w-4 h-4 stroke-[2.2]" />
                        </button>

                        {/* Download Individual Excel Report */}
                        <button
                          type="button"
                          onClick={() => setReportModalData({ isOpen: true, employee: emp })}
                          className="p-1.5 text-[#09090B] hover:text-[#18181B] hover:bg-[#F4F4F5] rounded-lg transition-colors"
                          title={`Generate Attendance Excel Report for ${emp.name}`}
                        >
                          <FileSpreadsheet className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(emp)}
                          className="p-1.5 text-[#52525B] hover:text-[#09090B] hover:bg-[#F4F4F5] rounded-lg transition-colors"
                          title="Edit Employee"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(emp._id, emp.name)}
                          className="p-1.5 text-[#71717A] hover:text-[#B84030] hover:bg-[#F8ECE9] rounded-lg transition-colors"
                          title="Delete Employee"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Employee Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#09090B]/50 backdrop-blur-sm p-2 sm:p-4">
          <div className="bg-[#FFFFFF] rounded-3xl shadow-2xl max-w-lg w-full max-h-[92vh] flex flex-col overflow-hidden border border-[#E4E4E7] animate-in fade-in zoom-in-95 duration-200">
            
            <div className="flex items-center justify-between px-4 sm:px-6 py-4 bg-[#FFFFFF] border-b border-[#E4E4E7] shrink-0">
              <h3 className="text-base font-bold text-[#09090B]">
                {editingEmployee ? 'Edit Employee Details' : 'Register New Employee'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-[#71717A] hover:text-[#09090B] p-1.5 rounded-lg hover:bg-[#F4F4F5] transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="p-4 sm:p-6 space-y-4 overflow-y-auto">
              {formError && (
                <div className="p-3 bg-[#F8ECE9] border border-[#E9C3BC] rounded-xl text-xs text-[#8A2418] flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#52525B] mb-1">
                    Employee ID
                  </label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingEmployee)}
                    value={formData.employeeId}
                    onChange={(e) => setFormData({ ...formData, employeeId: e.target.value })}
                    className="w-full text-xs px-3 py-2 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl text-[#09090B] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#18181B] uppercase font-mono disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#52525B] mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full text-xs px-3 py-2 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl text-[#09090B] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#18181B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#52525B] mb-1">
                    Work Email
                  </label>
                  <input
                    type="email"
                    required
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full text-xs px-3 py-2 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl text-[#09090B] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#18181B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#52525B] mb-1">
                    Password {editingEmployee && '(leave blank to keep unchanged)'}
                  </label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    placeholder={editingEmployee ? '••••••••' : 'Enter password'}
                    className="w-full text-xs px-3 py-2 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl text-[#09090B] placeholder-[#71717A] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#18181B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#52525B] mb-1">
                    Department
                  </label>
                  <select
                    value={formData.department}
                    onChange={(e) => {
                      const dept = e.target.value;
                      let desig = formData.designation;
                      if (dept === 'Business Development (BDA)' || dept === 'Business Development') desig = 'Business Development Associate (BDA)';
                      else if (dept === 'Full Stack Development') desig = 'Full Stack Developer';
                      else if (dept === 'UI/UX Design') desig = 'UI/UX Designer';
                      else if (dept === 'Frontend Development') desig = 'Frontend Developer';
                      else if (dept === 'Backend Development') desig = 'Backend Developer';
                      else if (dept === 'Mobile App Development') desig = 'Mobile App Developer';
                      else if (dept === 'QA & Testing') desig = 'QA Automation Engineer';
                      else if (dept === 'DevOps & Cloud') desig = 'DevOps Engineer';
                      else if (dept === 'IT & Tech Support') desig = 'IT Specialist';
                      else if (dept === 'Administration') desig = 'Administrator';
                      else if (dept === 'Project Management') desig = 'Project Manager';
                      else if (dept === 'Digital Marketing') desig = 'Digital Marketing Strategist';
                      setFormData({ ...formData, department: dept, designation: desig });
                    }}
                    className="w-full text-xs px-3 py-2 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl text-[#09090B] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#18181B]"
                  >
                    <option value="Business Development (BDA)">Business Development (BDA)</option>
                    <option value="Business Development">Business Development</option>
                    <option value="Full Stack Development">Full Stack Development</option>
                    <option value="UI/UX Design">UI/UX Design</option>
                    <option value="Frontend Development">Frontend Development</option>
                    <option value="Backend Development">Backend Development</option>
                    <option value="Mobile App Development">Mobile App Development</option>
                    <option value="QA & Testing">QA & Testing</option>
                    <option value="DevOps & Cloud">DevOps & Cloud</option>
                    <option value="IT & Tech Support">IT & Tech Support</option>
                    <option value="Administration">Administration</option>
                    <option value="Project Management">Project Management</option>
                    <option value="Digital Marketing">Digital Marketing</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#52525B] mb-1">
                    Designation / Title
                  </label>
                  <input
                    type="text"
                    list="designation-options"
                    value={formData.designation}
                    onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                    placeholder="e.g. Business Development Associate (BDA)"
                    className="w-full text-xs px-3 py-2 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl text-[#09090B] placeholder-[#71717A] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#18181B]"
                  />
                  <datalist id="designation-options">
                    <option value="Business Development Associate (BDA)" />
                    <option value="BDA" />
                    <option value="Senior Business Development Associate" />
                    <option value="Business Development Executive" />
                    <option value="Full Stack Developer" />
                    <option value="Frontend Developer" />
                    <option value="Backend Developer" />
                    <option value="UI/UX Designer" />
                    <option value="QA Automation Engineer" />
                    <option value="DevOps Engineer" />
                    <option value="IT Specialist" />
                    <option value="Administrator" />
                    <option value="Project Manager" />
                    <option value="Digital Marketing Strategist" />
                  </datalist>
                </div>
              </div>

              {/* Role Selection (Administrator vs Employee) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#52525B] mb-1">
                    Account Role / Access
                  </label>
                  <select
                    value={formData.role}
                    onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                    className="w-full text-xs px-3 py-2 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#18181B] font-semibold text-[#09090B]"
                  >
                    <option value="employee">👤 Employee (Staff)</option>
                    <option value="admin">🛡️ Administrator (Full Admin Access)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#52525B] mb-1">
                    Phone Number (Optional)
                  </label>
                  <input
                    type="text"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="+91 98765 43210"
                    className="w-full text-xs px-3 py-2 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl text-[#09090B] placeholder-[#71717A] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#18181B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#52525B] mb-1">
                    Shift Start (24hr HH:MM)
                  </label>
                  <input
                    type="text"
                    value={formData.shiftStartTime}
                    onChange={(e) => setFormData({ ...formData, shiftStartTime: e.target.value })}
                    placeholder="09:30"
                    className="w-full text-xs px-3 py-2 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl text-[#09090B] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#18181B] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#52525B] mb-1">
                    Shift End (24hr HH:MM)
                  </label>
                  <input
                    type="text"
                    value={formData.shiftEndTime}
                    onChange={(e) => setFormData({ ...formData, shiftEndTime: e.target.value })}
                    placeholder="18:30"
                    className="w-full text-xs px-3 py-2 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl text-[#09090B] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#18181B] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#52525B] mb-1">
                    Monthly Salary (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={formData.monthlySalary}
                    onChange={(e) => setFormData({ ...formData, monthlySalary: e.target.value })}
                    placeholder="e.g. 25000"
                    className="w-full text-xs px-3 py-2 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl text-[#09090B] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#18181B] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#52525B] mb-1">
                    Late / Forgot Limit (Monthly)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="31"
                    value={formData.monthlyExceptionLimit}
                    onChange={(e) => setFormData({ ...formData, monthlyExceptionLimit: e.target.value })}
                    placeholder="3"
                    className="w-full text-xs px-3 py-2 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl text-[#09090B] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#18181B] font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#52525B] mb-1">
                    Casual Leave (CL / mo)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="31"
                    value={formData.casualLeaveLimit}
                    onChange={(e) => setFormData({ ...formData, casualLeaveLimit: e.target.value })}
                    placeholder="1"
                    className="w-full text-xs px-3 py-2 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl text-[#09090B] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#18181B] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#52525B] mb-1">
                    Sick Leave (SL / mo)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="31"
                    value={formData.sickLeaveLimit}
                    onChange={(e) => setFormData({ ...formData, sickLeaveLimit: e.target.value })}
                    placeholder="2"
                    className="w-full text-xs px-3 py-2 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl text-[#09090B] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#18181B] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#52525B] mb-1">
                    Emergency Leave (/ mo)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="31"
                    value={formData.emergencyLeaveLimit}
                    onChange={(e) => setFormData({ ...formData, emergencyLeaveLimit: e.target.value })}
                    placeholder="1"
                    className="w-full text-xs px-3 py-2 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl text-[#09090B] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#18181B] font-mono"
                  />
                </div>
              </div>

              {editingEmployee && (
                <div>
                  <label className="block text-xs font-semibold text-[#52525B] mb-1">
                    Account Status
                  </label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    className="w-full text-xs px-3 py-2 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl text-[#09090B] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#18181B]"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive (Deactivated)</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#52525B] mb-1">
                  Personal Gmail / Email (Optional)
                </label>
                <input
                  type="email"
                  value={formData.personalEmail}
                  onChange={(e) => setFormData({ ...formData, personalEmail: e.target.value })}
                  placeholder="e.g. name@gmail.com"
                  className="w-full text-xs px-3 py-2 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl text-[#09090B] placeholder-[#71717A] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#18181B]"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#52525B] hover:text-[#09090B] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="bg-[#18181B] hover:bg-[#27272A] disabled:opacity-50 text-[#FFFFFF] font-bold text-xs px-5 py-2.5 rounded-xl shadow-warm-sm transition-all active:scale-95 border border-[#27272A]"
                >
                  {submitting
                    ? 'Saving...'
                    : editingEmployee
                    ? 'Update Employee'
                    : 'Create Employee'}
                </button>
              </div>
            </form>

          </div>
        </div>
      )}

      {/* Individual Employee Attendance Excel Report Modal */}
      {reportModalData.isOpen && (
        <IndividualReportModal
          isOpen={reportModalData.isOpen}
          initialEmployee={reportModalData.employee}
          onClose={() => setReportModalData({ isOpen: false, employee: null })}
        />
      )}

      {/* Manual Check-In Modal */}
      {manualModal.isOpen && (
        <ManualCheckInModal
          isOpen={manualModal.isOpen}
          preselectedEmployee={manualModal.employee}
          existingEmployees={employees}
          onClose={() => setManualModal({ isOpen: false, employee: null })}
          onSuccess={(record, msg) => {
            showToast(msg || 'Manual attendance recorded successfully!');
          }}
        />
      )}

    </div>
  );
}

