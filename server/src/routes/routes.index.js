import express from "express";
import { listAdminPlans, updateAdminPlan } from "../controllers/adminPlanController.js";
import {
  publicCategories,
  listAdminCategories,
  addAdminCategory,
  editAdminCategory,
  removeAdminCategory,
} from "../controllers/adminCategoryController.js";
import {
  listPublicBanners,
  listAdminBanners,
  signBannerUpload,
  createBanner,
  updateBanner,
  reorderBanners,
  deleteBanner,
} from "../controllers/bannerController.js";
import { searchLocations } from "../controllers/locationController.js";
import { getProducts } from "../controllers/productController.js";
import { getProductPage } from "../controllers/productPageController.js";
import getStores from "../controllers/storeController.js";
import { getStorePage } from "../controllers/storePageController.js";
import { searchStoreProducts } from "../controllers/storeProductSearchController.js";
import { globalSearch } from "../controllers/globalSearchController.js";
import { resolveTenant } from "../controllers/tenantController.js";
import {
  getVendorDashboardData,
  updateVendorProfile,
  addVendorProduct,
  updateVendorProduct,
  deleteVendorProduct,
} from "../controllers/vendorCatalogController.js";
import { signMediaUpload, signApplicationMediaUpload } from "../controllers/mediaSignController.js";

import {
  getSubscriptionPlans,
  getStoreSubscriptionInfo,
  submitSubscriptionRequest,
  getAdminPaymentRequests,
  verifyPaymentRequest,
  adminDirectRenew,
  adminDirectDiscontinue,
  sendAdminRenewalReminder,
  resendSubscriptionEmail,
} from "../controllers/subscriptionController.js";
import {
  adminLogin,
  adminVerify,
  adminLogout,
  requestAdminPasswordReset,
  resetAdminPassword,
} from "../controllers/adminAuthController.js";

import {
  requestCode,
  verifyCode,
  vendorLogout,
} from "../controllers/vendorAuthController.js";

import {
  requestApplicationCode,
  verifyApplicationCode,
  submitApplication,
  listApplications,
  approveApplication,
  rejectApplication,
  resendApplicationEmail,
  downloadApplicationKycDocument,
} from "../controllers/vendorApplicationController.js";

import {
  removeVendor,
  cancelVendorRemoval,
  cleanupRemovedVendors,
} from "../controllers/adminVendorRemovalController.js";

import {
  getAdminMe,
  listVendorDirectory,
  getVendorRemovalImpact,
  getAdminOverview,
} from "../controllers/adminPanelController.js";
import {
  getAuditLog,
  getNotifications,
  markNotificationRead,
} from "../controllers/adminActivityController.js";
import { listListings, approveListing, rejectListing, hideListing, restoreListing, deleteListing, bulkDeleteListings, cancelListingDeletion } from "../controllers/adminListingController.js";

import {
  requireAdmin,
  requireVendor,
  requireStoreOwner,
} from "../middleware/authMiddleware.js";
import { searchRateLimiter } from "../middleware/rateLimitMiddleware.js";

const router = express.Router();

// Public Discovery & Marketplace Routes
router.get("/searchLocations", searchRateLimiter, searchLocations);
router.get("/categories", publicCategories);
router.get("/banners", listPublicBanners);
router.get("/products", (req, res) => getProducts(req, res));
router.get("/services", (req, res) => getProducts(req, res, "service"));
router.get("/products/:productId", getProductPage);
router.get("/stores", getStores);
router.get("/store/:storeId", getStorePage);
router.get("/shop/:storeId", getStorePage);
router.get("/stores/:storeId/products/search", searchRateLimiter, searchStoreProducts);
router.get("/search", searchRateLimiter, globalSearch);

// Multi-Tenant Routing Engine
router.get("/tenant/resolve", resolveTenant);

// Subscription Plans (Public & Vendor)
router.get("/subscription/plans", getSubscriptionPlans);
router.get("/vendor/store/:storeId/subscription", requireVendor, requireStoreOwner, getStoreSubscriptionInfo);
router.post("/vendor/store/:storeId/subscription-request", requireVendor, requireStoreOwner, submitSubscriptionRequest);

// Vendor Application & Onboarding
router.post("/vendor/apply/request-code", requestApplicationCode);
router.post("/vendor/apply/verify-code", verifyApplicationCode);
router.post("/vendor/apply/media/sign", signApplicationMediaUpload);
router.post("/vendor/apply", submitApplication);

// Admin Authentication Desk
router.post("/admin/auth/login", adminLogin);
router.post("/admin/auth/verify", adminVerify);
router.post("/admin/auth/logout", adminLogout);
router.post("/admin/auth/forgot-password", requestAdminPasswordReset);
router.post("/admin/auth/reset-password", resetAdminPassword);
router.get("/admin/auth/me", requireAdmin, getAdminMe);

// Admin panel data: dashboard totals, vendor directory, removal impact
router.get("/admin/overview", requireAdmin, getAdminOverview);
router.get("/admin/vendors", requireAdmin, listVendorDirectory);
router.get("/admin/vendors/:vendorId/removal-impact", requireAdmin, getVendorRemovalImpact);

// Admin audit log and notifications
router.get("/admin/audit-log", requireAdmin, getAuditLog);
router.get("/admin/notifications", requireAdmin, getNotifications);
router.post("/admin/notifications/mark-read", requireAdmin, markNotificationRead);

// Admin listing moderation: hide with a reason, restore, delete after a 7-day hold
router.get("/admin/listings", requireAdmin, listListings);
router.post("/admin/listings/bulk-delete", requireAdmin, bulkDeleteListings);
router.post("/admin/listings/:productId/approve", requireAdmin, approveListing);
router.post("/admin/listings/:productId/reject", requireAdmin, rejectListing);
router.post("/admin/listings/:productId/hide", requireAdmin, hideListing);
router.post("/admin/listings/:productId/restore", requireAdmin, restoreListing);
router.post("/admin/listings/:productId/cancel-delete", requireAdmin, cancelListingDeletion);
router.delete("/admin/listings/:productId", requireAdmin, deleteListing);

// Admin plan editor: plans are edited and switched off, never created or deleted here
router.get("/admin/plans", requireAdmin, listAdminPlans);
router.put("/admin/plans/:planId", requireAdmin, updateAdminPlan);

// Admin category manager: create, edit, enable/disable, and remove product & service categories
router.get("/admin/categories", requireAdmin, listAdminCategories);
router.post("/admin/categories", requireAdmin, addAdminCategory);
router.put("/admin/categories/:id", requireAdmin, editAdminCategory);
router.delete("/admin/categories/:id", requireAdmin, removeAdminCategory);

// Admin home page banners
router.get("/admin/banners", requireAdmin, listAdminBanners);
router.post("/admin/banners", requireAdmin, createBanner);
router.post("/admin/banners/media/sign", requireAdmin, signBannerUpload);
router.post("/admin/banners/reorder", requireAdmin, reorderBanners);
router.put("/admin/banners/:bannerId", requireAdmin, updateBanner);
router.delete("/admin/banners/:bannerId", requireAdmin, deleteBanner);

// Admin Subscription Control & Verification Desk
router.get("/admin/subscription-requests", requireAdmin, getAdminPaymentRequests);
router.post("/admin/subscription-requests/:requestId/verify", requireAdmin, verifyPaymentRequest);
router.post("/admin/store/:storeId/renew", requireAdmin, adminDirectRenew);
router.post("/admin/store/:storeId/discontinue", requireAdmin, adminDirectDiscontinue);
router.post("/admin/store/:storeId/send-renewal-reminder", requireAdmin, sendAdminRenewalReminder);
router.post("/admin/store/:storeId/resend-subscription-email", requireAdmin, resendSubscriptionEmail);

// Admin Vendor Applications Management Desk
router.get("/admin/vendor-applications", requireAdmin, listApplications);
router.get("/admin/vendor-applications/:id/kyc-document", requireAdmin, downloadApplicationKycDocument);
router.post("/admin/vendor-applications/:id/approve", requireAdmin, approveApplication);
router.post("/admin/vendor-applications/:id/reject", requireAdmin, rejectApplication);
router.post("/admin/vendor-applications/:id/resend-email", requireAdmin, resendApplicationEmail);

// Admin Vendor Removal & 7-Day Hold Control
router.post("/admin/vendors/:vendorId/remove", requireAdmin, removeVendor);
router.post("/admin/vendors/:vendorId/cancel-removal", requireAdmin, cancelVendorRemoval);

// Secured Cron: Cleanup removed vendors after 7-day hold
router.get("/cron/cleanup-removed-vendors", cleanupRemovedVendors);
router.post("/cron/cleanup-removed-vendors", cleanupRemovedVendors);

// Vendor Authentication Desk
router.post("/vendor/auth/request-code", requestCode);
router.post("/vendor/auth/verify-code", verifyCode);
router.post("/vendor/auth/logout", vendorLogout);
router.get("/vendor/auth/me", requireVendor, (req, res) => {
  return res.json({
    vendor: {
      _id: req.vendor.vendorId,
      email: req.vendor.email,
      storeId: req.vendor.storeId,
      status: req.vendor.status,
    },
  });
});

// Isolated Vendor Catalog & Profile Management
router.get("/vendor/store/:storeId", requireVendor, requireStoreOwner, getVendorDashboardData);
router.put("/vendor/store/:storeId", requireVendor, requireStoreOwner, updateVendorProfile);
router.post("/vendor/store/:storeId/products", requireVendor, requireStoreOwner, addVendorProduct);
router.put("/vendor/store/:storeId/products/:productId", requireVendor, requireStoreOwner, updateVendorProduct);
router.delete("/vendor/store/:storeId/products/:productId", requireVendor, requireStoreOwner, deleteVendorProduct);
router.post("/vendor/store/:storeId/media/sign", requireVendor, requireStoreOwner, signMediaUpload);

export default router;
