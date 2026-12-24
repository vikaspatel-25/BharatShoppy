import crypto from "node:crypto";
import mongoose from "mongoose";
import { logAdminAction } from "../services/auditLogService.js";
import { isProductPubliclyVisible, isStoreSubscriptionActive } from "../services/catalogVisibility.js";
import { deleteCloudinaryMedia, signUploadParams, validateProductMedia, verifyUploadedMediaSizes } from "../services/cloudinaryService.js";

/**
 * Home page banners. An admin uploads a photo, sets how many seconds it stays on screen,
 * optional start and end times, and an optional link to an item, a store or a page on this site.
 */

export const BANNERS_COLLECTION = "banners";
/** Banner photos live in bharatshopy/site-banners. Store folders use store IDs, so they never clash. */
export const BANNER_FOLDER = "site-banners";
export const MAX_BANNERS = 20;
const MIN_SECONDS = 2;
const MAX_SECONDS = 60;
const DEFAULT_SECONDS = 5;
const LINK_TYPES = ["none", "product", "store", "page"];
const ID_PATTERN = /^[A-Za-z0-9_.:-]{1,120}$/;

function db() {
  return mongoose.connection?.db || null;
}

function dbUnavailable(res) {
  return res.status(503).json({ message: "Database service unavailable. Please try again later." });
}

/** A path on this site, such as "/services" or "/search?q=rice". Never another site or the panels. */
export function isSafeSitePath(value) {
  if (typeof value !== "string" || value.length > 300) return false;
  if (!/^\/(?![/\\])[^\s\\]*$/.test(value)) return false;
  let path;
  try {
    // Resolved the way a browser would, so "/x/../admin" is caught too
    const url = new URL(value, "https://www.bharatshopy.com");
    if (url.origin !== "https://www.bharatshopy.com") return false;
    path = url.pathname.toLowerCase();
  } catch {
    return false;
  }
  return !/^\/(admin|vendor|manage|api)(\/|$)/.test(path) || path === "/vendor/apply";
}

function parseDate(value) {
  if (value === null || value === undefined || value === "") return { date: null };
  if (typeof value !== "string") return { error: true };
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? { error: true } : { date: d.toISOString() };
}

function cleanAsset(asset, existingAssets) {
  if (!asset || typeof asset !== "object" || typeof asset.url !== "string") return null;
  // A photo already on the banner keeps its stored publicId, whatever the request says
  const known = existingAssets.find((a) => a?.url === asset.url);
  return known ? { url: known.url, publicId: known.publicId } : { url: asset.url, publicId: asset.publicId };
}

/**
 * Checks a new banner, or an edit merged over the existing one.
 * Returns { error } or { banner } with only the allowed fields.
 */
export function validateBanner(body, existing = null) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { error: "Invalid request body." };
  const input = { ...(existing || {}), ...body };

  const title = typeof input.title === "string" ? input.title.trim() : "";
  if (title.length < 3 || title.length > 100) return { error: "Describe the banner in 3 to 100 characters." };

  const seconds = input.durationSeconds ?? DEFAULT_SECONDS;
  if (!Number.isInteger(seconds) || seconds < MIN_SECONDS || seconds > MAX_SECONDS) {
    return { error: `Time on screen must be a whole number from ${MIN_SECONDS} to ${MAX_SECONDS} seconds.` };
  }

  const starts = parseDate(input.startsAt);
  const ends = parseDate(input.endsAt);
  if (starts.error || ends.error) return { error: "The start or end time isn't a valid date." };
  if (starts.date && ends.date && ends.date <= starts.date) return { error: "The end time must be after the start time." };

  const isActive = input.isActive ?? true;
  if (typeof isActive !== "boolean") return { error: "isActive must be true or false." };

  const rawLink = input.link ?? { type: "none" };
  if (!rawLink || typeof rawLink !== "object" || !LINK_TYPES.includes(rawLink.type)) return { error: "Choose where the banner opens." };
  const value = typeof rawLink.value === "string" ? rawLink.value.trim() : "";
  if (rawLink.type === "product" && !ID_PATTERN.test(value)) return { error: "Choose the item this banner opens." };
  if (rawLink.type === "store" && !ID_PATTERN.test(value)) return { error: "Choose the store this banner opens." };
  if (rawLink.type === "page" && !isSafeSitePath(value)) return { error: "The page must be on BharatShopy, such as /services." };
  const link = rawLink.type === "none" ? { type: "none", value: "" } : { type: rawLink.type, value };

  const existingAssets = [existing?.image, existing?.mobileImage].filter(Boolean);
  const image = cleanAsset(input.image, existingAssets);
  if (!image) return { error: "Add a banner photo." };
  const mobileImage = input.mobileImage ? cleanAsset(input.mobileImage, existingAssets) : null;
  if (input.mobileImage && !mobileImage) return { error: "The phone photo isn't valid." };

  const assets = [image, mobileImage].filter(Boolean);
  const media = validateProductMedia({
    images: assets.map((a) => a.url),
    imageAssets: assets,
    storeId: BANNER_FOLDER,
    existingProduct: { images: existingAssets.map((a) => a.url) },
  });
  if (!media.valid) return { error: media.message };

  return {
    banner: { title, durationSeconds: seconds, startsAt: starts.date, endsAt: ends.date, isActive, link, image, mobileImage },
    newAssets: assets.filter((a) => !existingAssets.some((e) => e.url === a.url)),
  };
}

/** off | scheduled | ended | live, from the switch and the times. */
export function getBannerStatus(banner, now = new Date()) {
  if (banner.isActive === false) return "off";
  if (banner.endsAt && new Date(banner.endsAt) <= now) return "ended";
  if (banner.startsAt && new Date(banner.startsAt) > now) return "scheduled";
  return "live";
}

/**
 * Works out where each banner opens. Adds href (null without a link), linkName, and
 * linkAvailable: false when the item or store it points to can't be seen by shoppers.
 */
async function resolveLinks(database, banners, now = new Date()) {
  const ids = (type) => [...new Set(banners.filter((b) => b.link?.type === type).map((b) => b.link.value))];
  const productIds = ids("product");
  const products = productIds.length
    ? await database
        .collection("products")
        .find({ _id: { $in: productIds } }, { projection: { productName: 1, storeId: 1, isActive: 1, moderation: 1, approval: 1 } })
        .toArray()
    : [];
  const storeIds = [...new Set([...ids("store"), ...products.map((p) => p.storeId)])];
  const stores = storeIds.length
    ? await database
        .collection("stores")
        .find({ _id: { $in: storeIds } }, { projection: { storeName: 1, isActive: 1, subscription: 1 } })
        .toArray()
    : [];
  const productById = new Map(products.map((p) => [String(p._id), p]));
  const storeById = new Map(stores.map((s) => [String(s._id), s]));

  return banners.map((b) => {
    const { type = "none", value = "" } = b.link || {};
    if (type === "product") {
      const product = productById.get(value);
      const store = product && storeById.get(String(product.storeId));
      const linkAvailable = isProductPubliclyVisible(product) && isStoreSubscriptionActive(store, now);
      return { ...b, href: `/product/${encodeURIComponent(value)}`, linkName: product?.productName || "", linkAvailable };
    }
    if (type === "store") {
      // A store page stays visible after its plan ends, so only a missing or switched-off store counts as unavailable
      const store = storeById.get(value);
      return { ...b, href: `/store/${encodeURIComponent(value)}`, linkName: store?.storeName || "", linkAvailable: Boolean(store) && store.isActive !== false };
    }
    if (type === "page") return { ...b, href: value, linkName: value, linkAvailable: true };
    return { ...b, href: null, linkName: "", linkAvailable: true };
  });
}

function loadAll(database) {
  return database.collection(BANNERS_COLLECTION).find({}).sort({ sortOrder: 1, createdAt: 1 }).toArray();
}

/** GET /api/banners: the banners showing now, in order. One whose item or store is gone is left out. */
export async function listPublicBanners(req, res) {
  try {
    const database = db();
    if (!database) return res.json({ banners: [] });
    const now = new Date();
    const live = (await loadAll(database)).filter((b) => getBannerStatus(b, now) === "live");
    const banners = (await resolveLinks(database, live, now))
      .filter((b) => b.linkAvailable)
      .map((b) => ({
        _id: b._id,
        title: b.title,
        imageUrl: b.image.url,
        mobileImageUrl: b.mobileImage?.url || null,
        href: b.href,
        durationSeconds: b.durationSeconds,
      }));
    return res.json({ banners });
  } catch (error) {
    console.error("listPublicBanners error:", error);
    return res.status(500).json({ message: "Failed to load banners." });
  }
}

/** GET /api/admin/banners */
export async function listAdminBanners(req, res) {
  try {
    const database = db();
    if (!database) return dbUnavailable(res);
    const now = new Date();
    const rows = await resolveLinks(database, await loadAll(database), now);
    return res.json({ banners: rows.map((b) => ({ ...b, status: getBannerStatus(b, now) })), max: MAX_BANNERS });
  } catch (error) {
    console.error("listAdminBanners error:", error);
    return res.status(500).json({ message: "Failed to load banners." });
  }
}

/** POST /api/admin/banners/media/sign */
export async function signBannerUpload(req, res) {
  try {
    return res.json({ success: true, ...signUploadParams({ storeId: BANNER_FOLDER }) });
  } catch (error) {
    if (error.status === 503) return res.status(503).json({ message: "Photo upload isn't set up yet." });
    console.error("signBannerUpload error:", error);
    return res.status(500).json({ message: "Failed to prepare the photo upload." });
  }
}

/** 400 text when a new link points at something shoppers can't open, else null. */
async function linkProblem(database, banner) {
  const [resolved] = await resolveLinks(database, [banner]);
  if (resolved.linkAvailable) return null;
  return `That ${banner.link.type === "store" ? "store" : "item"} isn't visible to shoppers, so the banner can't open it.`;
}

async function removePhotos(assets) {
  for (const asset of assets) {
    if (!asset?.publicId) continue;
    try {
      await deleteCloudinaryMedia(asset.publicId);
    } catch (error) {
      console.error("Banner photo delete failed:", error?.message || error);
    }
  }
}

const auditDetails = (b) => ({ durationSeconds: b.durationSeconds, startsAt: b.startsAt, endsAt: b.endsAt, isActive: b.isActive, link: `${b.link.type} ${b.link.value}`.trim() });

/** POST /api/admin/banners */
export async function createBanner(req, res) {
  try {
    const database = db();
    if (!database) return dbUnavailable(res);
    const { error, banner, newAssets } = validateBanner(req.body);
    if (error) return res.status(400).json({ message: error });

    const current = await loadAll(database);
    if (current.length >= MAX_BANNERS) return res.status(400).json({ message: `You can have up to ${MAX_BANNERS} banners. Delete one first.` });

    const problem = await linkProblem(database, banner);
    if (problem) return res.status(400).json({ message: problem });
    const sizes = await verifyUploadedMediaSizes(newAssets);
    if (!sizes.valid) return res.status(400).json({ message: sizes.message });

    const now = new Date().toISOString();
    const doc = {
      _id: `banner_${crypto.randomUUID()}`,
      ...banner,
      sortOrder: current.reduce((m, b) => Math.max(m, Number(b.sortOrder) || 0), 0) + 1,
      createdAt: now,
      updatedAt: now,
    };
    await database.collection(BANNERS_COLLECTION).insertOne(doc);
    await logAdminAction({ req, action: "banner.create", targetType: "banner", targetId: doc._id, targetName: doc.title, details: auditDetails(doc) });
    return res.status(201).json({ message: "Banner added.", banner: doc });
  } catch (error) {
    console.error("createBanner error:", error);
    return res.status(500).json({ message: "Failed to add the banner." });
  }
}

async function findBanner(database, id) {
  if (typeof id !== "string" || !ID_PATTERN.test(id)) return null;
  return database.collection(BANNERS_COLLECTION).findOne({ _id: id });
}

/** PUT /api/admin/banners/:bannerId: any of the fields; the rest stay as they are. */
export async function updateBanner(req, res) {
  try {
    const database = db();
    if (!database) return dbUnavailable(res);
    const existing = await findBanner(database, req.params.bannerId);
    if (!existing) return res.status(404).json({ message: "Banner not found." });

    const { error, banner, newAssets } = validateBanner(req.body, existing);
    if (error) return res.status(400).json({ message: error });

    // Only a changed link is checked, so a banner whose item has gone can still be switched off
    const linkChanged = banner.link.type !== existing.link?.type || banner.link.value !== existing.link?.value;
    const problem = linkChanged ? await linkProblem(database, banner) : null;
    if (problem) return res.status(400).json({ message: problem });
    const sizes = await verifyUploadedMediaSizes(newAssets);
    if (!sizes.valid) return res.status(400).json({ message: sizes.message });

    const result = await database
      .collection(BANNERS_COLLECTION)
      .updateOne({ _id: existing._id }, { $set: { ...banner, updatedAt: new Date().toISOString() } });
    if (!result.matchedCount) return res.status(404).json({ message: "Banner not found." });

    const kept = new Set([banner.image, banner.mobileImage].filter(Boolean).map((a) => a.url));
    await removePhotos([existing.image, existing.mobileImage].filter((a) => a && !kept.has(a.url)));
    await logAdminAction({ req, action: "banner.update", targetType: "banner", targetId: existing._id, targetName: banner.title, details: auditDetails(banner) });
    return res.json({ message: "Banner saved.", banner: { ...existing, ...banner } });
  } catch (error) {
    console.error("updateBanner error:", error);
    return res.status(500).json({ message: "Failed to save the banner." });
  }
}

/** POST /api/admin/banners/reorder  { ids: [every banner ID, in the new order] } */
export async function reorderBanners(req, res) {
  try {
    const database = db();
    if (!database) return dbUnavailable(res);
    const ids = req.body?.ids;
    const current = await loadAll(database);
    const known = new Set(current.map((b) => b._id));
    const complete = Array.isArray(ids) && ids.length === known.size && new Set(ids).size === ids.length && ids.every((id) => known.has(id));
    if (!complete) return res.status(400).json({ message: "The banner list has changed. Refresh and try again." });

    const col = database.collection(BANNERS_COLLECTION);
    for (const [i, id] of ids.entries()) await col.updateOne({ _id: id }, { $set: { sortOrder: i + 1 } });
    await logAdminAction({ req, action: "banner.reorder", targetType: "banner", targetName: "Home page banners", details: { count: ids.length } });
    return res.json({ message: "Order saved." });
  } catch (error) {
    console.error("reorderBanners error:", error);
    return res.status(500).json({ message: "Failed to save the order." });
  }
}

/** DELETE /api/admin/banners/:bannerId: removes the banner, then its photos. */
export async function deleteBanner(req, res) {
  try {
    const database = db();
    if (!database) return dbUnavailable(res);
    const existing = await findBanner(database, req.params.bannerId);
    if (!existing) return res.status(404).json({ message: "Banner not found." });
    await database.collection(BANNERS_COLLECTION).deleteOne({ _id: existing._id });
    await removePhotos([existing.image, existing.mobileImage]);
    await logAdminAction({ req, action: "banner.delete", targetType: "banner", targetId: existing._id, targetName: existing.title });
    return res.json({ message: "Banner deleted." });
  } catch (error) {
    console.error("deleteBanner error:", error);
    return res.status(500).json({ message: "Failed to delete the banner." });
  }
}
