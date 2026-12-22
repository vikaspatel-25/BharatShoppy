import mongoose from "mongoose";
import { logAdminAction } from "../services/auditLogService.js";
import { sendListingHiddenEmail, sendListingRestoredEmail } from "../services/emailService.js";
import { findVendorByStoreId } from "./vendorAuthController.js";
import { deleteCloudinaryMedia } from "../services/cloudinaryService.js";

/**
 * Admin listing moderation: see items across all stores, hide one with a reason,
 * and restore it. Hiding is separate from the vendor's own active switch, and a vendor
 * can't undo it. Admins can't add or edit items. Deleting is a 7-day hold (see below).
 */

const MAX_LIMIT = 100;
const ID_PATTERN = /^[A-Za-z0-9_.:-]{1,120}$/;

function db() {
  return mongoose.connection?.db || null;
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function vendorEmailFor(store) {
  if (store?._id) {
    const col = db()?.collection("vendors");
    const vendor = col ? await col.findOne({ storeId: store._id }, { projection: { email: 1 } }) : await findVendorByStoreId(store._id);
    if (vendor?.email) return vendor.email;
  }
  return store?.contact?.email || null;
}

/** GET /api/admin/listings?search=&storeId=&state=&skip=&limit= */
export async function listListings(req, res) {
  try {
    const database = db();
    if (!database) return res.status(503).json({ message: "Database service unavailable. Please try again later." });

    const search = typeof req.query?.search === "string" ? req.query.search.trim().slice(0, 100) : "";
    const storeId = typeof req.query?.storeId === "string" ? req.query.storeId.trim() : "";
    const state = typeof req.query?.state === "string" ? req.query.state : "all";
    if (!["all", "visible", "hidden", "deleting"].includes(state)) {
      return res.status(400).json({ message: `Unknown state filter '${state}'.` });
    }
    if (storeId && !ID_PATTERN.test(storeId)) {
      return res.status(400).json({ message: "Invalid store ID." });
    }
    const skip = Math.max(0, Number.parseInt(req.query?.skip, 10) || 0);
    const rawLimit = Number.parseInt(req.query?.limit, 10);
    const limit = Math.min(MAX_LIMIT, Math.max(1, Number.isFinite(rawLimit) ? rawLimit : 25));

    const filter = {};
    if (storeId) filter.storeId = storeId;
    if (state === "hidden") filter["moderation.status"] = "hidden";
    if (state === "visible") filter["moderation.status"] = { $ne: "hidden" };
    if (state === "deleting") filter["adminDeletion.status"] = "scheduled";

    const storesCol = database.collection("stores");
    if (search) {
      const re = new RegExp(escapeRegex(search), "i");
      const matchingStores = await storesCol.find({ storeName: { $regex: re } }, { projection: { _id: 1 } }).toArray();
      filter.$or = [{ productName: { $regex: re } }, { storeId: { $in: matchingStores.map((s) => s._id) } }];
    }

    const productsCol = database.collection("products");
    const [items, total] = await Promise.all([
      productsCol
        .find(filter, {
          projection: { productName: 1, images: 1, price: 1, storeId: 1, isActive: 1, moderation: 1, adminDeletion: 1, category: 1, updatedAt: 1, createdAt: 1 },
        })
        .sort({ updatedAt: -1, _id: 1 })
        .skip(skip)
        .limit(limit)
        .toArray(),
      productsCol.countDocuments(filter),
    ]);

    const storeIds = [...new Set(items.map((i) => i.storeId).filter(Boolean))];
    const stores = storeIds.length
      ? await storesCol.find({ _id: { $in: storeIds } }, { projection: { storeName: 1, slug: 1 } }).toArray()
      : [];
    const storeById = new Map(stores.map((s) => [String(s._id), s]));

    const listings = items.map((item) => {
      const store = storeById.get(String(item.storeId));
      return {
        productId: item._id,
        productName: item.productName || "",
        image: Array.isArray(item.images) ? item.images[0] || null : null,
        price: item.price ?? null,
        category: item.category || null,
        storeId: item.storeId,
        storeName: store?.storeName || null,
        storeSlug: store?.slug || null,
        vendorActive: item.isActive !== false,
        hidden: item.moderation?.status === "hidden",
        moderation: item.moderation || null,
        deleteAfter: item.adminDeletion?.status === "scheduled" ? item.adminDeletion.deleteAfter : null,
      };
    });

    return res.json({ listings, total, skip, limit });
  } catch (error) {
    console.error("listListings error:", error);
    return res.status(500).json({ message: "Failed to load listings." });
  }
}

async function loadTarget(req, res) {
  const database = db();
  if (!database) {
    res.status(503).json({ message: "Database service unavailable. Please try again later." });
    return null;
  }
  const { productId } = req.params;
  if (typeof productId !== "string" || !ID_PATTERN.test(productId)) {
    res.status(400).json({ message: "Invalid item ID." });
    return null;
  }
  const product = await database.collection("products").findOne({ _id: productId });
  if (!product) {
    res.status(404).json({ message: "Item not found." });
    return null;
  }
  const store = await database.collection("stores").findOne({ _id: product.storeId }, { projection: { storeName: 1, contact: 1 } });
  return { database, product, store };
}

/** POST /api/admin/listings/:productId/hide  { reason } */
export async function hideListing(req, res) {
  try {
    const rawReason = req.body?.reason;
    if (typeof rawReason !== "string" || rawReason.trim().length < 5 || rawReason.trim().length > 500) {
      return res.status(400).json({ message: "Give the vendor a reason of 5 to 500 characters." });
    }
    const reason = rawReason.trim();

    const target = await loadTarget(req, res);
    if (!target) return undefined;
    const { database, product, store } = target;

    // The vendor sees this object, so it holds no admin details. The audit log records who did it.
    const moderation = { status: "hidden", reason, hiddenAt: new Date().toISOString() };
    // Conditional on the item not being hidden already, so two admins can't both hide it
    const result = await database
      .collection("products")
      .updateOne({ _id: product._id, "moderation.status": { $ne: "hidden" } }, { $set: { moderation } });
    if (result.matchedCount === 0) {
      return res.status(409).json({ message: "This item is already hidden." });
    }

    let warning = null;
    const email = await vendorEmailFor(store);
    if (email) {
      try {
        await sendListingHiddenEmail(email, { storeName: store?.storeName || "your store", productName: product.productName || "An item", reason });
      } catch (emailErr) {
        console.error("Failed to send listing hidden email:", emailErr);
        warning = "The item is hidden, but the email to the vendor could not be sent.";
      }
    } else {
      warning = "The item is hidden, but no vendor email was found to tell them.";
    }

    await logAdminAction({
      req,
      action: "listing.hide",
      targetType: "listing",
      targetId: product._id,
      targetName: product.productName,
      details: { storeId: product.storeId, storeName: store?.storeName || null, reason, emailFailed: Boolean(warning) },
    });

    return res.json({ success: true, message: "Item hidden from the public.", warning, moderation });
  } catch (error) {
    console.error("hideListing error:", error);
    return res.status(500).json({ message: "Failed to hide the item." });
  }
}

/** POST /api/admin/listings/:productId/restore */
export async function restoreListing(req, res) {
  try {
    const target = await loadTarget(req, res);
    if (!target) return undefined;
    const { database, product, store } = target;

    const result = await database
      .collection("products")
      .updateOne({ _id: product._id, "moderation.status": "hidden", ...NOT_SCHEDULED }, { $unset: { moderation: "" } });
    if (result.matchedCount === 0) {
      if (product.adminDeletion?.status === "scheduled") {
        return res.status(409).json({ message: "This item is set to be deleted. Cancel the deletion instead." });
      }
      return res.status(409).json({ message: "This item isn't hidden." });
    }

    let warning = null;
    const email = await vendorEmailFor(store);
    if (email) {
      try {
        await sendListingRestoredEmail(email, { storeName: store?.storeName || "your store", productName: product.productName || "An item" });
      } catch (emailErr) {
        console.error("Failed to send listing restored email:", emailErr);
        warning = "The item is visible again, but the email to the vendor could not be sent.";
      }
    }

    await logAdminAction({
      req,
      action: "listing.restore",
      targetType: "listing",
      targetId: product._id,
      targetName: product.productName,
      details: { storeId: product.storeId, storeName: store?.storeName || null, previousReason: product.moderation?.reason || null, emailFailed: Boolean(warning) },
    });

    return res.json({
      success: true,
      message: product.isActive === false ? "Restored. It stays off the site until the vendor makes it active." : "Item is visible again.",
      warning,
    });
  } catch (error) {
    console.error("restoreListing error:", error);
    return res.status(500).json({ message: "Failed to restore the item." });
  }
}

// ---------------------------------------------------------------------------
// Delete with a 7-day recovery hold (owner decision, 2026-12-22).
// "Delete" hides the item at once and schedules it. An admin can cancel during the hold.
// After the hold, the daily cron (purgeScheduledListingDeletions) deletes the item and its
// Cloudinary photos for good. Photos that fail to delete keep the item for the next run.
// ---------------------------------------------------------------------------

export const LISTING_DELETE_HOLD_DAYS = 7;
const MAX_BULK = 100;

function displayDate(iso) {
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
}

function deletionFields(product, now = new Date()) {
  const deleteAfter = new Date(now.getTime() + LISTING_DELETE_HOLD_DAYS * 24 * 60 * 60 * 1000).toISOString();
  return {
    adminDeletion: {
      status: "scheduled",
      scheduledAt: now.toISOString(),
      deleteAfter,
      // Put back if the deletion is cancelled
      previousModeration: product.moderation || null,
    },
    moderation: {
      status: "hidden",
      reason: `Removed by the BharatShopy team. It will be deleted on ${displayDate(deleteAfter)}.`,
      hiddenAt: now.toISOString(),
    },
  };
}

const NOT_SCHEDULED = { "adminDeletion.status": { $ne: "scheduled" } };

/** DELETE /api/admin/listings/:productId — hide now, delete for good after the hold. */
export async function deleteListing(req, res) {
  try {
    const target = await loadTarget(req, res);
    if (!target) return undefined;
    const { database, product, store } = target;

    const fields = deletionFields(product);
    const result = await database.collection("products").updateOne({ _id: product._id, ...NOT_SCHEDULED }, { $set: fields });
    if (result.matchedCount === 0) {
      return res.status(409).json({ message: "This item is already set to be deleted." });
    }

    let warning = null;
    const email = await vendorEmailFor(store);
    if (email) {
      try {
        await sendListingHiddenEmail(email, { storeName: store?.storeName || "your store", productName: product.productName || "An item", reason: fields.moderation.reason });
      } catch (emailErr) {
        console.error("Failed to send listing deletion email:", emailErr);
        warning = "The item is hidden and set to be deleted, but the email to the vendor could not be sent.";
      }
    }

    await logAdminAction({
      req,
      action: "listing.delete",
      targetType: "listing",
      targetId: product._id,
      targetName: product.productName,
      details: { storeId: product.storeId, storeName: store?.storeName || null, deleteAfter: fields.adminDeletion.deleteAfter, emailFailed: Boolean(warning) },
    });

    return res.json({
      success: true,
      message: `Hidden now. It will be deleted on ${displayDate(fields.adminDeletion.deleteAfter)} unless you cancel.`,
      warning,
      adminDeletion: fields.adminDeletion,
    });
  } catch (error) {
    console.error("deleteListing error:", error);
    return res.status(500).json({ message: "Failed to delete the item." });
  }
}

/** POST /api/admin/listings/:productId/cancel-delete — undo a scheduled deletion during the hold. */
export async function cancelListingDeletion(req, res) {
  try {
    const target = await loadTarget(req, res);
    if (!target) return undefined;
    const { database, product, store } = target;

    if (product.adminDeletion?.status !== "scheduled") {
      return res.status(409).json({ message: "This item isn't set to be deleted." });
    }
    const previous = product.adminDeletion.previousModeration;
    const update = previous ? { $set: { moderation: previous }, $unset: { adminDeletion: "" } } : { $unset: { adminDeletion: "", moderation: "" } };
    const result = await database.collection("products").updateOne({ _id: product._id, "adminDeletion.status": "scheduled" }, update);
    if (result.matchedCount === 0) {
      return res.status(409).json({ message: "This item isn't set to be deleted." });
    }

    await logAdminAction({
      req,
      action: "listing.delete_cancel",
      targetType: "listing",
      targetId: product._id,
      targetName: product.productName,
      details: { storeId: product.storeId, storeName: store?.storeName || null, stillHidden: Boolean(previous) },
    });

    return res.json({
      success: true,
      message: previous ? "Deletion cancelled. The item stays hidden, as it was before." : "Deletion cancelled. The item is back as it was.",
    });
  } catch (error) {
    console.error("cancelListingDeletion error:", error);
    return res.status(500).json({ message: "Failed to cancel the deletion." });
  }
}

/** POST /api/admin/listings/bulk-delete { productIds } — schedule up to 100 items for deletion. */
export async function bulkDeleteListings(req, res) {
  try {
    const rawIds = req.body?.productIds;
    if (!Array.isArray(rawIds) || rawIds.length === 0) {
      return res.status(400).json({ message: "Select at least one item to delete." });
    }
    if (rawIds.length > MAX_BULK) {
      return res.status(400).json({ message: `Select at most ${MAX_BULK} items at a time.` });
    }
    const productIds = [...new Set(rawIds.filter((id) => typeof id === "string").map((id) => id.trim()))].filter((id) => ID_PATTERN.test(id));
    if (productIds.length === 0) {
      return res.status(400).json({ message: "Select at least one item to delete." });
    }

    const database = db();
    if (!database) return res.status(503).json({ message: "Database service unavailable. Please try again later." });
    const productsCol = database.collection("products");

    const products = await productsCol
      .find({ _id: { $in: productIds }, ...NOT_SCHEDULED }, { projection: { productName: 1, storeId: 1, moderation: 1 } })
      .toArray();
    const now = new Date();
    let scheduled = 0;
    let deleteAfter = null;
    for (const product of products) {
      const fields = deletionFields(product, now);
      deleteAfter = fields.adminDeletion.deleteAfter;
      const r = await productsCol.updateOne({ _id: product._id, ...NOT_SCHEDULED }, { $set: fields });
      scheduled += r.modifiedCount || 0;
    }

    await logAdminAction({
      req,
      action: "listing.bulk_delete",
      targetType: "listing",
      targetId: `${productIds.length} items`,
      targetName: `Bulk delete (${scheduled})`,
      details: { requestedCount: productIds.length, scheduledCount: scheduled, deleteAfter, productIds },
    });

    const when = deleteAfter ? ` They will be deleted on ${displayDate(deleteAfter)} unless you cancel.` : "";
    return res.json({
      success: true,
      deletedCount: scheduled,
      message: `${scheduled} item${scheduled === 1 ? "" : "s"} hidden.${when}`,
    });
  } catch (error) {
    console.error("bulkDeleteListings error:", error);
    return res.status(500).json({ message: "Failed to delete the selected items." });
  }
}

/**
 * Called by the daily cleanup cron. Permanently deletes items whose hold has ended, with
 * their Cloudinary photos. Logs IDs and counts only.
 * @param {string} [asOfIso] the current time, injectable for tests
 * @param {{ deleteMedia?: Function }} [deps]
 */
export async function purgeScheduledListingDeletions(asOfIso, { deleteMedia = deleteCloudinaryMedia } = {}) {
  const database = db();
  if (!database) return { purgedCount: 0, keptForRetry: 0 };
  const productsCol = database.collection("products");
  const cutoff = asOfIso ? new Date(asOfIso).toISOString() : new Date().toISOString();

  const due = await productsCol
    .find({ "adminDeletion.status": "scheduled", "adminDeletion.deleteAfter": { $lte: cutoff } }, { projection: { imageAssets: 1, storeId: 1 } })
    .toArray();

  let purgedCount = 0;
  let keptForRetry = 0;
  for (const product of due) {
    const assets = Array.isArray(product.imageAssets) ? product.imageAssets.filter((a) => a && typeof a.publicId === "string") : [];
    let mediaOk = true;
    for (const asset of assets) {
      try {
        const r = await deleteMedia(asset.publicId);
        if (!r) mediaOk = false;
      } catch {
        mediaOk = false;
      }
    }
    if (!mediaOk) {
      keptForRetry += 1;
      console.warn(`[LISTING DELETE CRON] Photo deletion failed for productId=${product._id}; keeping it for the next run.`);
      continue;
    }
    const r = await productsCol.deleteOne({ _id: product._id, "adminDeletion.status": "scheduled" });
    if (r.deletedCount) {
      purgedCount += 1;
      console.log(`[LISTING DELETE CRON] Permanently deleted productId=${product._id}, storeId=${product.storeId}, photos=${assets.length}`);
    }
  }
  return { purgedCount, keptForRetry };
}
