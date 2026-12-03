const { Resend } = require('resend');

const PORTAL_URL = process.env.PORTAL_URL || process.env.CLIENT_URL || 'https://emp.jacmedialand.com';

const isResendConfigured = () => Boolean(process.env.RESEND_API_KEY);

let resendClient = null;
const getResendClient = () => {
  if (!isResendConfigured()) return null;
  if (!resendClient) {
    resendClient = new Resend(process.env.RESEND_API_KEY);
  }
  return resendClient;
};

const DEFAULT_FROM = 'JAC MediaLand Portal <hr@jacmedialand.com>';

const getFromAddress = () => {
  const configured = (process.env.RESEND_FROM_EMAIL || '').trim();
  if (!configured) return DEFAULT_FROM;
  // Resend blocks public webmail domains like @gmail.com; fall back to verified domain
  if (/@(gmail\.com|yahoo\.|outlook\.|hotmail\.)/i.test(configured)) {
    console.warn(`[Resend Notice] Ignoring unverified webmail sender "${configured}", using ${DEFAULT_FROM}`);
    return DEFAULT_FROM;
  }
  return configured;
};

/**
 * Resolve recipient email for an employee:
 * Uses personalEmail (e.g. personal Gmail) if provided, otherwise falls back to work email.
 */
const getUserEmails = (user) => {
  if (!user) return [];
  if (user.personalEmail && user.personalEmail.includes('@')) {
    return [user.personalEmail.trim().toLowerCase()];
  }
  if (user.email && user.email.includes('@')) {
    return [user.email.trim().toLowerCase()];
  }
  return [];
};

/**
 * Resolve Admin notification recipient(s):
 * Defaults to hr@jacmedialand.com (or ADMIN_NOTIFICATION_EMAIL env variable).
 */
const getAdminEmails = async () => {
  const configured = process.env.ADMIN_NOTIFICATION_EMAIL || 'hr@jacmedialand.com';
  return configured
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.includes('@'));
};

/**
 * Render branded JAC MediaLand HTML email wrapper.
 */
const buildHtmlEmail = ({ title, subtitle = 'JAC MediaLand Attendance & Operations', bodyHtml, ctaLabel, ctaUrl }) => {
  const buttonHtml = ctaLabel
    ? `<div style="margin-top:24px;">
        <a href="${ctaUrl || PORTAL_URL}" style="display:inline-block;background-color:#C25E37;color:#FAF6EE;text-decoration:none;font-weight:700;font-size:13px;padding:12px 22px;border-radius:10px;">
          ${ctaLabel}
        </a>
      </div>`
    : '';

  return `
  <div style="background-color:#F1EDE4;padding:28px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#23201B;">
    <div style="max-width:560px;margin:0 auto;background-color:#FAF6EE;border:1px solid #DCD4C4;border-radius:18px;overflow:hidden;">
      <div style="background-color:#1B3B34;padding:20px 24px;color:#FAF6EE;">
        <div style="font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:#A9C7B5;font-weight:700;">${subtitle}</div>
        <h1 style="margin:6px 0 0 0;font-size:18px;font-weight:800;color:#FAF6EE;">${title}</h1>
      </div>
      <div style="padding:24px;font-size:13.5px;line-height:1.6;color:#23201B;">
        ${bodyHtml}
        ${buttonHtml}
      </div>
      <div style="padding:14px 24px;background-color:#EAE4D6;border-top:1px solid #DCD4C4;font-size:11px;color:#5A5347;">
        Sent automatically by JAC MediaLand Workforce Portal • <a href="${PORTAL_URL}" style="color:#1B3B34;font-weight:600;text-decoration:none;">${PORTAL_URL}</a>
      </div>
    </div>
  </div>`;
};

/**
 * Core non-blocking Resend email sender.
 */
const sendEmail = async ({ to, subject, title, bodyHtml, ctaLabel = 'Open Portal', ctaUrl = PORTAL_URL }) => {
  const recipients = (Array.isArray(to) ? to : [to]).filter((e) => e && e.includes('@'));
  if (recipients.length === 0) return { skipped: true, reason: 'no_recipients' };

  const client = getResendClient();
  if (!client) {
    return { skipped: true, reason: 'resend_not_configured' };
  }

  try {
    const from = getFromAddress();
    const html = buildHtmlEmail({ title, bodyHtml, ctaLabel, ctaUrl });
    const { data, error } = await client.emails.send({
      from,
      to: recipients,
      subject,
      html,
    });

    if (error) {
      console.error('[Resend Error]:', JSON.stringify(error), 'to:', recipients, 'from:', from);
      return { success: false, error };
    }
    console.log(`[Resend Sent] id=${data?.id} to=${recipients.join(',')} subject="${subject}"`);
    return { success: true, id: data?.id };
  } catch (err) {
    console.error('[Resend Exception]:', err.message);
    return { success: false, error: err.message };
  }
};

// ============================================================================
// Operation-Specific Email Notifications
// ============================================================================

const notifyEmployeeCreated = async ({ employee, plainPassword }) => {
  const recipients = getUserEmails(employee);
  return sendEmail({
    to: recipients,
    subject: `Welcome to JAC MediaLand — Your Portal Account (${employee.employeeId})`,
    title: `Welcome aboard, ${employee.name}!`,
    bodyHtml: `
      <p>Your JAC MediaLand Attendance & Operations Portal account has been created.</p>
      <div style="background:#EAE4D6;border:1px solid #DCD4C4;border-radius:12px;padding:14px 16px;margin:14px 0;">
        <div><strong>Employee ID:</strong> ${employee.employeeId}</div>
        <div><strong>Work Email:</strong> ${employee.email}</div>
        ${employee.personalEmail ? `<div><strong>Personal Email:</strong> ${employee.personalEmail}</div>` : ''}
        <div><strong>Temporary Password:</strong> <code>${plainPassword}</code></div>
        <div><strong>Shift Timing:</strong> ${employee.shiftStartTime} – ${employee.shiftEndTime}</div>
      </div>
      <p style="font-size:12px;color:#5A5347;">Please log in and update your password from your Profile page.</p>
    `,
    ctaLabel: 'Login to Portal',
    ctaUrl: `${PORTAL_URL}/login`,
  });
};

const notifyEmployeeUpdated = async ({ employee }) => {
  const recipients = getUserEmails(employee);
  return sendEmail({
    to: recipients,
    subject: `Account Details Updated (${employee.employeeId})`,
    title: 'Your Staff Profile Was Updated',
    bodyHtml: `
      <p>Hi ${employee.name}, an administrator updated your account details.</p>
      <div style="background:#EAE4D6;border:1px solid #DCD4C4;border-radius:12px;padding:14px 16px;margin:14px 0;">
        <div><strong>Department:</strong> ${employee.department}</div>
        <div><strong>Designation:</strong> ${employee.designation}</div>
        <div><strong>Shift:</strong> ${employee.shiftStartTime} – ${employee.shiftEndTime}</div>
        <div><strong>Status:</strong> ${employee.status}</div>
      </div>
    `,
    ctaLabel: 'View Profile',
    ctaUrl: `${PORTAL_URL}/profile`,
  });
};

const notifyAttendancePunch = async ({ employee, type, record }) => {
  const recipients = getUserEmails(employee);
  const isClockOut = type === 'Clock Out';
  return sendEmail({
    to: recipients,
    subject: `${type} Confirmed — ${record.date}`,
    title: `${type} Recorded`,
    bodyHtml: `
      <p>Hi ${employee.name}, your <strong>${type}</strong> has been recorded for <strong>${record.date}</strong>.</p>
      <div style="background:#EAE4D6;border:1px solid #DCD4C4;border-radius:12px;padding:14px 16px;margin:14px 0;">
        <div><strong>Status:</strong> ${String(record.status || 'present').toUpperCase()}</div>
        ${isClockOut && record.totalHours ? `<div><strong>Total Worked:</strong> ${record.totalHours} hrs</div>` : ''}
        <div><strong>Location:</strong> ${(isClockOut ? record.clockOut?.location : record.clockIn?.location) || 'Office'}</div>
      </div>
    `,
    ctaLabel: 'View My Attendance',
    ctaUrl: `${PORTAL_URL}/my-attendance`,
  });
};

const notifyExceptionRequested = async ({ employee, requestType, record, adminEmails }) => {
  return sendEmail({
    to: adminEmails,
    subject: `Approval Needed: ${requestType} — ${employee.name} (${employee.employeeId})`,
    title: `${requestType} Request`,
    bodyHtml: `
      <p><strong>${employee.name}</strong> (${employee.employeeId}) submitted a <strong>${requestType}</strong> request for <strong>${record.date}</strong>.</p>
      <div style="background:#EAE4D6;border:1px solid #DCD4C4;border-radius:12px;padding:14px 16px;margin:14px 0;">
        <div><strong>Reason:</strong> ${record.pendingRequest?.note || 'No note provided'}</div>
        <div><strong>Location:</strong> ${record.pendingRequest?.location || 'Office'}</div>
      </div>
    `,
    ctaLabel: 'Review Request',
    ctaUrl: `${PORTAL_URL}/admin/attendance`,
  });
};

const notifyExceptionReviewed = async ({ employee, requestType, status, adminRemarks, date }) => {
  const recipients = getUserEmails(employee);
  const label = status === 'approved' ? 'Approved' : 'Rejected';
  return sendEmail({
    to: recipients,
    subject: `${requestType} ${label} — ${date}`,
    title: `${requestType} ${label}`,
    bodyHtml: `
      <p>Hi ${employee.name}, your <strong>${requestType}</strong> request for <strong>${date}</strong> has been <strong>${label.toLowerCase()}</strong>.</p>
      ${adminRemarks ? `<p><strong>Admin Remarks:</strong> ${adminRemarks}</p>` : ''}
    `,
    ctaLabel: 'View My Attendance',
    ctaUrl: `${PORTAL_URL}/my-attendance`,
  });
};

const notifyManualAttendance = async ({ employee, record, adminName }) => {
  const recipients = getUserEmails(employee);
  return sendEmail({
    to: recipients,
    subject: `Attendance Updated by Admin — ${record.date}`,
    title: 'Manual Attendance Recorded',
    bodyHtml: `
      <p>Hi ${employee.name}, <strong>${adminName || 'Admin'}</strong> recorded/updated your attendance for <strong>${record.date}</strong>.</p>
      <div style="background:#EAE4D6;border:1px solid #DCD4C4;border-radius:12px;padding:14px 16px;margin:14px 0;">
        <div><strong>Status:</strong> ${String(record.status).toUpperCase()}</div>
        ${record.totalHours ? `<div><strong>Total Hours:</strong> ${record.totalHours} hrs</div>` : ''}
        ${record.adminRemark ? `<div><strong>Note:</strong> ${record.adminRemark}</div>` : ''}
      </div>
    `,
    ctaLabel: 'View My Attendance',
    ctaUrl: `${PORTAL_URL}/my-attendance`,
  });
};

const notifyLeaveApplied = async ({ employee, leave, adminEmails }) => {
  const startStr = new Date(leave.startDate).toLocaleDateString();
  const endStr = new Date(leave.endDate).toLocaleDateString();

  await sendEmail({
    to: adminEmails,
    subject: `New Leave Request: ${employee.name} — ${leave.leaveType}`,
    title: 'Leave Approval Needed',
    bodyHtml: `
      <p><strong>${employee.name}</strong> (${employee.employeeId}) applied for <strong>${leave.leaveType}</strong>.</p>
      <div style="background:#EAE4D6;border:1px solid #DCD4C4;border-radius:12px;padding:14px 16px;margin:14px 0;">
        <div><strong>Dates:</strong> ${startStr} to ${endStr} (${leave.totalDays} day(s))</div>
        <div><strong>Reason:</strong> ${leave.reason}</div>
      </div>
    `,
    ctaLabel: 'Review Leave',
    ctaUrl: `${PORTAL_URL}/admin/leaves`,
  });

  return sendEmail({
    to: getUserEmails(employee),
    subject: `Leave Application Submitted — ${leave.leaveType}`,
    title: 'Leave Request Received',
    bodyHtml: `
      <p>Hi ${employee.name}, your <strong>${leave.leaveType}</strong> request (${startStr} to ${endStr}, ${leave.totalDays} day(s)) has been submitted for Admin review.</p>
    `,
    ctaLabel: 'View My Leaves',
    ctaUrl: `${PORTAL_URL}/my-leaves`,
  });
};

const notifyLeaveReviewed = async ({ employee, leave, status, adminRemarks }) => {
  const recipients = getUserEmails(employee);
  const label = status === 'approved' ? 'Approved' : 'Rejected';
  return sendEmail({
    to: recipients,
    subject: `Leave ${label}: ${leave.leaveType}`,
    title: `Leave Request ${label}`,
    bodyHtml: `
      <p>Hi ${employee.name}, your <strong>${leave.leaveType}</strong> request (${new Date(leave.startDate).toLocaleDateString()} – ${new Date(leave.endDate).toLocaleDateString()}) has been <strong>${label.toLowerCase()}</strong>.</p>
      ${adminRemarks ? `<p><strong>Admin Remarks:</strong> ${adminRemarks}</p>` : ''}
    `,
    ctaLabel: 'View My Leaves',
    ctaUrl: `${PORTAL_URL}/my-leaves`,
  });
};

const notifyTaskAssigned = async ({ employee, task, assignerName }) => {
  const recipients = getUserEmails(employee);
  const attachmentCount = task.attachments?.length || 0;
  return sendEmail({
    to: recipients,
    subject: `New Task Assigned: ${task.title}`,
    title: 'New Task Assignment',
    bodyHtml: `
      <p>Hi ${employee.name}, <strong>${assignerName || 'Admin'}</strong> assigned a new task to you.</p>
      <div style="background:#EAE4D6;border:1px solid #DCD4C4;border-radius:12px;padding:14px 16px;margin:14px 0;">
        <div><strong>Title:</strong> ${task.title}</div>
        <div><strong>Priority:</strong> ${String(task.priority || 'medium').toUpperCase()}</div>
        <div><strong>Category:</strong> ${task.category || 'General'}</div>
        <div><strong>Due Date:</strong> ${new Date(task.dueDate).toLocaleDateString()}</div>
        ${attachmentCount > 0 ? `<div><strong>Attachments:</strong> ${attachmentCount} file(s) attached</div>` : ''}
      </div>
      ${task.description ? `<p>${task.description}</p>` : ''}
    `,
    ctaLabel: 'Open My Tasks',
    ctaUrl: `${PORTAL_URL}/tasks`,
  });
};

const notifyTaskStatusUpdated = async ({ task, employeeName, recipients, newStatus }) => {
  return sendEmail({
    to: recipients,
    subject: `Task "${task.title}" marked ${newStatus}`,
    title: 'Task Status Updated',
    bodyHtml: `
      <p><strong>${employeeName || 'Team Member'}</strong> updated the status of <strong>${task.title}</strong> to <strong>${newStatus.toUpperCase()}</strong>.</p>
    `,
    ctaLabel: 'View Tasks',
    ctaUrl: `${PORTAL_URL}/admin/tasks`,
  });
};

const notifyTaskNoteAdded = async ({ task, noteText, authorName, recipients }) => {
  return sendEmail({
    to: recipients,
    subject: `New Note on Task: ${task.title}`,
    title: 'Task Progress Note',
    bodyHtml: `
      <p><strong>${authorName}</strong> added a progress note on <strong>${task.title}</strong>:</p>
      <div style="background:#EAE4D6;border:1px solid #DCD4C4;border-radius:12px;padding:14px 16px;margin:14px 0;">
        "${noteText}"
      </div>
    `,
    ctaLabel: 'View Task',
    ctaUrl: `${PORTAL_URL}/tasks`,
  });
};

module.exports = {
  isResendConfigured,
  getFromAddress,
  getUserEmails,
  getAdminEmails,
  sendEmail,
  notifyEmployeeCreated,
  notifyEmployeeUpdated,
  notifyAttendancePunch,
  notifyExceptionRequested,
  notifyExceptionReviewed,
  notifyManualAttendance,
  notifyLeaveApplied,
  notifyLeaveReviewed,
  notifyTaskAssigned,
  notifyTaskStatusUpdated,
  notifyTaskNoteAdded,
};
