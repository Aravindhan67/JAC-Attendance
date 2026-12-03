import React, { useState, useEffect } from 'react';
import api, { getPhotoUrl } from '../api/client';
import {
  AnalyticsPanel,
  DonutChartCard,
  HorizontalBarCard,
  CHART_COLORS,
} from '../components/AnalyticsCharts';
import {
  CheckSquare,
  Plus,
  Clock,
  Calendar,
  User,
  Filter,
  CheckCircle2,
  AlertCircle,
  X,
  Edit,
  Trash2,
  MessageSquare,
  Send,
  Paperclip,
  FileText,
  Image as ImageIcon,
  Upload,
} from 'lucide-react';

export default function AdminTasks() {
  const [tasks, setTasks] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [assigneeFilter, setAssigneeFilter] = useState('All');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Form Fields
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    assignedTo: '',
    department: 'Video Production',
    priority: 'medium',
    category: 'Video Editing',
    dueDate: '',
    attachments: [],
    subtasks: [],
  });
  const [newSubtaskInput, setNewSubtaskInput] = useState('');

  const fetchEmployees = async () => {
    try {
      const res = await api.get('/employees');
      if (res.data.success) {
        setEmployees(res.data.data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchTasks = async () => {
    setLoading(true);
    try {
      let url = `/tasks/all?status=${statusFilter}&priority=${priorityFilter}&department=${departmentFilter}&assignedTo=${assigneeFilter}`;
      const res = await api.get(url);
      if (res.data.success) {
        setTasks(res.data.data);
        setStats(res.data.stats);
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

  useEffect(() => {
    fetchTasks();
  }, [statusFilter, priorityFilter, departmentFilter, assigneeFilter]);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const handleOpenCreate = () => {
    setEditingTask(null);
    const firstEmp = employees.length > 0 ? employees[0] : null;
    setFormData({
      title: '',
      description: '',
      assignedTo: firstEmp ? firstEmp._id : '',
      department: firstEmp ? firstEmp.department : 'General',
      priority: 'medium',
      category: 'General',
      dueDate: new Date(Date.now() + 86400000).toISOString().split('T')[0],
      attachments: [],
      subtasks: [],
    });
    setNewSubtaskInput('');
    setFormError('');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (task) => {
    setEditingTask(task);
    setFormData({
      title: task.title,
      description: task.description || '',
      assignedTo: task.assignedTo?._id || task.assignedTo,
      department: task.department || 'Video Production',
      priority: task.priority || 'medium',
      category: task.category || 'Video Editing',
      dueDate: new Date(task.dueDate).toISOString().split('T')[0],
      attachments: task.attachments || [],
      subtasks: task.subtasks || [],
    });
    setNewSubtaskInput('');
    setFormError('');
    setIsModalOpen(true);
  };

  const handleAddSubtask = () => {
    if (!newSubtaskInput.trim()) return;
    setFormData((prev) => ({
      ...prev,
      subtasks: [...(prev.subtasks || []), { title: newSubtaskInput.trim(), completed: false }],
    }));
    setNewSubtaskInput('');
  };

  const handleRemoveSubtask = (idx) => {
    setFormData((prev) => ({
      ...prev,
      subtasks: (prev.subtasks || []).filter((_, i) => i !== idx),
    }));
  };

  const detectAttachmentCategory = (file) => {
    const type = (file.type || '').toLowerCase();
    const name = (file.name || '').toLowerCase();
    if (type.startsWith('image/') || /\.(jpg|jpeg|png|gif|webp)$/.test(name)) return 'image';
    if (type === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
    if (
      type === 'application/msword' ||
      type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      /\.(doc|docx)$/.test(name)
    ) {
      return 'word';
    }
    return null;
  };

  const handleAttachmentSelect = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const currentCount = formData.attachments?.length || 0;
    if (currentCount + files.length > 5) {
      setFormError('Maximum 5 attachments allowed per task.');
      return;
    }

    const readPromises = files.map(
      (file) =>
        new Promise((resolve, reject) => {
          const fileType = detectAttachmentCategory(file);
          if (!fileType) {
            return reject(new Error(`"${file.name}" is not supported. Allowed: Images, PDF, Word (.doc/.docx).`));
          }
          if (file.size > 10 * 1024 * 1024) {
            return reject(new Error(`"${file.name}" exceeds the 10 MB file size limit.`));
          }
          const reader = new FileReader();
          reader.onload = () =>
            resolve({
              name: file.name,
              dataUrl: reader.result,
              mimeType: file.type,
              size: file.size,
              fileType,
            });
          reader.onerror = () => reject(new Error(`Failed to read "${file.name}"`));
          reader.readAsDataURL(file);
        })
    );

    try {
      setFormError('');
      const newFiles = await Promise.all(readPromises);
      setFormData((prev) => ({
        ...prev,
        attachments: [...(prev.attachments || []), ...newFiles],
      }));
    } catch (err) {
      setFormError(err.message);
    }
  };

  const handleRemoveAttachment = (index) => {
    setFormData((prev) => ({
      ...prev,
      attachments: (prev.attachments || []).filter((_, idx) => idx !== index),
    }));
  };

  const handleSubmitForm = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!formData.title || !formData.title.trim()) {
      setFormError('Task title is required');
      return;
    }
    if (!formData.assignedTo) {
      setFormError('Please select an employee to assign this task to');
      return;
    }
    if (!formData.dueDate) {
      setFormError('Due date is required');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        ...formData,
        title: formData.title.trim(),
        priority: (formData.priority || 'medium').toLowerCase(),
      };

      if (editingTask) {
        await api.put(`/tasks/${editingTask._id}`, payload);
        showToast('Task updated successfully');
      } else {
        await api.post('/tasks', payload);
        showToast('Task assigned successfully');
      }
      setIsModalOpen(false);
      fetchTasks();
    } catch (err) {
      console.error('[AdminTasks Error]:', err);
      const errorMsg =
        err.response?.data?.message ||
        err.response?.data?.error ||
        err.message ||
        'Failed to save task. Please ensure your backend is running.';
      setFormError(errorMsg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteTask = async (id, title) => {
    if (!window.confirm(`Delete task "${title}"?`)) return;
    try {
      await api.delete(`/tasks/${id}`);
      showToast('Task removed');
      fetchTasks();
    } catch (err) {
      showToast('Delete failed', 'error');
    }
  };

  const handleStatusChange = async (taskId, newStatus) => {
    try {
      await api.put(`/tasks/${taskId}/status`, { status: newStatus });
      showToast(`Status updated to ${newStatus}`);
      fetchTasks();
    } catch (err) {
      showToast('Status update failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Toast */}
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

      {/* Header & Add Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[#09090B] flex items-center gap-2 tracking-tight">
            <CheckSquare className="w-6 h-6 text-[#18181B]" />
            Task Management & Assignment
          </h1>
          <p className="text-xs text-[#52525B] mt-0.5 font-medium">
            Assign deliverables to staff, track progress timelines, and oversee project delivery
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="bg-[#18181B] hover:bg-[#27272A] text-[#FFFFFF] text-xs font-bold px-5 py-2.5 rounded-xl shadow-warm-sm flex items-center gap-2 transition-all self-start sm:self-auto border border-[#27272A] active:scale-95"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          Assign New Task
        </button>
      </div>

      {/* Stats Summary */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-[#FFFFFF] p-4 rounded-2xl border border-[#E4E4E7] shadow-warm-sm">
            <span className="text-[#71717A] text-[11px] font-bold uppercase tracking-wider">Total Tasks</span>
            <div className="text-2xl font-black text-[#09090B] mt-1">{stats.total}</div>
          </div>
          <div className="bg-[#FFFFFF] p-4 rounded-2xl border border-[#E4E4E7] shadow-warm-sm">
            <span className="text-[#71717A] text-[11px] font-bold uppercase tracking-wider">In Progress</span>
            <div className="text-2xl font-black text-[#9C6500] mt-1">{stats.inProgress}</div>
          </div>
          <div className="bg-[#FFFFFF] p-4 rounded-2xl border border-[#E4E4E7] shadow-warm-sm">
            <span className="text-[#71717A] text-[11px] font-bold uppercase tracking-wider">Completed</span>
            <div className="text-2xl font-black text-[#09090B] mt-1">{stats.completed}</div>
          </div>
          <div className="bg-[#FFFFFF] p-4 rounded-2xl border border-[#E4E4E7] shadow-warm-sm">
            <span className="text-[#71717A] text-[11px] font-bold uppercase tracking-wider">Overdue</span>
            <div className="text-2xl font-black text-[#B84030] mt-1">{stats.overdue}</div>
          </div>
        </div>
      )}

      {/* Task Analysis Graphs */}
      {tasks.length > 0 && (() => {
        const statusCounts = {
          todo: tasks.filter((t) => t.status === 'todo').length,
          in_progress: tasks.filter((t) => t.status === 'in_progress').length,
          review: tasks.filter((t) => t.status === 'review').length,
          done: tasks.filter((t) => t.status === 'done').length,
        };
        const priorityCounts = {
          urgent: tasks.filter((t) => t.priority === 'urgent').length,
          high: tasks.filter((t) => t.priority === 'high').length,
          medium: tasks.filter((t) => t.priority === 'medium').length,
          low: tasks.filter((t) => t.priority === 'low').length,
        };
        const assigneeMap = {};
        tasks.forEach((t) => {
          const name = t.assignedTo?.name || 'Unassigned';
          assigneeMap[name] = (assigneeMap[name] || 0) + 1;
        });
        const topAssignees = Object.entries(assigneeMap)
          .map(([label, value]) => ({ label, value, color: CHART_COLORS.ink }))
          .sort((a, b) => b.value - a.value)
          .slice(0, 5);

        return (
          <AnalyticsPanel
            title="Task Analysis Graphs"
            subtitle={`Live pipeline breakdown across ${tasks.length} filtered tasks`}
          >
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <DonutChartCard
                title="Pipeline Status"
                subtitle="Current task stage mix"
                centerLabel="Tasks"
                data={[
                  { label: 'To Do', value: statusCounts.todo, color: CHART_COLORS.zinc500 },
                  { label: 'In Progress', value: statusCounts.in_progress, color: CHART_COLORS.sky },
                  { label: 'Review', value: statusCounts.review, color: CHART_COLORS.amber },
                  { label: 'Done', value: statusCounts.done, color: CHART_COLORS.emerald },
                ]}
              />
              <HorizontalBarCard
                title="Priority Breakdown"
                subtitle="Urgent vs normal workload"
                data={[
                  { label: 'Urgent', value: priorityCounts.urgent, color: CHART_COLORS.rose },
                  { label: 'High', value: priorityCounts.high, color: CHART_COLORS.amber },
                  { label: 'Medium', value: priorityCounts.medium, color: CHART_COLORS.ink },
                  { label: 'Low', value: priorityCounts.low, color: CHART_COLORS.zinc500 },
                ]}
              />
              <HorizontalBarCard
                title="Top Assignee Workload"
                subtitle="Tasks assigned per team member"
                data={topAssignees}
              />
            </div>
          </AnalyticsPanel>
        );
      })()}

      {/* Filter Bar */}
      <div className="bg-[#FFFFFF] p-3.5 sm:p-4 rounded-2xl border border-[#E4E4E7] shadow-warm-sm flex flex-wrap items-center gap-2 sm:gap-3">
        
        {/* Status Filter */}
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl px-3 py-2 text-xs font-bold text-[#09090B] focus:outline-none cursor-pointer"
        >
          <option value="all">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="in-progress">In Progress</option>
          <option value="completed">Completed</option>
        </select>

        {/* Priority Filter */}
        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl px-3 py-2 text-xs font-bold text-[#09090B] focus:outline-none cursor-pointer"
        >
          <option value="all">All Priorities</option>
          <option value="urgent">Urgent</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>

        {/* Assignee Filter */}
        <select
          value={assigneeFilter}
          onChange={(e) => setAssigneeFilter(e.target.value)}
          className="bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl px-3 py-2 text-xs font-bold text-[#09090B] focus:outline-none cursor-pointer"
        >
          <option value="All">All Assignees</option>
          {employees.map((emp) => (
            <option key={emp._id} value={emp._id}>
              {emp.name} ({emp.employeeId})
            </option>
          ))}
        </select>

        {/* Department Filter */}
        <select
          value={departmentFilter}
          onChange={(e) => setDepartmentFilter(e.target.value)}
          className="bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl px-3 py-2 text-xs font-bold text-[#09090B] focus:outline-none cursor-pointer"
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

      {/* Tasks: Mobile Card View + Desktop Table */}
      <div className="bg-[#FFFFFF] rounded-3xl border border-[#E4E4E7] shadow-warm-sm overflow-hidden">
        {/* Mobile Card List */}
        <div className="md:hidden divide-y divide-[#E4E4E7]/70">
          {loading ? (
            <div className="py-12 px-4 text-center text-xs text-[#71717A]">
              Loading task registry...
            </div>
          ) : tasks.length === 0 ? (
            <div className="py-12 px-4 text-center text-xs text-[#71717A]">
              No tasks found matching filters.
            </div>
          ) : (
            tasks.map((task) => {
              const isOverdue = task.status !== 'completed' && new Date(task.dueDate) < new Date();
              return (
                <div key={task._id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-[#F4F4F5] text-[#09090B] border border-[#E4E4E7]">
                        {task.priority}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#F4F4F5] text-[#09090B]">
                        {task.category}
                      </span>
                      {isOverdue && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#8A2418] text-[#FFFFFF]">
                          Overdue
                        </span>
                      )}
                    </div>
                    <select
                      value={task.status}
                      onChange={(e) => handleStatusChange(task._id, e.target.value)}
                      className="text-[11px] font-bold px-2 py-1 rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] text-[#09090B] focus:outline-none"
                    >
                      <option value="pending">Pending</option>
                      <option value="in-progress">In Progress</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </div>

                  <div>
                    <div className="text-sm font-black text-[#09090B]">{task.title}</div>
                    {task.description && (
                      <p className="text-xs text-[#52525B] mt-0.5 line-clamp-2">{task.description}</p>
                    )}
                  </div>

                  {task.attachments && task.attachments.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {task.attachments.map((att, idx) => (
                        <a
                          key={idx}
                          href={getPhotoUrl(att.url)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F4F4F5] text-[#09090B] text-[10px] font-semibold border border-[#E4E4E7] max-w-[170px]"
                        >
                          {att.fileType === 'image' ? (
                            <ImageIcon className="w-3 h-3 shrink-0 text-[#18181B]" />
                          ) : (
                            <FileText className="w-3 h-3 shrink-0 text-[#09090B]" />
                          )}
                          <span className="truncate">{att.name}</span>
                        </a>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#E4E4E7]/60 text-[11px]">
                    <div className="text-[#52525B] min-w-0 truncate">
                      <span className="font-bold text-[#09090B]">{task.assignedTo?.name}</span> • Due{' '}
                      <span className={isOverdue ? 'text-[#8A2418] font-bold' : 'font-mono'}>
                        {new Date(task.dueDate).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(task)}
                        className="p-1.5 text-[#52525B] hover:text-[#09090B] bg-[#F4F4F5]/60 rounded-lg"
                        title="Edit Task"
                      >
                        <Edit className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTask(task._id, task.title)}
                        className="p-1.5 text-[#71717A] hover:text-[#8A2418] bg-[#F8ECE9]/70 rounded-lg"
                        title="Delete Task"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F4F5]/70 text-[#52525B] uppercase tracking-wider text-[10px] font-bold border-b border-[#E4E4E7]">
              <tr>
                <th className="py-3.5 px-6">Task Title & Details</th>
                <th className="py-3.5 px-4">Assignee</th>
                <th className="py-3.5 px-4">Category</th>
                <th className="py-3.5 px-4">Priority</th>
                <th className="py-3.5 px-4">Due Date</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan="7" className="py-12 text-center text-slate-400">
                    Loading task registry...
                  </td>
                </tr>
              ) : tasks.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-12 text-center text-slate-400">
                    No tasks found matching criteria. Click "Assign New Task" above.
                  </td>
                </tr>
              ) : (
                tasks.map((task) => {
                  const isOverdue =
                    task.status !== 'completed' && new Date(task.dueDate) < new Date();

                  return (
                    <tr key={task._id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-4 px-6 max-w-sm">
                        <div className="font-bold text-slate-800 break-words">{task.title}</div>
                        {task.description && (
                          <div className="text-[11px] text-slate-400 truncate max-w-xs mt-0.5">
                            {task.description}
                          </div>
                        )}
                        {task.attachments && task.attachments.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mt-1.5">
                            {task.attachments.map((att, idx) => (
                              <a
                                key={idx}
                                href={getPhotoUrl(att.url)}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#09090B] text-[10px] font-semibold border border-[#E4E4E7] transition-colors max-w-[160px]"
                                title={att.name}
                              >
                                {att.fileType === 'image' ? (
                                  <ImageIcon className="w-3 h-3 shrink-0 text-[#18181B]" />
                                ) : (
                                  <FileText className="w-3 h-3 shrink-0 text-[#09090B]" />
                                )}
                                <span className="truncate">{att.name}</span>
                              </a>
                            ))}
                          </div>
                        )}
                        {task.deliverables && task.deliverables.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                            <span className="text-[9px] font-extrabold uppercase text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                              Submitted ({task.deliverables.length}):
                            </span>
                            {task.deliverables.map((del, idx) => (
                              <a
                                key={idx}
                                href={getPhotoUrl(del.url)}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-[10px] font-semibold border border-emerald-200 max-w-[150px]"
                              >
                                <span className="truncate">{del.name}</span>
                              </a>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="py-4 px-4">
                        <div className="font-bold text-slate-800">{task.assignedTo?.name}</div>
                        <div className="text-[10px] text-slate-400">
                          {task.assignedTo?.employeeId} • {task.department}
                        </div>
                      </td>
                      <td className="py-4 px-4 text-slate-700 font-medium">
                        <span className="px-2 py-0.5 bg-slate-100 rounded text-[11px]">
                          {task.category}
                        </span>
                      </td>
                      <td className="py-4 px-4 font-bold capitalize">
                        {task.priority === 'urgent' && (
                          <span className="inline-flex items-center gap-1 text-rose-700 bg-rose-50 px-2.5 py-0.5 rounded-full border border-rose-300 shadow-xs shadow-rose-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-600 animate-pulse" />
                            Urgent
                          </span>
                        )}
                        {task.priority === 'high' && (
                          <span className="inline-flex items-center gap-1 text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-300">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                            High
                          </span>
                        )}
                        {task.priority === 'medium' && (
                          <span className="inline-flex items-center gap-1 text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                            Medium
                          </span>
                        )}
                        {task.priority === 'low' && (
                          <span className="inline-flex items-center gap-1 text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full border border-slate-200">
                            Low
                          </span>
                        )}
                      </td>
                      <td className="py-4 px-4">
                        <div className={`font-medium ${isOverdue ? 'text-rose-600 font-bold' : 'text-slate-700'}`}>
                          {new Date(task.dueDate).toLocaleDateString()}
                        </div>
                        {isOverdue && <span className="text-[10px] text-rose-500 font-bold">Overdue</span>}
                      </td>
                      <td className="py-4 px-4">
                        <select
                          value={task.status}
                          onChange={(e) => handleStatusChange(task._id, e.target.value)}
                          className={`text-xs font-bold px-2.5 py-1 rounded-xl border focus:outline-none cursor-pointer ${
                            task.status === 'completed'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : task.status === 'in-progress'
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                        >
                          <option value="pending">Pending</option>
                          <option value="in-progress">In Progress</option>
                          <option value="completed">Completed</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                      </td>
                      <td className="py-4 px-6 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(task)}
                            className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                            title="Edit Task"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTask(task._id, task.title)}
                            className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                            title="Delete Task"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#09090B]/50 backdrop-blur-sm p-2 sm:p-4">
          <div className="bg-[#FFFFFF] rounded-3xl shadow-2xl max-w-lg w-full max-h-[92vh] flex flex-col overflow-hidden border border-[#E4E4E7] animate-in fade-in zoom-in-95 duration-200">
            
            <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-[#E4E4E7] bg-[#FFFFFF] shrink-0">
              <h3 className="text-base font-bold text-[#09090B]">
                {editingTask ? 'Edit Task Deliverable' : 'Assign New Task'}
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

              <div>
                <label className="block text-xs font-semibold text-[#52525B] mb-1">
                  Task Title
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Brand Reel Video Edit & Sound Mix"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  className="w-full text-xs px-3.5 py-2.5 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl text-[#09090B] placeholder-[#71717A] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#18181B]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#52525B] mb-1">
                    Assign To Employee
                  </label>
                  <select
                    required
                    value={formData.assignedTo}
                    onChange={(e) => {
                      const emp = employees.find((x) => x._id === e.target.value);
                      setFormData({
                        ...formData,
                        assignedTo: e.target.value,
                        department: emp?.department || formData.department,
                      });
                    }}
                    className="w-full text-xs px-3 py-2 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl text-[#09090B] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#18181B]"
                  >
                    <option value="">Select Staff Member</option>
                    {employees.map((emp) => (
                      <option key={emp._id} value={emp._id}>
                        {emp.name} ({emp.employeeId} - {emp.department})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#52525B] mb-1">
                    Due Date
                  </label>
                  <input
                    type="date"
                    required
                    value={formData.dueDate}
                    onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                    className="w-full text-xs px-3 py-2 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl text-[#09090B] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#18181B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#52525B] mb-1">
                    Category / Deliverable
                  </label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="w-full text-xs px-3 py-2 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl text-[#09090B] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#18181B]"
                  >
                    <option value="Full Stack Dev">Full Stack Feature</option>
                    <option value="Business Development">Business Development & Client Outreach (BDA)</option>
                    <option value="Frontend UI">Frontend UI / Component</option>
                    <option value="Backend API">Backend API / Database</option>
                    <option value="UI/UX Design">UI/UX Wireframe & Prototype</option>
                    <option value="Mobile App">Mobile App Screen</option>
                    <option value="Bug Fix">Bug Fix / Hotfix</option>
                    <option value="Code Review">Code Review & PR</option>
                    <option value="QA Testing">QA Test Suite</option>
                    <option value="DevOps Deployment">DevOps Deployment / CI/CD</option>
                    <option value="System Administration">System Administration</option>
                    <option value="General">General</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#52525B] mb-1">
                    Priority Level
                  </label>
                  <select
                    value={formData.priority}
                    onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                    className="w-full text-xs px-3 py-2 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl text-[#09090B] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#18181B]"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#52525B] mb-1">
                  Description & Instructions
                </label>
                <textarea
                  rows={3}
                  placeholder="Detail the instructions, assets link, format requirements..."
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full text-xs px-3.5 py-2.5 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl text-[#09090B] placeholder-[#71717A] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#18181B]"
                />
              </div>

              {/* Task Attachments (Image, PDF, Word) */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-[#52525B] flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5 text-[#18181B]" />
                    Attachments (Image, PDF, Word)
                  </label>
                  <span className="text-[10px] text-[#71717A] font-medium">
                    Max 5 files • 10 MB each
                  </span>
                </div>

                <label className="flex items-center justify-center gap-2 w-full px-3.5 py-2.5 bg-[#F4F4F5]/70 hover:bg-[#F4F4F5] border border-dashed border-[#D4D4D8] hover:border-[#18181B] rounded-xl text-xs font-semibold text-[#09090B] cursor-pointer transition-colors">
                  <Upload className="w-4 h-4 text-[#18181B]" />
                  <span>Click to attach Image, PDF, or Word file</span>
                  <input
                    type="file"
                    multiple
                    accept="image/*,.pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    onChange={handleAttachmentSelect}
                    className="hidden"
                  />
                </label>

                {formData.attachments && formData.attachments.length > 0 && (
                  <div className="mt-2.5 space-y-1.5">
                    {formData.attachments.map((att, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2 px-3 py-2 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {att.fileType === 'image' ? (
                            <ImageIcon className="w-4 h-4 shrink-0 text-[#18181B]" />
                          ) : (
                            <FileText className="w-4 h-4 shrink-0 text-[#09090B]" />
                          )}
                          <span className="font-semibold text-[#09090B] truncate">
                            {att.name}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-[#FFFFFF] border border-[#E4E4E7] text-[10px] font-bold uppercase text-[#52525B] shrink-0">
                            {att.fileType || 'file'}
                          </span>
                          {att.size > 0 && (
                            <span className="text-[10px] text-[#71717A] shrink-0">
                              {(att.size / 1024 / 1024 >= 1
                                ? `${(att.size / 1024 / 1024).toFixed(1)} MB`
                                : `${Math.max(1, Math.round(att.size / 1024))} KB`)}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveAttachment(idx)}
                          className="p-1 text-[#71717A] hover:text-[#8A2418] rounded-lg hover:bg-[#FFFFFF] transition-colors shrink-0"
                          title="Remove attachment"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Sub-tasks Checklist */}
              <div>
                <label className="block text-xs font-semibold text-[#52525B] mb-1.5">
                  Sub-tasks / Checklist (Optional)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newSubtaskInput}
                    onChange={(e) => setNewSubtaskInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddSubtask();
                      }
                    }}
                    placeholder="e.g. Color grading, Export 1080p..."
                    className="flex-1 text-xs px-3 py-2 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl text-[#09090B] focus:bg-[#FFFFFF] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddSubtask}
                    className="px-3 py-2 rounded-xl bg-[#09090B] text-white text-xs font-bold hover:bg-zinc-800 shrink-0"
                  >
                    + Add
                  </button>
                </div>
                {formData.subtasks && formData.subtasks.length > 0 && (
                  <div className="mt-2 space-y-1.5">
                    {formData.subtasks.map((st, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-2 px-3 py-1.5 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl text-xs">
                        <span className="text-[#09090B] font-medium truncate">{st.title}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveSubtask(idx)}
                          className="text-[#71717A] hover:text-rose-600 p-0.5"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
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
                  className="bg-[#18181B] hover:bg-[#27272A] disabled:opacity-50 text-[#FFFFFF] font-bold text-xs px-5 py-2.5 rounded-xl shadow-warm-sm border border-[#27272A] transition-all active:scale-95"
                >
                  {submitting
                    ? 'Saving...'
                    : editingTask
                    ? 'Update Task'
                    : 'Assign Task'}
                </button>
              </div>
            </form>

          </div>
        </div>
      )}

    </div>
  );
}

