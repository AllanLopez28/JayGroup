"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Dropdown } from "primereact/dropdown";
import { InputNumber } from "primereact/inputnumber";
import { InputSwitch } from "primereact/inputswitch";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import { SelectButton } from "primereact/selectbutton";
import { useAdmin } from "@/components/admin/AdminProvider";
import { useQuery } from "@/components/admin/hooks";
import { PageHead } from "@/components/admin/ui";
import { PrimeIcon } from "@/components/ui/PrimeIcon";
import { ANNOUNCEMENT_BODY_MAX, ANNOUNCEMENT_TITLE_MAX, type AnnouncementInput } from "@/lib/admin/commands";
import * as sel from "@/lib/admin/selectors";
import { addDays, fmtShort } from "@/lib/admin/time";
import type { AdminAnnouncement, AnnouncementIcon } from "@/lib/admin/types";

const CATEGORIES = ["Maintenance", "Office hours", "Heat season", "Rent policy", "Event", "Other"];
const ICONS: { value: AnnouncementIcon; label: string; pi: string }[] = [
  { value: "drop", label: "Droplet", pi: "cloud" },
  { value: "cal", label: "Calendar", pi: "calendar" },
  { value: "therm", label: "Thermometer", pi: "sun" },
  { value: "dollar", label: "Dollar", pi: "dollar" },
  { value: "mega", label: "Megaphone", pi: "megaphone" },
];

type PreviewItem = Pick<AdminAnnouncement, "id" | "icon" | "category" | "title" | "description" | "dateLabel" | "featured" | "featuredAmount">;

/** Labelled form row. `count` shows a live character counter. */
function F({ id, label, count, max, hint, children }: { id?: string; label: string; count?: number; max?: number; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="ae-field">
      <span className="ae-label">
        <label htmlFor={id}>{label}</label>
        {max != null ? <small className={count! >= max ? "is-max" : undefined}>{`${count}/${max}`}</small> : null}
      </span>
      {children}
      {hint ? <small className="ae-hint">{hint}</small> : null}
    </div>
  );
}

/** Switch row: title + description on the left, PrimeReact InputSwitch on the right. */
function SwitchRow({ id, title, sub, checked, onChange, children }: { id: string; title: string; sub?: ReactNode; checked: boolean; onChange: (v: boolean) => void; children?: ReactNode }) {
  return (
    <div className={`ae-switch${checked ? " is-on" : ""}`}>
      <label htmlFor={id} className="ae-switch-head">
        <span>
          <b>{title}</b>
          {sub ? <small>{sub}</small> : null}
        </span>
        <InputSwitch inputId={id} checked={checked} onChange={(e) => onChange(!!e.value)} />
      </label>
      {checked && children ? <div className="ae-switch-body">{children}</div> : null}
    </div>
  );
}

export function AnnouncementEditorView({ Preview }: { Preview: (p: { items: PreviewItem[] }) => ReactNode }) {
  const { state, profile, act } = useAdmin();
  const router = useRouter();
  const q = useQuery();
  const existing = state.announcements.find((a) => a.id === q.get("id"));
  const blds = sel.profileBuildings(state, profile).filter((b) => !b.inDevelopment);
  const allowedAll = profile.buildings === "all";
  const [busy, setBusy] = useState<"draft" | "publish" | null>(null);
  const [f, setF] = useState<AnnouncementInput & { scheduled: boolean; floorsOn: boolean; floorFrom: number; floorTo: number }>(() => ({
    id: existing?.id,
    category: existing?.category ?? "Maintenance",
    icon: existing?.icon ?? "drop",
    title: existing?.title ?? "",
    description: existing?.description ?? "",
    featured: existing?.featured ?? false,
    featuredAmount: existing?.featuredAmount ?? "",
    audience: existing?.audience ?? { buildings: allowedAll ? "all" : [blds[0]?.id ?? ""], floors: null },
    publishIso: existing?.publishIso ?? state.todayIso,
    expireIso: existing?.expireIso ?? addDays(state.todayIso, 7),
    sendEmail: existing?.sendEmail ?? false,
    scheduled: existing ? existing.publishIso > state.todayIso : false,
    floorsOn: !!existing?.audience.floors,
    floorFrom: existing?.audience.floors?.[0] ?? 10,
    floorTo: existing?.audience.floors?.[1] ?? 16,
  }));
  const set = (patch: Partial<typeof f>) => setF((prev) => ({ ...prev, ...patch }));

  const currentFeatured = state.announcements.find((a) => a.featured && a.id !== f.id && a.status !== "archived");
  const selectedBlds = f.audience.buildings === "all" ? "all" : f.audience.buildings;
  const input = (): AnnouncementInput => ({
    ...f,
    publishIso: f.scheduled ? f.publishIso : state.todayIso,
    expireIso: f.expireIso || null,
    audience: { buildings: f.audience.buildings, floors: f.floorsOn ? [f.floorFrom, f.floorTo] : null },
  });
  const save = async (mode: "draft" | "publish") => {
    setBusy(mode);
    const res = await act("saveAnnouncement", input(), mode);
    setBusy(null);
    if (res.ok) router.push("/admin/announcements");
  };

  const pub = state.announcements.filter((a) => sel.announcementStatus(state, a) === "published" && a.id !== f.id);
  const draft: PreviewItem = { id: "draft", icon: f.icon, category: f.category, title: f.title || "Untitled", description: f.description, dateLabel: f.featured ? "Pinned" : fmtShort(f.scheduled ? f.publishIso : state.todayIso), featured: f.featured, featuredAmount: f.featuredAmount };
  const previewItems = [draft, ...pub.map((a) => (f.featured ? { ...a, featured: false } : a))];

  const iconTpl = (o: (typeof ICONS)[number] | null) =>
    o ? (
      <span className="ae-icon-opt">
        <PrimeIcon icon={o.pi} /> {o.label}
      </span>
    ) : null;

  return (
    <div className="an ae">
      <PageHead eyebrow="Communication · Announcements" title={existing ? "Edit announcement" : "New announcement"} lead="Residents would see it on their Overview as unread. Only one announcement can be featured at a time.">
        <Button className="an-btn ghost" label="Cancel" icon="pi pi-times" rounded onClick={() => router.push("/admin/announcements")} />
      </PageHead>

      <div className="an-layout">
        <form
          className="ae-form"
          onSubmit={(e) => {
            e.preventDefault();
            save("publish");
          }}
        >
          <section className="ae-sec">
            <h2>
              <span>1</span> Content
            </h2>
            <div className="ae-grid">
              <F id="ae-cat" label="Category">
                <Dropdown inputId="ae-cat" className="ae-dd" panelClassName="xk-dd-panel an-dd-panel" value={f.category} options={CATEGORIES} onChange={(e) => set({ category: e.value as string })} />
              </F>
              <F id="ae-icon" label="Icon">
                <Dropdown
                  inputId="ae-icon"
                  className="ae-dd"
                  panelClassName="xk-dd-panel an-dd-panel"
                  value={f.icon}
                  options={ICONS}
                  optionValue="value"
                  optionLabel="label"
                  itemTemplate={iconTpl}
                  valueTemplate={(o: (typeof ICONS)[number] | null) => iconTpl(o)}
                  onChange={(e) => set({ icon: e.value as AnnouncementIcon })}
                />
              </F>
            </div>
            <F id="ae-title" label="Title" count={f.title.length} max={ANNOUNCEMENT_TITLE_MAX}>
              <InputText id="ae-title" className="ae-input" value={f.title} maxLength={ANNOUNCEMENT_TITLE_MAX} placeholder="Elevator B maintenance · Thu, Dec 10" onChange={(e) => set({ title: e.target.value })} />
            </F>
            <F id="ae-desc" label="Description" count={f.description.length} max={ANNOUNCEMENT_BODY_MAX}>
              <InputTextarea id="ae-desc" className="ae-input" value={f.description} maxLength={ANNOUNCEMENT_BODY_MAX} rows={4} autoResize placeholder="What residents need to know, in one or two sentences." onChange={(e) => set({ description: e.target.value })} />
            </F>
          </section>

          <section className="ae-sec">
            <h2>
              <span>2</span> Audience
            </h2>
            {allowedAll ? (
              <SwitchRow
                id="ae-all"
                title="All buildings"
                sub={selectedBlds === "all" ? "Every resident in the portfolio" : "Pick the buildings below"}
                checked={selectedBlds === "all"}
                onChange={(v) => set({ audience: { ...f.audience, buildings: v ? "all" : [] } })}
              />
            ) : null}
            {selectedBlds !== "all" ? (
              <F label="Buildings" hint={selectedBlds.length ? `${selectedBlds.length} selected` : "Select at least one building"}>
                <SelectButton
                  className="ae-chips"
                  multiple
                  value={selectedBlds}
                  options={blds.map((b) => ({ label: b.name, value: b.id }))}
                  itemTemplate={(o: { label: string; value: string }) => (
                    <span>
                      <PrimeIcon icon={selectedBlds.includes(o.value) ? "check" : "plus"} /> {o.label}
                    </span>
                  )}
                  onChange={(e) => set({ audience: { ...f.audience, buildings: (e.value as string[]) ?? [] } })}
                />
              </F>
            ) : null}
            <SwitchRow id="ae-floors" title="Only some floors" sub={f.floorsOn ? `Floors ${f.floorFrom}–${f.floorTo}` : "All floors"} checked={f.floorsOn} onChange={(v) => set({ floorsOn: v })}>
              <div className="ae-grid">
                <F id="ae-ff" label="From floor">
                  <InputNumber inputId="ae-ff" className="ae-num" value={f.floorFrom} min={1} max={f.floorTo} showButtons buttonLayout="horizontal" decrementButtonIcon="pi pi-minus" incrementButtonIcon="pi pi-plus" onValueChange={(e) => set({ floorFrom: e.value ?? 1 })} />
                </F>
                <F id="ae-ft" label="To floor">
                  <InputNumber inputId="ae-ft" className="ae-num" value={f.floorTo} min={f.floorFrom} max={99} showButtons buttonLayout="horizontal" decrementButtonIcon="pi pi-minus" incrementButtonIcon="pi pi-plus" onValueChange={(e) => set({ floorTo: e.value ?? f.floorFrom })} />
                </F>
              </div>
            </SwitchRow>
          </section>

          <section className="ae-sec">
            <h2>
              <span>3</span> Schedule
            </h2>
            <F label="Publish">
              <SelectButton
                className="ae-seg"
                value={f.scheduled ? "later" : "now"}
                options={[
                  { label: "Now", value: "now" },
                  { label: "On a date", value: "later" },
                ]}
                allowEmpty={false}
                onChange={(e) => set({ scheduled: e.value === "later", publishIso: e.value === "later" ? addDays(state.todayIso, 1) : state.todayIso })}
              />
            </F>
            <div className="ae-grid">
              {f.scheduled ? (
                <F id="ae-pub" label="Publish on">
                  <input id="ae-pub" className="ae-input" type="date" value={f.publishIso} min={addDays(state.todayIso, 1)} onChange={(e) => set({ publishIso: e.target.value })} />
                </F>
              ) : null}
              <F id="ae-exp" label="Expires (optional)" hint={f.expireIso ? undefined : "Stays up until archived"}>
                <input id="ae-exp" className="ae-input" type="date" value={f.expireIso ?? ""} onChange={(e) => set({ expireIso: e.target.value || null })} />
              </F>
            </div>
          </section>

          <section className="ae-sec">
            <h2>
              <span>4</span> Options
            </h2>
            <SwitchRow id="ae-feat" title="Feature it" sub={currentFeatured ? `Replaces “${currentFeatured.title}”` : "Shown as the large card at the top"} checked={f.featured} onChange={(v) => set({ featured: v })}>
              <F id="ae-amt" label="Highlight (e.g. $50)" count={f.featuredAmount.length} max={8}>
                <InputText id="ae-amt" className="ae-input ae-short" value={f.featuredAmount} maxLength={8} onChange={(e) => set({ featuredAmount: e.target.value })} />
              </F>
            </SwitchRow>
            <SwitchRow id="ae-mail" title="Also send by e-mail" sub="Adds one simulated Outbox entry on publish" checked={f.sendEmail} onChange={(v) => set({ sendEmail: v })} />
          </section>

          <footer className="ae-foot">
            <Button type="button" className="an-btn ghost" label="Save draft" icon="pi pi-save" rounded loading={busy === "draft"} disabled={!!busy} onClick={() => save("draft")} />
            <Button type="submit" className="an-btn" label={f.scheduled ? "Schedule" : "Publish"} icon={f.scheduled ? "pi pi-calendar" : "pi pi-send"} rounded loading={busy === "publish"} disabled={!!busy} />
          </footer>
        </form>

        <aside className="an-side" aria-label="Preview">
          <div className="an-side-head">
            <span>
              <PrimeIcon icon="eye" /> Preview · as the resident sees it
            </span>
          </div>
          <Preview items={previewItems} />
        </aside>
      </div>
    </div>
  );
}
