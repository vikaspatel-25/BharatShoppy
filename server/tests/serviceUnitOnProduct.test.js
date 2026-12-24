import { describe, it, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { addVendorProduct, updateVendorProduct } from "../src/controllers/vendorCatalogController.js";

// AUD1: a product (not a service) can't be priced in a service-only unit such as "hour".

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
  };
}

describe("AUD1: service-only units on products", () => {
  let store;
  let products = [];

  const mockDb = {
    collection(name) {
      if (name === "stores") {
        return { findOne: async () => store, updateOne: async () => ({ matchedCount: 1 }) };
      }
      if (name === "products") {
        return {
          countDocuments: async () => products.length,
          findOne: async (q) => products.find((p) => p._id === q._id && (!q.storeId || p.storeId === q.storeId)) || null,
          insertOne: async (doc) => {
            products.push(doc);
            return { insertedId: doc._id };
          },
          updateOne: async (q, update) => {
            const p = products.find((x) => x._id === q._id);
            if (p && update.$set) Object.assign(p, update.$set);
            return { matchedCount: p ? 1 : 0, modifiedCount: p ? 1 : 0 };
          },
        };
      }
      throw new Error(`Unhandled collection ${name}`);
    },
  };

  before(() => {
    mongoose.connection.db = mockDb;
  });

  beforeEach(() => {
    store = {
      _id: "store_unit_test",
      storeName: "Unit Test Store",
      entityType: "shopkeeper",
      limits: { maxImagesPerProduct: 5, productMonthlyLimit: 20 },
      subscription: { status: "active" },
      isActive: true,
    };
    products = [
      { _id: "prod_old_service", storeId: "store_unit_test", productName: "Old repair", price: { min: 300, max: 300, unit: "visit" }, isActive: true },
      { _id: "prod_camera", storeId: "store_unit_test", productName: "Camera", listingType: "product", price: { min: 3000, max: 6500, unit: "hour" }, isActive: true },
    ];
  });

  const add = async (body) => {
    const res = createMockRes();
    await addVendorProduct({ params: { storeId: store._id }, store, body }, res);
    return res;
  };
  const update = async (productId, body) => {
    const res = createMockRes();
    await updateVendorProduct({ params: { storeId: store._id, productId }, store, body }, res);
    return res;
  };

  it("rejects a new product priced per hour", async () => {
    const res = await add({ productName: "Camera", listingType: "product", price: { min: 3000, max: 6500, unit: "hour" } });
    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /can't be priced per hour/i);
  });

  it("accepts a new service priced per hour, and a product priced per day", async () => {
    assert.equal((await add({ productName: "Repair", listingType: "service", price: { min: 300, unit: "hour" } })).statusCode, 201);
    assert.equal((await add({ productName: "Camera rental", countryOfOrigin: "India", listingType: "product", price: { min: 900, unit: "day" } })).statusCode, 201);
  });

  it("rejects keeping 'hour' when a product's price is saved, and accepts a product unit", async () => {
    const bad = await update("prod_camera", { listingType: "product", price: { min: 3000, max: 6500, unit: "hour" } });
    assert.equal(bad.statusCode, 400);
    const good = await update("prod_camera", { listingType: "product", price: { min: 3000, max: 6500, unit: "piece" } });
    assert.equal(good.statusCode, 200);
  });

  it("leaves older items with no listing type alone", async () => {
    const res = await update("prod_old_service", { price: { min: 350, unit: "visit" } });
    assert.equal(res.statusCode, 200);
  });
});
