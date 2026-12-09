"use server";

// Every staff write goes through runAdminCommand: signed staff session → whitelist and
// argument validators → advisory write lock → pure command on the database state (it checks
// capability and building scope) → payment gateway calls → diff written with audit rows →
// revalidate the admin and portal pages. The browser receives only its scoped state.

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { actorOf, can, scopeIncludes } from "@/lib/admin/demo-profiles";
import * as sel from "@/lib/admin/selectors";
import { COMMANDS, isCommandName, validArgs, type CommandSpec } from "@/lib/admin/server/registry";
import { scopeStateFor } from "@/lib/admin/server/scope";
import type { AdminState } from "@/lib/admin/types";
import { createSession } from "@/lib/auth/session";
import { getStaffSession } from "@/lib/auth/staff-session";
import { getDb } from "@/lib/db/client";
import { ConflictError, writeWorldDiff } from "@/lib/db/mappers/persist";
import { readWorld } from "@/lib/db/mappers/world";
import { resetDatabase } from "@/lib/db/seed";
import * as t from "@/lib/db/schema";
import { withWriteLock, type Tx } from "@/lib/db/tx";
import { getNow } from "@/lib/demo-clock";
import { isDemoMode } from "@/lib/env";
import { logError } from "@/lib/log";
import { getPaymentGateway } from "@/lib/payments/gateway";
import { recordSessionAudit } from "@/lib/portal/audit";
import { getObjectStore } from "@/lib/storage";
import { finalizeUpload, grantUpload, type FinalizedUpload, type UploadGrant } from "@/lib/storage/uploads";

export type AdminActionResult =
  | { ok: true; message: string; value?: unknown; state: AdminState }
  | { ok: false; error: string };

const SIGNED_OUT = "Your session ended. Sign in again.";
const GENERIC = "We couldn't save this change. Please try again.";

/** Pages that read the shared data: every admin page and the resident portal. */
function revalidateAll(): void {
  revalidatePath("/admin", "layout");
  revalidatePath("/resident-portal/dashboard", "layout");
}

/** Simulations and generated data are attributed to "system", not to the staff member. */
function asSystem(before: AdminState, after: AdminState): AdminState {
  const known = new Set(before.audit.map((a) => a.id));
  return { ...after, audit: after.audit.map((a) => (known.has(a.id) ? a : { ...a, actor: "system" })) };
}

/** Real gateway calls for payment changes the command made (mock or Stripe sandbox). */
async function applyGatewayEffects(tx: Tx, before: AdminState, after: AdminState): Promise<void> {
  const prev = new Map(before.payments.map((p) => [p.id, p]));
  const changed = after.payments.filter((p) => {
    const b = prev.get(p.id);
    return b && (b.status !== p.status || b.refundedCents !== p.refundedCents);
  });
  if (!changed.length) return;
  const rows = await tx
    .select({ ref: t.payments.ref, pi: t.payments.paymentIntentId, cs: t.payments.checkoutSessionId })
    .from(t.payments)
    .where(inArray(t.payments.ref, changed.map((p) => p.id)));
  const ids = new Map(rows.map((r) => [r.ref, r]));
  const gateway = getPaymentGateway();
  for (const p of changed) {
    const b = prev.get(p.id)!;
    const r = ids.get(p.id);
    // Seeded demo payments have no gateway object: the change stays simulated.
    if (!r) continue;
    if (r.pi && b.status === "authorized" && p.status === "captured") await gateway.capture(r.pi, `capture:${p.id}`);
    if (r.pi && b.status === "authorized" && p.status === "released") {
      await gateway.cancelAuthorization(r.pi, `release:${p.id}`);
    }
    if (r.pi && p.refundedCents > b.refundedCents) {
      await gateway.refund(r.pi, p.refundedCents - b.refundedCents, `refund:${p.id}:${p.refundedCents}`);
    }
    if (r.cs && b.status === "pending_payment" && p.status === "expired") await gateway.expireCheckout(r.cs);
  }
}

/** Points the new row at the verified upload (the diff never writes storage keys). */
async function attachUpload(tx: Tx, name: string, args: unknown[], value: unknown, file: FinalizedUpload, after: AdminState) {
  if (name === "uploadDocument" && typeof value === "string") {
    await tx.update(t.documents).set({ storageKey: file.key, mime: file.mime, bytes: file.bytes }).where(eq(t.documents.ref, value));
    return [];
  }
  if (name === "replaceDocument") {
    const ref = args[0] as string;
    const [old] = await tx.select({ key: t.documents.storageKey }).from(t.documents).where(eq(t.documents.ref, ref));
    await tx.update(t.documents).set({ storageKey: file.key, mime: file.mime, bytes: file.bytes }).where(eq(t.documents.ref, ref));
    return old?.key?.startsWith("uploads/") ? [old.key] : [];
  }
  if (name === "addAgreementVersion") {
    const spaceRef = args[0] as string;
    const space = after.spaces.find((s) => s.id === spaceRef);
    const newest = space?.agreements.at(-1);
    if (newest) {
      const [sp] = await tx.select({ id: t.spaces.id }).from(t.spaces).where(eq(t.spaces.ref, spaceRef));
      if (sp) {
        await tx
          .update(t.spaceAgreements)
          .set({ storageKey: file.key })
          .where(and(eq(t.spaceAgreements.spaceId, sp.id), eq(t.spaceAgreements.version, newest.version)));
      }
    }
  }
  return [];
}

export async function runAdminCommand(name: unknown, args: unknown): Promise<AdminActionResult> {
  const staff = await getStaffSession();
  if (!staff) return { ok: false, error: SIGNED_OUT };
  if (!isCommandName(name)) return { ok: false, error: "This action is not available." };
  const spec = COMMANDS[name] as CommandSpec;
  if (!validArgs(spec, args)) return { ok: false, error: "Check the form and try again." };
  if (spec.demoOnly && !isDemoMode()) return { ok: false, error: "Demo tools are off in this environment." };

  let cmdArgs = args as unknown[];
  let file: FinalizedUpload | null = null;
  if (spec.upload) {
    cmdArgs = cmdArgs.slice(0, -1);
    const f = await finalizeUpload((args as unknown[]).at(-1), `staff:${staff.id}`, spec.upload);
    if ("error" in f) return { ok: false, error: f.error };
    file = f;
    // The stored object decides the size; the name stays metadata only.
    if (name === "uploadDocument") cmdArgs = [{ ...(cmdArgs[0] as object), sizeBytes: f.bytes }];
    if (name === "replaceDocument") cmdArgs = [cmdArgs[0], cmdArgs[1], f.bytes];
  }

  try {
    const now = await getNow();
    const out = await withWriteLock(async (tx) => {
      const { state: before, meta } = await readWorld(tx);
      const res = spec.fn(before, { profile: staff, now }, ...cmdArgs);
      if (!res.ok) return { res, toDelete: [] as string[], state: before };
      const after = spec.system ? asSystem(before, res.state) : res.state;

      // Files of removed documents are deleted after the commit.
      const removed = before.documents.filter((d) => !after.documents.some((x) => x.id === d.id)).map((d) => d.id);
      const toDelete: string[] = [];
      if (removed.length) {
        const rows = await tx.select({ key: t.documents.storageKey }).from(t.documents).where(inArray(t.documents.ref, removed));
        for (const r of rows) if (r.key?.startsWith("uploads/")) toDelete.push(r.key);
      }

      await applyGatewayEffects(tx, before, after);
      await writeWorldDiff(tx, before, after, meta, {
        actor: spec.system ? "system" : actorOf(staff),
        ...(name === "refundPayment" || name === "refundKeys" ? { refundReason: String(cmdArgs.at(-1)) } : {}),
      });
      if (file) toDelete.push(...(await attachUpload(tx, name, cmdArgs, res.value, file, after)));
      return { res, toDelete, state: after };
    });

    if (!out.res.ok) {
      if (file) await getObjectStore().remove([file.key]).catch(() => undefined);
      return { ok: false, error: out.res.error };
    }
    if (out.toDelete.length) await getObjectStore().remove(out.toDelete).catch((err) => logError("admin:storage-cleanup", err));
    revalidateAll();
    return { ok: true, message: out.res.message, value: out.res.value, state: scopeStateFor(out.state, staff) };
  } catch (err) {
    if (file) await getObjectStore().remove([file.key]).catch(() => undefined);
    if (err instanceof ConflictError) return { ok: false, error: "Someone else changed this record. Reload and try again." };
    logError("admin:command", err, { command: name });
    return { ok: false, error: GENERIC };
  }
}

/** Fresh scoped state (after another tab or the portal changed data). */
export async function reloadAdminState(): Promise<AdminActionResult> {
  const staff = await getStaffSession();
  if (!staff) return { ok: false, error: SIGNED_OUT };
  const { state } = await readWorld(getDb());
  return { ok: true, message: "", state: scopeStateFor(state, staff) };
}

/** Signed upload for a document or agreement file (bytes never pass through the server). */
export async function requestAdminUpload(area: unknown, mime: unknown, size: unknown): Promise<UploadGrant | { error: string }> {
  const staff = await getStaffSession();
  if (!staff) return { error: SIGNED_OUT };
  if (area !== "documents" && area !== "agreements") return { error: "This upload is not available." };
  if (!can(staff, area === "documents" ? "edit" : "system")) return { error: "Your profile can't upload files here." };
  if (typeof mime !== "string" || typeof size !== "number") return { error: "Use a PDF, JPG or PNG file." };
  try {
    return await grantUpload(area, mime, size, `staff:${staff.id}`);
  } catch (err) {
    logError("admin:upload-grant", err);
    return { error: "Uploads are not available right now." };
  }
}

/** Reset demo: administrators only, and only with DEMO_MODE=true. */
export async function resetDemoAction(): Promise<{ ok: boolean; error?: string }> {
  const staff = await getStaffSession();
  if (!staff) return { ok: false, error: SIGNED_OUT };
  if (!isDemoMode()) return { ok: false, error: "Demo tools are off in this environment." };
  if (staff.role !== "admin") return { ok: false, error: "Only administrators can reset the demo." };
  try {
    await resetDatabase(getDb(), getObjectStore());
  } catch (err) {
    logError("admin:reset", err);
    return { ok: false, error: "The demo could not be reset. Try again." };
  }
  revalidateAll();
  return { ok: true };
}

/**
 * "View as resident": opens the real portal for this resident in read-only mode.
 * Administrators and managers only, for residents of buildings in their scope. Audited.
 */
export async function startViewAsAction(residentRef: unknown): Promise<{ error: string }> {
  const staff = await getStaffSession();
  if (!staff) return { error: SIGNED_OUT };
  if (staff.role !== "admin" && staff.role !== "manager") return { error: "Your profile can't view the portal as a resident." };
  if (typeof residentRef !== "string" || !/^[A-Za-z0-9_-]{1,40}$/.test(residentRef)) return { error: "Resident not found." };
  const { state } = await readWorld(getDb());
  const ctx = sel.residentContext(state, residentRef);
  if (!ctx || !scopeIncludes(staff.buildings, ctx.building.id)) return { error: "Resident not found." };
  await recordSessionAudit(staff.id, residentRef, "enter");
  await createSession(residentRef, false, staff.id);
  redirect("/resident-portal/dashboard");
}
