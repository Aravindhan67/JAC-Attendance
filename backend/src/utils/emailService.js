const { Resend } = require('resend');

const PORTAL_URL = process.env.PORTAL_URL || process.env.CLIENT_URL || 'https://emp.jacmedialand.com';
const DEFAULT_FROM = 'JAC MediaLand Portal <hr@jacmedialand.com>';
const TIMEZONE = 'Asia/Kolkata';

const isResendConfigured = () => Boolean(process.env.RESEND_API_KEY);

let resendClient = null;
const getResendClient = () => {
  if (!isResendConfigured()) return null;
  if (!resendClient) {
    resendClient = new Resend(process.env.RESEND_API_KEY);
  }
  return resendClient;
};

const getFromAddress = () => {
  const configured = (process.env.RESEND_FROM_EMAIL || '').trim();
  if (!configured) return DEFAULT_FROM;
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

// ============================================================================
// Formatting & HTML Helpers
// ============================================================================

const escapeHtml = (value = '') => {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

const formatDateReadable = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: TIMEZONE,
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
};

const formatTimeIST = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d);
};

const renderBadge = (label, tone = 'neutral') => {
  const palettes = {
    success: { bg: '#E2ECE6', text: '#1B3B34', border: '#BCD3C5' },
    warning: { bg: '#F6EFE2', text: '#8F5413', border: '#DFCBB5' },
    danger: { bg: '#FBEBE8', text: '#9C2B1B', border: '#F2C0B7' },
    accent: { bg: '#FAF2ED', text: '#A74E2B', border: '#E8C5B5' },
    neutral: { bg: '#EAE4D6', text: '#23201B', border: '#DCD4C4' },
  };
  const p = palettes[tone] || palettes.neutral;
  return `<span style="display:inline-block;padding:3px 10px;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:0.4px;text-transform:uppercase;background-color:${p.bg};color:${p.text};border:1px solid ${p.border};">${escapeHtml(label)}</span>`;
};

const statusTone = (status = '') => {
  const s = String(status).toLowerCase();
  if (['approved', 'present', 'completed', 'active'].includes(s)) return 'success';
  if (['pending', 'in-progress', 'late', 'half-day', 'medium'].includes(s)) return 'warning';
  if (['rejected', 'absent', 'urgent', 'high', 'inactive', 'cancelled'].includes(s)) return 'danger';
  return 'neutral';
};

/**
 * Render a clean two-column key-value details table (email-client safe).
 */
const renderDetailsTable = (rows = []) => {
  const validRows = rows.filter((r) => r && r.value !== undefined && r.value !== null && r.value !== '');
  if (validRows.length === 0) return '';

  const trs = validRows
    .map(
      (row, idx) => `
      <tr>
        <td style="padding:10px 14px;font-size:12px;font-weight:700;color:#5A5347;width:38%;vertical-align:top;${
          idx > 0 ? 'border-top:1px solid #DCD4C4;' : ''
        }">${escapeHtml(row.label)}</td>
        <td style="padding:10px 14px;font-size:13px;font-weight:600;color:#23201B;vertical-align:top;${
          idx > 0 ? 'border-top:1px solid #DCD4C4;' : ''
        }">${row.isHtml ? row.value : escapeHtml(row.value)}</td>
      </tr>`
    )
    .join('');

  return `
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:18px 0;background-color:#F4EFE6;border:1px solid #DCD4C4;border-radius:12px;border-collapse:separate;overflow:hidden;">
    ${trs}
  </table>`;
};

const renderCallout = (label, text) => {
  if (!text) return '';
  return `
  <div style="margin:16px 0;padding:14px 16px;background-color:#F4EFE6;border-left:4px solid #C25E37;border-radius:0 10px 10px 0;">
    <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.6px;color:#8F5413;margin-bottom:4px;">${escapeHtml(label)}</div>
    <div style="font-size:13px;color:#23201B;line-height:1.55;white-space:pre-line;">${escapeHtml(text)}</div>
  </div>`;
};

/**
 * Render branded JAC MediaLand HTML email wrapper.
 */
const buildHtmlEmail = ({
  category = 'WORKFORCE NOTIFICATION',
  title,
  bodyHtml,
  ctaLabel,
  ctaUrl,
}) => {
  const buttonHtml = ctaLabel
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:24px;">
        <tr>
          <td style="border-radius:10px;background-color:#09090B;">
            <a href="${ctaUrl || PORTAL_URL}" target="_blank" style="display:inline-block;padding:12px 24px;font-size:13px;font-weight:700;color:#FFFFFF;text-decoration:none;letter-spacing:0.2px;">
              ${escapeHtml(ctaLabel)} &rarr;
            </a>
          </td>
        </tr>
      </table>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F4F4F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#09090B;">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background-color:#F4F4F5;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:600px;background-color:#FFFFFF;border:1px solid #E4E4E7;border-radius:18px;overflow:hidden;">
          <!-- Header -->
          <tr>
            <td style="background-color:#09090B;padding:24px 28px;">
              <div style="font-size:10px;font-weight:800;letter-spacing:1.6px;text-transform:uppercase;color:#A1A1AA;">
                JAC MEDIALAND &bull; DREAM ZONE &bull; ${escapeHtml(category)}
              </div>
              <h1 style="margin:8px 0 0 0;font-size:20px;line-height:1.3;font-weight:800;color:#FFFFFF;">
                ${escapeHtml(title)}
              </h1>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:28px;font-size:14px;line-height:1.65;color:#09090B;">
              ${bodyHtml}
              ${buttonHtml}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:16px 28px;background-color:#F4F4F5;border-top:1px solid #E4E4E7;font-size:11.5px;line-height:1.5;color:#52525B;">
              <div><strong style="color:#09090B;">JAC MediaLand — Dream Zone Portal</strong></div>
              <div style="margin-top:2px;">
                This is an automated system notification. For assistance, reply to this email or visit
                <a href="${PORTAL_URL}" style="color:#09090B;font-weight:700;text-decoration:none;">${PORTAL_URL}</a>.
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
};

/**
 * Core non-blocking Resend email sender.
 */
const sendEmail = async ({
  to,
  subject,
  category = 'WORKFORCE NOTIFICATION',
  title,
  bodyHtml,
  ctaLabel = 'Open Portal',
  ctaUrl = PORTAL_URL,
}) => {
  const recipients = (Array.isArray(to) ? to : [to]).filter((e) => e && e.includes('@'));
  if (recipients.length === 0) return { skipped: true, reason: 'no_recipients' };

  const client = getResendClient();
  if (!client) {
    return { skipped: true, reason: 'resend_not_configured' };
  }

  try {
    const from = getFromAddress();
    const html = buildHtmlEmail({ category, title, bodyHtml, ctaLabel, ctaUrl });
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
    category: 'STAFF ONBOARDING',
    subject: `Welcome to JAC MediaLand — Your Portal Account (${employee.employeeId})`,
    title: `Welcome to JAC MediaLand, ${employee.name}!`,
    bodyHtml: `
      <p style="margin:0 0 12px 0;">Hello <strong>${escapeHtml(employee.name)}</strong>,</p>
      <p style="margin:0 0 12px 0;">Your employee account on the <strong>JAC MediaLand Attendance &amp; Operations Portal</strong> has been created. Below are your account credentials and assigned shift details:</p>
      ${renderDetailsTable([
        { label: 'Employee ID', value: employee.employeeId },
        { label: 'Department', value: employee.department || 'General' },
        { label: 'Designation', value: employee.designation || 'Team Member' },
        { label: 'Work Email (Login)', value: employee.email },
        { label: 'Personal Email', value: employee.personalEmail || '' },
        {
          label: 'Temporary Password',
          value: `<code style="background:#EAE4D6;padding:3px 8px;border-radius:6px;border:1px solid #DCD4C4;font-family:monospace;">${escapeHtml(plainPassword)}</code>`,
          isHtml: true,
        },
        { label: 'Assigned Shift', value: `${employee.shiftStartTime || '09:30'} – ${employee.shiftEndTime || '18:30'} IST` },
      ])}
      <p style="margin:12px 0 0 0;font-size:12.5px;color:#5A5347;">For account security, please sign in using your Employee ID or Work Email and update your password from the <strong>Profile</strong> page.</p>
    `,
    ctaLabel: 'Sign In to Portal',
    ctaUrl: `${PORTAL_URL}/login`,
  });
};

const notifyEmployeeUpdated = async ({ employee }) => {
  const recipients = getUserEmails(employee);
  return sendEmail({
    to: recipients,
    category: 'ACCOUNT UPDATE',
    subject: `Staff Profile Updated — ${employee.name} (${employee.employeeId})`,
    title: 'Your Staff Profile Details Were Updated',
    bodyHtml: `
      <p style="margin:0 0 12px 0;">Hello <strong>${escapeHtml(employee.name)}</strong>,</p>
      <p style="margin:0 0 12px 0;">An administrator has updated your staff profile on the JAC MediaLand Portal. Your current profile configuration is listed below:</p>
      ${renderDetailsTable([
        { label: 'Employee ID', value: employee.employeeId },
        { label: 'Department', value: employee.department },
        { label: 'Designation', value: employee.designation },
        { label: 'Access Role', value: String(employee.role || 'employee').toUpperCase() },
        { label: 'Shift Timing', value: `${employee.shiftStartTime} – ${employee.shiftEndTime} IST` },
        { label: 'Account Status', value: renderBadge(employee.status || 'active', statusTone(employee.status)), isHtml: true },
      ])}
    `,
    ctaLabel: 'View My Profile',
    ctaUrl: `${PORTAL_URL}/profile`,
  });
};

const notifyAttendancePunch = async ({ employee, type, record }) => {
  const recipients = getUserEmails(employee);
  const isClockOut = type === 'Clock Out';
  const punchObj = isClockOut ? record.clockOut : record.clockIn;

  return sendEmail({
    to: recipients,
    category: 'ATTENDANCE CONFIRMATION',
    subject: `${type} Confirmed — ${formatDateReadable(record.date)}`,
    title: `${type} Successfully Recorded`,
    bodyHtml: `
      <p style="margin:0 0 12px 0;">Hello <strong>${escapeHtml(employee.name)}</strong>,</p>
      <p style="margin:0 0 12px 0;">Your <strong>${escapeHtml(type)}</strong> punch has been verified and logged in the attendance registry.</p>
      ${renderDetailsTable([
        { label: 'Date', value: formatDateReadable(record.date) },
        { label: `${type} Time`, value: formatTimeIST(punchObj?.timestamp) },
        { label: 'Attendance Status', value: renderBadge(record.status || 'present', statusTone(record.status)), isHtml: true },
        { label: 'Work Location', value: punchObj?.location || 'Office' },
        { label: 'Total Hours Worked', value: isClockOut && record.totalHours ? `${record.totalHours} hrs` : '' },
      ])}
      ${renderCallout('Punch Note', punchObj?.note)}
    `,
    ctaLabel: 'View Attendance History',
    ctaUrl: `${PORTAL_URL}/my-attendance`,
  });
};

const notifyExceptionRequested = async ({ employee, requestType, record, adminEmails }) => {
  return sendEmail({
    to: adminEmails,
    category: 'APPROVAL REQUIRED',
    subject: `Action Required: ${requestType} Request — ${employee.name} (${employee.employeeId})`,
    title: `${requestType} Approval Needed`,
    bodyHtml: `
      <p style="margin:0 0 12px 0;">Hello HR / Admin,</p>
      <p style="margin:0 0 12px 0;"><strong>${escapeHtml(employee.name)}</strong> (${escapeHtml(employee.employeeId)}) has submitted a <strong>${escapeHtml(requestType)}</strong> regularization request that requires your review.</p>
      ${renderDetailsTable([
        { label: 'Employee', value: `${employee.name} (${employee.employeeId})` },
        { label: 'Department', value: employee.department || 'General' },
        { label: 'Request Type', value: renderBadge(requestType, 'warning'), isHtml: true },
        { label: 'Attendance Date', value: formatDateReadable(record.date) },
        { label: 'Submitted At', value: formatTimeIST(record.pendingRequest?.requestedAt) },
        { label: 'Work Location', value: record.pendingRequest?.location || 'Office' },
      ])}
      ${renderCallout('Employee Reason', record.pendingRequest?.note || 'No reason provided')}
    `,
    ctaLabel: 'Review Request in Admin Panel',
    ctaUrl: `${PORTAL_URL}/admin/attendance`,
  });
};

const notifyExceptionReviewed = async ({ employee, requestType, status, adminRemarks, date }) => {
  const recipients = getUserEmails(employee);
  const isApproved = status === 'approved';
  const label = isApproved ? 'Approved' : 'Rejected';

  return sendEmail({
    to: recipients,
    category: 'ATTENDANCE UPDATE',
    subject: `${requestType} ${label} — ${formatDateReadable(date)}`,
    title: `Your ${requestType} Request Was ${label}`,
    bodyHtml: `
      <p style="margin:0 0 12px 0;">Hello <strong>${escapeHtml(employee.name)}</strong>,</p>
      <p style="margin:0 0 12px 0;">Your <strong>${escapeHtml(requestType)}</strong> request for <strong>${escapeHtml(formatDateReadable(date))}</strong> has been reviewed by Administration.</p>
      ${renderDetailsTable([
        { label: 'Request Type', value: requestType },
        { label: 'Attendance Date', value: formatDateReadable(date) },
        { label: 'Decision', value: renderBadge(label, statusTone(status)), isHtml: true },
      ])}
      ${renderCallout('Admin Remarks', adminRemarks)}
      <p style="margin:12px 0 0 0;font-size:12.5px;color:#5A5347;">${
        isApproved
          ? 'Your attendance log has been automatically updated with this approved punch.'
          : 'Your monthly exception allowance was not deducted for this rejected request.'
      }</p>
    `,
    ctaLabel: 'View My Attendance',
    ctaUrl: `${PORTAL_URL}/my-attendance`,
  });
};

const notifyManualAttendance = async ({ employee, record, adminName }) => {
  const recipients = getUserEmails(employee);
  return sendEmail({
    to: recipients,
    category: 'ATTENDANCE RECORDED',
    subject: `Attendance Updated by Admin — ${formatDateReadable(record.date)}`,
    title: 'Manual Attendance Recorded',
    bodyHtml: `
      <p style="margin:0 0 12px 0;">Hello <strong>${escapeHtml(employee.name)}</strong>,</p>
      <p style="margin:0 0 12px 0;"><strong>${escapeHtml(adminName || 'Administrator')}</strong> has recorded or updated your attendance entry in the master registry.</p>
      ${renderDetailsTable([
        { label: 'Date', value: formatDateReadable(record.date) },
        { label: 'Status', value: renderBadge(record.status || 'present', statusTone(record.status)), isHtml: true },
        { label: 'Check-In Time', value: formatTimeIST(record.clockIn?.timestamp) },
        { label: 'Check-Out Time', value: record.clockOut?.timestamp ? formatTimeIST(record.clockOut.timestamp) : '' },
        { label: 'Total Hours', value: record.totalHours ? `${record.totalHours} hrs` : '' },
        { label: 'Work Location', value: record.clockIn?.location || 'Office' },
      ])}
      ${renderCallout('Admin Note', record.adminRemark)}
    `,
    ctaLabel: 'View My Attendance',
    ctaUrl: `${PORTAL_URL}/my-attendance`,
  });
};

const notifyLeaveApplied = async ({ employee, leave, adminEmails }) => {
  const startStr = formatDateReadable(leave.startDate);
  const endStr = formatDateReadable(leave.endDate);
  const dayLabel = `${leave.totalDays} ${leave.totalDays === 1 ? 'day' : 'days'}`;

  await sendEmail({
    to: adminEmails,
    category: 'LEAVE APPROVAL REQUIRED',
    subject: `Leave Request: ${employee.name} (${employee.employeeId}) — ${leave.leaveType}`,
    title: 'New Leave Application Submitted',
    bodyHtml: `
      <p style="margin:0 0 12px 0;">Hello HR / Admin,</p>
      <p style="margin:0 0 12px 0;"><strong>${escapeHtml(employee.name)}</strong> (${escapeHtml(employee.employeeId)}) has applied for leave and is awaiting your approval.</p>
      ${renderDetailsTable([
        { label: 'Employee', value: `${employee.name} (${employee.employeeId})` },
        { label: 'Department', value: employee.department || 'General' },
        { label: 'Leave Type', value: leave.leaveType },
        { label: 'Duration', value: `${startStr} – ${endStr} (${dayLabel})` },
        { label: 'Status', value: renderBadge('Pending Review', 'warning'), isHtml: true },
      ])}
      ${renderCallout('Reason for Leave', leave.reason)}
    `,
    ctaLabel: 'Review Leave Request',
    ctaUrl: `${PORTAL_URL}/admin/leaves`,
  });

  return sendEmail({
    to: getUserEmails(employee),
    category: 'LEAVE APPLICATION',
    subject: `Leave Request Submitted — ${leave.leaveType}`,
    title: 'Your Leave Application Was Received',
    bodyHtml: `
      <p style="margin:0 0 12px 0;">Hello <strong>${escapeHtml(employee.name)}</strong>,</p>
      <p style="margin:0 0 12px 0;">Your leave request has been submitted and forwarded to HR / Admin for review.</p>
      ${renderDetailsTable([
        { label: 'Leave Type', value: leave.leaveType },
        { label: 'Duration', value: `${startStr} – ${endStr} (${dayLabel})` },
        { label: 'Current Status', value: renderBadge('Pending Approval', 'warning'), isHtml: true },
      ])}
      ${renderCallout('Your Reason', leave.reason)}
    `,
    ctaLabel: 'Track Leave Status',
    ctaUrl: `${PORTAL_URL}/my-leaves`,
  });
};

const notifyLeaveReviewed = async ({ employee, leave, status, adminRemarks }) => {
  const recipients = getUserEmails(employee);
  const label = status === 'approved' ? 'Approved' : 'Rejected';
  const startStr = formatDateReadable(leave.startDate);
  const endStr = formatDateReadable(leave.endDate);
  const dayLabel = `${leave.totalDays} ${leave.totalDays === 1 ? 'day' : 'days'}`;

  return sendEmail({
    to: recipients,
    category: 'LEAVE DECISION',
    subject: `Leave Request ${label}: ${leave.leaveType} (${startStr})`,
    title: `Your Leave Request Was ${label}`,
    bodyHtml: `
      <p style="margin:0 0 12px 0;">Hello <strong>${escapeHtml(employee.name)}</strong>,</p>
      <p style="margin:0 0 12px 0;">Your leave application has been reviewed by Administration. Details are below:</p>
      ${renderDetailsTable([
        { label: 'Leave Type', value: leave.leaveType },
        { label: 'Duration', value: `${startStr} – ${endStr} (${dayLabel})` },
        { label: 'Decision', value: renderBadge(label, statusTone(status)), isHtml: true },
      ])}
      ${renderCallout('Admin Remarks', adminRemarks)}
    `,
    ctaLabel: 'View My Leaves',
    ctaUrl: `${PORTAL_URL}/my-leaves`,
  });
};

const notifyTaskAssigned = async ({ employee, task, assignerName }) => {
  const recipients = getUserEmails(employee);
  const attachments = Array.isArray(task.attachments) ? task.attachments : [];
  const attachmentHtml =
    attachments.length > 0
      ? attachments
          .map(
            (a) =>
              `<div style="margin-bottom:4px;">&bull; <a href="${escapeHtml(a.url)}" style="color:#1B3B34;font-weight:700;text-decoration:none;">${escapeHtml(a.name)}</a> <span style="font-size:11px;color:#5A5347;">(${escapeHtml(String(a.fileType || 'file').toUpperCase())})</span></div>`
          )
          .join('')
      : '';

  return sendEmail({
    to: recipients,
    category: 'TASK ASSIGNMENT',
    subject: `New Task Assigned: ${task.title}`,
    title: 'New Task Assigned to You',
    bodyHtml: `
      <p style="margin:0 0 12px 0;">Hello <strong>${escapeHtml(employee.name)}</strong>,</p>
      <p style="margin:0 0 12px 0;"><strong>${escapeHtml(assignerName || 'Administrator')}</strong> has assigned a new deliverable to you on the JAC MediaLand Portal.</p>
      ${renderDetailsTable([
        { label: 'Task Title', value: task.title },
        { label: 'Priority', value: renderBadge(task.priority || 'medium', statusTone(task.priority)), isHtml: true },
        { label: 'Category', value: task.category || 'General' },
        { label: 'Due Date', value: formatDateReadable(task.dueDate) },
        { label: 'Assigned By', value: assignerName || 'Administrator' },
        ...(attachmentHtml ? [{ label: `Attachments (${attachments.length})`, value: attachmentHtml, isHtml: true }] : []),
      ])}
      ${renderCallout('Instructions & Brief', task.description)}
    `,
    ctaLabel: 'Open My Tasks',
    ctaUrl: `${PORTAL_URL}/tasks`,
  });
};

const notifyTaskStatusUpdated = async ({ task, employeeName, recipients, newStatus }) => {
  return sendEmail({
    to: recipients,
    category: 'TASK PROGRESS',
    subject: `Task Status Updated: "${task.title}" (${newStatus.toUpperCase()})`,
    title: 'Task Status Updated',
    bodyHtml: `
      <p style="margin:0 0 12px 0;">Hello HR / Admin,</p>
      <p style="margin:0 0 12px 0;"><strong>${escapeHtml(employeeName || 'Team Member')}</strong> updated the status of an assigned task.</p>
      ${renderDetailsTable([
        { label: 'Task Title', value: task.title },
        { label: 'Updated By', value: employeeName || 'Team Member' },
        { label: 'New Status', value: renderBadge(newStatus, statusTone(newStatus)), isHtml: true },
        { label: 'Due Date', value: formatDateReadable(task.dueDate) },
      ])}
    `,
    ctaLabel: 'View Task Board',
    ctaUrl: `${PORTAL_URL}/admin/tasks`,
  });
};

const notifyTaskNoteAdded = async ({ task, noteText, authorName, recipients }) => {
  return sendEmail({
    to: recipients,
    category: 'TASK UPDATE',
    subject: `New Progress Note: ${task.title}`,
    title: 'New Task Progress Note Posted',
    bodyHtml: `
      <p style="margin:0 0 12px 0;">Hello HR / Admin,</p>
      <p style="margin:0 0 12px 0;"><strong>${escapeHtml(authorName)}</strong> posted a new progress update on the task below:</p>
      ${renderDetailsTable([
        { label: 'Task Title', value: task.title },
        { label: 'Author', value: authorName },
        { label: 'Current Status', value: renderBadge(task.status || 'pending', statusTone(task.status)), isHtml: true },
      ])}
      ${renderCallout('Progress Note', noteText)}
    `,
    ctaLabel: 'View Task Updates',
    ctaUrl: `${PORTAL_URL}/admin/tasks`,
  });
};

const notifyPasswordResetOtp = async ({ user, otp }) => {
  const recipients = getUserEmails(user);
  return sendEmail({
    to: recipients,
    category: 'PASSWORD RECOVERY',
    subject: `JAC MediaLand Portal — Password Reset Code (${otp})`,
    title: 'Password Reset Verification Code',
    bodyHtml: `
      <p style="margin:0 0 12px 0;">Hello <strong>${escapeHtml(user.name)}</strong>,</p>
      <p style="margin:0 0 12px 0;">Use the 6-digit verification code below to reset your portal password. This code expires in <strong>15 minutes</strong>.</p>
      <div style="margin:18px 0;padding:18px;background:#F4F4F5;border:1px solid #E4E4E7;border-radius:12px;text-align:center;">
        <span style="font-family:monospace;font-size:28px;font-weight:900;letter-spacing:6px;color:#09090B;">${escapeHtml(otp)}</span>
      </div>
      <p style="margin:12px 0 0 0;font-size:12px;color:#52525B;">If you did not request a password reset, you can safely ignore this email.</p>
    `,
    ctaLabel: 'Open Login Page',
    ctaUrl: `${PORTAL_URL}/login`,
  });
};

const notifyMissedClockOut = async ({ employee, date }) => {
  const recipients = getUserEmails(employee);
  return sendEmail({
    to: recipients,
    category: 'SHIFT REMINDER',
    subject: `Reminder: Please Clock Out — ${formatDateReadable(date)}`,
    title: 'Forgot to Clock Out?',
    bodyHtml: `
      <p style="margin:0 0 12px 0;">Hello <strong>${escapeHtml(employee.name)}</strong>,</p>
      <p style="margin:0 0 12px 0;">Your shift ended at <strong>${escapeHtml(employee.shiftEndTime || '18:30')} IST</strong>, and we noticed you are still clocked in for <strong>${escapeHtml(formatDateReadable(date))}</strong>.</p>
      <p style="margin:0 0 12px 0;">Please open the portal and complete your Clock-Out selfie before 07:00 PM to keep your attendance hours accurate.</p>
    `,
    ctaLabel: 'Clock Out Now',
    ctaUrl: `${PORTAL_URL}/`,
  });
};

const notifyDailyAdminDigest = async ({ adminEmails, date, summary }) => {
  return sendEmail({
    to: adminEmails,
    category: 'DAILY DIGEST',
    subject: `Daily Attendance Digest — ${formatDateReadable(date)}`,
    title: `Workforce Summary (${formatDateReadable(date)})`,
    bodyHtml: `
      <p style="margin:0 0 12px 0;">Hello Admin,</p>
      <p style="margin:0 0 12px 0;">Here is today's end-of-day attendance and approvals summary for <strong>JAC MediaLand — Dream Zone</strong>:</p>
      ${renderDetailsTable([
        { label: 'Active Employees', value: String(summary.totalEmployees) },
        { label: 'Present On-Time', value: String(summary.presentCount) },
        { label: 'Late Check-Ins', value: String(summary.lateCount) },
        { label: 'On Approved Leave', value: String(summary.onLeaveCount) },
        { label: 'Absent', value: String(summary.absentCount) },
        { label: 'Pending Leaves', value: String(summary.pendingLeaves) },
        { label: 'Pending Punch Approvals', value: String(summary.pendingRegularizations) },
      ])}
    `,
    ctaLabel: 'Open Admin Overview',
    ctaUrl: `${PORTAL_URL}/admin`,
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
  notifyPasswordResetOtp,
  notifyMissedClockOut,
  notifyDailyAdminDigest,
};
