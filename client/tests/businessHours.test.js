import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { hoursToForm, hoursToPayload, validateHours } from "../src/lib/businessHours.js";
import { buildProfilePayload, storeToProfileForm, validateProfileForm } from "../src/lib/vendorItems.js";

describe("GRW1: opening hours in the store profile", () => {
  it("starts switched off for a store with no hours, and switched on for one with hours", () => {
    assert.equal(hoursToForm(undefined).enabled, false);
    const form = hoursToForm({ monday: { open: "06:00", close: "19:00" }, sunday: { closed: true } });
    assert.equal(form.enabled, true);
    assert.deepEqual(form.days.monday, { open: "06:00", close: "19:00", closed: false });
    assert.equal(form.days.sunday.closed, true);
    assert.equal(form.days.tuesday.closed, true, "a day missing from the record is closed");
  });

  it("sends null when switched off, so the store page stops showing hours", () => {
    assert.equal(hoursToPayload({ enabled: false, days: {} }), null);
    const payload = hoursToPayload(hoursToForm({ monday: { open: "09:00", close: "17:00" } }));
    assert.deepEqual(payload.monday, { open: "09:00", close: "17:00" });
    assert.deepEqual(payload.sunday, { closed: true });
  });

  it("rejects a closing time before the opening time, and ignores closed days", () => {
    const form = hoursToForm({ monday: { open: "18:00", close: "09:00" } });
    assert.match(validateHours(form), /Monday/);
    form.days.monday.closed = true;
    assert.equal(validateHours(form), null);
  });

  it("is part of the profile form, its validation and its payload", () => {
    const form = storeToProfileForm({ storeName: "A", contact: { whatsapp: "+919876543210" } });
    assert.equal(buildProfilePayload(form).businessHours, null);
    form.hours = { ...form.hours, enabled: true };
    assert.deepEqual(validateProfileForm(form), {});
    assert.deepEqual(buildProfilePayload(form).businessHours.monday, { open: "09:00", close: "19:00" });
    form.hours.days.monday = { open: "20:00", close: "08:00", closed: false };
    assert.ok(validateProfileForm(form).hours);
  });
});
