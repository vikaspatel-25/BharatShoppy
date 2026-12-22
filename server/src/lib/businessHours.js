/**
 * Validates a store's opening hours from the vendor profile form.
 * Accepts null (removes the hours) or an object keyed by weekday, each either
 * `{ closed: true }` or `{ open: "HH:MM", close: "HH:MM" }` with close after open.
 * Returns `{ value }` with only known days and fields kept, or `{ error }`.
 */

export const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function validateBusinessHours(input) {
  if (input === null) return { value: null };
  if (typeof input !== "object" || Array.isArray(input)) {
    return { error: "Business hours must be an object." };
  }
  for (const key of Object.keys(input)) {
    if (!WEEKDAYS.includes(key)) return { error: `Unknown day '${key}' in business hours.` };
  }
  const value = {};
  for (const day of WEEKDAYS) {
    const d = input[day];
    if (d === undefined || d === null) {
      value[day] = { closed: true };
      continue;
    }
    if (typeof d !== "object" || Array.isArray(d)) {
      return { error: `Business hours for ${day} must be an object.` };
    }
    if (d.closed === true) {
      value[day] = { closed: true };
      continue;
    }
    if (typeof d.open !== "string" || typeof d.close !== "string" || !TIME.test(d.open) || !TIME.test(d.close)) {
      return { error: `Business hours for ${day} need opening and closing times as HH:MM.` };
    }
    if (d.close <= d.open) {
      return { error: `Business hours for ${day}: the closing time must be after the opening time.` };
    }
    value[day] = { open: d.open, close: d.close };
  }
  return { value };
}
