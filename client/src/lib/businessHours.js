/**
 * Opening hours for the vendor store form.
 * Stored on the store as `businessHours: { monday: { open: "09:00", close: "19:00" }, sunday: { closed: true }, ... }`,
 * the shape the public store page already reads. A day without open and close times shows as closed.
 */

export const DAYS = [
  { key: "monday", label: "Monday" },
  { key: "tuesday", label: "Tuesday" },
  { key: "wednesday", label: "Wednesday" },
  { key: "thursday", label: "Thursday" },
  { key: "friday", label: "Friday" },
  { key: "saturday", label: "Saturday" },
  { key: "sunday", label: "Sunday" },
];

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Monday to Saturday 9 AM to 7 PM, Sunday closed: a starting point the vendor edits. */
export function defaultHours() {
  return Object.fromEntries(
    DAYS.map(({ key }) => [key, key === "sunday" ? { open: "09:00", close: "19:00", closed: true } : { open: "09:00", close: "19:00", closed: false }])
  );
}

/** Form state from a store record. `enabled` is false when the store has no hours yet. */
export function hoursToForm(businessHours) {
  if (!businessHours || typeof businessHours !== "object") {
    return { enabled: false, days: defaultHours() };
  }
  const days = {};
  for (const { key } of DAYS) {
    const d = businessHours[key];
    const hasTimes = d && typeof d.open === "string" && typeof d.close === "string" && d.open && d.close;
    days[key] = hasTimes && !d.closed
      ? { open: d.open, close: d.close, closed: false }
      : { open: "09:00", close: "19:00", closed: true };
  }
  return { enabled: true, days };
}

/** The value sent to the server: null removes the hours from the store page. */
export function hoursToPayload(hours) {
  if (!hours?.enabled) return null;
  return Object.fromEntries(
    DAYS.map(({ key }) => {
      const d = hours.days?.[key];
      return [key, !d || d.closed ? { closed: true } : { open: d.open, close: d.close }];
    })
  );
}

/** The first problem with the hours, or null. Same rules as the server. */
export function validateHours(hours) {
  if (!hours?.enabled) return null;
  for (const { key, label } of DAYS) {
    const d = hours.days?.[key];
    if (!d || d.closed) continue;
    if (!TIME.test(d.open || "") || !TIME.test(d.close || "")) return `Enter opening and closing times for ${label}.`;
    if (d.close <= d.open) return `${label}: the closing time must be after the opening time.`;
  }
  return null;
}
