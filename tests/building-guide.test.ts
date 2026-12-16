import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createAdminSeed } from "@/lib/data/admin-demo";
import { pricingCatalogFromState, priceBooking, priceExtraKey } from "@/lib/payments/pricing";
import {
  bookingOptions,
  fitsHours,
  guideBookingStarted,
  hasBookingNotice,
  guideSpaces,
} from "@/lib/portal/guide-bookings";
import { FLOORS } from "@/components/portal/guide/directory";
import { plans } from "@/components/portal/guide/plans";
import { HOURS, nyNow, statusFor } from "@/components/portal/guide/hours";

test("Every Fleet amenity has one numbered zone and the original plan fits its viewport", () => {
  assert.equal(FLOORS.length, 6);
  const numbers = FLOORS.flatMap((f) => f.items.map(([id]) => id));
  assert.deepEqual(
    numbers.sort((a, b) => a - b),
    Array.from({ length: 25 }, (_, i) => i + 1),
  );
  for (const { code, items } of FLOORS) {
    const plan = plans[code];
    assert.deepEqual(
      plan.zones.map(([id]) => id),
      items.map(([id]) => id),
    );
    const png = readFileSync("src/lib/portal/guide/plans/" + code + ".png");
    assert.deepEqual(plan.size, [png.readUInt32BE(16), png.readUInt32BE(20)]);
  }
});

test("New York schedules account for seasonal availability, midnight and the sauna break", () => {
  function status(name: string, iso: string) {
    return statusFor(
      HOURS.find((item) => item.name === name)!,
      nyNow(new Date(iso)),
    ).txt;
  }
  assert.equal(status("Roof Top", "2026-07-05T04:59:00Z"), "Open · until 1 AM");
  assert.equal(status("Roof Top", "2026-07-05T05:00:00Z"), "Closed · opens 6 AM");
  assert.equal(status("Roof Top", "2026-12-05T15:00:00Z"), "Off-season");
  assert.equal(status("Sauna", "2026-12-05T16:00:00Z"), "Closed · opens 4 PM");
  assert.equal(status("Sauna", "2026-12-05T21:00:00Z"), "Open · until 10 PM");
});

test("Fleet guide services and replacement fob prices are building-specific", () => {
  const state = createAdminSeed();
  const fleet = pricingCatalogFromState(state, "the-fleet");
  const other = pricingCatalogFromState(state, "99-fleet");
  assert.equal(priceExtraKey("fob", 2, fleet).totalCents, 10000);
  assert.equal(priceExtraKey("apartment", 1, fleet).totalCents, 2500);
  assert.equal(priceExtraKey("fob", 1, other).totalCents, 2500);
  for (const { id } of guideSpaces) {
    assert.equal(fleet.spaces.filter((s) => s.id === id).length, 1);
    assert.ok(!other.spaces.some((s) => s.id === id));
  }
  const spaces = state.spaces.map((s) => (s.id === "theater" ? { ...s, active: false } : s));
  assert.ok(
    !pricingCatalogFromState({ ...state, spaces }, "the-fleet").spaces.some((s) => s.id === "theater"),
  );
});

test("Guest charges count only billable guests, once per booking", () => {
  const fleet = pricingCatalogFromState(createAdminSeed(), "the-fleet");
  const free = priceBooking("theater", 2, fleet, { guestCount: 3 });
  assert.equal(free.totalCents, 0);
  assert.deepEqual(free.lineItems, []);
  const theater = priceBooking("theater", 5, fleet, { guestCount: 5 });
  assert.equal(theater.totalCents, 2000);
  assert.equal(theater.lineItems[0].quantity, 2);
  assert.equal(theater.lineItems[0].unitAmountCents, 1000);
  assert.equal(priceBooking("sauna", 2, fleet, { guestCount: 2 }).totalCents, 7000);
  for (const guestCount of [NaN, 1.5, -1, 31, 0]) {
    assert.throws(() => priceBooking("sauna", 1, fleet, { guestCount }), /Invalid guest/);
  }
});

test("Move-in notice uses New York time and sauna bookings cannot cross the break", () => {
  const elevator = guideSpaces.find((s) => s.id === "move-in-elevator")!;
  assert.equal(elevator.pricing, undefined);
  assert.equal(elevator.guestFee, undefined);
  assert.ok(hasBookingNotice(elevator, "2026-12-06", 9, new Date("2026-12-04T14:00:00Z")));
  assert.ok(!hasBookingNotice(elevator, "2026-12-06", 9, new Date("2026-12-04T14:01:00Z")));
  assert.ok(!fitsHours(elevator, 16, 2));
  const sauna = guideSpaces.find((s) => s.id === "sauna")!;
  assert.ok(!bookingOptions(sauna).startHours.includes(11));
  assert.ok(fitsHours(sauna, 10, 1));
  assert.ok(!fitsHours(sauna, 10, 2));
  assert.ok(fitsHours(sauna, 16, 1));
  const booking = { buildingId: "the-fleet", spaceId: "sauna", eventDateIso: "2026-12-06", startHour: 16 };
  assert.ok(!guideBookingStarted(booking, new Date("2026-12-06T20:59:59Z")));
  assert.ok(guideBookingStarted(booking, new Date("2026-12-06T21:00:00Z")));
});
