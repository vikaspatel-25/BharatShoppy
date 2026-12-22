import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getPriceInfo, getPriceText } from "../src/lib/priceDisplay.js";
import { attributeLabel } from "../src/lib/vendorItems.js";
import { getPageTitle } from "../src/routes/panelRoutes.js";

// AUD1: price.max is the MRP the vendor typed, not the top of a price range.
describe("AUD1: price display", () => {
  it("shows the selling price with the MRP struck and the discount", () => {
    const info = getPriceInfo({ min: 3000, max: 6500, unit: "piece" });
    assert.equal(info.price, "₹3,000");
    assert.equal(info.mrp, "₹6,500");
    assert.equal(info.discount, 54);
    assert.equal(getPriceText({ min: 3000, max: 6500, unit: "piece" }), "₹3,000 per piece (MRP ₹6,500)");
  });

  it("shows no MRP when it equals or is below the price, or is missing", () => {
    for (const max of [3000, 2000, undefined, null]) {
      const info = getPriceInfo({ min: 3000, max, unit: "kg" });
      assert.equal(info.mrp, null);
      assert.equal(info.discount, null);
    }
    assert.equal(getPriceText({ min: 50, unit: "kg" }), "₹50 per kg");
  });

  it("hides a service-only unit on an item saved as a product, but keeps it on services and older items", () => {
    const p = { min: 3000, max: 6500, unit: "hour" };
    assert.equal(getPriceInfo(p, "product").unit, null);
    assert.equal(getPriceText(p, "product"), "₹3,000 (MRP ₹6,500)");
    assert.equal(getPriceInfo(p, "service").unit, "hour");
    assert.equal(getPriceInfo(p).unit, "hour");
    assert.equal(getPriceInfo({ min: 900, unit: "day" }, "product").unit, "day");
  });

  it("handles a missing price", () => {
    assert.equal(getPriceInfo(null).price, null);
    assert.equal(getPriceText(undefined), "Price on request");
  });
});

describe("AUD1: labels and titles", () => {
  it("shows customer-facing labels for item details, never raw keys", () => {
    assert.equal(attributeLabel("harvestSeason"), "Harvest season or date");
    assert.equal(attributeLabel("fabric"), "Material");
    assert.equal(attributeLabel("someNewKey"), "Some new key");
  });

  it("titles every page, and /admin on a store subdomain isn't titled as the admin panel", () => {
    assert.equal(getPageTitle("/admin", { tenant: true }), "BharatShopy");
    assert.match(getPageTitle("/admin"), /Admin/);
    assert.equal(getPageTitle("/services"), "Services | BharatShopy");
    assert.match(getPageTitle("/vendor/items", { tenant: true }), /Vendor portal/);
  });
});
