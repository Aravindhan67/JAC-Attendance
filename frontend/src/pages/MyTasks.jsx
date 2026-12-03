import React, { useState, useEffect } from 'react';
import api, { getPhotoUrl } from '../api/client';
import {
  CheckSquare,
  Clock,
  AlertCircle,
  CheckCircle2,
  Calendar,
  MessageSquare,
  Send,
  Sparkles,
  ChevronRight,
  User,
  Filter,
  Paperclip,
  FileText,
  Image as ImageIcon,
  ExternalLink,
  Upload,
} from 'lucide-react';

export default function MyTasks() {
  const [tasks, setTasks] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [expandedTaskId, setExpandedTaskId] = useState(null);
  const [noteInputs, setNoteInputs] = useState({});
  const [toast, setToast] = useState(null);

  const fetchTasks = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/tasks/my-tasks?status=${statusFilter}`);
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
    fetchTasks();
  }, [statusFilter]);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const handleStatusChange = async (taskId, newStatus) => {
    try {
      const res = await api.put(`/tasks/${taskId}/status`, { status: newStatus });
      if (res.data.success) {
        showToast(`Task marked as ${newStatus.replace('-', ' ')}`);
        fetchTasks();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update task', 'error');
    }
  };

  const handleAddNote = async (taskId) => {
    const text = noteInputs[taskId];
    if (!text || !text.trim()) return;

    try {
      const res = await api.post(`/tasks/${taskId}/note`, { text });
      if (res.data.success) {
        showToast('Progress note added');
        setNoteInputs({ ...noteInputs, [taskId]: '' });
        fetchTasks();
      }
    } catch (err) {
      showToast('Failed to add note', 'error');
    }
  };

  const handleToggleSubtask = async (taskId, subtaskId) => {
    try {
      const res = await api.put(`/tasks/${taskId}/subtask/${subtaskId}`);
      if (res.data.success) {
        setTasks((prev) =>
          prev.map((t) => (t._id === taskId ? { ...t, subtasks: res.data.data } : t))
        );
      }
    } catch (err) {
      showToast('Failed to update sub-task', 'error');
    }
  };

  const handleDeliverableUpload = async (taskId, e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      showToast('File exceeds 10 MB limit', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await api.post(`/tasks/${taskId}/deliverable`, {
          name: file.name,
          dataUrl: reader.result,
          mimeType: file.type,
          size: file.size,
        });
        if (res.data.success) {
          showToast('Deliverable uploaded');
          fetchTasks();
        }
      } catch (err) {
        showToast(err.response?.data?.message || 'Failed to upload deliverable', 'error');
      }
    };
    reader.readAsDataURL(file);
  };

  const getPriorityBadge = (priority) => {
    switch (priority) {
      case 'urgent':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#F8ECE9] text-[#8A2418] border border-[#E9C3BC]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#8A2418] animate-pulse" />
            Urgent
          </span>
        );
      case 'high':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#F6EFE2] text-[#8F5413] border border-[#DFCBB5]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#8F5413]" />
            High
          </span>
        );
      case 'medium':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#F4F4F5] text-[#09090B] border border-[#E4E4E7]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#09090B]" />
            Medium
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#F4F4F5] text-[#52525B] border border-[#E4E4E7]">
            Low
          </span>
        );
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#F4F4F5] text-[#09090B] border border-[#E4E4E7]">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#09090B]" />
            Completed
          </span>
        );
      case 'in-progress':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#F6EFE2] text-[#8F5413] border border-[#DFCBB5]">
            <span className="w-2 h-2 rounded-full bg-[#8F5413] animate-pulse" />
            In Progress
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#F4F4F5] text-[#52525B] border border-[#E4E4E7]">
            <Clock className="w-3.5 h-3.5 text-[#52525B]" />
            Pending
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Toast */}
      {toast && (
        <div
          className={`p-4 rounded-xl flex items-center justify-between text-xs font-semibold shadow-lg transition-all animate-in slide-in-from-top-4 ${
            toast.type === 'error'
              ? 'bg-[#B84030] text-white shadow-rose-200'
              : 'bg-[#09090B] text-[#FFFFFF] shadow-emerald-200'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{toast.message}</span>
          </div>
          <button onClick={() => setToast(null)} className="opacity-80 hover:opacity-100 text-base">✕</button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[#09090B] flex items-center gap-2 tracking-tight">
            <CheckSquare className="w-6 h-6 text-[#18181B]" />
            My Assigned Tasks
          </h1>
          <p className="text-xs text-[#52525B] mt-0.5 font-medium">
            Track daily deliverables, manage progress, and collaborate with your team
          </p>
        </div>

        {/* Status Filter Tabs */}
        <div className="flex items-center gap-1 bg-[#FFFFFF] p-1.5 rounded-2xl border border-[#E4E4E7] shadow-warm-sm self-start sm:self-auto overflow-x-auto max-w-full">
          {['all', 'pending', 'in-progress', 'completed'].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize transition-all shrink-0 ${
                statusFilter === tab
                  ? 'bg-[#09090B] text-[#FFFFFF] shadow-warm-sm'
                  : 'text-[#52525B] hover:text-[#09090B] hover:bg-[#F4F4F5]'
              }`}
            >
              {tab.replace('-', ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Task Summary Metrics */}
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

      {/* Task List */}
      <div className="space-y-4">
        {loading ? (
          <div className="bg-[#FFFFFF] rounded-3xl p-12 text-center text-[#71717A] text-xs border border-[#E4E4E7]">
            Loading your tasks...
          </div>
        ) : tasks.length === 0 ? (
          <div className="bg-[#FFFFFF] rounded-3xl p-12 text-center border border-[#E4E4E7] shadow-warm-sm">
            <CheckSquare className="w-10 h-10 text-[#71717A] mx-auto mb-2" />
            <h3 className="text-sm font-bold text-[#09090B]">No tasks found</h3>
            <p className="text-xs text-[#52525B] mt-1">
              You're all caught up! When assignments are delegated by management, they will appear here.
            </p>
          </div>
        ) : (
          tasks.map((task) => {
            const isOverdue =
              task.status !== 'completed' && new Date(task.dueDate) < new Date();
            const isExpanded = expandedTaskId === task._id;

            return (
              <div
                key={task._id}
                className={`bg-[#FFFFFF] rounded-2xl sm:rounded-3xl border transition-all p-5 shadow-warm-sm ${
                  isOverdue
                    ? 'border-[#E9C3BC] shadow-warm-md'
                    : 'border-[#E4E4E7] hover:border-[#09090B]'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {getPriorityBadge(task.priority)}
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F4F4F5] text-[#52525B]">
                        {task.category}
                      </span>
                      {getStatusBadge(task.status)}
                      {isOverdue && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#8A2418] text-[#FFFFFF]">
                          ⚠️ Overdue
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-bold text-[#09090B] break-words">
                      {task.title}
                    </h3>

                    {task.description && (
                      <p className="text-xs text-[#52525B] leading-relaxed whitespace-pre-line">
                        {task.description}
                      </p>
                    )}

                    {task.attachments && task.attachments.length > 0 && (
                      <div className="pt-1.5 space-y-1.5">
                        <div className="text-[11px] font-bold text-[#09090B] flex items-center gap-1">
                          <Paperclip className="w-3 h-3 text-[#18181B]" />
                          Attachments ({task.attachments.length})
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {task.attachments.map((att, idx) => (
                            <a
                              key={idx}
                              href={getPhotoUrl(att.url)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F4F4F5] hover:bg-[#E4E4E7] border border-[#E4E4E7] text-xs font-semibold text-[#09090B] transition-colors max-w-xs group"
                              title={`Open ${att.name}`}
                            >
                              {att.fileType === 'image' ? (
                                <ImageIcon className="w-3.5 h-3.5 shrink-0 text-[#18181B]" />
                              ) : (
                                <FileText className="w-3.5 h-3.5 shrink-0 text-[#09090B]" />
                              )}
                              <span className="truncate">{att.name}</span>
                              <span className="px-1.5 py-0.5 rounded bg-[#FFFFFF] border border-[#E4E4E7] text-[9px] font-bold uppercase text-[#52525B] shrink-0">
                                {att.fileType || 'file'}
                              </span>
                              <ExternalLink className="w-3 h-3 text-[#71717A] group-hover:text-[#09090B] shrink-0" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Sub-tasks Checklist */}
                    {task.subtasks && task.subtasks.length > 0 && (
                      <div className="pt-2 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-bold text-[#09090B]">
                          <span>
                            Checklist ({task.subtasks.filter((s) => s.completed).length}/{task.subtasks.length})
                          </span>
                          <span className="text-[#71717A]">
                            {Math.round(
                              (task.subtasks.filter((s) => s.completed).length / task.subtasks.length) * 100
                            )}%
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-[#F4F4F5] rounded-full overflow-hidden border border-[#E4E4E7]">
                          <div
                            className="h-full bg-[#09090B] transition-all duration-300"
                            style={{
                              width: `${Math.round(
                                (task.subtasks.filter((s) => s.completed).length / task.subtasks.length) * 100
                              )}%`,
                            }}
                          />
                        </div>
                        <div className="space-y-1 pt-1">
                          {task.subtasks.map((st) => (
                            <label
                              key={st._id}
                              className="flex items-center gap-2 text-xs cursor-pointer select-none py-0.5"
                            >
                              <input
                                type="checkbox"
                                checked={Boolean(st.completed)}
                                onChange={() => handleToggleSubtask(task._id, st._id)}
                                className="rounded border-[#E4E4E7] text-[#09090B] focus:ring-[#09090B]"
                              />
                              <span className={st.completed ? 'line-through text-[#71717A]' : 'text-[#09090B] font-medium'}>
                                {st.title}
                              </span>
                            </label>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Proof-of-Work Deliverables */}
                    <div className="pt-2 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F4F4F5] hover:bg-[#E4E4E7] border border-[#E4E4E7] text-[11px] font-bold text-[#09090B] cursor-pointer transition-colors">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload Deliverable (Image/PDF/Word)</span>
                          <input
                            type="file"
                            accept="image/*,.pdf,.doc,.docx"
                            onChange={(e) => handleDeliverableUpload(task._id, e)}
                            className="hidden"
                          />
                        </label>
                      </div>
                      {task.deliverables && task.deliverables.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {task.deliverables.map((del, idx) => (
                            <a
                              key={idx}
                              href={getPhotoUrl(del.url)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[11px] font-semibold text-emerald-900 max-w-xs"
                            >
                              <FileText className="w-3 h-3 shrink-0" />
                              <span className="truncate">{del.name}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-[#52525B] pt-1">
                      <span className="flex items-center gap-1 text-[#09090B] font-medium font-mono text-[11px]">
                        <Calendar className="w-3.5 h-3.5 text-[#18181B]" />
                        Due: {new Date(task.dueDate).toLocaleDateString()}
                      </span>
                      {task.assignedBy?.name && (
                        <span className="flex items-center gap-1 text-[#52525B]">
                          <User className="w-3.5 h-3.5 text-[#71717A]" />
                          Assigned by {task.assignedBy.name}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Action Controls */}
                  <div className="flex sm:flex-col items-center gap-2 self-start sm:self-auto shrink-0 pt-2 sm:pt-0">
                    {task.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => handleStatusChange(task._id, 'in-progress')}
                        className="bg-[#09090B] hover:bg-[#27272A] text-[#FFFFFF] font-bold text-xs px-4 py-2 rounded-xl transition-all shadow-warm-sm border border-[#18181B] active:scale-95"
                      >
                        Start Task
                      </button>
                    )}
                    {task.status === 'in-progress' && (
                      <button
                        type="button"
                        onClick={() => handleStatusChange(task._id, 'completed')}
                        className="bg-[#2D6A4F] hover:bg-[#245741] text-[#FFFFFF] font-bold text-xs px-4 py-2 rounded-xl transition-all shadow-warm-sm active:scale-95"
                      >
                        Complete Task
                      </button>
                    )}
                    {task.status === 'completed' && (
                      <button
                        type="button"
                        onClick={() => handleStatusChange(task._id, 'pending')}
                        className="bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#09090B] font-semibold text-xs px-3 py-1.5 rounded-xl transition-all border border-[#E4E4E7]"
                      >
                        Reopen
                      </button>
                    )}

                    {/* Toggle Progress Notes */}
                    <button
                      type="button"
                      onClick={() => setExpandedTaskId(isExpanded ? null : task._id)}
                      className="text-xs text-[#18181B] hover:text-[#27272A] font-semibold flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[#F4F4F5] transition-colors"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      Notes ({task.progressNotes?.length || 0})
                    </button>
                  </div>
                </div>

                {/* Progress Notes Accordion */}
                {isExpanded && (
                  <div className="mt-4 pt-4 border-t border-[#E4E4E7] space-y-3 animate-in fade-in duration-200">
                    <h4 className="text-xs font-bold text-[#09090B]">Progress Notes & Updates</h4>
                    
                    {task.progressNotes && task.progressNotes.length > 0 ? (
                      <div className="space-y-2">
                        {task.progressNotes.map((note, index) => (
                          <div key={index} className="p-2.5 bg-[#F4F4F5]/70 rounded-xl text-xs space-y-0.5 border border-[#E4E4E7]">
                            <div className="flex items-center justify-between text-[10px] text-[#52525B]">
                              <span className="font-semibold text-[#09090B]">{note.authorName}</span>
                              <span className="font-mono">{new Date(note.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                            </div>
                            <p className="text-[#52525B]">{note.text}</p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-[#71717A] italic">No notes added yet.</p>
                    )}

                    {/* Add note form */}
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        placeholder="Add update (e.g. Render completed, uploaded draft)..."
                        value={noteInputs[task._id] || ''}
                        onChange={(e) =>
                          setNoteInputs({ ...noteInputs, [task._id]: e.target.value })
                        }
                        onKeyDown={(e) => e.key === 'Enter' && handleAddNote(task._id)}
                        className="flex-1 text-xs px-3 py-2 bg-[#F4F4F5] border border-[#E4E4E7] rounded-xl text-[#09090B] placeholder-[#71717A] focus:bg-[#FFFFFF] focus:outline-none focus:ring-2 focus:ring-[#18181B]"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddNote(task._id)}
                        className="bg-[#18181B] hover:bg-[#27272A] text-[#FFFFFF] p-2 rounded-xl text-xs transition-all shadow-warm-sm shrink-0 border border-[#27272A] active:scale-95"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

    </div>
  );
}

