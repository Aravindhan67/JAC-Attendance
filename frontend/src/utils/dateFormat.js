/**
 * Safely format a date/timestamp value into a localized time string.
 * Returns fallback if the input is missing or cannot be parsed into a valid Date.
 */
export function formatTimeSafe(value, fallback = '—', options = { hour: '2-digit', minute: '2-digit' }) {
  if (!value) return fallback;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return fallback;
  return d.toLocaleTimeString([], options);
}

/**
 * Safely format a date value into a localized date string.
 * Returns fallback if the input is missing or cannot be parsed into a valid Date.
 */
export function formatDateSafe(value, fallback = '—', locale = 'en-US', options) {
  if (!value) return fallback;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return fallback;
  return options ? d.toLocaleDateString(locale, options) : d.toLocaleDateString(locale);
}
