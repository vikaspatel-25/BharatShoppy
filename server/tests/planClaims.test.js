import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { defaultPlans } from "../src/data/mockData/subscriptionPlans.js";
import { BANNED_PLAN_WORDS, findBannedPlanWord } from "../src/data/planClaims.js";
import { getExtraFeatures, presentPlan } from "../src/services/planService.js";
import { dummyStores } from "../scripts/seedDummyProfiles.js";
import stores from "../src/data/mockData/stores.js";

describe("M6: Plan claims, badges, and dummy credentials verification", () => {
  it("ensures no subscription plan promises analytics, priority ranking, 24/7 support, or verified badges", () => {
    // The same list the plan editor uses to reject extra feature lines
    const prohibitedKeywords = [...BANNED_PLAN_WORDS];
    for (const word of ["analytics", "priority", "24/7", "verified", "ranking", "placement"]) {
      assert.ok(prohibitedKeywords.includes(word), `banned list still contains "${word}"`);
    }

    for (const plan of defaultPlans) {
      assert.ok(plan.features && plan.features.length > 0, `Plan ${plan.planId} has features`);
      for (const feature of plan.features) {
        const lower = feature.toLowerCase();
        for (const word of prohibitedKeywords) {
          assert.strictEqual(
            lower.includes(word),
            false,
            `Plan ${plan.planId} contains prohibited claim "${word}" in feature: "${feature}"`
          );
        }
      }
    }
  });

  it("ensures default plans contain only deliverable limits and capabilities", () => {
    const starter = defaultPlans.find((p) => p.planId === "starter_free");
    const standard = defaultPlans.find((p) => p.planId === "yearly_standard");
    const pro = defaultPlans.find((p) => p.planId === "yearly_pro");

    assert.ok(starter, "starter_free plan exists");
    assert.ok(standard, "yearly_standard plan exists");
    assert.ok(pro, "yearly_pro plan exists");

    // Every plan gets the same built features; paid plans differ only in their limits.
    const shared = ["Listed in marketplace search", "Customer enquiries on WhatsApp", "Your own store page and QR code"];
    assert.deepStrictEqual(standard.features, ["50 catalog products / services", ...shared]);
    assert.deepStrictEqual(pro.features, ["200 catalog products / services", ...shared]);
  });

  it("bans the audit's unbuilt or plan-independent claims", () => {
    for (const line of [
      "Bulk produce / B2B order enquiry mode",
      "Unlimited WhatsApp Enquiry Cart",
      "Custom Subdomain Branding (*.bharatshopy.com)",
      "Entity-specific metadata (Farm season / Specialist)",
      "High-resolution printable Counter QR Code",
    ]) {
      assert.ok(findBannedPlanWord(line), `"${line}" is rejected`);
    }
  });

  it("hides stored lines with banned claims and rewords old jargon when plans are read", () => {
    const stored = {
      extraFeatures: [
        "Standard marketplace search indexing",
        "Direct WhatsApp enquiry integration",
        "Unlimited WhatsApp Enquiry Cart",
        "Bulk produce / B2B order enquiry mode",
        "Free home delivery in town",
      ],
    };
    assert.deepStrictEqual(getExtraFeatures(stored), [
      "Listed in marketplace search",
      "Customer enquiries on WhatsApp",
      "Free home delivery in town",
    ]);
  });

  it("falls back to the default lines when every stored line was a banned claim", () => {
    const plan = presentPlan({
      planId: "yearly_pro",
      productMonthlyLimit: 200,
      maxImagesPerProduct: 12,
      extraFeatures: ["Unlimited WhatsApp Enquiry Cart", "Bulk produce / B2B order enquiry mode"],
    });
    assert.deepStrictEqual(plan.extraFeatures, ["Listed in marketplace search", "Customer enquiries on WhatsApp", "Your own store page and QR code"]);
  });

  it("ensures dummyStores and mock stores do not contain made-up FSSAI, license, or GSTIN numbers", () => {
    for (const store of dummyStores) {
      if (store.metadata) {
        assert.strictEqual(store.metadata.fssaiLicense, undefined, `Store ${store._id} has fssaiLicense`);
        assert.strictEqual(store.metadata.licenseNumber, undefined, `Store ${store._id} has licenseNumber`);
        assert.strictEqual(store.metadata.gstin, undefined, `Store ${store._id} has gstin`);
      }
    }

    for (const store of stores) {
      if (store.metadata) {
        assert.strictEqual(store.metadata.fssaiLicense, undefined, `Store ${store._id} has fssaiLicense`);
        assert.strictEqual(store.metadata.licenseNumber, undefined, `Store ${store._id} has licenseNumber`);
        assert.strictEqual(store.metadata.gstin, undefined, `Store ${store._id} has gstin`);
      }
    }
  });
});
