const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

// Exercise the actual actions with an authenticated test context and no Next request runtime.
let authenticated = true;
let repository, resident, building, createDemoOffer;
const resolve = Module._resolveFilename;
const load = Module._load;
Module._resolveFilename = function (name, parent, ...args) {
  if (name.startsWith("@/")) name = path.join(__dirname, "../src", name.slice(2));
  return resolve.call(this, name, parent, ...args);
};
Module._load = function (name, ...args) {
  if (name === "server-only") return {};
  if (name === "next/cache") return { revalidatePath() {} };
  if (name === "./context" || name === "@/lib/portal/context") {
    return { async getPortalContext() {
      if (!authenticated) throw new Error("No authorized contract");
      return { resident, building, repository, offer: createDemoOffer(), session: { residentId: resident.id } };
    } };
  }
  return load.call(this, name, ...args);
};
require.extensions[".ts"] = function (module, filename) {
  module._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename);
};
const data = require("../src/lib/data/portal.ts");
resident = data.portalResident;
building = data.portalBuilding;
createDemoOffer = data.createDemoOffer;
repository = require("../src/lib/renewals/repository.ts").getRenewalsRepository();
const { requestExtraKey, requestAmenityBooking, sendFeedback } = require("../src/lib/portal/actions.ts");
const { amenitiesContent } = require("../src/lib/data/residentDashboard.ts");
const previous = { status: "idle", seq: 0 };
const form = (values) => {
  const result = new FormData();
  for (const [key, value] of Object.entries(values)) result.set(key, String(value));
  return result;
};

test("key action recalculates totals and rejects quantities outside 1–4", async () => {
  const result = await requestExtraKey(previous, form({ keyType: "apartment", quantity: 4, totalCents: 1 }));
  assert.equal(result.status, "success");
  const request = (await repository.requests(resident.id)).find(r => r.kind === "key");
  assert.equal(request.totalCents, 10000);
  for (const quantity of [0, 5, 1.5]) {
    const invalid = await requestExtraKey(previous, form({ keyType: "apartment", quantity }));
    assert.equal(invalid.status, "error");
    assert.ok(invalid.errors.quantity);
  }
});

test("booking action enforces all closing times, past dates and terms", async () => {
  const lounge = amenitiesContent.spaces.find(s => s.pricing);
  const guest = amenitiesContent.guestOptions[0].id;
  const base = { spaceId: lounge.id, date: "2026-12-10", hours: 5, startHour: 18, guestOptionId: guest, agreedToTerms: true };
  const valid = await requestAmenityBooking({ ...base, totalCents: 1 });
  assert.equal(valid.ok, true);
  assert.equal(valid.request.totalCents, 140000);
  for (const input of [
    { ...base, startHour: 20 },
    { ...base, date: "2026-12-01" },
    { ...base, date: "2026-02-30" },
    { ...base, agreedToTerms: false },
  ]) assert.equal((await requestAmenityBooking(input)).ok, false);
  const rooftop = amenitiesContent.spaces.find(s => s.id !== lounge.id && s.closeHour === 22);
  assert.equal((await requestAmenityBooking({ ...base, spaceId: rooftop.id, startHour: 20, hours: 3 })).ok, false);
});

test("feedback validates rating and length and persists anonymous feedback without identity", async () => {
  const invalid = await sendFeedback(previous, form({ rating: 0, topic: "Amenities", message: "" }));
  assert.equal(invalid.status, "error");
  assert.ok(invalid.errors.rating);
  assert.ok(invalid.errors.message);
  assert.equal((await sendFeedback(previous, form({ rating: 4, topic: "Amenities", message: "x".repeat(1001) }))).status, "error");
  const result = await sendFeedback(previous, form({ rating: 4, topic: "Amenities", message: "Useful spaces.", anonymous: "on" }));
  assert.equal(result.status, "success");
  assert.match(result.message, /anonymously/);
  const feedback = globalThis.__jgResidentPortal.feedback.at(-1);
  assert.equal(Object.hasOwn(feedback, "residentId"), false);
});

test("actions reject unauthorized context before parsing or persisting input", async () => {
  const before = (await repository.requests(resident.id)).length;
  const original = console.error;
  console.error = () => {};
  authenticated = false;
  try {
    const result = await requestExtraKey(previous, form({ keyType: "apartment", quantity: 4 }));
    assert.equal(result.status, "error");
    assert.equal(result.errors, undefined);
    assert.equal((await repository.requests(resident.id)).length, before);
  } finally {
    authenticated = true;
    console.error = original;
  }
});
