import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildEnquiryMessage } from "../src/lib/enquiryMessage.js";

describe("WhatsApp Enquiry Message Generator Tests", () => {
  const mockStore = {
    _id: "store_0103",
    storeName: "Vastra Heritage Boutique",
    city: "Jaipur",
    address: { area: "Johari Bazaar" },
  };

  const mockCart = [
    {
      product: {
        _id: "p1",
        productName: "Hand Block Print Cotton Kurta",
        price: { min: 1299, unit: "piece" },
        brand: "Vastra Heritage",
      },
      quantity: 2,
    },
    {
      product: {
        _id: "p2",
        productName: "Rajasthani Bandhani Dupatta",
        price: { min: 850, unit: "piece" },
        brand: "Vastra Heritage",
      },
      quantity: 1,
    },
  ];

  it("AUD1: a product saved per hour is asked for per piece; a service keeps its hour", () => {
    const msg = buildEnquiryMessage(mockStore, [
      { product: { _id: "c1", productName: "CCTV Camera", listingType: "product", price: { min: 3000, unit: "hour" } }, quantity: 1 },
      { product: { _id: "s1", productName: "Camera fitting", listingType: "service", price: { min: 500, unit: "hour" } }, quantity: 2 },
    ]);
    assert.match(msg, /₹3,000\/piece/);
    assert.match(msg, /1 piece/);
    assert.match(msg, /₹500\/hour/);
  });

  it("returns empty string when cart is empty or null", () => {
    assert.equal(buildEnquiryMessage(mockStore, []), "");
    assert.equal(buildEnquiryMessage(mockStore, null), "");
    assert.equal(buildEnquiryMessage(null, mockCart), "");
  });

  it("includes store name and location in the header", () => {
    const msg = buildEnquiryMessage(mockStore, mockCart);
    assert.ok(msg.includes("Vastra Heritage Boutique"), "Should contain store name");
    assert.ok(msg.includes("Johari Bazaar, Jaipur"), "Should contain location");
    assert.ok(msg.includes("BHARATSHOPY"), "Should reference BharatShopy");
  });

  it("lists all items with quantities and prices accurately", () => {
    const msg = buildEnquiryMessage(mockStore, mockCart);
    assert.ok(msg.includes("Hand Block Print Cotton Kurta"));
    assert.ok(msg.includes("Qty: *2 piece*"));
    assert.ok(msg.includes("₹1,299/piece"));
    assert.ok(msg.includes("Rajasthani Bandhani Dupatta"));
    assert.ok(msg.includes("Qty: *1 piece*"));
  });

  it("calculates total units count and estimated total accurately", () => {
    const msg = buildEnquiryMessage(mockStore, mockCart);
    // Total units = 2 + 1 = 3
    assert.ok(msg.includes("Total Items Count:* 3 unit(s)"), "Should calculate 3 units");
    // Total est = (1299 * 2) + 850 = 2598 + 850 = 3448
    assert.ok(msg.includes("₹3,448"), "Should calculate total value of ₹3,448");
  });

  it("includes customer request note when provided", () => {
    const note = "Please confirm size L availability and delivery to Civil Lines.";
    const msg = buildEnquiryMessage(mockStore, mockCart, note);
    assert.ok(msg.includes(`Customer Request / Note:* "${note}"`));
  });

  it("omits customer note section when note is empty or whitespace", () => {
    const msg = buildEnquiryMessage(mockStore, mockCart, "   ");
    assert.ok(!msg.includes("Customer Request / Note:*"));
  });

  it("generates a product inquiry for product listings even on a service_provider store", () => {
    const serviceStore = { ...mockStore, entityType: "service_provider" };
    const productCart = [
      {
        product: {
          _id: "p_cctv",
          listingType: "product",
          productName: "CCTV Camera",
          price: { min: 3000, unit: "piece" },
          brand: "CP PLUS",
        },
        quantity: 1,
      },
    ];
    const msg = buildEnquiryMessage(serviceStore, productCart);
    assert.ok(msg.includes("NEW PRODUCT INQUIRY VIA BHARATSHOPY"));
    assert.ok(!msg.includes("NEW SERVICE INQUIRY"));
    assert.ok(msg.includes("Qty: *1 piece*"));
  });

  it("generates a combined inquiry when cart mixes products and services", () => {
    const mixedCart = [
      { product: { _id: "p1", listingType: "product", productName: "CCTV Camera", price: { min: 3000, unit: "piece" } }, quantity: 1 },
      { product: { _id: "s1", listingType: "service", productName: "CCTV Installation", price: { min: 800, unit: "visit" } }, quantity: 1 },
    ];
    const msg = buildEnquiryMessage(mockStore, mixedCart);
    assert.ok(msg.includes("NEW PRODUCT & SERVICE INQUIRY VIA BHARATSHOPY"));
  });
});

import { buildSingleEnquiryMessage } from "../src/lib/enquiryMessage.js";

describe("GRW1: single-item WhatsApp enquiry", () => {
  const store = { storeName: "FixPro", entityType: "shopkeeper" };

  it("includes the item's link and price, and says product for a product", () => {
    const msg = buildSingleEnquiryMessage(store, { productName: "Kurta", listingType: "product" }, { priceText: "₹1,299", pageUrl: "https://www.bharatshopy.com/product/p1" });
    assert.match(msg, /Hello FixPro, I found this product on BharatShopy\./);
    assert.match(msg, /Product: Kurta/);
    assert.match(msg, /Price: ₹1,299/);
    assert.match(msg, /Link: https:\/\/www\.bharatshopy\.com\/product\/p1/);
    assert.doesNotMatch(msg, /\n\n\n/);
  });

  it("says service for a service listing, and for items of a service provider with no type", () => {
    assert.match(buildSingleEnquiryMessage(store, { productName: "AC repair", listingType: "service" }), /this service/);
    const msg = buildSingleEnquiryMessage({ ...store, entityType: "service_provider" }, { productName: "CCTV install" });
    assert.match(msg, /Service: CCTV install/);
    assert.doesNotMatch(msg, /Price:|Link:/);
  });
});
