/**
 * Catalog Visibility Engine
 * Enforces strict subscription-based visibility across public discovery feeds
 * (/search, /products, /stores, /store/:id).
 *
 * Rules:
 * 1. Admin content / default legacy stores without explicit status are treated as active.
 * 2. Vendor stores with subscription.status === 'active' or 'trial' and expiresAt > now are visible.
 * 3. Expired or discontinued vendor stores are shielded from search results,
 *    preventing public ordering while preserving 100% of the underlying product data in DB.
 */

import { isSubscriptionCurrent } from "./subscriptionStatus.js";

/**
 * The one rule for whether an item itself may be shown to the public:
 * the vendor hasn't deactivated it, an admin hasn't hidden it, and it isn't waiting for
 * approval or declined. Items from before approval existed have no approval field and stay visible.
 * PUBLIC_PRODUCT_FILTER is the same rule as a MongoDB filter.
 */
export const PUBLIC_PRODUCT_FILTER = Object.freeze({
  isActive: { $ne: false },
  "moderation.status": { $ne: "hidden" },
  "approval.status": { $nin: ["pending", "rejected"] },
});

export function isProductPubliclyVisible(product) {
  return Boolean(product) && product.isActive !== false && product.moderation?.status !== "hidden" && !["pending", "rejected"].includes(product.approval?.status);
}

export function isStoreSubscriptionActive(store, now = new Date()) {
  if (!store || store.isActive === false) {
    return false;
  }

  // If no subscription object exists yet (legacy/seeded mock data), default to active
  if (!store.subscription) {
    return true;
  }

  // Active or trial, and not past its end date: the same rule every panel uses
  return isSubscriptionCurrent(store.subscription, now);
}

/**
 * Returns a list of store IDs whose subscriptions are currently active.
 */
export function getActiveStoreIds(stores = []) {
  return stores
    .filter((store) => isStoreSubscriptionActive(store))
    .map((store) => store._id);
}

/**
 * Filters an array of products to include only those whose parent store is active
 * and which are not soft-deleted or inactive (isActive !== false).
 */
export function filterProductsByActiveStores(products = [], stores = []) {
  const activeIds = new Set(getActiveStoreIds(stores));
  return products.filter(
    (product) => activeIds.has(product.storeId) && isProductPubliclyVisible(product)
  );
}

/**
 * Filters stores to include only those with active subscriptions.
 */
export function filterActiveStores(stores = []) {
  return stores.filter((store) => isStoreSubscriptionActive(store));
}
