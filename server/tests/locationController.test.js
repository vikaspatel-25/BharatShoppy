import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getRelevanceScore, searchLocations } from "../src/controllers/locationController.js";

describe("Location Controller Tests", () => {
  describe("getRelevanceScore", () => {
    it("assigns highest priority to exact city match", () => {
      const location = { city: "Jaipur", state: "Rajasthan", displayName: "Jaipur, Rajasthan" };
      const score = getRelevanceScore(location, "jaipur");
      // Exact city match gives 100 + startsWith (80) + includes (60) + displayName includes (10) = 250
      assert.ok(score >= 100, `Expected score >= 100, got ${score}`);
    });

    it("gives higher score to city prefix match than state match only", () => {
      const cityPrefixLoc = { city: "Kolkata", state: "West Bengal", displayName: "Kolkata, West Bengal" };
      const stateOnlyLoc = { city: "Siliguri", state: "West Bengal", displayName: "Siliguri, West Bengal" };

      const prefixScore = getRelevanceScore(cityPrefixLoc, "kol");
      const stateScore = getRelevanceScore(stateOnlyLoc, "bengal");

      assert.ok(prefixScore > stateScore, `Prefix score (${prefixScore}) should exceed state score (${stateScore})`);
    });

    it("handles missing or null fields gracefully without throwing", () => {
      const emptyLoc = {};
      const score = getRelevanceScore(emptyLoc, "mumbai");
      assert.equal(score, 0);
    });
  });

  describe("searchLocations empty query guard", () => {
    it("returns empty array immediately if query is missing", async () => {
      let responseData = null;
      const mockReq = { query: {} };
      const mockRes = {
        json: (data) => {
          responseData = data;
          return data;
        },
      };

      await searchLocations(mockReq, mockRes);
      assert.deepEqual(responseData, []);
    });

    it("returns empty array immediately if query is whitespace only", async () => {
      let responseData = null;
      const mockReq = { query: { q: "   " } };
      const mockRes = {
        json: (data) => {
          responseData = data;
          return data;
        },
      };

      await searchLocations(mockReq, mockRes);
      assert.deepEqual(responseData, []);
    });
  });
});

describe("AUD1: seller cities in location search", () => {
  it("adds a store's city that the fixed list lacks, ranks seller cities first, and lists them for an empty search", async () => {
    const { default: mongoose } = await import("mongoose");
    const previous = mongoose.connection.db;
    mongoose.connection.db = {
      collection(name) {
        if (name === "locations") return { find: () => ({ toArray: async () => [{ id: "loc_1", city: "Khandwa", state: "Madhya Pradesh", displayName: "Khandwa, Madhya Pradesh" }] }) };
        if (name === "stores") return { aggregate: () => ({ toArray: async () => [{ _id: "khargone", city: "Khargone", state: "Madhya Pradesh", stores: 2 }] }) };
        throw new Error(name);
      },
    };
    try {
      let out;
      const res = { json: (d) => (out = d) };
      await searchLocations({ query: { q: "kh" } }, res);
      assert.deepEqual(out.map((l) => l.city), ["Khargone", "Khandwa"]);
      assert.equal(out[0].displayName, "Khargone, Madhya Pradesh");
      await searchLocations({ query: { q: "", withSellers: "1" } }, res);
      assert.deepEqual(out.map((l) => l.city), ["Khargone"]);
    } finally {
      mongoose.connection.db = previous;
    }
  });
});
