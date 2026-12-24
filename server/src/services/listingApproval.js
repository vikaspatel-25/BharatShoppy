import { createAdminNotification } from "./notificationService.js";

/**
 * Two owner rules from 2026-12-24: only products made in India can be listed, and an item
 * reaches shoppers only after an admin approves it. An item with no approval field was listed
 * before the rule and counts as approved.
 */

export const COUNTRY_OF_ORIGIN = "India";

/** 400 text when a product isn't declared as made in India, else null. Services have no origin. */
export function originMessage(listingType, countryOfOrigin) {
  if (listingType === "service") return null;
  return countryOfOrigin === COUNTRY_OF_ORIGIN ? null : "Confirm the country of origin is India. Only products made in India can be listed.";
}

/** What the admin checks. Price, stock and the vendor's on/off switch aren't here. */
const REVIEWED_FIELDS = ["productName", "brand", "category", "subCategory", "listingType", "shortDescription", "description", "images", "attributes", "tags"];

function comparable(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value)) return value.length ? JSON.stringify(value) : "";
  if (typeof value === "object") {
    const entries = Object.entries(value).filter(([, v]) => comparable(v) !== "").sort(([a], [b]) => (a < b ? -1 : 1));
    return entries.length ? JSON.stringify(entries) : "";
  }
  return String(value);
}

/**
 * Whether an edit puts the item in the approval queue. A declined item goes back as soon as
 * the vendor saves its form. Any other item goes back only if something the admin checks changed.
 */
export function needsReview(existing, updates) {
  const sent = REVIEWED_FIELDS.filter((f) => updates[f] !== undefined);
  if (sent.length === 0) return false;
  if (existing.approval?.status === "rejected") return true;
  return sent.some((f) => {
    // The form fills in a listing type for old items that have none, and that isn't a change
    if (f === "listingType" && !existing.listingType) return false;
    return comparable(updates[f]) !== comparable(existing[f]);
  });
}

export function notifyListingSubmitted(product, store) {
  if (product.isActive === false) return null;
  return createAdminNotification({
    type: "listing_submitted",
    title: "Item waiting for approval",
    message: `"${product.productName}" from ${store?.storeName || "a store"}.`,
    link: "/admin/listings?state=pending",
    metadata: { productId: product._id, storeId: store?._id || null },
  });
}
