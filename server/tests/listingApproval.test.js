import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { createMemoryDb, createMockRes } from "./helpers/memoryDb.js";
import { addVendorProduct, updateVendorProduct } from "../src/controllers/vendorCatalogController.js";
import { approveListing, listListings, rejectListing } from "../src/controllers/adminListingController.js";
import { getAdminOverview } from "../src/controllers/adminPanelController.js";
import { getProductPage } from "../src/controllers/productPageController.js";
import { getProducts } from "../src/controllers/productController.js";
import { getStorePage } from "../src/controllers/storePageController.js";
import { globalSearch } from "../src/controllers/globalSearchController.js";
import { searchStoreProducts } from "../src/controllers/storeProductSearchController.js";
import { needsReview } from "../src/services/listingApproval.js";
import { resetTestTransport, setTestTransport } from "../src/services/emailService.js";

const store = {
  _id: "s1", storeName: "Asha <Crafts>", slug: "asha", isActive: true, city: "Indore",
  subscription: { status: "active", expiresAt: new Date(Date.now() + 30 * 86400000).toISOString() },
  limits: { productMonthlyLimit: 10, maxImagesPerProduct: 5 },
};
const call = async (handler, req = {}) => {
  const res = createMockRes();
  await handler({ query: {}, params: {}, body: {}, headers: {}, admin: { adminId: "a1", email: "admin@example.com" }, ...req }, res);
  return res;
};

describe("APR1: made in India, and approval before an item is public", () => {
  let previousDb;
  let db;
  let mails;

  before(() => {
    previousDb = mongoose.connection.db;
  });
  after(() => {
    mongoose.connection.db = previousDb;
    resetTestTransport();
  });
  beforeEach(() => {
    mails = [];
    setTestTransport({ sendMail: async (m) => { mails.push(m); return { messageId: "1" }; } });
    db = createMemoryDb({
      stores: [store],
      vendors: [{ _id: "v1", storeId: "s1", email: "asha@example.com", status: "approved" }],
      products: [{ _id: "old", storeId: "s1", productName: "Brass lamp", listingType: "product", category: "Decor", price: { min: 100, max: 100, unit: "piece" }, images: [], isActive: true, updatedAt: "2026-11-01" }],
    });
    mongoose.connection.db = db;
  });

  const add = (body = {}) => call(addVendorProduct, { store, params: { storeId: "s1" }, body: { productName: "Clay lamp", price: 50, countryOfOrigin: "India", ...body } });
  const update = (productId, body) => call(updateVendorProduct, { store, params: { storeId: "s1", productId }, body });
  const doc = (id) => db.collection("products").docs.find((p) => p._id === id);
  const added = async (body) => (await add(body)).body.product._id;
  const onPublicPages = async (id) => {
    const lists = [
      (await call(getProducts)).body.products,
      (await call(getStorePage, { params: { storeId: "s1" } })).body,
      (await call(globalSearch, { query: { q: "lamp" } })).body,
      (await call(searchStoreProducts, { params: { storeId: "s1" }, query: { q: "lamp" } })).body,
    ].map((x) => JSON.stringify(x).includes(`"${id}"`));
    return [...lists, (await call(getProductPage, { params: { productId: id } })).statusCode === 200];
  };

  it("refuses a product that isn't declared as made in India", async () => {
    for (const countryOfOrigin of [undefined, null, "", "China", "india", ["India"]]) {
      const res = await add({ countryOfOrigin });
      assert.equal(res.statusCode, 400, String(countryOfOrigin));
      assert.match(res.body.message, /country of origin/i);
    }
    assert.equal((await add()).body.product.countryOfOrigin, "India");
  });

  it("asks no origin of a service", async () => {
    const res = await add({ listingType: "service", countryOfOrigin: undefined, price: { min: 100, unit: "visit" } });
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.product.countryOfOrigin, undefined);
  });

  it("keeps a new item off every public page until it's approved", async () => {
    const id = await added();
    assert.deepEqual(await onPublicPages(id), [false, false, false, false, false]);
    assert.equal((await call(approveListing, { params: { productId: id } })).statusCode, 200);
    assert.deepEqual(await onPublicPages(id), [true, true, true, true, true]);
  });

  it("leaves items from before approval on the site", async () => {
    assert.deepEqual(await onPublicPages("old"), [true, true, true, true, true]);
  });

  it("a vendor can't approve their own item", async () => {
    const id = await added({ approval: { status: "approved" } });
    assert.equal(doc(id).approval.status, "pending");
    await update(id, { approval: { status: "approved" }, isActive: true });
    assert.equal(doc(id).approval.status, "pending");
  });

  it("sends a changed item back for approval, but not for price, stock or the switch", async () => {
    await update("old", { price: { min: 120, max: 120, unit: "piece" }, inStock: false });
    await update("old", { isActive: false });
    await update("old", { isActive: true });
    // The form sends every field on each save, changed or not
    await update("old", { productName: "Brass lamp ", brand: "", category: "Decor", listingType: "product", attributes: { fabric: "" }, tags: [], images: [], countryOfOrigin: "India" });
    assert.equal(doc("old").approval, undefined);
    assert.equal(doc("old").countryOfOrigin, "India");
    await update("old", { productName: "Imported lamp" });
    assert.equal(doc("old").approval.status, "pending");
  });

  it("needs the origin when an older product is changed", async () => {
    assert.equal((await update("old", { productName: "New name" })).statusCode, 400);
    assert.equal((await update("old", { countryOfOrigin: "China" })).statusCode, 400);
    assert.equal(doc("old").productName, "Brass lamp");
  });

  it("declines with a reason, and saving the form sends the item again", async () => {
    const id = await added();
    assert.equal((await call(rejectListing, { params: { productId: id }, body: { reason: "no" } })).statusCode, 400);
    const res = await call(rejectListing, { params: { productId: id }, body: { reason: "Label says <b>made abroad</b>" } });
    assert.equal(res.statusCode, 200);
    assert.equal(doc(id).approval.reason, "Label says <b>made abroad</b>");
    assert.equal(mails.at(-1).to, "asha@example.com");
    assert.ok(mails.at(-1).html.includes("&lt;b&gt;made abroad"), "reason is escaped");
    assert.ok(mails.at(-1).html.includes("Asha &lt;Crafts&gt;"), "store name is escaped");
    assert.deepEqual(await onPublicPages(id), [false, false, false, false, false]);

    await update(id, { isActive: true });
    assert.equal(doc(id).approval.status, "rejected", "the switch alone doesn't send it again");
    await update(id, { productName: "Clay lamp" });
    assert.equal(doc(id).approval.status, "pending");
    assert.equal(doc(id).approval.reason, undefined);
  });

  it("refuses a second decision, and one on an out-of-date version", async () => {
    const id = await added();
    assert.equal((await call(approveListing, { params: { productId: id }, body: { updatedAt: "2020-01-01" } })).statusCode, 409);
    assert.equal(doc(id).approval.status, "pending");
    assert.equal((await call(approveListing, { params: { productId: id }, body: { updatedAt: doc(id).updatedAt } })).statusCode, 200);
    assert.equal((await call(approveListing, { params: { productId: id } })).statusCode, 409);
    assert.equal((await call(rejectListing, { params: { productId: id }, body: { reason: "Changed my mind" } })).statusCode, 409);
    assert.equal((await call(approveListing, { params: { productId: "old" } })).statusCode, 409);
  });

  it("keeps the decision when the email fails", async () => {
    const id = await added();
    setTestTransport({ sendMail: async () => { throw new Error("SMTP down"); } });
    const res = await call(approveListing, { params: { productId: id } });
    assert.equal(res.statusCode, 200);
    assert.match(res.body.warning, /email/);
    assert.equal(doc(id).approval.status, "approved");
  });

  it("lists and counts what's waiting, and records it", async () => {
    const id = await added();
    await added({ productName: "Draft", isActive: false });
    const list = (await call(listListings, { query: { state: "pending" } })).body;
    assert.deepEqual(list.listings.map((l) => l.productId), [id]);
    assert.equal(list.listings[0].countryOfOrigin, "India");
    assert.equal((await call(getAdminOverview)).body.listingsWaiting, 1);
    assert.deepEqual((await call(listListings, { query: { state: "visible" } })).body.listings.map((l) => l.productId), ["old"]);
    assert.deepEqual(db.collection("admin_notifications").docs.map((n) => n.type), ["listing_submitted"]);
    await call(approveListing, { params: { productId: id } });
    assert.equal(db.collection("admin_audit_log").docs.at(-1).action, "listing.approve");
  });

  it("a waiting item counts toward the plan", async () => {
    const small = { ...store, limits: { ...store.limits, productMonthlyLimit: 2 } };
    const req = { store: small, params: { storeId: "s1" }, body: { productName: "A", price: 5, countryOfOrigin: "India" } };
    assert.equal((await call(addVendorProduct, req)).statusCode, 201);
    assert.equal((await call(addVendorProduct, req)).statusCode, 403);
  });

  it("ignores key order when comparing details", () => {
    assert.equal(needsReview({ attributes: { a: "1", b: "2" } }, { attributes: { b: "2", a: "1" } }), false);
    assert.equal(needsReview({ images: ["a", "b"] }, { images: ["b", "a"] }), true);
  });
});
