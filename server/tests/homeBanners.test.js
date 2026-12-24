import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { createMemoryDb, createMockRes } from "./helpers/memoryDb.js";
import {
  MAX_BANNERS,
  createBanner,
  deleteBanner,
  getBannerStatus,
  isSafeSitePath,
  listAdminBanners,
  listPublicBanners,
  reorderBanners,
  updateBanner,
} from "../src/controllers/bannerController.js";
import { resetTestCloudinaryClient, setTestCloudinaryClient } from "../src/services/cloudinaryService.js";

const DAY = 86400000;
const at = (days) => new Date(Date.now() + days * DAY).toISOString();
const photo = (name, folder = "site-banners") => ({ url: `https://res.cloudinary.com/demo/image/upload/${name}.jpg`, publicId: `bharatshopy/${folder}/${name}` });

const call = async (handler, req = {}) => {
  const res = createMockRes();
  await handler({ query: {}, params: {}, body: {}, headers: {}, admin: { adminId: "a1", email: "admin@example.com" }, ...req }, res);
  return res;
};

describe("BNR1: home page banners", () => {
  let previousDb;
  let previousCloud;
  let db;
  let destroyed;
  let bytes;

  before(() => {
    previousDb = mongoose.connection.db;
    previousCloud = process.env.CLOUDINARY_CLOUD_NAME;
    process.env.CLOUDINARY_CLOUD_NAME = "demo";
  });
  after(() => {
    mongoose.connection.db = previousDb;
    if (previousCloud === undefined) delete process.env.CLOUDINARY_CLOUD_NAME;
    else process.env.CLOUDINARY_CLOUD_NAME = previousCloud;
    resetTestCloudinaryClient();
  });
  beforeEach(() => {
    destroyed = [];
    bytes = 1000;
    setTestCloudinaryClient({
      destroy: async (id) => {
        destroyed.push(id);
        return { result: "ok" };
      },
      resource: async () => ({ bytes }),
    });
    db = createMemoryDb({
      stores: [
        { _id: "s1", storeName: "Asha Crafts", isActive: true, subscription: { status: "active", expiresAt: at(30) } },
        { _id: "s2", storeName: "Ended Store", isActive: true, subscription: { status: "active", expiresAt: at(-1) } },
      ],
      products: [
        { _id: "p1", productName: "Lamp", storeId: "s1", isActive: true },
        { _id: "p2", productName: "Old item", storeId: "s2", isActive: true },
      ],
    });
    mongoose.connection.db = db;
  });

  const add = (extra = {}) => call(createBanner, { body: { title: "Diwali offer", image: photo("one"), ...extra } });
  const publicList = async () => (await call(listPublicBanners)).body.banners;

  it("adds a banner that opens an item, and shows it with its own time", async () => {
    const res = await add({ durationSeconds: 8, link: { type: "product", value: "p1" } });
    assert.equal(res.statusCode, 201, JSON.stringify(res.body));
    const [b] = await publicList();
    assert.equal(b.href, "/product/p1");
    assert.equal(b.durationSeconds, 8);
    assert.equal(b.mobileImageUrl, null);
    assert.equal(db.collection("admin_audit_log").docs[0].action, "banner.create");
  });

  it("shows only banners that are on and inside their times", async () => {
    await add({ title: "Now", startsAt: at(-1), endsAt: at(1) });
    await add({ title: "Later", startsAt: at(1) });
    await add({ title: "Finished", startsAt: at(-3), endsAt: at(-1) });
    await add({ title: "Off", isActive: false });
    assert.deepEqual((await publicList()).map((b) => b.title), ["Now"]);
    const admin = (await call(listAdminBanners)).body.banners;
    assert.deepEqual(admin.map((b) => b.status), ["live", "scheduled", "ended", "off"]);
  });

  it("treats the end time as the first moment it's gone", () => {
    const now = new Date("2026-12-24T04:00:00.000Z");
    assert.equal(getBannerStatus({ isActive: true, startsAt: now.toISOString() }, now), "live");
    assert.equal(getBannerStatus({ isActive: true, endsAt: now.toISOString() }, now), "ended");
  });

  it("refuses a link to something shoppers can't open", async () => {
    assert.equal((await add({ link: { type: "product", value: "p2" } })).statusCode, 400);
    assert.equal((await add({ link: { type: "product", value: "missing" } })).statusCode, 400);
    assert.equal((await add({ link: { type: "store", value: "missing" } })).statusCode, 400);
    // A store page stays visible after the plan ends
    assert.equal((await add({ link: { type: "store", value: "s2" } })).statusCode, 201);
  });

  it("leaves a banner out while its item is hidden, and it can still be switched off", async () => {
    const { banner } = (await add({ link: { type: "product", value: "p1" } })).body;
    db.collection("products").docs[0].moderation = { status: "hidden" };
    assert.deepEqual(await publicList(), []);
    assert.equal((await call(listAdminBanners)).body.banners[0].linkAvailable, false);
    const res = await call(updateBanner, { params: { bannerId: banner._id }, body: { isActive: false } });
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  });

  it("only accepts pages on this site, outside the panels", () => {
    for (const ok of ["/", "/services", "/search?q=rice", "/vendor/apply", "/product/p1"]) assert.equal(isSafeSitePath(ok), true, ok);
    for (const bad of ["", "services", "//evil.example", "/\\evil.example", "https://evil.example", "javascript:alert(1)", "/admin", "/admin/banners", "/x/../admin", "/vendor/items", "/api/products", "/a b", null]) {
      assert.equal(isSafeSitePath(bad), false, String(bad));
    }
  });

  it("rejects bad values", async () => {
    const bad = [
      { title: "x" },
      { title: 5 },
      { durationSeconds: 1 },
      { durationSeconds: 61 },
      { durationSeconds: 2.5 },
      { durationSeconds: "5" },
      { startsAt: "soon" },
      { startsAt: at(2), endsAt: at(1) },
      { link: { type: "website", value: "https://example.com" } },
      { link: { type: "page", value: "//example.com" } },
      { image: null },
      { image: { url: "https://example.com/a.jpg", publicId: "bharatshopy/site-banners/a" } },
      { image: photo("a", "s1") },
      { image: { url: "data:image/png;base64,AAAA", publicId: "bharatshopy/site-banners/a" } },
    ];
    for (const extra of bad) assert.equal((await add(extra)).statusCode, 400, JSON.stringify(extra));
    bytes = 6 * 1024 * 1024;
    assert.equal((await add()).statusCode, 400, "over 5 MB");
    assert.equal(db.collection("banners").docs.length, 0);
  });

  it("deletes the old photo when it's replaced, and both when the banner is deleted", async () => {
    const { banner } = (await add({ mobileImage: photo("phone") })).body;
    const params = { bannerId: banner._id };
    await call(updateBanner, { params, body: { image: photo("two") } });
    assert.deepEqual(destroyed, ["bharatshopy/site-banners/one"]);
    assert.equal(db.collection("banners").docs[0].mobileImage.publicId, "bharatshopy/site-banners/phone");
    assert.equal((await call(deleteBanner, { params })).statusCode, 200);
    assert.deepEqual(destroyed.slice(1).sort(), ["bharatshopy/site-banners/phone", "bharatshopy/site-banners/two"]);
    assert.equal((await call(deleteBanner, { params })).statusCode, 404);
  });

  it("saves the order, and refuses a list that's out of date", async () => {
    const a = (await add({ title: "First" })).body.banner._id;
    const b = (await add({ title: "Second" })).body.banner._id;
    assert.equal((await call(reorderBanners, { body: { ids: [b, a] } })).statusCode, 200);
    assert.deepEqual((await publicList()).map((x) => x.title), ["Second", "First"]);
    for (const ids of [[a], [a, a], [a, "other"], "ab", undefined]) assert.equal((await call(reorderBanners, { body: { ids } })).statusCode, 400);
  });

  it(`allows up to ${MAX_BANNERS} banners`, async () => {
    for (let i = 0; i < MAX_BANNERS; i += 1) assert.equal((await add()).statusCode, 201);
    assert.equal((await add()).statusCode, 400);
  });
});
