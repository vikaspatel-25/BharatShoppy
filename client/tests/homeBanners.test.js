import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isoToIstInput, istInputToIso, moveBanner, toSitePath } from "../src/lib/bannerSchedule.js";

describe("BNR1: banner form helpers", () => {
  it("reads and writes times in Indian time", () => {
    assert.equal(istInputToIso("2026-12-24T09:30"), "2026-12-24T04:00:00.000Z");
    assert.equal(isoToIstInput("2026-12-24T04:00:00.000Z"), "2026-12-24T09:30");
    assert.equal(isoToIstInput("2026-12-24T20:00:00.000Z"), "2026-12-25T01:30");
    assert.equal(istInputToIso(""), null);
    assert.equal(istInputToIso("nonsense"), null);
    assert.equal(isoToIstInput(null), "");
  });

  it("turns a pasted BharatShopy link into a path and refuses other sites", () => {
    assert.equal(toSitePath("https://www.bharatshopy.com/product/p1?x=1"), "/product/p1?x=1");
    assert.equal(toSitePath("bharatshopy.com/services"), "/services");
    assert.equal(toSitePath("/services"), "/services");
    assert.equal(toSitePath("https://example.com/services"), "");
    assert.equal(toSitePath("https://bharatshopy.com.evil.example/x"), "");
  });

  it("moves a banner one place and stops at the ends", () => {
    assert.deepEqual(moveBanner(["a", "b", "c"], 1, -1), ["b", "a", "c"]);
    assert.deepEqual(moveBanner(["a", "b", "c"], 1, 1), ["a", "c", "b"]);
    assert.equal(moveBanner(["a", "b"], 0, -1), null);
    assert.equal(moveBanner(["a", "b"], 1, 1), null);
  });
});
