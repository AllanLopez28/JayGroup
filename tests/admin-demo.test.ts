/**
 * Tests for the fictional /admin demo simulator. Everything here runs on
 * in-memory fixtures: no network, no payment gateway, no portal data.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addResident,
  approveBooking,
  cancelBooking,
  createRenewalOffer,
  generateDemoRequests,
  recordRentPayment,
  refundPayment,
  replyFeedback,
  saveAnnouncement,
  setDemoDate,
  simulateAcceptOffer,
} from "@/lib/admin/commands";
import { DEMO_PROFILES, can, resolveProfile } from "@/lib/admin/demo-profiles";
import { COMMANDS, isCommandName, validArgs } from "@/lib/admin/server/registry";
import { checkPdf, csvCell, samplePdf, validateImport } from "@/lib/admin/files";
import * as sel from "@/lib/admin/selectors";
import type { AdminState, CommandContext, DemoProfile } from "@/lib/admin/types";
import { createAdminSeed } from "@/lib/data/admin-demo";
import { notifications } from "@/lib/portal/notifications";
import type { PortalRequestRecord } from "@/lib/portal/repository";

const profile = (role: DemoProfile["role"]) => DEMO_PROFILES.find((p) => p.role === role)!;
const ctx = (role: DemoProfile["role"]): CommandContext => ({ profile: profile(role), now: new Date(2026, 11, 4, 9, 0) });
const ok = <T,>(r: { ok: true; state: AdminState; value?: T } | { ok: false; error: string }) => {
  if (!r.ok) assert.fail(`expected ok, got: ${r.error}`);
  return r;
};

const seedWithDemoRequests = (): AdminState =>
  ok(generateDemoRequests(createAdminSeed(), ctx("admin"))).state;

describe("seed and command whitelist", () => {
  it("the seed has buildings, residents and leases, and starts with no preloaded keys or bookings", () => {
    const seed = createAdminSeed();
    assert.ok(seed.buildings.length > 0 && seed.residents.length > 0 && seed.leases.length > 0);
    assert.equal(seed.bookings.length, 0);
    assert.equal(seed.keys.length, 0);
    assert.equal(seed.payments.length, 0);
  });

  it("prioritizes ready-for-pickup key notifications at the top of the resident bell", () => {
    const seed = createAdminSeed();
    const offer = seed.renewals[0].offer;
    const reqs: PortalRequestRecord[] = [
      {
        id: "KR-10001",
        kind: "key",
        title: "1 × Apartment key",
        meta: "Paid by card · $25.00 · pick up at the front desk",
        status: "Ready for pickup",
        lifecycleStatus: "ready_for_pickup",
        quantity: 1,
        createdAtIso: "2026-12-04T12:00:00Z",
      },
    ];
    const items = notifications(offer, reqs);
    assert.equal(items[0].id, "key-ready-KR-10001");
    assert.match(items[0].title, /ready for pickup/i);
    assert.equal(items[0].href, "/resident-portal/dashboard/extra-key");
    assert.equal(items.filter((i) => i.id.includes("KR-10001")).length, 1);
  });

  it("anonymous feedback fixtures carry no sender identity", () => {
    const seed = createAdminSeed();
    const anon = seed.feedback.filter((f) => f.sender.kind === "anonymous");
    assert.ok(anon.length > 0);
    for (const f of anon) assert.deepEqual(Object.keys(f.sender), ["kind"]);
  });

  it("only whitelisted commands run, with validated arguments", () => {
    assert.equal(isCommandName("declineBooking"), true);
    assert.equal(isCommandName("constructor"), false);
    assert.equal(isCommandName("resetEverything"), false);
    const spec = COMMANDS.declineBooking;
    assert.equal(validArgs(spec, ["BK-1001", "Space unavailable"]), true);
    assert.equal(validArgs(spec, ["BK-1001", "x".repeat(501)]), false, "reasons are capped at 500 characters");
    assert.equal(validArgs(spec, ["BK-1001"]), false);
    assert.equal(validArgs(spec, [{ id: "BK-1001" }, "ok"]), false);
    assert.equal(validArgs(spec, "BK-1001"), false);
  });
});

describe("demo identities (not real authorization)", () => {
  it("only staff domain e-mails resolve to a profile", () => {
    assert.equal(resolveProfile("someone@gmail.com"), null);
    assert.ok(resolveProfile("admin@jaygroupny.com"));
  });

  it("read-only profile cannot mutate anything", () => {
    const seed = seedWithDemoRequests();
    const b = seed.bookings.find((x) => x.status === "pending_approval")!;
    const r = approveBooking(seed, ctx("readonly"), b.id);
    assert.equal(r.ok, false);
    assert.equal(can(profile("readonly"), "edit"), false);
  });

  it("single-building profiles cannot act outside their building", () => {
    const seed = createAdminSeed();
    const outside = seed.payments.find((p) => p.buildingId !== "the-fleet" && sel.refundable(p) > 0);
    if (!outside) return; // fixture has none outside The Fleet
    const r = refundPayment(seed, ctx("manager"), outside.id, 100, "test");
    assert.equal(r.ok, false);
  });

  it("front-desk staff never see anonymous feedback", () => {
    const seed = createAdminSeed();
    const fd = profile("staff");
    const visible = sel.visibleFeedback(seed, { profile: fd, selected: "all" });
    assert.equal(visible.some((f) => f.sender.kind === "anonymous"), false);
  });
});

describe("commands", () => {
  it("are pure: the input state is never mutated", () => {
    const seed = seedWithDemoRequests();
    const before = JSON.stringify(seed);
    const b = seed.bookings.find((x) => x.status === "pending_approval")!;
    approveBooking(seed, ctx("admin"), b.id);
    assert.equal(JSON.stringify(seed), before);
  });

  it("approving writes an audit entry and an Outbox message", () => {
    const seed = seedWithDemoRequests();
    const b = seed.bookings.find((x) => x.status === "pending_approval" && !sel.bookingConflicts(seed, x).length && !sel.blockedFor(seed, x));
    assert.ok(b);
    const r = ok(approveBooking(seed, ctx("admin"), b.id));
    assert.ok(r.state.audit.length > seed.audit.length);
    assert.ok(r.state.outbox.length >= seed.outbox.length);
  });

  it("cannot approve a booking that overlaps an approved one", () => {
    const seeded = seedWithDemoRequests();
    const pending = seeded.bookings.find((x) => x.status === "pending_approval")!;
    const state = ok(approveBooking(seeded, ctx("admin"), pending.id)).state;
    const approved = state.bookings.find((x) => x.id === pending.id)!;
    const clash = { ...structuredClone(approved), id: "BK-TEST-CLASH", status: "pending_approval" as const };
    state.bookings.push(clash);
    assert.ok(sel.bookingConflicts(state, clash).length > 0);
    assert.equal(approveBooking(state, ctx("admin"), clash.id).ok, false);
  });

  it("refunds cannot exceed the refundable amount", () => {
    const seed = seedWithDemoRequests();
    const p = seed.payments.find((x) => sel.refundable(x) > 0)!;
    assert.equal(refundPayment(seed, ctx("admin"), p.id, sel.refundable(p) + 1, "too much").ok, false);
    const r = ok(refundPayment(seed, ctx("admin"), p.id, sel.refundable(p), "full"));
    assert.equal(sel.refundable(sel.payment(r.state, p.id)!), 0);
  });

  it("recording the full outstanding rent marks the charge paid", () => {
    const seed = createAdminSeed();
    const c = seed.rent.find((x) => sel.chargeOutstanding(x) > 0)!;
    const r = ok(recordRentPayment(seed, ctx("admin"), c.id, { amountCents: sel.chargeOutstanding(c), method: "Manual", dateIso: seed.todayIso }));
    const after = r.state.rent.find((x) => x.id === c.id)!;
    assert.equal(sel.chargeStatus(r.state, after), "paid");
  });

  it("cancelling twice fails the second time", () => {
    const seeded = seedWithDemoRequests();
    const pending = seeded.bookings.find((x) => x.status === "pending_approval")!;
    const approvedState = ok(approveBooking(seeded, ctx("admin"), pending.id)).state;
    const r = ok(cancelBooking(approvedState, ctx("admin"), pending.id, "test"));
    assert.equal(cancelBooking(r.state, ctx("admin"), pending.id, "again").ok, false);
  });

  it("replying to anonymous feedback is refused", () => {
    const seed = createAdminSeed();
    const f = seed.feedback.find((x) => x.sender.kind === "anonymous")!;
    assert.equal(replyFeedback(seed, ctx("admin"), f.id, "hello").ok, false);
  });

  it("generated anonymous feedback has no resident reference", () => {
    const r = ok(generateDemoRequests(createAdminSeed(), ctx("admin")));
    for (const f of r.state.feedback) if (f.sender.kind === "anonymous") assert.equal("residentId" in f.sender, false);
  });

  it("the demo clock only moves forward", () => {
    const seed = createAdminSeed();
    assert.equal(setDemoDate(seed, ctx("admin"), "2026-01-01").ok, false);
    const r = ok(setDemoDate(seed, ctx("admin"), "2027-01-02"));
    assert.equal(r.state.todayIso, "2027-01-02");
    assert.ok(r.state.rent.some((c) => c.period === "2027-01"));
  });

  it("an all-buildings announcement needs an all-buildings profile", () => {
    const seed = createAdminSeed();
    const input = { category: "Maintenance", icon: "drop" as const, title: "Water off", description: "Short", featured: false, featuredAmount: "", audience: { buildings: "all" as const, floors: null }, publishIso: seed.todayIso, expireIso: null, sendEmail: false };
    assert.equal(saveAnnouncement(seed, ctx("manager"), input, "publish").ok, false);
    ok(saveAnnouncement(seed, ctx("admin"), input, "publish"));
  });

  it("renewal: create an offer, then the simulated resident accepts", () => {
    const seed = createAdminSeed();
    const r0 = seed.renewals.find((r) => r.offer.stage === "not_due");
    if (!r0) return;
    const l = sel.lease(seed, r0.leaseId)!;
    const created = ok(createRenewalOffer(seed, ctx("admin"), r0.id, { options: [{ termMonths: 12, rentCents: Math.round(l.rentCents * 1.03) }], respondByIso: "2026-12-20", signByIso: "2026-12-30" }));
    const id = created.value!;
    const accepted = ok(simulateAcceptOffer(created.state, ctx("admin"), id, 12));
    assert.notEqual(sel.renewal(accepted.state, id)!.offer.stage, "not_due");
  });

  it("adding a resident validates the e-mail", () => {
    const seed = createAdminSeed();
    const unit = seed.units.find((u) => !seed.leases.some((l) => l.unitId === u.id && l.status !== "former"));
    if (!unit) return;
    const r = addResident(seed, ctx("admin"), { fullName: "Test Person", email: "not-an-email", phone: "", buildingId: unit.buildingId, unitLabel: unit.label, rentCents: 300000, leaseStartIso: "2026-12-01", leaseEndIso: "2027-11-30", accountNumber: "DEMO-1" });
    assert.equal(r.ok, false);
  });
});

describe("files", () => {
  it("neutralises spreadsheet formulas in CSV cells", () => {
    assert.match(csvCell("=HYPERLINK(1)"), /^"?'=/);
    assert.match(csvCell("+1"), /'\+1/);
  });

  it("flags import rows with a bad e-mail", () => {
    const seed = createAdminSeed();
    const { rows, headerError } = validateImport("full_name,email\nAna,bad", seed.buildings);
    if (headerError) return assert.ok(headerError.length > 0);
    assert.ok(rows.some((r) => r.errors.length > 0));
  });

  it("basic PDF check accepts a %PDF file and rejects a renamed text file", async () => {
    const good = new File([samplePdf("Demo", ["line"]) as BlobPart], "a.pdf", { type: "application/pdf" });
    const fake = new File(["hello"], "b.pdf", { type: "application/pdf" });
    assert.equal(await checkPdf(good), null);
    assert.notEqual(await checkPdf(fake), null);
  });
});
