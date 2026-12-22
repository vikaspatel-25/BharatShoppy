/**
 * Words a plan's text must not contain, because the features they describe aren't built
 * (M6). Used by the plan editor's validation and by tests/planClaims.test.js.
 */
export const BANNED_PLAN_WORDS = Object.freeze([
  "analytics", "priority", "24/7", "verified", "ranking", "placement",
  // Not built, or given to every store whatever the plan (audit 2026-12-22)
  "b2b", "unlimited", "subdomain", "metadata", "high-resolution",
]);

/**
 * Older stored wording that is true but written as jargon. Shown in plain words until an
 * admin saves the plan again from the plan editor.
 */
export const REWORDED_PLAN_LINES = Object.freeze({
  "standard marketplace search indexing": "Listed in marketplace search",
  "direct whatsapp enquiry integration": "Customer enquiries on WhatsApp",
  "basic storefront link": "Your own store page and QR code",
});

/** The first banned word a line contains, or null. */
export function findBannedPlanWord(text) {
  const lower = String(text || "").toLowerCase();
  return BANNED_PLAN_WORDS.find((w) => lower.includes(w)) || null;
}

/** Matches a free-text line that restates an item or photo limit; those lines are generated. */
export const LIMIT_LINE = /\d+\s*(catalog\s+)?(products?|items?|photos?|images?|listings?)\b/i;
