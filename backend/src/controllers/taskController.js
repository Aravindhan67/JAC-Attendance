const Task = require('../models/Task');
const User = require('../models/User');
const { saveAttachmentFile } = require('../utils/photoStorage');
const {
  getUserEmails,
  getAdminEmails,
  notifyTaskAssigned,
  notifyTaskStatusUpdated,
  notifyTaskNoteAdded,
} = require('../utils/emailService');

// Helper to process task attachments (upload new base64 files, keep existing URLs)
const processTaskAttachments = async (attachments = []) => {
  if (!Array.isArray(attachments)) return [];
  const processed = [];

  for (const item of attachments) {
    if (!item) continue;
    if (item.url && !item.dataUrl) {
      processed.push({
        name: item.name || 'Attachment',
        url: item.url,
        fileType: item.fileType || 'file',
        mimeType: item.mimeType || '',
        size: item.size || 0,
      });
    } else if (item.dataUrl) {
      const uploaded = await saveAttachmentFile(
        item.dataUrl,
        item.name || 'attachment',
        item.mimeType || '',
        'task'
      );
      if (uploaded?.url) {
        processed.push({
          name: item.name || 'Attachment',
          url: uploaded.url,
          fileType: uploaded.fileType || 'file',
          mimeType: item.mimeType || '',
          size: item.size || 0,
        });
      }
    }
  }

  return processed;
};

// @desc Create a new task (Admin / Manager)
// @route POST /api/tasks
exports.createTask = async (req, res) => {
  try {
    const { title, description, assignedTo, priority, category, dueDate, department, attachments, subtasks } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ success: false, message: 'Task Title is required' });
    }
    if (!assignedTo) {
      return res.status(400).json({ success: false, message: 'Please select an employee to assign this task to' });
    }
    if (!dueDate) {
      return res.status(400).json({ success: false, message: 'Due Date is required' });
    }

    const assignee = await User.findById(assignedTo);
    if (!assignee) {
      return res.status(404).json({ success: false, message: 'Selected assignee was not found in database' });
    }

    // Clean & normalize priority
    const cleanPriority = (priority || 'medium').toString().toLowerCase().trim();
    const validPriorities = ['low', 'medium', 'high', 'urgent'];
    const finalPriority = validPriorities.includes(cleanPriority) ? cleanPriority : 'medium';

    // Parse due date safely
    const parsedDueDate = new Date(dueDate);
    if (isNaN(parsedDueDate.getTime())) {
      return res.status(400).json({ success: false, message: 'Invalid Due Date format' });
    }

    // Determine assigner
    const assignerId = req.user ? req.user._id : assignedTo;

    // Process any attached files (Image, PDF, Word)
    const processedAttachments = await processTaskAttachments(attachments);
    const cleanSubtasks = Array.isArray(subtasks)
      ? subtasks
          .filter((s) => s && (typeof s === 'string' ? s.trim() : s.title?.trim()))
          .map((s) => ({
            title: typeof s === 'string' ? s.trim() : s.title.trim(),
            completed: typeof s === 'object' ? Boolean(s.completed) : false,
          }))
      : [];

    const task = new Task({
      title: title.trim(),
      description: (description || '').trim(),
      assignedTo,
      assignedBy: assignerId,
      department: department || assignee.department || 'General',
      priority: finalPriority,
      category: (category || 'General').trim(),
      dueDate: parsedDueDate,
      status: 'pending',
      attachments: processedAttachments,
      subtasks: cleanSubtasks,
    });

    await task.save();

    const populatedTask = await Task.findById(task._id)
      .populate('assignedTo', 'name employeeId department designation profileImage')
      .populate('assignedBy', 'name role');

    console.log(`[Task Created] ID: ${task._id}, Title: "${task.title}", AssignedTo: ${assignee.name}`);

    notifyTaskAssigned({
      employee: assignee,
      task: populatedTask || task,
      assignerName: req.user?.name || 'Admin',
    }).catch((e) => console.warn('[Email Notice]:', e.message));

    res.status(201).json({
      success: true,
      message: 'Task created and assigned successfully',
      data: populatedTask,
    });
  } catch (error) {
    console.error('[Create Task Error]:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Server error while creating task',
    });
  }
};

// @desc Get logged-in user's assigned tasks
// @route GET /api/tasks/my-tasks
exports.getMyTasks = async (req, res) => {
  try {
    const { status, priority } = req.query;
    const filter = { assignedTo: req.user._id };

    if (status && status !== 'all') {
      filter.status = status.toLowerCase();
    }
    if (priority && priority !== 'all') {
      filter.priority = priority.toLowerCase();
    }

    const tasks = await Task.find(filter)
      .populate('assignedBy', 'name role')
      .sort({ dueDate: 1, createdAt: -1 });

    const now = new Date();
    const stats = {
      total: tasks.length,
      pending: tasks.filter((t) => t.status === 'pending').length,
      inProgress: tasks.filter((t) => t.status === 'in-progress').length,
      completed: tasks.filter((t) => t.status === 'completed').length,
      overdue: tasks.filter((t) => t.status !== 'completed' && new Date(t.dueDate) < now).length,
    };

    res.json({ success: true, count: tasks.length, data: tasks, stats });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Admin: Get all tasks with filtering
// @route GET /api/tasks/all
exports.getAllTasks = async (req, res) => {
  try {
    const { status, priority, department, assignedTo } = req.query;
    const filter = {};

    if (status && status !== 'all') {
      filter.status = status.toLowerCase();
    }
    if (priority && priority !== 'all') {
      filter.priority = priority.toLowerCase();
    }
    if (department && department !== 'All') {
      filter.department = department;
    }
    if (assignedTo && assignedTo !== 'All') {
      filter.assignedTo = assignedTo;
    }

    const tasks = await Task.find(filter)
      .populate('assignedTo', 'name employeeId department designation profileImage')
      .populate('assignedBy', 'name role')
      .sort({ dueDate: 1, createdAt: -1 });

    const now = new Date();
    const stats = {
      total: tasks.length,
      pending: tasks.filter((t) => t.status === 'pending').length,
      inProgress: tasks.filter((t) => t.status === 'in-progress').length,
      completed: tasks.filter((t) => t.status === 'completed').length,
      overdue: tasks.filter((t) => t.status !== 'completed' && new Date(t.dueDate) < now).length,
    };

    res.json({ success: true, count: tasks.length, data: tasks, stats });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Update task status (Employee or Admin)
// @route PUT /api/tasks/:id/status
exports.updateTaskStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const cleanStatus = (status || '').toLowerCase().trim();

    if (!['pending', 'in-progress', 'completed', 'cancelled'].includes(cleanStatus)) {
      return res.status(400).json({ success: false, message: 'Invalid status value' });
    }

    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ success: false, message: 'Task not found' });
    }

    task.status = cleanStatus;
    if (cleanStatus === 'completed') {
      task.completedAt = new Date();
    } else {
      task.completedAt = null;
    }

    await task.save();

    getAdminEmails(User)
      .then((adminEmails) =>
        notifyTaskStatusUpdated({
          task,
          employeeName: req.user?.name || 'Team Member',
          recipients: adminEmails,
          newStatus: cleanStatus,
        })
      )
      .catch((e) => console.warn('[Email Notice]:', e.message));

    res.json({ success: true, message: `Task status updated to ${cleanStatus}`, data: task });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Add a progress note to task
// @route POST /api/tasks/:id/note
exports.addProgressNote = async (req, res) => {
  try {
    const { text } = req.body;
    if (!text || !text.trim()) {
      return res.status(400).json({ success: false, message: 'Note text cannot be empty' });
    }

    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ success: false, message: 'Task not found' });
    }

    task.progressNotes.push({
      text: text.trim(),
      authorName: req.user ? req.user.name : 'Team Member',
      createdAt: new Date(),
    });

    await task.save();

    getAdminEmails(User)
      .then((adminEmails) =>
        notifyTaskNoteAdded({
          task,
          noteText: text.trim(),
          authorName: req.user ? req.user.name : 'Team Member',
          recipients: adminEmails,
        })
      )
      .catch((e) => console.warn('[Email Notice]:', e.message));

    res.json({ success: true, message: 'Progress note added', data: task.progressNotes });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Admin: Edit task details
// @route PUT /api/tasks/:id
exports.updateTask = async (req, res) => {
  try {
    const { title, description, assignedTo, priority, category, dueDate, department, attachments, subtasks } = req.body;

    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ success: false, message: 'Task not found' });
    }

    if (title) task.title = title.trim();
    if (description !== undefined) task.description = description.trim();
    if (assignedTo) task.assignedTo = assignedTo;
    if (priority) task.priority = priority.toLowerCase().trim();
    if (category) task.category = category.trim();
    if (dueDate) task.dueDate = new Date(dueDate);
    if (department) task.department = department;
    if (attachments !== undefined) {
      task.attachments = await processTaskAttachments(attachments);
    }
    if (Array.isArray(subtasks)) {
      task.subtasks = subtasks
        .filter((s) => s && (typeof s === 'string' ? s.trim() : s.title?.trim()))
        .map((s) => ({
          title: typeof s === 'string' ? s.trim() : s.title.trim(),
          completed: typeof s === 'object' ? Boolean(s.completed) : false,
        }));
    }

    await task.save();

    const populated = await Task.findById(task._id)
      .populate('assignedTo', 'name employeeId department designation profileImage')
      .populate('assignedBy', 'name');

    res.json({ success: true, message: 'Task updated successfully', data: populated });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Admin: Delete task
// @route DELETE /api/tasks/:id
exports.deleteTask = async (req, res) => {
  try {
    const task = await Task.findByIdAndDelete(req.params.id);
    if (!task) {
      return res.status(404).json({ success: false, message: 'Task not found' });
    }
    res.json({ success: true, message: 'Task deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Toggle subtask completion
// @route PUT /api/tasks/:id/subtask/:subtaskId
exports.toggleSubtask = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ success: false, message: 'Task not found' });
    }
    const sub = task.subtasks.id(req.params.subtaskId);
    if (!sub) {
      return res.status(404).json({ success: false, message: 'Sub-task not found' });
    }
    sub.completed = !sub.completed;
    await task.save();
    res.json({ success: true, data: task.subtasks });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc Upload proof-of-work deliverable attachment on a task
// @route POST /api/tasks/:id/deliverable
exports.addDeliverable = async (req, res) => {
  try {
    const { name, dataUrl, mimeType, size } = req.body;
    if (!dataUrl || !name) {
      return res.status(400).json({ success: false, message: 'File name and data are required' });
    }

    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({ success: false, message: 'Task not found' });
    }

    const uploaded = await saveAttachmentFile(dataUrl, name, mimeType || '', 'deliverable');
    if (!uploaded?.url) {
      return res.status(400).json({ success: false, message: 'Failed to process deliverable file' });
    }

    task.deliverables.push({
      name,
      url: uploaded.url,
      fileType: uploaded.fileType || 'file',
      mimeType: mimeType || '',
      size: size || 0,
      uploadedBy: req.user?.name || 'Employee',
      uploadedAt: new Date(),
    });

    await task.save();
    res.status(201).json({ success: true, message: 'Deliverable uploaded successfully', data: task.deliverables });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
