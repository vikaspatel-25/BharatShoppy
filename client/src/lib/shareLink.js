/**
 * Sharing helpers for public pages. No React, so tests can load this file directly.
 */

/**
 * Opens the phone's share sheet when there is one, otherwise copies the link.
 * Returns "shared", "copied", "cancelled" or "failed". The browser APIs can be passed in for tests.
 */
export async function shareOrCopyLink(
  { title, text, url },
  nav = typeof navigator !== "undefined" ? navigator : undefined
) {
  if (nav?.share) {
    try {
      await nav.share({ title, text, url });
      return "shared";
    } catch (err) {
      // The person closed the share sheet: not an error, and nothing to copy
      if (err?.name === "AbortError") return "cancelled";
    }
  }
  try {
    await nav.clipboard.writeText(url);
    return "copied";
  } catch {
    return "failed";
  }
}

/** Up to `max` other items from the store, without the one being viewed. */
export function pickMoreFromStore(products, currentId, max = 8) {
  if (!Array.isArray(products)) return [];
  return products.filter((p) => p && p._id && String(p._id) !== String(currentId)).slice(0, max);
}
