import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BANNED_PLAN_WORDS } from "../../server/src/data/planClaims.js";
import { getPageTitle, isPanelPath } from "../src/routes/panelRoutes.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("GRW1: Sell on BharatShopy, the footer and the header", () => {
  it("makes no claim the site doesn't deliver on the Sell page", () => {
    const text = read("../src/pages/Sell.jsx").toLowerCase();
    for (const word of BANNED_PLAN_WORDS) {
      assert.equal(text.includes(word), false, `Sell page contains "${word}"`);
    }
    // Plan lines come from the plan's numbers, the same helper as the vendor plan page
    assert.match(text, /planfeaturelines\(plan\)/);
  });

  it("serves /sell as a public page with its own title", () => {
    assert.equal(isPanelPath("/sell"), false);
    assert.equal(getPageTitle("/sell"), "Sell on BharatShopy | BharatShopy");
    assert.match(read("../src/routes/AppRoutes.jsx"), /path="\/sell"/);
  });

  it("has one site footer, rendered by the routes and not by single pages", () => {
    const routes = read("../src/routes/AppRoutes.jsx");
    assert.match(routes, /<SiteFooter \/>/);
    for (const page of ["home.jsx", "services.jsx", "product.jsx", "store.jsx", "search.jsx"]) {
      assert.equal(read(`../src/pages/${page}`).includes("<footer"), false, `${page} has its own footer`);
    }
  });

  it("links sellers from the header on every screen size, and never to the admin panel", () => {
    const header = read("../src/components/layout/header/header.jsx");
    assert.match(header, /to="\/sell"/);
    assert.equal(/to="\/admin/.test(header), false);
    // The link's own class list (the first after to="/sell"); its text label may hide on phones, the icon stays
    const after = header.slice(header.indexOf('to="/sell"'));
    const linkClass = after.match(/className="([^"]*)"/)[1];
    assert.equal(/(^|\s)hidden(\s|$)/.test(linkClass), false, "the sell link is hidden on small screens");
  });
});
