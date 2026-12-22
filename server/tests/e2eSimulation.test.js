import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";

describe("Full Project Simulated E2E Flow", () => {
  let server;
  let baseUrl;
  let app;
  let sentEmails = [];
  let deletedMediaIds = [];
  let signToken;
  let adminToken;
  let setTestTransport;
  let setTestCloudinaryClient;
  let resetTestCloudinaryClient;
  let resetInMemoryApplications;
  let resetInMemoryVendors;
  let resetMemoryLimits;

  before(async () => {
    process.env.AUTH_SECRET = "test-secret-key-that-is-at-least-32-chars-long";
    process.env.NODE_ENV = "test";

    const emailService = await import("../src/services/emailService.js");
    setTestTransport = emailService.setTestTransport;
    setTestTransport({
      sendMail: async (mailOptions) => {
        sentEmails.push(mailOptions);
        return { messageId: "sim-msg-" + Date.now() };
      },
    });

    const cloudService = await import("../src/services/cloudinaryService.js");
    setTestCloudinaryClient = cloudService.setTestCloudinaryClient;
    resetTestCloudinaryClient = cloudService.resetTestCloudinaryClient;

    const appController = await import("../src/controllers/vendorApplicationController.js");
    resetInMemoryApplications = appController.resetInMemoryApplications;

    const vendorController = await import("../src/controllers/vendorAuthController.js");
    resetInMemoryVendors = vendorController.resetInMemoryVendors;

    const rateLimitHelper = await import("../src/lib/rateLimitHelper.js");
    resetMemoryLimits = rateLimitHelper.resetMemoryLimits;

    const tokenHelper = await import("../src/lib/tokenHelper.js");
    signToken = tokenHelper.signToken;
    adminToken = signToken({ role: "admin", email: "admin@bharatshopy.com" });

    const appModule = await import("../src/app.js");
    app = appModule.default;

    await new Promise((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });
  });

  after(async () => {
    resetTestCloudinaryClient();
    if (server) await new Promise((resolve) => server.close(resolve));
  });

  beforeEach(() => {
    sentEmails = [];
    deletedMediaIds = [];
    resetInMemoryApplications();
    resetInMemoryVendors();
    resetMemoryLimits();
    setTestCloudinaryClient({
      signApplicationUploadParams: ({ emailHash, kind }) => ({
        signature: `sig-${kind}`,
        timestamp: 1700000000,
        folder: `bharatshopy/applications/${emailHash}/${kind}`,
        allowed_formats: kind === "outlet_photo" ? "jpg,jpeg,png,webp" : "jpg,jpeg,png,webp,pdf",
        apiKey: "test-key",
        cloudName: "test-cloud",
      }),
      destroy: async (publicId) => {
        deletedMediaIds.push(publicId);
        return { result: "ok" };
      },
    });
  });

  it("simulates registration -> OTP verify -> media sign -> submit -> admin approve & reject cleanup", async () => {
    const email = "e2e-vendor@example.com";

    // 1. Request OTP
    const reqCodeRes = await fetch(`${baseUrl}/api/vendor/apply/request-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    assert.equal(reqCodeRes.status, 200);
    assert.equal(sentEmails.length, 1);
    const otpMatch = sentEmails[0].text.match(/\b(\d{6})\b/);
    assert.ok(otpMatch, "OTP should be present in email text");
    const otp = otpMatch[1];

    // 2. Verify OTP
    const verifyRes = await fetch(`${baseUrl}/api/vendor/apply/verify-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, code: otp }),
    });
    assert.equal(verifyRes.status, 200);

    // 3. Sign KYC & outlet photo uploads
    for (const kind of ["kyc_doc", "outlet_photo"]) {
      const signRes = await fetch(`${baseUrl}/api/vendor/apply/media/sign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, kind }),
      });
      assert.equal(signRes.status, 200);
    }

    // 4. Submit full application with GST, KYC doc, 2 outlet photos, and Terms accepted
    const submitRes = await fetch(`${baseUrl}/api/vendor/apply`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        code: otp,
        name: "Ramesh Verma",
        storeName: "Verma Solar & CCTV",
        phone: "+919876543210",
        slug: "verma-solar-cctv",
        subdomain: "verma-solar-cctv",
        phone: "+91 9876543210",
        address: { city: "Raipur", state: "Chhattisgarh" },
        gstStatus: "gst",
        gstin: "22AAAAA0000A1Z5",
        kycDocument: {
          url: "https://res.cloudinary.com/test-cloud/image/upload/v1/kyc.pdf",
          publicId: "bharatshopy/applications/hash/kyc/doc1",
          originalName: "gst-cert.pdf",
          docType: "GST Registration Certificate",
        },
        outletPhotos: [
          { url: "https://res.cloudinary.com/test-cloud/image/upload/v1/out1.jpg", publicId: "bharatshopy/applications/hash/outlet/1" },
          { url: "https://res.cloudinary.com/test-cloud/image/upload/v1/out2.jpg", publicId: "bharatshopy/applications/hash/outlet/2" },
        ],
        agreeTerms: true,
        termsVersion: "2026-12-v1",
      }),
    });
    assert.equal(submitRes.status, 201);
    const submitData = await submitRes.json();
    assert.ok(submitData.applicationId);

    // 5. Admin lists & approves application, verifying KYC & outlet photos are copied to store
    const listRes = await fetch(`${baseUrl}/api/admin/vendor-applications`, {
      headers: { Cookie: `admin_session=${adminToken}` },
    });
    assert.equal(listRes.status, 200);
    const listData = await listRes.json();
    const createdApp = listData.applications.find((a) => a._id === submitData.applicationId);
    assert.ok(createdApp);
    assert.equal(createdApp.gstin, "22AAAAA0000A1Z5");
    assert.equal(createdApp.outletPhotos.length, 2);

    const approveRes = await fetch(`${baseUrl}/api/admin/vendor-applications/${submitData.applicationId}/approve`, {
      method: "POST",
      headers: { Cookie: `admin_session=${adminToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(approveRes.status, 200);
    const approveData = await approveRes.json();
    assert.equal(approveData.store.gstStatus, "gst");
    assert.equal(approveData.store.outletPhotos.length, 2);

    // 6. Second applicant rejected -> verifies uploaded KYC & outlet photos are cleaned up
    const email2 = "reject-me@example.com";
    await fetch(`${baseUrl}/api/vendor/apply/request-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email2 }),
    });
    const otp2 = sentEmails[sentEmails.length - 1].text.match(/\b(\d{6})\b/)[1];
    await fetch(`${baseUrl}/api/vendor/apply/verify-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email2, code: otp2 }),
    });
    const submit2 = await fetch(`${baseUrl}/api/vendor/apply`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: email2,
        code: otp2,
        name: "Reject User",
        storeName: "Reject Store",
        phone: "+919876543210",
        slug: "reject-store-test",
        subdomain: "reject-store-test",
        gstStatus: "non_gst",
        kycDocument: { url: "https://res.cloudinary.com/test-cloud/image/upload/k2.jpg", publicId: "rej_kyc_1" },
        outletPhotos: [
          { url: "https://res.cloudinary.com/test-cloud/image/upload/o1.jpg", publicId: "rej_out_1" },
          { url: "https://res.cloudinary.com/test-cloud/image/upload/o2.jpg", publicId: "rej_out_2" },
        ],
        agreeTerms: true,
      }),
    });
    const { applicationId: app2Id } = await submit2.json();
    const rejectRes = await fetch(`${baseUrl}/api/admin/vendor-applications/${app2Id}/reject`, {
      method: "POST",
      headers: { Cookie: `admin_session=${adminToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "Blurry outlet photos provided." }),
    });
    assert.equal(rejectRes.status, 200);
    assert.deepEqual(deletedMediaIds.sort(), ["rej_kyc_1", "rej_out_1", "rej_out_2"].sort());
  });
});
