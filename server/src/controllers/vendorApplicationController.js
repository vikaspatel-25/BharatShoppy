import crypto from "node:crypto";
import mongoose from "mongoose";
import { hashString } from "../lib/tokenHelper.js";
import { checkRateLimit } from "../lib/rateLimitHelper.js";
import { isReservedSubdomain } from "../lib/domainHelper.js";
import mockStores from "../data/mockData/stores.js";
import {
  sendApplicationVerificationCode,
  sendNewApplicationAlert,
  sendApplicationConfirmation,
  sendVendorApprovalEmail,
  sendVendorRejectionEmail,
} from "../services/emailService.js";
import { findVendorByEmail, updateVendor, setInMemoryVendor } from "./vendorAuthController.js";
import { logAdminAction } from "../services/auditLogService.js";
import { findPlan } from "../services/planService.js";
import { createAdminNotification } from "../services/notificationService.js";
import { deleteCloudinaryMedia, getSignedDocumentDownloadUrl } from "../services/cloudinaryService.js";

// In-memory fallbacks for unit testing without MongoDB
let inMemoryApplications = new Map();
export let inMemoryApplicationCodes = new Map();

export function setInMemoryApplication(appData) {
  const id = appData._id || "app_" + crypto.randomUUID();
  inMemoryApplications.set(id, {
    ...appData,
    _id: id,
    status: appData.status || "pending",
  });
  return inMemoryApplications.get(id);
}

export function resetInMemoryApplications() {
  inMemoryApplications.clear();
  inMemoryApplicationCodes.clear();
}

export function setInMemoryApplicationCode(email, data) {
  inMemoryApplicationCodes.set(email.toLowerCase().trim(), data);
}

function getApplicationsCollection() {
  if (mongoose.connection?.db) {
    return mongoose.connection.db.collection("vendor_applications");
  }
  return null;
}

function getStoresCollection() {
  if (mongoose.connection?.db) {
    return mongoose.connection.db.collection("stores");
  }
  return null;
}

function getVendorsCollection() {
  if (mongoose.connection?.db) {
    return mongoose.connection.db.collection("vendors");
  }
  return null;
}

function getLimitsCollection() {
  if (mongoose.connection?.db) {
    return mongoose.connection.db.collection("auth_limits");
  }
  return null;
}

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/i;

/**
 * Validates slug / subdomain string.
 */
function isValidSlug(str) {
  if (!str || typeof str !== "string") return false;
  const trimmed = str.trim();
  if (trimmed.length < 3 || trimmed.length > 50) return false;
  return SLUG_REGEX.test(trimmed);
}

/**
 * POST /api/vendor/apply/request-code
 * Sends 6-digit code to email for prospective applicants.
 */
export async function requestApplicationCode(req, res) {
  try {
    const rawEmail = req.body?.email;
    if (!rawEmail || typeof rawEmail !== "string") {
      return res.status(400).json({ message: "Email is required and must be a string." });
    }

    const email = rawEmail.toLowerCase().trim();
    if (!email || !email.includes("@")) {
      return res.status(400).json({ message: "A valid email address is required." });
    }

    const clientIp = req.ip || req.headers["x-forwarded-for"] || "127.0.0.1";

    // 1. IP rate limit check
    const ipCheck = await checkRateLimit(`ip_apply:${clientIp}`, {
      maxAttempts: 10,
      windowMs: 15 * 60 * 1000,
      cooldownMs: 15 * 60 * 1000,
    });
    if (!ipCheck.allowed) {
      return res.status(429).json({
        message: "Too many application code requests from this IP address. Please wait.",
      });
    }

    // 2. Email rate limit check
    const emailCheck = await checkRateLimit(`apply_req:${email}`, {
      maxAttempts: 5,
      windowMs: 15 * 60 * 1000,
      cooldownMs: 60 * 1000,
      minIntervalMs: 60 * 1000,
    });
    if (!emailCheck.allowed) {
      return res.status(429).json({
        message: "Please wait before requesting another verification code.",
      });
    }

    // 3. Check existing vendor or pending application
    const existingVendor = await findVendorByEmail(email);
    if (existingVendor) {
      if (existingVendor.status === "approved") {
        return res.status(400).json({
          message: "An approved vendor account already exists with this email. Please sign in.",
        });
      }
      if (existingVendor.status === "pending") {
        return res.status(400).json({
          message: "An application for this email is already pending review.",
        });
      }
    }

    const appCol = getApplicationsCollection();
    if (appCol) {
      const pendingApp = await appCol.findOne({ email, status: "pending" });
      if (pendingApp) {
        return res.status(400).json({
          message: "An application for this email is already pending review.",
        });
      }
    } else {
      for (const app of inMemoryApplications.values()) {
        if (app.email === email && app.status === "pending") {
          return res.status(400).json({
            message: "An application for this email is already pending review.",
          });
        }
      }
    }

    // 4. Generate 6-digit code
    const rawCode = String(crypto.randomInt(100000, 1000000));
    const codeHash = hashString(rawCode);
    const codeExpiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes

    const limitsCol = getLimitsCollection();
    if (limitsCol) {
      await limitsCol.updateOne(
        { _id: `apply_code:${email}` },
        {
          $set: {
            codeHash,
            codeExpiresAt,
            codeAttempts: 0,
            updatedAt: new Date(),
          },
        },
        { upsert: true }
      );
    } else {
      inMemoryApplicationCodes.set(email, {
        codeHash,
        codeExpiresAt,
        codeAttempts: 0,
      });
    }

    // 5. Send code
    await sendApplicationVerificationCode(email, rawCode);

    return res.status(200).json({
      success: true,
      message: "Verification code sent to your email.",
    });
  } catch (error) {
    console.error("requestApplicationCode error:", error);
    return res.status(500).json({ message: "Failed to send application verification code." });
  }
}

/**
 * POST /api/vendor/apply/verify-code
 * Verifies the 6-digit email code so the applicant can upload KYC & outlet documents.
 */
export async function verifyApplicationCode(req, res) {
  try {
    const rawEmail = req.body?.email;
    const rawCode = req.body?.code;
    if (!rawEmail || typeof rawEmail !== "string" || !rawEmail.includes("@")) {
      return res.status(400).json({ message: "A valid email address is required." });
    }
    if (!rawCode || typeof rawCode !== "string" || rawCode.trim().length !== 6) {
      return res.status(400).json({ message: "A 6-digit verification code is required." });
    }

    const email = rawEmail.toLowerCase().trim();
    const code = rawCode.trim();
    const limitsCol = getLimitsCollection();
    const codeDoc = limitsCol
      ? await limitsCol.findOne({ _id: `apply_code:${email}` })
      : inMemoryApplicationCodes.get(email);

    if (!codeDoc || !codeDoc.codeHash) {
      return res.status(400).json({ message: "No active verification code found. Please request a new code." });
    }
    if (codeDoc.codeExpiresAt && Date.now() > codeDoc.codeExpiresAt) {
      return res.status(400).json({ message: "Verification code has expired. Please request a new code." });
    }
    if ((codeDoc.codeAttempts || 0) >= 5) {
      return res.status(429).json({ message: "Too many failed verification attempts. Please request a new code." });
    }

    if (hashString(code) !== codeDoc.codeHash) {
      if (limitsCol) {
        await limitsCol.updateOne({ _id: `apply_code:${email}` }, { $inc: { codeAttempts: 1 } });
      } else {
        codeDoc.codeAttempts = (codeDoc.codeAttempts || 0) + 1;
      }
      return res.status(400).json({ message: "Invalid verification code." });
    }

    // Mark verified and extend window (30 min) for document upload & form submission
    const extendedExpiry = Date.now() + 30 * 60 * 1000;
    if (limitsCol) {
      await limitsCol.updateOne(
        { _id: `apply_code:${email}` },
        { $set: { verified: true, codeExpiresAt: extendedExpiry, updatedAt: new Date() } }
      );
    } else {
      codeDoc.verified = true;
      codeDoc.codeExpiresAt = extendedExpiry;
    }

    return res.status(200).json({ success: true, message: "Email verified." });
  } catch (error) {
    console.error("verifyApplicationCode error:", error);
    return res.status(500).json({ message: "Failed to verify code." });
  }
}

/**
 * POST /api/vendor/apply
 * Submits vendor application with verification code.
 */
export async function submitApplication(req, res) {
  try {
    const {
      email: rawEmail,
      code: rawCode,
      name,
      storeName,
      slug: rawSlug,
      subdomain: rawSubdomain,
      phone,
      entityType,
      sellerTypes,
      storeCategory,
      storeCategories,
      description,
      address,
      gstStatus,
      gstin,
      kycDocument,
      outletPhotos,
      agreeTerms,
      termsVersion,
    } = req.body || {};

    // 1. Validate required fields
    if (
      !rawEmail ||
      typeof rawEmail !== "string" ||
      !rawCode ||
      typeof rawCode !== "string" ||
      !name ||
      typeof name !== "string" ||
      !storeName ||
      typeof storeName !== "string"
    ) {
      return res.status(400).json({
        message: "Email, code, applicant name, and store name are required strings.",
      });
    }

    // Customer enquiries go to WhatsApp, so a store can't work without this number.
    // Same rule as the store profile (vendorCatalogController).
    const cleanPhone = typeof phone === "string" ? phone.replace(/[\s-]/g, "") : "";
    if (!/^\+?[0-9]{10,15}$/.test(cleanPhone)) {
      return res.status(400).json({
        message: "Enter your WhatsApp number: 10 to 15 digits, with an optional + at the start.",
      });
    }

    const email = rawEmail.toLowerCase().trim();
    const code = rawCode.trim();
    const slug = (rawSlug || storeName).toLowerCase().trim().replace(/\s+/g, "-");
    const subdomain = (rawSubdomain || slug).toLowerCase().trim().replace(/\s+/g, "-");

    // 2. Validate slug and subdomain format
    if (!isValidSlug(slug)) {
      return res.status(400).json({
        message: "Store slug must be 3-50 alphanumeric characters with hyphens (e.g. 'sharma-sweets').",
      });
    }

    if (!isValidSlug(subdomain)) {
      return res.status(400).json({
        message: "Subdomain must be 3-50 alphanumeric characters with hyphens.",
      });
    }

    // 3. Reserved subdomains check
    if (isReservedSubdomain(subdomain)) {
      return res.status(400).json({
        message: `Subdomain '${subdomain}' is reserved and cannot be used.`,
      });
    }

    if (isReservedSubdomain(slug)) {
      return res.status(400).json({
        message: `Slug '${slug}' is reserved and cannot be used.`,
      });
    }

    // 4. Verify code
    let codeDoc = null;
    const limitsCol = getLimitsCollection();
    if (limitsCol) {
      codeDoc = await limitsCol.findOne({ _id: `apply_code:${email}` });
    } else {
      codeDoc = inMemoryApplicationCodes.get(email);
    }

    if (!codeDoc || !codeDoc.codeHash) {
      return res.status(400).json({
        message: "No active verification code found for this email. Please request a new code.",
      });
    }

    if (codeDoc.codeExpiresAt && Date.now() > codeDoc.codeExpiresAt) {
      return res.status(400).json({
        message: "Verification code has expired. Please request a new code.",
      });
    }

    if ((codeDoc.codeAttempts || 0) >= 5) {
      return res.status(429).json({
        message: "Too many failed verification attempts. Please request a new code.",
      });
    }

    const hashedInput = hashString(code);
    if (hashedInput !== codeDoc.codeHash) {
      if (limitsCol) {
        await limitsCol.updateOne(
          { _id: `apply_code:${email}` },
          { $inc: { codeAttempts: 1 } }
        );
      } else {
        codeDoc.codeAttempts = (codeDoc.codeAttempts || 0) + 1;
      }
      return res.status(400).json({ message: "Invalid verification code." });
    }

    // 5. Uniqueness checks for slug & subdomain (checked BEFORE consuming verification code)
    const storesCol = getStoresCollection();
    let existingStore = null;
    if (storesCol) {
      existingStore = await storesCol.findOne({
        $or: [{ slug }, { subdomain }],
      });
    } else {
      existingStore =
        mockStores.find(
          (s) =>
            s.slug === slug ||
            s.subdomain === subdomain ||
            s._id === `store_${slug}` ||
            s._id === slug
        ) || null;
    }
    if (existingStore) {
      return res.status(409).json({
        message: `The slug or subdomain '${slug}' is already taken by an existing store.`,
      });
    }

    const appCol = getApplicationsCollection();
    if (appCol) {
      // Check duplicate slug/subdomain in pending/approved applications
      const existingApp = await appCol.findOne({
        $or: [{ slug }, { subdomain }],
        status: { $in: ["pending", "approved"] },
      });
      if (existingApp) {
        return res.status(409).json({
          message: `The slug or subdomain '${slug}' is already in use or reserved by another application.`,
        });
      }

      // Check duplicate application for same email
      const pendingAppForEmail = await appCol.findOne({ email, status: "pending" });
      if (pendingAppForEmail) {
        return res.status(409).json({
          message: "An application for this email address is already pending review.",
        });
      }
    } else {
      for (const app of inMemoryApplications.values()) {
        if (
          (app.slug === slug || app.subdomain === subdomain) &&
          (app.status === "pending" || app.status === "approved")
        ) {
          return res.status(409).json({
            message: `The slug or subdomain '${slug}' is already in use or reserved by another application.`,
          });
        }
        if (app.email === email && app.status === "pending") {
          return res.status(409).json({
            message: "An application for this email address is already pending review.",
          });
        }
      }
    }

    // 6. Check existing vendor record (allow rejected vendor to re-apply, block removed vendor)
    const existingVendor = await findVendorByEmail(email);
    if (existingVendor) {
      if (existingVendor.status === "approved") {
        return res.status(409).json({
          message: "A registered vendor account already exists with this email address.",
        });
      }
      if (existingVendor.status === "pending") {
        return res.status(409).json({
          message: "An application for this email address is already pending review.",
        });
      }
      if (existingVendor.status === "removed") {
        return res.status(403).json({
          message: "This vendor account has been removed and cannot submit new applications.",
        });
      }
    }

    // Clear verification code now that all validations have succeeded (single-use)
    if (limitsCol) {
      await limitsCol.deleteOne({ _id: `apply_code:${email}` });
    } else {
      inMemoryApplicationCodes.delete(email);
    }

    // 7. Save application as pending
    const applicationId = "app_" + crypto.randomUUID();
    const now = new Date().toISOString();

    if (agreeTerms === false) {
      return res.status(400).json({ message: "You must agree to the BharatShopy Terms & Services." });
    }
    if (gstStatus !== undefined && !["gst", "non_gst"].includes(gstStatus)) {
      return res.status(400).json({ message: "Invalid GST status. Must be 'gst' or 'non_gst'." });
    }
    if (gstStatus === "gst" && gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/i.test(String(gstin).trim())) {
      return res.status(400).json({ message: "Please enter a valid 15-character GSTIN." });
    }
    if (outletPhotos !== undefined) {
      if (!Array.isArray(outletPhotos) || outletPhotos.length !== 2 || outletPhotos.some((p) => !p?.url)) {
        return res.status(400).json({ message: "Please upload exactly 2 photos of your store, office, or factory outlet." });
      }
    }

    const allowedSellerTypes = new Set(["shopkeeper", "farmer", "service_provider"]);
    const normalizedSellerTypes = Array.isArray(sellerTypes)
      ? [...new Set(sellerTypes.map((t) => String(t || "").trim()).filter((t) => allowedSellerTypes.has(t)))]
      : [];
    const primaryEntityType =
      typeof entityType === "string" && allowedSellerTypes.has(entityType.trim())
        ? entityType.trim()
        : normalizedSellerTypes[0] || "shopkeeper";
    const finalSellerTypes = normalizedSellerTypes.length > 0 ? normalizedSellerTypes : [primaryEntityType];

    const normalizedCategories = Array.isArray(storeCategories)
      ? [...new Set(storeCategories.map((c) => String(c || "").trim()).filter(Boolean))]
      : [];
    const primaryCategory =
      typeof storeCategory === "string" && storeCategory.trim()
        ? storeCategory.trim()
        : normalizedCategories.length > 0
          ? normalizedCategories.join(", ")
          : "General";
    const finalCategories =
      normalizedCategories.length > 0
        ? normalizedCategories
        : primaryCategory !== "General"
          ? [primaryCategory]
          : [];

    const applicationDoc = {
      _id: applicationId,
      email,
      name: name.trim(),
      storeName: storeName.trim(),
      slug,
      subdomain,
      phone: typeof phone === "string" ? phone.trim() : "",
      entityType: primaryEntityType,
      sellerTypes: finalSellerTypes,
      storeCategory: primaryCategory,
      storeCategories: finalCategories,
      description: typeof description === "string" ? description.trim() : "",
      address: typeof address === "object" && address !== null ? address : {},
      gstStatus: gstStatus || "non_gst",
      gstin: typeof gstin === "string" ? gstin.trim().toUpperCase() : "",
      kycDocument: kycDocument && typeof kycDocument === "object" && kycDocument.url ? {
        url: String(kycDocument.url),
        publicId: String(kycDocument.publicId || ""),
        originalName: String(kycDocument.originalName || "document"),
        docType: String(kycDocument.docType || (gstStatus === "gst" ? "GST Certificate" : "KYC Document")),
        resourceType:
          kycDocument.resourceType === "raw" || String(kycDocument.url).includes("/raw/upload/")
            ? "raw"
            : "image",
      } : null,
      outletPhotos: Array.isArray(outletPhotos)
        ? outletPhotos.map((p) => ({ url: String(p.url), publicId: String(p.publicId || "") }))
        : [],
      termsAccepted: Boolean(agreeTerms),
      termsVersion: typeof termsVersion === "string" ? termsVersion : "2026-12-v1",
      termsAcceptedAt: agreeTerms ? now : null,
      status: "pending",
      createdAt: now,
      updatedAt: now,
    };

    if (appCol) {
      try {
        await appCol.insertOne(applicationDoc);
      } catch (insertErr) {
        if (insertErr.code === 11000 || insertErr.message?.includes("E11000")) {
          return res.status(409).json({
            message: "A pending application for this email, slug, or subdomain already exists.",
          });
        }
        throw insertErr;
      }
    } else {
      inMemoryApplications.set(applicationId, applicationDoc);
    }

    // 8. Create or update vendor record with status pending and no storeId (preserve existing _id)
    const vendorsCol = getVendorsCollection();
    const vendorSet = {
      email,
      name: name.trim(),
      status: "pending",
      storeId: null,
      updatedAt: now,
    };

    if (vendorsCol) {
      await vendorsCol.updateOne(
        { email },
        {
          $set: vendorSet,
          $setOnInsert: {
            _id: "vendor_" + crypto.randomUUID().replace(/-/g, "").substring(0, 16),
            createdAt: now,
          },
        },
        { upsert: true }
      );
    } else {
      if (existingVendor) {
        setInMemoryVendor({ ...existingVendor, ...vendorSet });
      } else {
        setInMemoryVendor({
          _id: "vendor_" + crypto.randomUUID().replace(/-/g, "").substring(0, 16),
          createdAt: now,
          ...vendorSet,
        });
      }
    }

    // 9. Send notifications with failure handling
    let emailWarning = null;
    try {
      await sendApplicationConfirmation(email, { storeName: storeName.trim(), name: name.trim() });
      await sendNewApplicationAlert({
        storeName: storeName.trim(),
        email,
        name: name.trim(),
        city: applicationDoc.address?.city,
        entityType: applicationDoc.entityType,
      });
    } catch (emailErr) {
      console.warn("Application notification email failed:", emailErr);
      emailWarning = "Application submitted, but confirmation email could not be delivered.";
    }

    await createAdminNotification({
      type: "new_application",
      title: "New vendor application",
      message: `${storeName.trim()} (${applicationDoc.address?.city || "no city given"}) applied to join.`,
      link: "/admin/applications",
      metadata: { applicationId },
    });

    return res.status(201).json({
      success: true,
      message: emailWarning
        ? "Application submitted successfully and is pending administrator review (notification email warning)."
        : "Application submitted successfully and is pending administrator review.",
      warning: emailWarning,
      applicationId,
    });
  } catch (error) {
    console.error("submitApplication error:", error);
    return res.status(500).json({ message: "Failed to submit vendor application." });
  }
}

/**
 * GET /api/admin/vendor-applications
 * Admin: lists applications, optionally filtered by status.
 */
export async function listApplications(req, res) {
  try {
    const { status } = req.query;
    const appCol = getApplicationsCollection();

    let applications = [];
    if (appCol) {
      const query = status ? { status } : {};
      applications = await appCol.find(query).sort({ createdAt: -1 }).toArray();
    } else {
      applications = Array.from(inMemoryApplications.values());
      if (status) {
        applications = applications.filter((a) => a.status === status);
      }
      applications.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }

    return res.status(200).json({ applications });
  } catch (error) {
    console.error("listApplications error:", error);
    return res.status(500).json({ message: "Failed to load vendor applications." });
  }
}

/**
 * POST /api/admin/vendor-applications/:id/approve
 * Admin: Approves pending application, creates store with 'starter_free' plan, and links vendor.
 */
export async function approveApplication(req, res) {
  try {
    const { id } = req.params;
    if (!id) {
      return res.status(400).json({ message: "Application ID is required." });
    }

    const appCol = getApplicationsCollection();
    let app = null;

    if (appCol) {
      app = await appCol.findOne({ _id: id });
    } else {
      app = inMemoryApplications.get(id);
    }

    if (!app) {
      return res.status(404).json({ message: "Vendor application not found." });
    }

    if (app.status !== "pending") {
      return res.status(409).json({
        message: `Cannot approve application with status '${app.status}'. Only pending applications can be approved.`,
      });
    }

    const now = new Date();
    const starterPlan = await findPlan("starter_free");
    // Generate a random unique store _id (never overwrite store_0103 or slug-named store)
    const storeId = "store_" + crypto.randomUUID().replace(/-/g, "").substring(0, 16);

    const newStore = {
      _id: storeId,
      storeName: app.storeName,
      slug: app.slug,
      subdomain: app.subdomain,
      entityType: app.entityType || "shopkeeper",
      sellerTypes: Array.isArray(app.sellerTypes) && app.sellerTypes.length > 0 ? app.sellerTypes : [app.entityType || "shopkeeper"],
      storeCategory: app.storeCategory || "General",
      storeCategories: Array.isArray(app.storeCategories) ? app.storeCategories : [],
      description: app.description || "",
      logo: "/assets/images/placeholders/storeLogoPlaceholder.svg",
      images: ["/assets/images/placeholders/storePlaceholder.jpeg"],
      city: app.address?.city || "",
      state: app.address?.state || "",
      location: { latitude: 0, longitude: 0 },
      address: app.address || {},
      contact: {
        phone: app.phone || "",
        whatsapp: app.phone || "",
        email: app.email,
      },
      subscription: {
        plan: "starter_free",
        status: "active",
        startDate: now.toISOString(),
        expiresAt: new Date(now.getTime() + 30 * 86400000).toISOString(),
      },
      // Limits come from the stored starter plan, so an edit applies to every new store
      limits: {
        productMonthlyLimit: Number(starterPlan?.productMonthlyLimit) || 15,
        maxImagesPerProduct: Number(starterPlan?.maxImagesPerProduct) || 5,
      },
      isActive: true,
      gstStatus: app.gstStatus || "non_gst",
      gstin: app.gstin || "",
      kycDocument: app.kycDocument || null,
      outletPhotos: Array.isArray(app.outletPhotos) ? app.outletPhotos : [],
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    // 1. Claim the record first: atomically transition application from pending
    const appUpdate = {
      status: "approved",
      storeId,
      reviewedAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    if (appCol) {
      const updateResult = await appCol.updateOne(
        { _id: id, status: "pending" },
        { $set: appUpdate }
      );
      if (updateResult.matchedCount === 0) {
        return res.status(409).json({
          message: "Application was already processed or is no longer pending.",
        });
      }
    } else {
      if (inMemoryApplications.get(id)?.status !== "pending") {
        return res.status(409).json({ message: "Application is no longer pending." });
      }
      Object.assign(app, appUpdate);
      inMemoryApplications.set(id, app);
    }

    // 2. Insert new store with insertOne (fails with 409 if duplicate slug/subdomain, or reverts to pending and returns 500 on other errors)
    const storesCol = getStoresCollection();
    if (storesCol) {
      try {
        await storesCol.insertOne(newStore);
      } catch (insertErr) {
        // Revert application claim on ANY store insert failure
        if (appCol) {
          await appCol.updateOne({ _id: id }, { $set: { status: "pending", storeId: null } });
        } else {
          app.status = "pending";
          app.storeId = null;
          inMemoryApplications.set(id, app);
        }
        app.status = "pending";
        app.storeId = null;

        if (insertErr.code === 11000 || insertErr.message?.includes("E11000")) {
          return res.status(409).json({
            message: `A store with slug '${app.slug}' or subdomain '${app.subdomain}' already exists.`,
          });
        }
        console.error("Failed to insert store during application approval:", insertErr);
        return res.status(500).json({
          message: "Failed to create store for approved application. Application reverted to pending.",
        });
      }
    }

    // 3. Update vendor record
    const vendorsCol = getVendorsCollection();
    const vendorUpdate = {
      status: "approved",
      storeId,
      updatedAt: now.toISOString(),
    };

    if (vendorsCol) {
      await vendorsCol.updateOne({ email: app.email }, { $set: vendorUpdate });
    } else {
      await updateVendor(app.email, vendorUpdate);
    }

    // 4. Send approval notification with failure handling
    let emailWarning = null;
    try {
      await sendVendorApprovalEmail(app.email, {
        storeName: app.storeName,
        slug: app.slug,
        subdomain: app.subdomain,
      });
    } catch (emailErr) {
      console.error("Failed to send vendor approval email:", emailErr);
      emailWarning =
        "Application was approved and store created, but the approval email failed to deliver. You can resend it.";
    }

    await logAdminAction({
      req,
      action: "application.approve",
      targetType: "application",
      targetId: id,
      targetName: app.storeName,
      details: { email: app.email, storeId, slug: app.slug, planId: "starter_free", emailFailed: Boolean(emailWarning) },
    });

    return res.status(200).json({
      success: true,
      message: emailWarning
        ? "Vendor application approved. Store created with starter_free plan (email warning)."
        : "Vendor application approved successfully. Store created with starter_free plan.",
      warning: emailWarning,
      emailFailed: Boolean(emailWarning),
      store: newStore,
      resendEndpoint: `/api/admin/vendor-applications/${id}/resend-email`,
    });
  } catch (error) {
    console.error("approveApplication error:", error);
    return res.status(500).json({ message: "Failed to approve vendor application." });
  }
}

/**
 * POST /api/admin/vendor-applications/:id/reject
 * Admin: Rejects application with required reason.
 */
export async function rejectApplication(req, res) {
  try {
    const { id } = req.params;
    const rawReason = req.body?.reason;

    if (!rawReason || typeof rawReason !== "string" || !rawReason.trim()) {
      return res.status(400).json({
        message: "A rejection reason is required and must be a non-empty string.",
      });
    }

    const reason = rawReason.trim();

    const appCol = getApplicationsCollection();
    let app = null;

    if (appCol) {
      app = await appCol.findOne({ _id: id });
    } else {
      app = inMemoryApplications.get(id);
    }

    if (!app) {
      return res.status(404).json({ message: "Vendor application not found." });
    }

    if (app.status !== "pending") {
      return res.status(409).json({
        message: `Cannot reject application with status '${app.status}'. Only pending applications can be rejected.`,
      });
    }

    const now = new Date().toISOString();
    const appUpdate = {
      status: "rejected",
      rejectionReason: reason,
      reviewedAt: now,
      updatedAt: now,
    };

    if (appCol) {
      const updateResult = await appCol.updateOne(
        { _id: id, status: "pending" },
        { $set: appUpdate }
      );
      if (updateResult.matchedCount === 0) {
        return res.status(409).json({
          message: "Application was already processed or is no longer pending.",
        });
      }
    } else {
      if (inMemoryApplications.get(id)?.status !== "pending") {
        return res.status(409).json({ message: "Application is no longer pending." });
      }
      Object.assign(app, appUpdate);
      inMemoryApplications.set(id, app);
    }

    // Clean up uploaded KYC / outlet photos from Cloudinary on rejection
    const mediaAssetsToDelete = [
      app.kycDocument?.publicId
        ? {
            publicId: app.kycDocument.publicId,
            resourceType:
              app.kycDocument.resourceType ||
              (String(app.kycDocument.url || "").includes("/raw/upload/") ? "raw" : "image"),
          }
        : null,
      ...(Array.isArray(app.outletPhotos)
        ? app.outletPhotos.map((p) => (p?.publicId ? { publicId: p.publicId, resourceType: "image" } : null))
        : []),
    ].filter(Boolean);
    for (const asset of mediaAssetsToDelete) {
      await deleteCloudinaryMedia(asset.publicId, asset.resourceType).catch((err) =>
        console.warn(`Failed to delete rejected application media (${asset.publicId}):`, err?.message || err)
      );
    }

    // Update vendor record
    const vendorsCol = getVendorsCollection();
    const vendorUpdate = {
      status: "rejected",
      rejectionReason: reason,
      updatedAt: now,
    };

    if (vendorsCol) {
      await vendorsCol.updateOne({ email: app.email }, { $set: vendorUpdate });
    } else {
      await updateVendor(app.email, vendorUpdate);
    }

    // Send rejection notification with failure handling
    let emailWarning = null;
    try {
      await sendVendorRejectionEmail(app.email, {
        storeName: app.storeName,
        reason,
      });
    } catch (emailErr) {
      console.error("Failed to send vendor rejection email:", emailErr);
      emailWarning =
        "Application was rejected, but the notification email failed to deliver. You can resend it.";
    }

    await logAdminAction({
      req,
      action: "application.reject",
      targetType: "application",
      targetId: id,
      targetName: app.storeName,
      details: { email: app.email, reason, emailFailed: Boolean(emailWarning) },
    });

    return res.status(200).json({
      success: true,
      message: emailWarning
        ? "Vendor application rejected (email warning)."
        : "Vendor application rejected.",
      warning: emailWarning,
      emailFailed: Boolean(emailWarning),
      resendEndpoint: `/api/admin/vendor-applications/${id}/resend-email`,
    });
  } catch (error) {
    console.error("rejectApplication error:", error);
    return res.status(500).json({ message: "Failed to reject vendor application." });
  }
}

/**
 * POST /api/admin/vendor-applications/:id/resend-email
 * Resends approval or rejection email for a decided application.
 */
export async function resendApplicationEmail(req, res) {
  try {
    const { id } = req.params;
    const appCol = getApplicationsCollection();
    let app = appCol ? await appCol.findOne({ _id: id }) : inMemoryApplications.get(id);

    if (!app) {
      return res.status(404).json({ message: "Vendor application not found." });
    }

    if (app.status === "pending") {
      return res.status(400).json({
        message: "Cannot resend email for a pending application. Please approve or reject first.",
      });
    }

    if (app.status === "approved") {
      await sendVendorApprovalEmail(app.email, {
        storeName: app.storeName,
        slug: app.slug,
        subdomain: app.subdomain,
      });
      return res.json({ success: true, message: `Approval email resent to ${app.email}.` });
    }

    if (app.status === "rejected") {
      await sendVendorRejectionEmail(app.email, {
        storeName: app.storeName,
        reason: app.rejectionReason || "Application requirements not met.",
      });
      return res.json({ success: true, message: `Rejection email resent to ${app.email}.` });
    }

    return res.status(400).json({ message: `Cannot resend email for status '${app.status}'.` });
  } catch (error) {
    console.error("resendApplicationEmail error:", error);
    return res.status(500).json({ message: "Failed to resend application email." });
  }
}

/**
 * GET /api/admin/vendor-applications/:id/kyc-document
 * Redirects to a signed Cloudinary download URL (or direct URL) so admins can view KYC/GST PDFs
 * even when Cloudinary blocks public /image/upload/*.pdf access with 401 ACL failure.
 */
export async function downloadApplicationKycDocument(req, res) {
  try {
    const { id } = req.params;
    const appCol = getApplicationsCollection();
    const storesCol = getStoresCollection();

    let record = appCol ? await appCol.findOne({ _id: id }) : inMemoryApplications.get(id);
    if (!record && storesCol) {
      record = await storesCol.findOne({ _id: id });
    }
    if (!record || !record.kycDocument?.url) {
      return res.status(404).json({ message: "KYC document not found." });
    }

    const targetUrl = getSignedDocumentDownloadUrl(record.kycDocument);
    if (!targetUrl) {
      return res.status(404).json({ message: "KYC document URL not available." });
    }

    return res.redirect(302, targetUrl);
  } catch (error) {
    console.error("downloadApplicationKycDocument error:", error);
    return res.status(500).json({ message: "Failed to open KYC document." });
  }
}
