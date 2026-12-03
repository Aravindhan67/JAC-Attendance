const AuditLog = require('../models/AuditLog');

/**
 * Non-blocking helper to record admin/system audit events.
 */
const logAudit = async ({ actor, action, entityType, entityId = '', details = '' }) => {
  try {
    await AuditLog.create({
      actor: actor?._id || undefined,
      actorName: actor?.name || 'System',
      action,
      entityType,
      entityId: entityId ? String(entityId) : '',
      details,
    });
  } catch (err) {
    console.warn('[AuditLog Notice]:', err.message);
  }
};

module.exports = { logAudit };
