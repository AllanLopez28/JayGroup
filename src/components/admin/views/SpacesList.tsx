"use client";

import { guideSpace } from "@/lib/portal/guide-bookings";
import { useRef, useState } from "react";
import { Button } from "primereact/button";
import { InputNumber } from "primereact/inputnumber";
import { InputSwitch } from "primereact/inputswitch";
import { InputText } from "primereact/inputtext";
import { Tag } from "primereact/tag";
import { useAdmin } from "@/components/admin/AdminProvider";
import { useQuery } from "@/components/admin/hooks";
import { Alert, Drawer, PageHead, capTitle } from "@/components/admin/ui";
import { uploadStaffFile } from "@/components/admin/upload";
import { PrimeIcon } from "@/components/ui/PrimeIcon";
import { checkPdf } from "@/lib/admin/files";
import * as sel from "@/lib/admin/selectors";
import { addDays, fmtHour, fmtShort } from "@/lib/admin/time";
import type { AdminSpace } from "@/lib/admin/types";

const CAT_ICON: Record<string, string> = { Outdoor: "sun", "Private events": "star", Indoor: "th-large", Wellness: "heart" };
const hours = (s: AdminSpace) => guideSpace(s.buildingId, s.id)?.hoursLabel ?? (s.openHour === 0 && s.closeHour === 24 ? "Open 24 hours" : `${fmtHour(s.openHour)} – ${fmtHour(s.closeHour)}`);

export function SpacesView() {
  const { state, scope, can, act, ask, toast } = useAdmin();
  const q = useQuery();
  const [pricingFor, setPricingFor] = useState<string | null>(null);
  const [blockFor, setBlockFor] = useState<string | null>(null);
  const agreementInput = useRef<HTMLInputElement>(null);
  const spaces = state.spaces.filter((s) => sel.inScope(scope, s.buildingId));
  const sys = can("system");
  const t = capTitle("system", sys);
  const s = spaces.find((x) => x.id === q.get("space")) ?? spaces[0];

  const newAgreement = async (sp: AdminSpace, file: File | undefined) => {
    if (!file) return;
    const err = await checkPdf(file);
    if (err) {
      ask({ title: "File not accepted", body: err, confirmLabel: "OK" });
      return;
    }
    const up = await uploadStaffFile("agreements", file);
    if ("error" in up) {
      toast(up.error, "err");
      return;
    }
    await act("addAgreementVersion", sp.id, file.name, up.ticket);
  };
  const openAgreement = (sp: AdminSpace, version: string) => {
    window.open(`/admin/files/agreement/${encodeURIComponent(sp.id)}/${encodeURIComponent(version)}`, "_blank", "noopener");
  };
  const tip = (text: string | undefined) => ({ tooltip: text, tooltipOptions: { position: "top" as const, showOnDisabled: true } });

  return (
    <div className="an sp">
      <PageHead eyebrow="System" title="Spaces & pricing" lead="Bookable spaces, hours and rules. New pricing versions apply to new bookings only; existing bookings keep the quote they were made with." />

      {!s ? (
        <section className="an-main">
          <div className="an-empty">
            <PrimeIcon icon="building" />
            <span>No spaces in this scope.</span>
          </div>
        </section>
      ) : (
        <div className="sp-layout">
          {/* ---------- space list ---------- */}
          <nav className="an-main sp-list" aria-label="Spaces">
            <ul>
              {spaces.map((x) => {
                const p = sel.currentPricing(state, x);
                const fee = guideSpace(x.buildingId, x.id)?.guestFee;
                return (
                  <li key={x.id}>
                    <button type="button" className={`sp-item${x.id === s.id ? " is-on" : ""}${x.active ? "" : " is-off"}`} aria-current={x.id === s.id ? "true" : undefined} onClick={() => q.set({ space: x.id === spaces[0]?.id ? null : x.id })}>
                      <span className="sp-ic">
                        <PrimeIcon icon={CAT_ICON[x.category] ?? "calendar"} />
                      </span>
                      <span className="sp-item-t">
                        <b>{x.name}</b>
                        <small>{x.active ? hours(x) : "Not bookable"}</small>
                      </span>
                      <span className="sp-item-p">{fee ? `${sel.money(fee.cents, false)}/guest` : p ? `${sel.money(p.hourlyRateCents, false)}/hr` : "Free"}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>

          {/* ---------- detail ---------- */}
          <SpaceDetail
            key={s.id}
            s={s}
            sys={sys}
            capTip={t}
            tip={tip}
            onBlock={() => setBlockFor(s.id)}
            onPricing={() => setPricingFor(s.id)}
            onAgreement={() => agreementInput.current?.click()}
            onOpenAgreement={(v) => openAgreement(s, v)}
          />
          <input
            ref={agreementInput}
            type="file"
            accept="application/pdf,.pdf"
            hidden
            onChange={(e) => {
              newAgreement(s, e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>
      )}
      {pricingFor ? <PricingDrawer key={pricingFor} spaceId={pricingFor} onClose={() => setPricingFor(null)} /> : null}
      {blockFor ? <BlockDrawer key={blockFor} spaceId={blockFor} onClose={() => setBlockFor(null)} /> : null}
    </div>
  );
}

function SpaceDetail({
  s,
  sys,
  capTip,
  tip,
  onBlock,
  onPricing,
  onAgreement,
  onOpenAgreement,
}: {
  s: AdminSpace;
  sys: boolean;
  capTip: string | undefined;
  tip: (text: string | undefined) => object;
  onBlock: () => void;
  onPricing: () => void;
  onAgreement: () => void;
  onOpenAgreement: (version: string) => void;
}) {
  const { state, act } = useAdmin();
  const p = sel.currentPricing(state, s);
  const guide = guideSpace(s.buildingId, s.id);
  const fee = guide?.guestFee;
  const next = sel.scheduledPricing(state, s);
  const ag = sel.currentAgreement(s);
  const draft = s.agreements.find((a) => a.status === "draft");
  const building = sel.building(state, s.buildingId)?.name;
  const upcoming = s.blocked.filter((b) => b.dateIso >= state.todayIso);
  const past = s.blocked.length - upcoming.length;

  const tiles: [string, string, string?][] = p
    ? [
        ["Per hour", sel.money(p.hourlyRateCents, false)],
        ["Minimum", `${p.minHours} h`, sel.money(p.hourlyRateCents * p.minHours, false)],
        ["Cleaning fee", p.cleaningFeeCents ? sel.money(p.cleaningFeeCents, false) : "—"],
        ["Max guests", p.maxGuests ? String(p.maxGuests) : "—"],
        ["Overtime", p.overtimeCents ? sel.money(p.overtimeCents) : "—", p.overtimeCents ? `per ${p.overtimeMinutes} min` : undefined],
        ["Late-cancel fee", p.lateCancellationFeeCents ? sel.money(p.lateCancellationFeeCents, false) : "—"],
        ["Free cancel", `${p.freeCancellationDays} days`, "before the booking"],
        ["Agreement", ag ? ag.version : "None", ag ? "PDF · signed at booking" : undefined],
      ]
    : [];

  return (
    <section className="an-main sp-detail" aria-label={s.name}>
      <header className="sp-head">
        <span className="sp-ic lg">
          <PrimeIcon icon={CAT_ICON[s.category] ?? "calendar"} />
        </span>
        <span className="sp-title">
          <small>
            {s.category} · {building}
          </small>
          <h2>{s.name}</h2>
          <span className="sp-hours">
            <PrimeIcon icon="clock" /> {hours(s)}
          </span>
        </span>
        <label className={`sp-live${s.active ? " is-on" : ""}`} title={capTip}>
          <span>
            <b>{s.active ? "Bookable" : "Not bookable"}</b>
            <small>{s.active ? "Residents can request it" : "Hidden from booking"}</small>
          </span>
          <InputSwitch checked={s.active} disabled={!sys} aria-label={`${s.name} bookable`} onChange={() => act("toggleSpace", s.id)} />
        </label>
      </header>

      <div className="sp-bar">
        <Button className="an-btn ghost" label="Block a date" icon="pi pi-ban" rounded disabled={!sys} {...tip(capTip)} onClick={onBlock} />
        <Button className="an-btn ghost" label="New agreement (PDF)" icon="pi pi-file-pdf" rounded disabled={!sys || !!draft} {...tip(draft ? "Publish the current draft first" : capTip)} onClick={onAgreement} />
        {!guide && <Button className="an-btn" label="New pricing version" icon="pi pi-plus" rounded disabled={!sys} {...tip(capTip)} onClick={onPricing} />}
      </div>

      {p ? (
        <div className="sp-tiles">
          {tiles.map(([l, v, sub]) => (
            <div key={l} className="sp-tile">
              <small>{l}</small>
              <b>{v}</b>
              {sub ? <span>{sub}</span> : null}
            </div>
          ))}
        </div>
      ) : (
        <div className="sp-free">
          <PrimeIcon icon="check-circle" />
          <span>
            <b>{fee ? `${sel.money(fee.cents, false)} per guest` : "Free to book"}</b>
            <small>
              {fee?.included ? `The first ${fee.included} guests are free. ` : ""}
              {fee ? "Guest fees are charged on approval." : "No fees. Each request is approved by staff."}
            </small>
          </span>
        </div>
      )}

      <div className="sp-cols">
        {s.pricing.length ? (
          <div className="sp-block">
            <h3>Pricing history</h3>
            <ul className="sp-rows">
              {[...s.pricing].reverse().map((v) => {
                const st = v === p ? "current" : next.includes(v) ? "scheduled" : "past";
                return (
                  <li key={v.version} className={`is-${st}`}>
                    <span className="sp-v">v{v.version}</span>
                    <span className="sp-row-t">
                      <b>
                        {sel.money(v.hourlyRateCents)}/hr · min {v.minHours} h
                      </b>
                      <small>from {fmtShort(v.effectiveIso)}</small>
                    </span>
                    {st !== "past" ? <Tag value={st === "current" ? "Current" : "Scheduled"} className={`sp-tag s-${st}`} /> : null}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        <div className="sp-block">
          <h3>Agreement</h3>
          {s.agreements.length ? (
            <ul className="sp-rows">
              {[...s.agreements].reverse().map((a) => (
                <li key={a.version} className={a.status === "draft" ? "is-scheduled" : a === ag ? "is-current" : "is-past"}>
                  <span className="sp-v">{a.version}</span>
                  <span className="sp-row-t">
                    <b title={a.fileName ?? undefined}>{a.fileName ?? "Agreement PDF"}</b>
                    <small>{fmtShort(a.createdIso)}</small>
                  </span>
                  {a.status === "draft" ? <Tag value="Draft" className="sp-tag s-draft" /> : a === ag ? <Tag value="Current" className="sp-tag s-current" /> : null}
                  <span className="sp-row-act">
                    {a.status === "draft" ? <Button className="an-ib" icon="pi pi-send" rounded text aria-label={`Publish ${a.version}`} disabled={!sys} {...tip(sys ? "Publish" : capTip)} onClick={() => act("publishAgreement", s.id, a.version)} /> : null}
                    <Button className="an-ib" icon="pi pi-external-link" rounded text aria-label={`Open ${a.version}`} {...tip("Open PDF")} onClick={() => onOpenAgreement(a.version)} />
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="sp-none">No agreement required.</p>
          )}
        </div>

        <div className="sp-block">
          <h3>Blocked dates</h3>
          {upcoming.length ? (
            <ul className="sp-rows">
              {upcoming.map((b) => (
                <li key={b.dateIso}>
                  <span className="sp-v">
                    <PrimeIcon icon="ban" />
                  </span>
                  <span className="sp-row-t">
                    <b>{fmtShort(b.dateIso)}</b>
                    <small>{b.reason || "No reason given"}</small>
                  </span>
                  <span className="sp-row-act">
                    <Button className="an-ib" icon="pi pi-times" rounded text aria-label={`Unblock ${fmtShort(b.dateIso)}`} disabled={!sys} {...tip(sys ? "Unblock" : capTip)} onClick={() => act("unblockDate", s.id, b.dateIso)} />
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="sp-none">No upcoming blocked dates.</p>
          )}
          {past ? <small className="sp-past">{past} past date{past === 1 ? "" : "s"} not shown</small> : null}
        </div>
      </div>
    </section>
  );
}

/* ---------------- drawers ---------------- */

function Num({ id, label, value, onChange, money, suffix, min = 0 }: { id: string; label: string; value: number; onChange: (v: number) => void; money?: boolean; suffix?: string; min?: number }) {
  return (
    <div className="ae-field">
      <span className="ae-label">
        <label htmlFor={id}>{label}</label>
      </span>
      <InputNumber
        inputId={id}
        className="ae-num sp-money"
        value={value}
        min={min}
        mode={money ? "currency" : "decimal"}
        currency="USD"
        locale="en-US"
        suffix={suffix}
        minFractionDigits={money ? 2 : 0}
        maxFractionDigits={money ? 2 : 0}
        onValueChange={(e) => onChange(e.value ?? 0)}
      />
    </div>
  );
}

function PricingDrawer({ spaceId, onClose }: { spaceId: string; onClose: () => void }) {
  const { state, act } = useAdmin();
  const s = state.spaces.find((x) => x.id === spaceId)!;
  const p = sel.currentPricing(state, s);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({
    effectiveIso: addDays(state.todayIso, 1),
    rate: (p?.hourlyRateCents ?? 0) / 100,
    minHours: p?.minHours ?? 1,
    clean: (p?.cleaningFeeCents ?? 0) / 100,
    maxGuests: p?.maxGuests ?? 0,
    otMin: p?.overtimeMinutes ?? 30,
    ot: (p?.overtimeCents ?? 0) / 100,
    late: (p?.lateCancellationFeeCents ?? 0) / 100,
    free: p?.freeCancellationDays ?? 0,
  });
  const set = (patch: Partial<typeof f>) => setF((prev) => ({ ...prev, ...patch }));
  const cents = (v: number) => Math.round(v * 100);
  const save = async () => {
    setBusy(true);
    const res = await act("addPricingVersion", spaceId, {
      effectiveIso: f.effectiveIso,
      hourlyRateCents: cents(f.rate),
      minHours: f.minHours,
      cleaningFeeCents: cents(f.clean),
      maxGuests: f.maxGuests,
      overtimeMinutes: f.otMin,
      overtimeCents: cents(f.ot),
      lateCancellationFeeCents: cents(f.late),
      freeCancellationDays: f.free,
    });
    setBusy(false);
    if (res.ok) onClose();
  };
  return (
    <Drawer
      open
      onClose={onClose}
      eyebrow={s.name}
      title="New pricing version"
      footer={
        <span className="an dc-foot">
          <Button type="button" className="an-btn ghost" label="Cancel" rounded onClick={onClose} />
          <Button type="button" className="an-btn" label="Save version" icon="pi pi-check" rounded loading={busy} disabled={busy} onClick={save} />
        </span>
      }
    >
      <div className="an ae sp-form">
        <Alert tone="info">Applies to bookings requested from the effective date. Existing bookings keep their stored quote.</Alert>
        <div className="ae-field">
          <span className="ae-label">
            <label htmlFor="sp-eff">Effective from</label>
          </span>
          <input id="sp-eff" className="ae-input sp-date" type="date" min={state.todayIso} value={f.effectiveIso} onChange={(e) => set({ effectiveIso: e.target.value })} />
        </div>
        <h4 className="sp-form-h">Booking</h4>
        <div className="sp-grid">
          <Num id="sp-rate" label="Per hour" money value={f.rate} onChange={(v) => set({ rate: v })} />
          <Num id="sp-min" label="Minimum hours" suffix=" h" min={1} value={f.minHours} onChange={(v) => set({ minHours: v })} />
          <Num id="sp-guests" label="Max guests" value={f.maxGuests} onChange={(v) => set({ maxGuests: v })} />
          <Num id="sp-clean" label="Cleaning fee" money value={f.clean} onChange={(v) => set({ clean: v })} />
        </div>
        <h4 className="sp-form-h">Overtime & cancellation</h4>
        <div className="sp-grid">
          <Num id="sp-ot" label="Overtime fee" money value={f.ot} onChange={(v) => set({ ot: v })} />
          <Num id="sp-otmin" label="Overtime block" suffix=" min" min={1} value={f.otMin} onChange={(v) => set({ otMin: v })} />
          <Num id="sp-late" label="Late-cancel fee" money value={f.late} onChange={(v) => set({ late: v })} />
          <Num id="sp-free" label="Free-cancel window" suffix=" days" value={f.free} onChange={(v) => set({ free: v })} />
        </div>
        <p className="sp-sum">
          Minimum booking: <b>{sel.money(cents(f.rate) * f.minHours, false)}</b>
          {f.clean ? <> + {sel.money(cents(f.clean), false)} cleaning</> : null}
        </p>
      </div>
    </Drawer>
  );
}

function BlockDrawer({ spaceId, onClose }: { spaceId: string; onClose: () => void }) {
  const { state, act } = useAdmin();
  const s = state.spaces.find((x) => x.id === spaceId)!;
  const [date, setDate] = useState(addDays(state.todayIso, 1));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const affected = state.bookings.filter((b) => b.spaceId === spaceId && b.dateIso === date && ["requested", "pending_approval", "approved"].includes(b.status));
  const save = async () => {
    setBusy(true);
    const res = await act("blockDate", spaceId, date, reason);
    setBusy(false);
    if (res.ok) onClose();
  };
  return (
    <Drawer
      open
      onClose={onClose}
      eyebrow={s.name}
      title="Block a date"
      footer={
        <span className="an dc-foot">
          <Button type="button" className="an-btn ghost" label="Cancel" rounded onClick={onClose} />
          <Button type="button" className="an-btn" label="Block date" icon="pi pi-ban" rounded loading={busy} disabled={busy} onClick={save} />
        </span>
      }
    >
      <div className="an ae sp-form">
        <div className="ae-field">
          <span className="ae-label">
            <label htmlFor="sp-bdate">Date</label>
          </span>
          <input id="sp-bdate" className="ae-input sp-date" type="date" min={state.todayIso} value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="ae-field">
          <span className="ae-label">
            <label htmlFor="sp-reason">Reason</label>
            <small>{reason.length}/100</small>
          </span>
          <InputText id="sp-reason" className="ae-input" value={reason} maxLength={100} placeholder="e.g. Floor refinishing" onChange={(e) => setReason(e.target.value)} />
        </div>
        {affected.length ? (
          <Alert tone="warn" title={`${affected.length} booking${affected.length === 1 ? "" : "s"} that day`}>
            They are not cancelled automatically; review them in Bookings.
          </Alert>
        ) : (
          <p className="sp-ok">
            <PrimeIcon icon="check" /> No bookings on this date.
          </p>
        )}
      </div>
    </Drawer>
  );
}
