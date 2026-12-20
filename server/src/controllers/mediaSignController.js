import crypto from "node:crypto";
import mongoose from "mongoose";
import { signUploadParams, signApplicationUploadParams } from "../services/cloudinaryService.js";
import { inMemoryApplicationCodes } from "./vendorApplicationController.js";

/**
 * POST /api/vendor/store/:storeId/media/sign
 * Generates signed Cloudinary upload credentials for direct browser upload.
 * Strictly scoped to bharatshopy/<store._id>, 5MB max, JPEG/PNG/WebP.
 */
export async function signMediaUpload(req, res) {
  try {
    const store = req.store;
    if (!store) {
      return res.status(404).json({ message: "Store not found" });
    }

    if (store.removalStatus === "pending_deletion") {
      return res.status(403).json({ message: "Store is pending removal. Media upload signing is disabled." });
    }

    const signedParams = signUploadParams({ storeId: store._id });

    return res.status(200).json({
      success: true,
      ...signedParams,
    });
  } catch (error) {
    if (error.status === 503 || error.message.includes("not configured")) {
      return res.status(503).json({
        message: "Cloudinary media service is unconfigured. Media upload signing is disabled.",
      });
    }
    console.error("signMediaUpload error:", error);
    return res.status(500).json({ message: "Failed to generate media upload signature." });
  }
}

/**
 * POST /api/vendor/apply/media/sign
 * Generates signed Cloudinary upload credentials for applicant KYC/GST docs and 2 outlet photos.
 * Requires a verified email OTP record for the applicant's email.
 */
export async function signApplicationMediaUpload(req, res) {
  try {
    const rawEmail = req.body?.email;
    const kind = req.body?.kind === "outlet_photo" ? "outlet_photo" : "kyc_doc";
    const fileKind = req.body?.fileKind === "pdf" ? "pdf" : "image";
    if (!rawEmail || typeof rawEmail !== "string" || !rawEmail.includes("@")) {
      return res.status(400).json({ message: "A valid email address is required." });
    }

    const email = rawEmail.toLowerCase().trim();
    const db = mongoose.connection?.db;
    let codeDoc = null;
    if (db) {
      codeDoc = await db.collection("auth_limits").findOne({ _id: `apply_code:${email}` });
    } else {
      codeDoc = inMemoryApplicationCodes.get(email);
    }

    if (!codeDoc || !codeDoc.verified || (codeDoc.codeExpiresAt && Date.now() > codeDoc.codeExpiresAt)) {
      return res.status(401).json({
        message: "Please verify your email with the 6-digit code before uploading documents.",
      });
    }

    const emailHash = crypto.createHash("sha256").update(email).digest("hex").slice(0, 16);
    const signedParams = signApplicationUploadParams({ emailHash, kind, fileKind });

    return res.status(200).json({
      success: true,
      ...signedParams,
    });
  } catch (error) {
    if (error.status === 503 || error.message.includes("not configured")) {
      return res.status(503).json({
        message: "Cloudinary media service is unconfigured. Media upload signing is disabled.",
      });
    }
    console.error("signApplicationMediaUpload error:", error);
    return res.status(500).json({ message: "Failed to generate upload signature." });
  }
}
