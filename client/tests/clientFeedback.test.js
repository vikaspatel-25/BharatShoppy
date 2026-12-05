import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { SERVICE_CATEGORY_NAMES, PRODUCT_CATEGORIES } from "../src/lib/categories.js";
import { TERMS_AND_CONDITIONS, TERMS_VERSION } from "../src/data/termsData.js";

describe("Client Feedback: Categories & Terms Data", () => {
  it("includes all 4 client-requested service categories alongside Urban Company categories", () => {
    assert.ok(SERVICE_CATEGORY_NAMES.includes("CCTV Camera Installation & Repair"));
    assert.ok(SERVICE_CATEGORY_NAMES.includes("Photocopier Repair"));
    assert.ok(SERVICE_CATEGORY_NAMES.includes("Computer Repair"));
    assert.ok(SERVICE_CATEGORY_NAMES.includes("Solar Installation"));
    assert.ok(SERVICE_CATEGORY_NAMES.length >= 16);
    assert.ok(PRODUCT_CATEGORIES.includes("Electronics"));
  });

  it("contains BharatShopy-adapted Terms & Conditions with no NetZeroMart references", () => {
    assert.ok(TERMS_VERSION);
    assert.ok(TERMS_AND_CONDITIONS.length >= 18);
    const fullText = JSON.stringify(TERMS_AND_CONDITIONS);
    assert.ok(fullText.includes("BharatShopy"));
    assert.equal(fullText.includes("NetZeroMart"), false);
  });
});
