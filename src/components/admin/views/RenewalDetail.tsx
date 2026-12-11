"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Avatar } from "primereact/avatar";
import { Button, type ButtonProps } from "primereact/button";
import type { MenuItem } from "primereact/menuitem";
import { Message } from "primereact/message";
import { InputTextarea } from "primereact/inputtextarea";
import { Steps } from "primereact/steps";
import { useAdmin } from "@/components/admin/AdminProvider";
import { PActivity, PCard } from "@/components/admin/prime";
import { Empty, Kv, SyncNote, capTitle } from "@/components/admin/ui";
import { PrimeIcon } from "@/components/ui/PrimeIcon";
import { methodLabel, renewalStepIndex } from "@/lib/admin/adapters";
import { openBlob } from "@/lib/admin/files";
import * as sel from "@/lib/admin/selectors";
import { residentLabel } from "@/lib/admin/status";
import { addDays, daysBetween, fmtDate, fmtShort, fmtStamp } from "@/lib/admin/time";

const STEPS: { label: string; icon: string }[] = [
  { label: "Offer", icon: "send" },
  { label: "Accept", icon: "thumbs-up" },
  { label: "Sign", icon: "pen-to-square" },
  { label: "Countersign", icon: "verified" },
  { label: "Renewed", icon: "check-circle" },
];

const METHOD_ICON: Record<string, string> = { esign: "pen-to-square", visit: "calendar", upload: "upload" };

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

type Tone = "info" | "warn" | "error" | "success";

/** PrimeReact Message with a title line. "warn" is restyled as the green "your move" tone. */
function Note({ tone, title, children }: { tone: Tone; title?: ReactNode; children?: ReactNode }) {
  const icon = { info: "info-circle", warn: "bolt", error: "exclamation-circle", success: "check-circle" }[tone];
  return (
    <Message
      severity={tone}
      className="rd-msg"
      content={
        <>
          <PrimeIcon icon={icon} />
          <span>
            {title ? <b>{title}</b> : null}
            {children}
          </span>
        </>
      }
    />
  );
}

/** Admin action button. `kind`: primary (green), ghost (outlined), danger. */
function Act({ kind = "primary", className = "", ...p }: ButtonProps & { kind?: "primary" | "ghost" | "danger" }) {
  return <Button rounded size="small" {...p} className={`rd-btn ${kind} ${className}`} outlined={kind !== "primary"} />;
}

export function RenewalDetailView({
  renewalId,
  OfferDrawer,
}: {
  renewalId: string;
  OfferDrawer: (p: { renewalId: string | null; onClose: () => void; edit?: boolean }) => ReactNode;
}) {
  const { state, scope, can, act, ask } = useAdmin();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [reply, setReply] = useState("");
  const r = sel.renewal(state, renewalId);
  if (!r) {
    return (
      <Empty>
        Renewal {renewalId} not found.{" "}
        <Link className="link" href="/admin/renewals">
          Back to renewals
        </Link>
      </Empty>
    );
  }
  const l = sel.lease(state, r.leaseId)!;
  const b = sel.building(state, l.buildingId)!;
  if (!sel.inScope({ ...scope, selected: "all" }, b.id)) return <Empty>This renewal is outside your buildings.</Empty>;
  const o = r.offer;
  const at = renewalStepIndex(o.stage);
  const renew = can("renew");
  const dis = { disabled: !renew, tooltip: capTitle("renew", renew), tooltipOptions: { showOnDisabled: true, position: "top" as const } };
  const household = sel.household(state, l.id);
  const timeline = state.audit.filter((a) => a.refId === r.id);
  const staff = sel.renewalNeedsStaff(r);
  const daysLeft = daysBetween(state.todayIso, o.currentEndIso);
  const closed = o.stage === "completed" || o.stage === "declined";

  const changes = async () => {
    const reasons = await ask({ title: "Request changes", body: "Comma-separated reasons, e.g. Missing initials, Wrong date, Page missing.", input: { label: "Reasons", required: true, initial: "Missing initials" }, confirmLabel: "Continue", tone: "danger" });
    if (!reasons) return;
    const comment = await ask({ title: "Comment for the resident (optional)", input: { label: "Comment", multiline: true }, confirmLabel: "Request changes", tone: "danger" });
    if (comment === null) return;
    act(
      "requestChanges",
      r.id,
      reasons
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean),
      comment,
    );
  };
  const propose = async () => {
    const date = await ask({ title: "Propose another visit time", input: { label: "Date (YYYY-MM-DD)", required: true, initial: addDays(state.todayIso, 3) }, confirmLabel: "Continue" });
    if (!date) return;
    const win = await ask({ title: "Time window", input: { label: "Window", required: true, initial: "10 AM – 12 PM" }, confirmLabel: "Propose time" });
    if (win) act("proposeVisitTime", r.id, { dateIso: date, windowStart: "10:00", windowLabel: win });
  };
  const ics = () => {
    const v = o.signing.visit;
    if (!v) return;
    const d = v.dateIso.replace(/-/g, "");
    const t = v.windowStart.replace(":", "");
    const text = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//The Jay Group//Staff panel demo//EN", "BEGIN:VEVENT", `UID:${r.id}-visit@demo.invalid`, `DTSTART:${d}T${t}00`, `SUMMARY:DEMO · Lease signing visit · ${r.id}`, `DESCRIPTION:Demo calendar file. ${b.name} Unit ${sel.unitLabel(l)}.`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    openBlob(new Blob([text], { type: "text/calendar" }));
  };

  const signers = (
    <ul className="rd-signers">
      {o.signing.signers.map((s) => (
        <li key={s.residentId} className={s.signed ? "is-signed" : undefined}>
          <Avatar label={initials(s.name)} shape="circle" aria-hidden />
          <span>
            <b>{s.name}</b>
            <small>{s.signed ? "Signed" : s.reminderSent ? "Waiting · reminder sent" : "Waiting for signature"}</small>
          </span>
          <PrimeIcon icon={s.signed ? "check-circle" : "clock"} label={s.signed ? "Signed" : "Not signed yet"} />
        </li>
      ))}
    </ul>
  );

  let panel: ReactNode = null;
  switch (o.stage) {
    case "not_due":
      panel = (
        <>
          <Note tone="warn" title="No offer yet">
            Lease ends {fmtDate(o.currentEndIso)} ({daysLeft} days).
          </Note>
          <div className="rd-row">
            <Act label="Create offer" icon="pi pi-plus" {...dis} onClick={() => router.push(`/admin/renewals?create=${r.id}`)} />
          </div>
        </>
      );
      break;
    case "offer":
    case "method":
      panel = (
        <>
          <Note tone="info" title="Waiting for the resident">
            {o.stage === "offer"
              ? `Offer viewed ${o.viewedAtIso ? fmtShort(o.viewedAtIso) : "— not yet"}. They choose a term and accept in Lease renewal.`
              : `Accepted ${o.acceptedTermMonths} months. They are choosing how to sign.`}
          </Note>
          <div className="rd-row">
            <Act kind="ghost" label="Send reminder" icon="pi pi-bell" {...dis} onClick={() => act("sendRenewalReminder", r.id)} />
            {o.stage === "offer" ? <Act kind="ghost" label="Edit offer" icon="pi pi-pencil" {...dis} onClick={() => setEditing(true)} /> : null}
          </div>
        </>
      );
      break;
    case "esign_requested":
      panel = (
        <>
          <Note tone="warn" title="Resident chose e-sign">
            Prepare the envelope in the e-sign provider (not connected in this demo), then mark it sent.
          </Note>
          <div className="rd-row">
            <Act label="Mark envelope sent (simulated)" icon="pi pi-send" {...dis} onClick={() => act("markEsignSent", r.id)} />
          </div>
        </>
      );
      break;
    case "esign_sent":
      panel = (
        <>
          <p className="rd-lbl">Signatures</p>
          {signers}
          <div className="rd-row">
            <Act label={`Record next signature · ${o.signing.signers.find((s) => !s.signed)?.name ?? ""}`} icon="pi pi-pen-to-square" {...dis} onClick={() => act("recordSignature", r.id)} />
            <Act kind="ghost" label="Resend envelope" icon="pi pi-refresh" {...dis} onClick={() => act("resendEnvelope", r.id)} />
          </div>
        </>
      );
      break;
    case "visit_requested":
    case "visit_scheduled": {
      const v = o.signing.visit;
      panel = (
        <>
          {v ? (
            <Kv
              rows={[
                ["Window", `${fmtDate(v.dateIso, { weekday: "short", month: "short", day: "numeric" })} · ${v.windowLabel}`],
                ["Phone", v.phone || "—"],
                ["Language", v.language],
                ["Attendees", v.attendeeIds.map((id) => sel.residentName(state, id)).join(", ")],
                ["Notes", v.notes || "—"],
              ]}
            />
          ) : null}
          <div className="rd-row">
            {o.stage === "visit_requested" ? (
              <>
                <Act label="Confirm visit" icon="pi pi-check" {...dis} onClick={() => act("confirmVisit", r.id)} />
                <Act kind="ghost" label="Propose another time" icon="pi pi-calendar" {...dis} onClick={propose} />
              </>
            ) : (
              <>
                <Act label="Mark signed at visit" icon="pi pi-check" {...dis} onClick={() => act("completeVisit", r.id)} />
                <Act kind="ghost" label="Reschedule" icon="pi pi-calendar" {...dis} onClick={propose} />
                <Act kind="ghost" label=".ics (demo)" icon="pi pi-download" onClick={ics} />
              </>
            )}
          </div>
        </>
      );
      break;
    }
    case "upload":
    case "changes":
      panel = (
        <Note tone="info" title={o.stage === "changes" ? "Changes requested" : "Waiting for the upload"}>
          {o.stage === "changes" ? `Reasons: ${o.signing.changeReasons.join(", ")}${o.signing.changeComment ? ` — “${o.signing.changeComment}”` : ""}` : "The resident downloads, signs and uploads the lease."}
        </Note>
      );
      break;
    case "upload_review":
      panel = (
        <>
          <p className="rd-lbl">Uploaded versions</p>
          <ul className="rd-files">
            {o.signing.uploads.map((u) =>
              u.files.map((file) => (
                <li key={file.id}>
                  <span className="rd-file-ic">
                    <PrimeIcon icon="file-pdf" />
                  </span>
                  <span>
                    <b>{file.name}</b>
                    <small>
                      Version {u.version} · {fmtStamp(u.submittedAtIso.slice(0, 16))}
                    </small>
                  </span>
                  <Act kind="ghost" label="Download" icon="pi pi-download" onClick={() => window.open(`/admin/files/renewal/${encodeURIComponent(r.id)}/${encodeURIComponent(file.id)}`, "_blank", "noopener")} />
                </li>
              )),
            )}
          </ul>
          <div className="rd-row">
            <Act label="Approve upload" icon="pi pi-check" {...dis} onClick={() => act("approveUpload", r.id)} />
            <Act kind="danger" label="Request changes" icon="pi pi-replay" {...dis} onClick={changes} />
          </div>
        </>
      );
      break;
    case "countersign":
      panel = (
        <>
          <p className="rd-lbl">All residents signed</p>
          {signers}
          <div className="rd-row">
            <Act label={`Countersign as ${b.managerName === "Unassigned" ? "leasing team" : b.managerName}`} icon="pi pi-verified" {...dis} onClick={() => act("countersign", r.id)} />
          </div>
        </>
      );
      break;
    case "completed":
      panel = (
        <Note tone="success" title="Renewed">
          The signed lease is in the resident&apos;s Documents (demo). Lease ends {fmtDate(l.endIso)}.
        </Note>
      );
      break;
    case "declined":
      panel = (
        <>
          <Note tone="error" title="Not renewing">
            Reason given: {o.declineReason ?? "—"}. Plan the move-out and list the unit.
          </Note>
          <div className="rd-row">
            <Act kind="ghost" label="Re-open with a new offer" icon="pi pi-replay" {...dis} onClick={() => setEditing(true)} />
          </div>
        </>
      );
      break;
  }

  const stepModel: MenuItem[] = STEPS.map((s, i) => ({
    label: s.label,
    className: i < at ? "is-done" : i === at ? "is-now" : "",
    template: (_item, opt) => (
      <span className={opt.className} aria-current={i === at ? "step" : undefined}>
        <span className="p-steps-number">{i < at ? <PrimeIcon icon="check" /> : <PrimeIcon icon={s.icon} />}</span>
        <span className="p-steps-title">{s.label}</span>
      </span>
    ),
  }));

  const activity = timeline.map((a, i) => ({
    id: `${a.atIso}-${i}`,
    action: `${a.action}${a.change ? ` · ${a.change}` : ""}`,
    actor: a.actor,
    when: fmtStamp(a.atIso),
    kind: (/^staff|admin|manager/i.test(a.actor) ? "staff" : "") as "staff" | "",
  }));

  const firstNames = household.map((h) => h.fullName.split(" ")[0]).join(" & ");
  const lastName = household[0]?.fullName.split(" ").slice(1).join(" ");

  return (
    <div className="xk px rd">
      <header className="rd-hero" style={b.photo ? { backgroundImage: `linear-gradient(100deg, rgba(12,17,41,.94) 0%, rgba(12,17,41,.78) 50%, rgba(12,17,41,.35) 100%), url(${b.photo})` } : undefined}>
        <div className="rd-hero-main">
          <span className="rd-eyebrow">
            <PrimeIcon icon="refresh" /> {r.hasOffer ? r.id : "No offer yet"}
          </span>
          <h1>
            {firstNames} {lastName}
          </h1>
          <ul className="rd-meta">
            <li>
              <PrimeIcon icon="building" /> {b.name} · Unit {sel.unitLabel(l)}
            </li>
            <li>
              <PrimeIcon icon="user" /> Manager {b.managerName}
            </li>
            {o.method ? (
              <li>
                <PrimeIcon icon={METHOD_ICON[o.method] ?? "file"} /> {methodLabel(o.method)}
              </li>
            ) : null}
          </ul>
        </div>
        <div className="rd-hero-side">
          <div className={`rd-countdown${!closed && daysLeft <= 30 ? " is-late" : ""}`}>
            <b>{Math.abs(daysLeft)}</b>
            <span>{daysLeft < 0 ? "days since lease end" : "days to lease end"}</span>
            <small>{fmtDate(o.currentEndIso)}</small>
          </div>
          <Act kind="ghost" className="rd-hero-btn" label="Resident file" icon="pi pi-id-card" onClick={() => router.push(`/admin/residents/${r.residentId}?tab=renewal`)} />
        </div>
      </header>

      {at >= 0 ? (
        <nav className="rd-steps" aria-label="Renewal progress">
          <Steps model={stepModel} activeIndex={at} readOnly />
        </nav>
      ) : (
        <div className="rd-steps rd-steps-off">
          <PrimeIcon icon="sign-out" /> This lease is not being renewed — the renewal steps are closed.
        </div>
      )}

      <div className="grid2">
        <div className="stack">
          <div className={`rd-action${staff ? " is-staff" : ""}`}>
            <PCard title="Staff action" sub={staff ? "Your move — only actions valid for this stage are shown" : "Only actions valid for this stage are shown"}>
              <div className="stack" style={{ gap: 14 }}>
                {panel}
              </div>
            </PCard>
          </div>

          <PCard title="Offer terms" sub={o.stage === "offer" || o.stage === "not_due" ? "Editable" : "Locked after acceptance"}>
            <div className="rd-price">
              <div>
                <small>Current rent</small>
                <b>{sel.money(o.currentRentCents, false)}</b>
              </div>
              {o.options.map((x) => {
                const accepted = o.acceptedTermMonths === x.termMonths;
                const diff = Math.round(((x.monthlyRentCents - o.currentRentCents) / Math.max(1, o.currentRentCents)) * 1000) / 10;
                return (
                  <div key={x.termMonths} className={accepted ? "is-accepted" : undefined}>
                    <small>
                      {x.termMonths} months
                      {accepted ? (
                        <span className="rd-accepted">
                          <PrimeIcon icon="check" /> Accepted
                        </span>
                      ) : null}
                    </small>
                    <b>{sel.money(x.monthlyRentCents, false)}</b>
                    <span className="rd-diff">{diff >= 0 ? `+${diff}%` : `${diff}%`} vs current</span>
                  </div>
                );
              })}
            </div>
            <div style={{ marginTop: 16 }}>
              <Kv rows={[["Respond by", o.respondByIso ? fmtDate(o.respondByIso) : "—"], ["Sign by", o.signByIso ? fmtDate(o.signByIso) : "—"], ...o.options.map((x) => [`${x.termMonths}-month term`, `${x.startLabel} – ${x.endLabel}`] as [string, string])]} />
            </div>
          </PCard>

          <PCard title="Questions from residents">
            {r.questions.length ? (
              <div className="stack" style={{ gap: 14 }}>
                {r.questions.map((qq) => (
                  <div key={qq.id} className="rd-thread">
                    <div className="rd-bubble">
                      <Avatar label={initials(qq.fromName)} shape="circle" aria-hidden />
                      <div>
                        <span className="rd-bubble-head">
                          <b>{qq.fromName}</b> · {fmtShort(qq.atIso)}
                        </span>
                        <p>{qq.text}</p>
                      </div>
                    </div>
                    {qq.reply ? (
                      <div className="rd-bubble is-reply">
                        <Avatar icon="pi pi-building" shape="circle" aria-hidden />
                        <div>
                          <span className="rd-bubble-head">
                            <b>{qq.reply.by}</b> · {fmtShort(qq.reply.atIso)}
                          </span>
                          <p>{qq.reply.text}</p>
                        </div>
                      </div>
                    ) : (
                      <div className="rd-reply">
                        <InputTextarea value={reply} autoResize rows={3} placeholder="Write a reply — queued in the Outbox (simulated)" aria-label={`Reply to ${qq.fromName}`} onChange={(e) => setReply(e.target.value)} />
                        <Act
                          label="Send reply"
                          icon="pi pi-send"
                          {...dis}
                          disabled={!renew || !reply.trim()}
                          onClick={async () => {
                            if ((await act("replyRenewalQuestion", r.id, qq.id, reply)).ok) setReply("");
                          }}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="xk-empty">
                <PrimeIcon icon="comments" />
                <span>No questions yet.</span>
              </div>
            )}
          </PCard>
        </div>

        <div className="stack">
          <PCard title="Signers" sub={`${o.signing.signers.filter((s) => s.signed).length} of ${o.signing.signers.length} signed`}>
            {signers}
          </PCard>
          <SyncNote>{residentLabel("renewal", o.stage, sel.renewalVars(r))} — in Lease renewal and the Overview banner (preview; the real portal keeps its own demo data).</SyncNote>
          {renew && !["completed", "not_due", "declined", "countersign"].includes(o.stage) ? (
            <PCard title="Simulate the resident (demo)" sub="Moves the flow as if the resident acted">
              <div className="rd-row">
                {o.stage === "offer" ? o.options.map((x) => <Act key={x.termMonths} kind="ghost" label={`Accept ${x.termMonths} mo`} onClick={() => act("simulateAcceptOffer", r.id, x.termMonths)} />) : null}
                {o.stage === "offer" ? (
                  <Act
                    kind="danger"
                    label="Decline"
                    onClick={async () => {
                      const why = await ask({ title: "Simulate decline", input: { label: "Reason", initial: "Moving out of the city" }, confirmLabel: "Simulate" });
                      if (why !== null) act("simulateDeclineOffer", r.id, why);
                    }}
                  />
                ) : null}
                {o.stage === "method" ? (["esign", "visit", "upload"] as const).map((m) => <Act key={m} kind="ghost" icon={`pi pi-${METHOD_ICON[m]}`} label={`Choose ${methodLabel(m)}`} onClick={() => act("simulateChooseMethod", r.id, m)} />) : null}
                {o.stage === "upload" || o.stage === "changes" ? <Act kind="ghost" icon="pi pi-upload" label="Upload signed lease" onClick={() => act("simulateUpload", r.id)} /> : null}
                {["esign_requested", "esign_sent", "visit_requested", "visit_scheduled", "upload_review"].includes(o.stage) ? <span className="muted" style={{ fontSize: 12.5 }}>Waiting on staff — use the actions on the left.</span> : null}
              </div>
            </PCard>
          ) : null}
          <PCard title="Timeline">{activity.length ? <PActivity items={activity} /> : <p className="muted">No events yet.</p>}</PCard>
        </div>
      </div>
      <OfferDrawer renewalId={editing ? r.id : null} edit={o.stage === "offer"} onClose={() => setEditing(false)} />
    </div>
  );
}
