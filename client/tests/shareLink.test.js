import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { pickMoreFromStore, shareOrCopyLink } from "../src/lib/shareLink.js";

describe("GRW1: product sharing and more from this store", () => {
  const link = { title: "Kurta", text: "Kurta on BharatShopy", url: "https://www.bharatshopy.com/product/p1" };

  it("uses the share sheet when the phone has one", async () => {
    let shared = null;
    assert.equal(await shareOrCopyLink(link, { share: async (d) => { shared = d; } }), "shared");
    assert.equal(shared.url, link.url);
  });

  it("does nothing more when the person closes the share sheet", async () => {
    let copied = false;
    const nav = {
      share: async () => { throw Object.assign(new Error("closed"), { name: "AbortError" }); },
      clipboard: { writeText: async () => { copied = true; } },
    };
    assert.equal(await shareOrCopyLink(link, nav), "cancelled");
    assert.equal(copied, false);
  });

  it("copies the link without a share sheet, and reports a failed copy", async () => {
    let copied = "";
    assert.equal(await shareOrCopyLink(link, { clipboard: { writeText: async (u) => { copied = u; } } }), "copied");
    assert.equal(copied, link.url);
    assert.equal(await shareOrCopyLink(link, {}), "failed");
  });

  it("lists up to 8 other items and leaves out the one being viewed", () => {
    const items = Array.from({ length: 12 }, (_, i) => ({ _id: `p${i}` }));
    const picked = pickMoreFromStore(items, "p0");
    assert.equal(picked.length, 8);
    assert.ok(!picked.some((p) => p._id === "p0"));
    assert.deepEqual(pickMoreFromStore(undefined, "p0"), []);
  });
});
