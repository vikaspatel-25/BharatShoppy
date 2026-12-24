/**
 * Banner times are typed and shown in Indian time, whatever the admin's device is set to,
 * and sent to the server as ISO strings. No imports, so tests can load it directly.
 */
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** ISO string -> "2026-12-24T09:30" in Indian time, for a datetime-local input. */
export function isoToIstInput(iso) {
  if (!iso) return "";
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? "" : new Date(t + IST_OFFSET_MS).toISOString().slice(0, 16);
}

/** "2026-12-24T09:30" typed as Indian time -> ISO string, or null when empty or invalid. */
export function istInputToIso(value) {
  if (!value) return null;
  const d = new Date(`${String(value).slice(0, 16)}:00+05:30`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** A pasted BharatShopy link or a typed path -> a path such as "/services". Other sites give "". */
export function toSitePath(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  if (text.startsWith("/")) return text;
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    return /^(www\.)?bharatshopy\.com$/i.test(url.hostname) ? `${url.pathname}${url.search}` : "";
  } catch {
    return "";
  }
}

/** Swaps a banner with its neighbour. Returns the new list of IDs, or null at either end. */
export function moveBanner(ids, index, by) {
  const to = index + by;
  if (to < 0 || to >= ids.length) return null;
  const next = [...ids];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}
