import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";

describe("Client Feedback Features (Services, KYC/Outlet Upload, Terms)", () => {
  let server;
  let baseUrl;
  let app;
  let setTestTransport;
  let setTestCloudinaryClient;
  let resetTestCloudinaryClient;
  let resetInMemoryApplications;
  let setInMemoryApplicationCode;
  let resetInMemoryVendors;
  let resetMemoryLimits;
  let hashString;
  let signToken;
  let adminToken;
  let resetInMemoryCategories;

  before(async () => {
    process.env.AUTH_SECRET = "test-secret-key-that-is-at-least-32-chars-long";
    process.env.NODE_ENV = "test";

    const emailService = await import("../src/services/emailService.js");
    setTestTransport = emailService.setTestTransport;
    setTestTransport({ sendMail: async () => ({ messageId: "test-msg" }) });

    const cloudService = await import("../src/services/cloudinaryService.js");
    setTestCloudinaryClient = cloudService.setTestCloudinaryClient;
    resetTestCloudinaryClient = cloudService.resetTestCloudinaryClient;

    const appController = await import("../src/controllers/vendorApplicationController.js");
    resetInMemoryApplications = appController.resetInMemoryApplications;
    setInMemoryApplicationCode = appController.setInMemoryApplicationCode;

    const vendorController = await import("../src/controllers/vendorAuthController.js");
    resetInMemoryVendors = vendorController.resetInMemoryVendors;

    const rateLimitHelper = await import("../src/lib/rateLimitHelper.js");
    resetMemoryLimits = rateLimitHelper.resetMemoryLimits;

    const tokenHelper = await import("../src/lib/tokenHelper.js");
    hashString = tokenHelper.hashString;
    signToken = tokenHelper.signToken;
    adminToken = signToken({ role: "admin", email: "admin@bharatshopy.com" });

    const catService = await import("../src/services/categoryService.js");
    resetInMemoryCategories = catService.resetInMemoryCategories;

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
    resetInMemoryApplications();
    resetInMemoryVendors();
    resetMemoryLimits();
    resetTestCloudinaryClient();
    resetInMemoryCategories();
  });

  it("verifies application OTP via /api/vendor/apply/verify-code and unlocks media signing", async () => {
    const email = "kycvendor@example.com";
    setInMemoryApplicationCode(email, {
      codeHash: hashString("654321"),
      codeExpiresAt: Date.now() + 60_000,
      codeAttempts: 0,
    });

    // Media sign refused before OTP verification
    const beforeRes = await fetch(`${baseUrl}/api/vendor/apply/media/sign`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, kind: "kyc_doc" }),
    });
    assert.equal(beforeRes.status, 401);

    // Verify OTP
    const verifyRes = await fetch(`${baseUrl}/api/vendor/apply/verify-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, code: "654321" }),
    });
    assert.equal(verifyRes.status, 200);
    const verifyData = await verifyRes.json();
    assert.equal(verifyData.success, true);

    // Media sign succeeds after OTP verification
    setTestCloudinaryClient({
      signApplicationUploadParams: ({ emailHash, kind }) => ({
        signature: "mock-sig",
        timestamp: 123456,
        folder: `bharatshopy/applications/${emailHash}/${kind}`,
        allowed_formats: "jpg,jpeg,png,webp,pdf",
        apiKey: "key",
        cloudName: "cloud",
      }),
    });

    const afterRes = await fetch(`${baseUrl}/api/vendor/apply/media/sign`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, kind: "kyc_doc" }),
    });
    assert.equal(afterRes.status, 200);
    const signData = await afterRes.json();
    assert.equal(signData.signature, "mock-sig");
  });

  it("rejects application if agreeTerms is false or outletPhotos does not have 2 photos", async () => {
    const email = "strict@example.com";
    setInMemoryApplicationCode(email, {
      codeHash: hashString("111222"),
      codeExpiresAt: Date.now() + 60_000,
      codeAttempts: 0,
      verified: true,
    });

    const badTerms = await fetch(`${baseUrl}/api/vendor/apply`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        code: "111222",
        name: "Test Vendor",
        storeName: "Strict Store",
        agreeTerms: false,
      }),
    });
    assert.equal(badTerms.status, 400);

    const badPhotos = await fetch(`${baseUrl}/api/vendor/apply`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        code: "111222",
        name: "Test Vendor",
        storeName: "Strict Store",
        agreeTerms: true,
        outletPhotos: [{ url: "https://res.cloudinary.com/demo/image/upload/p1.jpg" }],
      }),
    });
    assert.equal(badPhotos.status, 400);
  });

  it("filters /api/services to service listings only", async () => {
    const res = await fetch(`${baseUrl}/api/services`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(Array.isArray(data.products));
    for (const item of data.products) {
      assert.equal(item.listingType, "service");
    }
  });

  it("allows admin to create, toggle, and delete categories and serves them on GET /api/categories", async () => {
    const unauth = await fetch(`${baseUrl}/api/admin/categories`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Drone Repair", type: "service" }),
    });
    assert.equal(unauth.status, 401);

    const createRes = await fetch(`${baseUrl}/api/admin/categories`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: `admin_session=${adminToken}` },
      body: JSON.stringify({ name: "Drone Repair", type: "service" }),
    });
    assert.equal(createRes.status, 201);
    const { category } = await createRes.json();
    assert.equal(category.name, "Drone Repair");

    const pubRes = await fetch(`${baseUrl}/api/categories`);
    assert.equal(pubRes.status, 200);
    const pubData = await pubRes.json();
    assert.ok(pubData.serviceCategories.includes("Drone Repair"));

    // Hide category
    const hideRes = await fetch(`${baseUrl}/api/admin/categories/${category._id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: `admin_session=${adminToken}` },
      body: JSON.stringify({ isActive: false }),
    });
    assert.equal(hideRes.status, 200);

    const pubAfterHide = await (await fetch(`${baseUrl}/api/categories`)).json();
    assert.equal(pubAfterHide.serviceCategories.includes("Drone Repair"), false);

    // Delete category
    const delRes = await fetch(`${baseUrl}/api/admin/categories/${category._id}`, {
      method: "DELETE",
      headers: { Cookie: `admin_session=${adminToken}` },
    });
    assert.equal(delRes.status, 200);
  });
});
