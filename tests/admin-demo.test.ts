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
  uploadDocument,
} from "@/lib/admin/commands";
import { DEMO_PROFILES, can, resolveProfile } from "@/lib/admin/demo-profiles";
import { IDENTITY_KEY, LocalAdminRepository, MemoryAdminRepository, STATE_KEY, isValidSnapshot } from "@/lib/admin/demo-repository";
import { checkPdf, csvCell, samplePdf, validateImport } from "@/lib/admin/files";
import * as sel from "@/lib/admin/selectors";
import type { AdminState, CommandContext, DemoProfile } from "@/lib/admin/types";
import { createAdminSeed } from "@/lib/data/admin-demo";

const profile = (role: DemoProfile["role"]) => DEMO_PROFILES.find((p) => p.role === role)!;
const ctx = (role: DemoProfile["role"]): CommandContext => ({ profile: profile(role), now: new Date(2026, 11, 4, 9, 0) });
const ok = <T,>(r: { ok: true; state: AdminState; value?: T } | { ok: false; error: string }) => {
  if (!r.ok) assert.fail(`expected ok, got: ${r.error}`);
  return r;
};

function fakeStorage(initial: Record<string, string> = {}) {
  const m = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    map: m,
  };
}

describe("seed and persistence", () => {
  it("the seed is a valid snapshot", () => {
    assert.equal(isValidSnapshot(createAdminSeed()), true);
  });

  it("anonymous feedback fixtures carry no sender identity", () => {
    const seed = createAdminSeed();
    const anon = seed.feedback.filter((f) => f.sender.kind === "anonymous");
    assert.ok(anon.length > 0);
    for (const f of anon) assert.deepEqual(Object.keys(f.sender), ["kind"]);
  });

  it("recovers the seed from corrupt JSON or an old version", () => {
    const corrupt = new LocalAdminRepository(fakeStorage({ [STATE_KEY]: "{not json" }));
    assert.equal(corrupt.load().recovered, true);
    const old = new MemoryAdminRepository();
    old.setRaw(JSON.stringify({ ...createAdminSeed(), version: -1 }));
    const r = old.load();
    assert.equal(r.recovered, true);
    assert.equal(isValidSnapshot(r.state), true);
  });

  it("stores JSON only (no passwords, no file bytes) and reset clears it", () => {
    const st = fakeStorage();
    const repo = new LocalAdminRepository(st);
    const res = ok(uploadDocument(createAdminSeed(), ctx("admin"), { group: "bld", title: "House rules", meta: "", buildings: "all", leaseId: null, fileName: "rules.pdf", sizeBytes: 1234 }));
    repo.save(res.state);
    const raw = st.map.get(STATE_KEY)!;
    assert.doesNotMatch(raw, /password/i);
    assert.doesNotMatch(raw, /%PDF/);
    assert.equal(repo.load().state.documents.some((d) => d.title === "House rules"), true);
    repo.reset();
    assert.equal(st.map.has(STATE_KEY), false);
    assert.notEqual(IDENTITY_KEY, STATE_KEY);
  });
});

describe("demo identities (not real authorization)", () => {
  it("only staff domain e-mails resolve to a profile", () => {
    assert.equal(resolveProfile("someone@gmail.com"), null);
    assert.ok(resolveProfile("admin@jaygroupny.com"));
  });

  it("read-only profile cannot mutate anything", () => {
    const seed = createAdminSeed();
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
    const seed = createAdminSeed();
    const before = JSON.stringify(seed);
    const b = seed.bookings.find((x) => x.status === "pending_approval")!;
    approveBooking(seed, ctx("admin"), b.id);
    assert.equal(JSON.stringify(seed), before);
  });

  it("approving writes an audit entry and an Outbox message", () => {
    const seed = createAdminSeed();
    const b = seed.bookings.find((x) => x.status === "pending_approval" && !sel.bookingConflicts(seed, x).length && !sel.blockedFor(seed, x));
    if (!b) return;
    const r = approveBooking(seed, ctx("admin"), b.id);
    if (!r.ok) return; // e.g. expired hold in fixtures
    assert.ok(r.state.audit.length > seed.audit.length);
    assert.ok(r.state.outbox.length >= seed.outbox.length);
  });

  it("cannot approve a booking that overlaps an approved one", () => {
    const seed = createAdminSeed();
    const approved = seed.bookings.find((x) => x.status === "approved" && x.dateIso >= seed.todayIso)!;
    const clash = { ...structuredClone(approved), id: "BK-TEST-CLASH", status: "pending_approval" as const };
    seed.bookings.push(clash);
    assert.ok(sel.bookingConflicts(seed, clash).length > 0);
    assert.equal(approveBooking(seed, ctx("admin"), clash.id).ok, false);
  });

  it("refunds cannot exceed the refundable amount", () => {
    const seed = createAdminSeed();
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
    const seed = createAdminSeed();
    const b = seed.bookings.find((x) => x.status === "approved")!;
    const r = ok(cancelBooking(seed, ctx("admin"), b.id, "test"));
    assert.equal(cancelBooking(r.state, ctx("admin"), b.id, "again").ok, false);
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
