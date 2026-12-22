import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { createMemoryDb, createMockRes } from "./helpers/memoryDb.js";
import {
  deleteListing,
  cancelListingDeletion,
  bulkDeleteListings,
  restoreListing,
  purgeScheduledListingDeletions,
} from "../src/controllers/adminListingController.js";
import { getProductPage } from "../src/controllers/productPageController.js";
import { setTestTransport, resetTestTransport } from "../src/services/emailService.js";

// AUD1: admin delete is a 7-day recovery hold, then a permanent delete with the photos.
const DAY = 86400000;
const adminReq = (extra = {}) => ({
  admin: { adminId: "admin_1", email: "admin@example.com", role: "admin" },
  ip: "203.0.113.9",
  headers: {},
  query: {},
  params: {},
  body: {},
  ...extra,
});

function seed() {
  return {
    stores: [
      {
        _id: "s1",
        storeName: "Asha Tailors",
        slug: "asha",
        isActive: true,
        subscription: { plan: "yearly_standard", status: "active", expiresAt: new Date(Date.now() + 100 * DAY).toISOString() },
      },
    ],
    vendors: [{ _id: "v1", email: "asha@example.com", storeId: "s1", status: "approved" }],
    products: [
      { _id: "p1", storeId: "s1", productName: "Silk Kurta", isActive: true, imageAssets: [{ url: "u1", publicId: "bharatshopy/s1/a" }, { url: "u2", publicId: "bharatshopy/s1/b" }] },
      { _id: "p2", storeId: "s1", productName: "Saree", isActive: true, moderation: { status: "hidden", reason: "Wrong photos", hiddenAt: "2026-12-01" } },
      { _id: "p3", storeId: "s1", productName: "Dupatta", isActive: true },
    ],
  };
}

describe("AUD1: admin listing delete with a 7-day hold", () => {
  let prevDb;
  let memDb;
  before(() => {
    prevDb = mongoose.connection.db;
  });
  after(() => {
    mongoose.connection.db = prevDb;
    resetTestTransport();
  });
  beforeEach(() => {
    setTestTransport({ sendMail: async () => ({ messageId: "m" }) });
    memDb = createMemoryDb(seed());
    mongoose.connection.db = memDb;
  });
  const product = (id) => memDb.collection("products").docs.find((p) => p._id === id);
  const call = async (fn, req) => {
    const res = createMockRes();
    await fn(adminReq(req), res);
    return res;
  };

  it("hides the item at once, keeps the record, and schedules it 7 days out", async () => {
    const res = await call(deleteListing, { params: { productId: "p1" } });
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    const p = product("p1");
    assert.ok(p, "record still exists during the hold");
    assert.equal(p.adminDeletion.status, "scheduled");
    assert.equal(p.moderation.status, "hidden");
    const days = (new Date(p.adminDeletion.deleteAfter) - new Date(p.adminDeletion.scheduledAt)) / DAY;
    assert.equal(days, 7);

    const page = createMockRes();
    await getProductPage({ params: { productId: "p1" } }, page);
    assert.equal(page.statusCode, 404, "not public during the hold");

    const audit = memDb.collection("admin_audit_log").docs.find((e) => e.action === "listing.delete");
    assert.ok(audit, "audit entry written");
  });

  it("deleting twice returns 409", async () => {
    await call(deleteListing, { params: { productId: "p1" } });
    const res = await call(deleteListing, { params: { productId: "p1" } });
    assert.equal(res.statusCode, 409);
  });

  it("cancel during the hold restores the item, and keeps an earlier moderation hide", async () => {
    await call(deleteListing, { params: { productId: "p1" } });
    await call(deleteListing, { params: { productId: "p2" } });

    assert.equal((await call(cancelListingDeletion, { params: { productId: "p1" } })).statusCode, 200);
    assert.equal(product("p1").adminDeletion, undefined);
    assert.equal(product("p1").moderation, undefined, "visible again");

    assert.equal((await call(cancelListingDeletion, { params: { productId: "p2" } })).statusCode, 200);
    assert.equal(product("p2").moderation.reason, "Wrong photos", "earlier hide is put back");

    assert.equal((await call(cancelListingDeletion, { params: { productId: "p3" } })).statusCode, 409);
  });

  it("plain restore can't undo a scheduled deletion", async () => {
    await call(deleteListing, { params: { productId: "p1" } });
    const res = await call(restoreListing, { params: { productId: "p1" } });
    assert.equal(res.statusCode, 409);
    assert.equal(product("p1").adminDeletion.status, "scheduled");
  });

  it("bulk delete schedules items and refuses more than 100", async () => {
    const res = await call(bulkDeleteListings, { body: { productIds: ["p1", "p3", "nope"] } });
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    assert.equal(res.body.deletedCount, 2);
    assert.equal(product("p1").adminDeletion.status, "scheduled");
    assert.equal(product("p3").adminDeletion.status, "scheduled");

    const tooMany = await call(bulkDeleteListings, { body: { productIds: Array.from({ length: 101 }, (_, i) => `p${i}`) } });
    assert.equal(tooMany.statusCode, 400);
  });

  it("the cron deletes nothing before the hold ends, then deletes the item and its photos", async () => {
    await call(deleteListing, { params: { productId: "p1" } });
    const deleted = [];
    const deleteMedia = async (id) => {
      deleted.push(id);
      return { result: "ok" };
    };

    const early = await purgeScheduledListingDeletions(new Date(Date.now() + 6 * DAY).toISOString(), { deleteMedia });
    assert.equal(early.purgedCount, 0);
    assert.ok(product("p1"));

    const late = await purgeScheduledListingDeletions(new Date(Date.now() + 8 * DAY).toISOString(), { deleteMedia });
    assert.equal(late.purgedCount, 1);
    assert.equal(product("p1"), undefined);
    assert.deepEqual(deleted, ["bharatshopy/s1/a", "bharatshopy/s1/b"]);
  });

  it("a failed photo deletion keeps the item for the next run", async () => {
    await call(deleteListing, { params: { productId: "p1" } });
    const res = await purgeScheduledListingDeletions(new Date(Date.now() + 8 * DAY).toISOString(), { deleteMedia: async () => null });
    assert.equal(res.purgedCount, 0);
    assert.equal(res.keptForRetry, 1);
    assert.ok(product("p1"));
  });
});
