"use client";

import { ANNOUNCEMENT_BODY_MAX, ANNOUNCEMENT_TITLE_MAX, type AnnouncementInput } from "@/lib/admin/commands";
import { checkPdf, fmtBytes } from "@/lib/admin/files";
import { uploadStaffFile } from "@/components/admin/upload";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAdmin } from "@/components/admin/AdminProvider";
import { useQuery } from "@/components/admin/hooks";
import { Icon, type IconName } from "@/components/admin/icons";
import { useOpenDocument } from "@/components/admin/shared";
import { Alert, Card, Drawer, Empty, Field, PageHead, Pill, Seg, Stars, Tabs, Toggle, Tone, Who, capTitle } from "@/components/admin/ui";
import * as sel from "@/lib/admin/selectors";
import { addDays, fmtDate, fmtShort, fmtStamp } from "@/lib/admin/time";
import type { AdminAnnouncement, AdminDocument, AnnouncementIcon, FeedbackStatus } from "@/lib/admin/types";

/* ================= documents ================= */

function buildingsLabel(state: ReturnType<typeof useAdmin>["state"], d: AdminDocument) {
  if (!d.buildings || d.buildings === "all") return "All buildings";
  return d.buildings.map((id) => sel.building(state, id)?.name ?? id).join(", ");
}

export function DocumentsView() {
  const { state, scope, profile, can, act, ask, toast } = useAdmin();
  const q = useQuery();
  const [uploading, setUploading] = useState(false);
  const openDoc = useOpenDocument();
  const tab = (q.get("tab", "bld") as "bld" | "lease") || "bld";
  const all = state.documents.filter((d) => sel.documentInScope(state, scope, d));
  const rows = all.filter((d) => d.group === tab);
  const edit = can("edit");

  const replace = async (d: AdminDocument, file: File | undefined) => {
    if (!file) return;
    const err = await checkPdf(file);
    if (err) {
      ask({ title: "File not accepted", body: err, confirmLabel: "OK" });
      return;
    }
    const up = await uploadStaffFile("documents", file);
    if ("error" in up) {
      toast(up.error, "err");
      return;
    }
    await act("replaceDocument", d.id, file.name, file.size, up.ticket);
  };
  const flag = async (d: AdminDocument) => {
    const v = await ask({ title: "Flag shown to residents", body: "Short label, e.g. “Keep handy” or “Updated”. Leave empty to remove.", input: { label: "Flag", initial: d.flag }, confirmLabel: "Save flag" });
    if (v !== null) act("setDocumentFlag", d.id, v);
  };

  return (
    <>
      <PageHead eyebrow="Communication" title="Documents" lead="Building documents for everyone, and private documents per unit. Receipts and renewed leases are added automatically. Files are stored privately and open through short-lived links.">
        <button className="abtn sm" type="button" disabled={!edit} title={capTitle("edit", edit)} onClick={() => setUploading(true)}><Icon name="up" />Upload PDF</button>
      </PageHead>
      <Tabs
        label="Document type"
        value={tab}
        onChange={(v) => q.set({ tab: v === "bld" ? null : v })}
        tabs={[{ value: "bld", label: "Building documents", badge: all.filter((d) => d.group === "bld").length }, { value: "lease", label: "Lease documents", badge: all.filter((d) => d.group === "lease").length }]}
      />
      <section className="card p0">
        <div className="tw">
          <table className="tbl">
            <thead>
              <tr><th>Title</th><th>{tab === "bld" ? "Buildings" : "Unit · resident"}</th><th>Updated</th>{tab === "bld" ? <th>Flag</th> : null}<th className="num">Downloads</th><th>Visible</th><th /></tr>
            </thead>
            <tbody>
              {rows.map((d) => {
                const l = d.leaseId ? sel.lease(state, d.leaseId) : undefined;
                const r = l ? sel.primaryOf(state, l.id) : undefined;
                return (
                  <tr key={d.id}>
                    <td className="w">
                      <span className="awho">
                        <span className="av" style={{ borderRadius: 8, ...(d.lead ? { background: "var(--night)", color: "var(--brass-light)", borderColor: "var(--night)" } : {}) }}>PDF</span>
                        <span>
                          <b>{d.title}</b>
                          <small>{d.meta}{d.auto ? " · auto" : ""} · v{d.version}{d.source === "upload" ? ` · local upload${d.sizeBytes ? ` ${fmtBytes(d.sizeBytes)}` : ""}` : d.source === "sample" ? " · sample file" : ""}</small>
                        </span>
                      </span>
                    </td>
                    <td>{d.group === "bld" ? buildingsLabel(state, d) : r && l ? <Link href={`/admin/residents/${r.id}?tab=documents`} style={{ textDecoration: "none" }}><Who name={r.fullName} sub={`${sel.building(state, l.buildingId)?.name} · ${sel.unitLabel(l)}`} /></Link> : "—"}</td>
                    <td>{fmtDate(d.updatedIso)}</td>
                    {tab === "bld" ? <td>{d.flag ? <Tone tone="brass">{d.flag}</Tone> : "—"}</td> : null}
                    <td className="num">{d.downloads}</td>
                    <td><Toggle on={d.visible} label="Visible to residents" disabled={!edit} title={capTitle("edit", edit)} onClick={() => act("toggleDocumentVisible", d.id)} /></td>
                    <td className="num">
                      <span className="row" style={{ gap: 6, justifyContent: "flex-end", flexWrap: "nowrap" }}>
                        {tab === "bld" ? <button className="rc" type="button" disabled={!edit} onClick={() => flag(d)}>Flag</button> : null}
                        <label className="rc" style={edit ? undefined : { opacity: 0.45, cursor: "not-allowed" }} title={capTitle("edit", edit)}>
                          Replace
                          <input type="file" accept="application/pdf,.pdf" hidden disabled={!edit} onChange={(e) => { replace(d, e.target.files?.[0]); e.target.value = ""; }} />
                        </label>
                        {d.source === "upload" && !d.auto ? <button className="rc no" type="button" disabled={!edit} onClick={async () => { if (await ask({ title: `Remove “${d.title}”?`, confirmLabel: "Remove", tone: "danger" })) act("removeDocument", d.id); }}>Remove</button> : null}
                        <button className="rc" type="button" aria-label={`Download ${d.title}`} onClick={() => openDoc(d)}><Icon name="down" /></button>
                      </span>
                    </td>
                  </tr>
                );
              })}
              {!rows.length ? <tr><td colSpan={7}><div className="empty">No documents.</div></td></tr> : null}
            </tbody>
          </table>
        </div>
      </section>
      <p className="note" style={{ marginTop: 10 }}>Staff downloads don&apos;t change the counter; it moves only from the resident preview (simulated). Sample files are generated demo PDFs.</p>
      {uploading ? <UploadDrawer onClose={() => setUploading(false)} defaultAll={profile.buildings === "all"} /> : null}
    </>
  );
}

function UploadDrawer({ onClose, defaultAll }: { onClose: () => void; defaultAll: boolean }) {
  const { state, scope, profile, act } = useAdmin();
  const blds = sel.profileBuildings(state, profile).filter((b) => !b.inDevelopment);
  const leases = state.leases.filter((l) => l.status !== "former" && sel.inScope(scope, l.buildingId));
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ group: "bld" as "bld" | "lease", title: "", meta: "", all: defaultAll, buildings: [] as string[], leaseId: leases[0]?.id ?? "" });
  const pick = async (fl: File | undefined) => {
    setError("");
    setFile(null);
    if (!fl) return;
    const err = await checkPdf(fl);
    if (err) setError(err);
    else {
      setFile(fl);
      if (!f.title) setF({ ...f, title: fl.name.replace(/\.pdf$/i, "") });
    }
  };
  const save = async () => {
    if (!file) {
      setError("Choose a PDF first.");
      return;
    }
    setBusy(true);
    const up = await uploadStaffFile("documents", file);
    if ("error" in up) {
      setBusy(false);
      setError(up.error);
      return;
    }
    const res = await act("uploadDocument", { group: f.group, title: f.title, meta: f.meta, buildings: f.group === "bld" ? (f.all ? "all" : f.buildings) : null, leaseId: f.group === "lease" ? f.leaseId : null, fileName: file.name, sizeBytes: file.size }, up.ticket);
    setBusy(false);
    if (res.ok) onClose();
  };
  return (
    <Drawer open onClose={onClose} eyebrow="Documents" title="Upload PDF" footer={<><button className="abtn ghost sm" type="button" onClick={onClose}>Cancel</button><button className="abtn sm" type="button" onClick={save} disabled={busy} aria-busy={busy}>{busy ? "Uploading…" : "Upload"}</button></>}>
      <div className="drop">
        <input type="file" accept="application/pdf,.pdf" aria-label="PDF file" onChange={(e) => pick(e.target.files?.[0])} />
        <p className="note" style={{ margin: "8px 0 0" }}>Checks: PDF type, ≤ 10 MB and the %PDF signature. This is a basic check, not a full validation or virus scan. The file stays in memory only.</p>
      </div>
      {error ? <Alert tone="err">{error}</Alert> : null}
      {file ? <Alert tone="ok" title="Basic check passed">{file.name} · {fmtBytes(file.size)}</Alert> : null}
      <Seg label="Type" value={f.group} onChange={(v) => setF({ ...f, group: v })} options={[{ value: "bld", label: "Building document" }, { value: "lease", label: "Private (one unit)" }]} />
      <Field label="Title"><input value={f.title} maxLength={90} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
      <Field label="Description"><input value={f.meta} maxLength={120} onChange={(e) => setF({ ...f, meta: e.target.value })} /></Field>
      {f.group === "bld" ? (
        <div className="checks">
          {profile.buildings === "all" ? <label><input type="checkbox" checked={f.all} onChange={(e) => setF({ ...f, all: e.target.checked })} />All buildings</label> : null}
          {!f.all ? blds.map((b) => (
            <label key={b.id}><input type="checkbox" checked={f.buildings.includes(b.id)} onChange={(e) => setF({ ...f, buildings: e.target.checked ? [...f.buildings, b.id] : f.buildings.filter((x) => x !== b.id) })} />{b.name}</label>
          )) : null}
        </div>
      ) : (
        <Field label="Lease">
          <select value={f.leaseId} onChange={(e) => setF({ ...f, leaseId: e.target.value })}>
            {leases.map((l) => <option key={l.id} value={l.id}>{sel.building(state, l.buildingId)?.name} · {sel.unitLabel(l)} · {sel.primaryOf(state, l.id)?.fullName}</option>)}
          </select>
        </Field>
      )}
    </Drawer>
  );
}

/* ================= announcements ================= */

const ICON_OF: Record<AnnouncementIcon, IconName> = { drop: "drop", cal: "cal", therm: "therm", dollar: "dollar", mega: "mega" };

function AnnItem({ a, unread }: { a: Pick<AdminAnnouncement, "icon" | "category" | "title" | "description" | "dateLabel">; unread?: boolean }) {
  return (
    <div className="it">
      <span className="ic"><Icon name={ICON_OF[a.icon]} /></span>
      <span>
        <span className="tag">{a.category}</span>
        <b>{a.title}{unread ? <span className="newdot" /> : null}</b>
        <span className="muted">{a.description}</span>
      </span>
      <small className="muted">{a.dateLabel}</small>
    </div>
  );
}

function AnnFeat({ a }: { a: Pick<AdminAnnouncement, "category" | "title" | "description" | "featuredAmount"> }) {
  return (
    <div className="feat">
      <span className="pill" style={{ justifySelf: "start", background: "var(--brass)", color: "var(--night)" }}>Important · {a.category}</span>
      <span className="big">{a.featuredAmount}</span>
      <b style={{ fontSize: 14 }}>{a.title}</b>
      <p>{a.description}</p>
    </div>
  );
}

function AnnPreview({ items }: { items: Pick<AdminAnnouncement, "id" | "icon" | "category" | "title" | "description" | "dateLabel" | "featured" | "featuredAmount">[] }) {
  const feat = items.find((a) => a.featured);
  const rest = items.filter((a) => !a.featured).slice(0, 3);
  return (
    <div className="ann">
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 12 }}>
        <span>
          <span className="aeyebrow" style={{ margin: 0 }}>Announcements</span>
          <b style={{ display: "block", fontSize: 15 }}>From your building team</b>
        </span>
      </div>
      {feat ? <AnnFeat a={feat} /> : null}
      <div style={{ marginTop: 10 }}>
        {rest.map((a, i) => <AnnItem key={a.id} a={a} unread={i < 2} />)}
        {!feat && !rest.length ? <p className="muted">Nothing published.</p> : null}
      </div>
    </div>
  );
}

export function AnnouncementsView() {
  const { state, scope, can, act, ask } = useAdmin();
  const q = useQuery();
  const rows = state.announcements.filter((a) => sel.announcementInScope(scope, a));
  const pub = rows.filter((a) => sel.announcementStatus(state, a) === "published");
  const previewFor = q.get("preview") || (scope.selected !== "all" ? scope.selected : (sel.profileBuildings(state, scope.profile).find((b) => !b.inDevelopment)?.id ?? ""));
  const previewItems = pub.filter((a) => a.audience.buildings === "all" || a.audience.buildings.includes(previewFor));
  const publish = can("publish");
  return (
    <>
      <PageHead eyebrow="Communication" title="Announcements" lead="What residents see on the Announcements card of their Overview (preview — the real portal keeps its own content for now).">
        <Link className="abtn sm" href="/admin/announcements/new" aria-disabled={!publish} style={publish ? undefined : { pointerEvents: "none", opacity: 0.45 }} title={capTitle("publish", publish)}><Icon name="plus" />New announcement</Link>
      </PageHead>
      <div className="grid2">
        <section className="card p0">
          <div className="tw">
            <table className="tbl">
              <thead><tr><th>Announcement</th><th>Audience</th><th>Status</th><th>Publish</th><th>Expires</th><th className="num">Read</th><th /></tr></thead>
              <tbody>
                {rows.map((a) => {
                  const st = sel.announcementStatus(state, a);
                  return (
                    <tr key={a.id}>
                      <td className="w">
                        <span className="awho">
                          <span className="av" style={{ borderRadius: 8 }}><Icon name={ICON_OF[a.icon]} /></span>
                          <span><b>{a.title}</b><small>{a.category}{a.featured ? " · featured" : ""}{a.sendEmail ? " · e-mail" : ""}</small></span>
                        </span>
                      </td>
                      <td className="w">{sel.audienceLabel(state, a)}</td>
                      <td><Pill kind="ann" status={st} /></td>
                      <td>{fmtShort(a.publishIso)}</td>
                      <td>{a.expireIso ? fmtShort(a.expireIso) : "—"}</td>
                      <td className="num">{st === "published" ? <b>{a.readPct}%</b> : "—"}</td>
                      <td className="num">
                        <span className="row" style={{ gap: 6, justifyContent: "flex-end", flexWrap: "nowrap" }}>
                          {st !== "archived" ? <Link className="rc" href={`/admin/announcements/new?id=${a.id}`} style={publish ? undefined : { pointerEvents: "none", opacity: 0.45 }}>Edit</Link> : null}
                          {st === "draft" || st === "scheduled" ? <button className="rc ok" type="button" disabled={!publish} title={capTitle("publish", publish)} onClick={() => act("publishAnnouncementNow", a.id)}>Publish now</button> : null}
                          {st === "published" || st === "expired" ? <button className="rc" type="button" disabled={!publish} title={capTitle("publish", publish)} onClick={async () => { if (await ask({ title: `Archive “${a.title}”?`, body: "It disappears from the resident preview.", confirmLabel: "Archive" })) act("archiveAnnouncement", a.id); }}>Archive</button> : null}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
        <section>
          <div className="row" style={{ justifyContent: "space-between", marginBottom: 8 }}>
            <p className="lbl" style={{ margin: 0 }}>Live preview · resident Overview</p>
            <select className="rc" aria-label="Preview building" value={previewFor} onChange={(e) => q.set({ preview: e.target.value })}>
              {sel.profileBuildings(state, scope.profile).filter((b) => !b.inDevelopment).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <AnnPreview items={previewItems} />
          <p className="note" style={{ marginTop: 8 }}>Floor-targeted items show here for every floor; the resident file preview applies the floor range.</p>
        </section>
      </div>
    </>
  );
}

const CATEGORIES = ["Maintenance", "Office hours", "Heat season", "Rent policy", "Event", "Other"];

export function AnnouncementEditorView() {
  const { state, profile, act } = useAdmin();
  const router = useRouter();
  const q = useQuery();
  const existing = state.announcements.find((a) => a.id === q.get("id"));
  const blds = sel.profileBuildings(state, profile).filter((b) => !b.inDevelopment);
  const allowedAll = profile.buildings === "all";
  const [f, setF] = useState<AnnouncementInput & { scheduled: boolean; floorsOn: boolean; floorFrom: string; floorTo: string }>(() => ({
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
    floorFrom: String(existing?.audience.floors?.[0] ?? 10),
    floorTo: String(existing?.audience.floors?.[1] ?? 16),
  }));
  const currentFeatured = state.announcements.find((a) => a.featured && a.id !== f.id && a.status !== "archived");
  const input = (): AnnouncementInput => ({
    ...f,
    publishIso: f.scheduled ? f.publishIso : state.todayIso,
    expireIso: f.expireIso || null,
    audience: { buildings: f.audience.buildings, floors: f.floorsOn ? [Number(f.floorFrom), Number(f.floorTo)] : null },
  });
  const save = async (mode: "draft" | "publish") => {
    const res = await act("saveAnnouncement", input(), mode);
    if (res.ok) router.push("/admin/announcements");
  };
  const pub = state.announcements.filter((a) => sel.announcementStatus(state, a) === "published" && a.id !== f.id);
  const draft = { id: "draft", icon: f.icon, category: f.category, title: f.title || "Untitled", description: f.description, dateLabel: f.featured ? "Pinned" : fmtShort(f.scheduled ? f.publishIso : state.todayIso), featured: f.featured, featuredAmount: f.featuredAmount };
  const previewItems = [draft, ...pub.map((a) => (f.featured ? { ...a, featured: false } : a))];
  const selectedBlds = f.audience.buildings === "all" ? "all" : f.audience.buildings;

  return (
    <>
      <PageHead eyebrow="Communication · Announcements" title={existing ? "Edit announcement" : "New announcement"} lead="Residents would see it on their Overview as unread. Only one announcement can be featured at a time.">
        <Link className="abtn ghost sm" href="/admin/announcements">Cancel</Link>
      </PageHead>
      <div className="grid2">
        <Card>
          <form className="stack" style={{ gap: 14 }} onSubmit={(e) => { e.preventDefault(); save("publish"); }}>
            <div className="fgrid">
              <Field label="Category">
                <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
              </Field>
              <Field label="Icon">
                <select value={f.icon} onChange={(e) => setF({ ...f, icon: e.target.value as AnnouncementIcon })}>
                  <option value="drop">Droplet</option><option value="cal">Calendar</option><option value="therm">Thermometer</option><option value="dollar">Dollar</option><option value="mega">Megaphone</option>
                </select>
              </Field>
            </div>
            <Field label="Title" hint={`${f.title.length}/${ANNOUNCEMENT_TITLE_MAX}`}>
              <input value={f.title} maxLength={ANNOUNCEMENT_TITLE_MAX} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Elevator B maintenance · Thu, Dec 10" />
            </Field>
            <Field label="Description" hint={`${f.description.length}/${ANNOUNCEMENT_BODY_MAX}`}>
              <textarea value={f.description} maxLength={ANNOUNCEMENT_BODY_MAX} onChange={(e) => setF({ ...f, description: e.target.value })} />
            </Field>
            <div>
              <p className="lbl">Audience</p>
              <div className="checks">
                {allowedAll ? <label><input type="checkbox" checked={selectedBlds === "all"} onChange={(e) => setF({ ...f, audience: { ...f.audience, buildings: e.target.checked ? "all" : [] } })} />All buildings</label> : null}
                {selectedBlds !== "all" ? blds.map((b) => (
                  <label key={b.id}>
                    <input type="checkbox" checked={selectedBlds.includes(b.id)} onChange={(e) => setF({ ...f, audience: { ...f.audience, buildings: e.target.checked ? [...selectedBlds, b.id] : selectedBlds.filter((x) => x !== b.id) } })} />
                    {b.name}
                  </label>
                )) : null}
                <label><input type="checkbox" checked={f.floorsOn} onChange={(e) => setF({ ...f, floorsOn: e.target.checked })} />Only some floors</label>
              </div>
              {f.floorsOn ? (
                <div className="fgrid" style={{ marginTop: 8 }}>
                  <Field label="From floor"><input inputMode="numeric" value={f.floorFrom} onChange={(e) => setF({ ...f, floorFrom: e.target.value })} /></Field>
                  <Field label="To floor"><input inputMode="numeric" value={f.floorTo} onChange={(e) => setF({ ...f, floorTo: e.target.value })} /></Field>
                </div>
              ) : null}
            </div>
            <div className="fgrid">
              <Field label="Publish">
                <select value={f.scheduled ? "later" : "now"} onChange={(e) => setF({ ...f, scheduled: e.target.value === "later", publishIso: e.target.value === "later" ? addDays(state.todayIso, 1) : state.todayIso })}>
                  <option value="now">Now</option>
                  <option value="later">On a date</option>
                </select>
              </Field>
              {f.scheduled ? <Field label="Publish on"><input type="date" value={f.publishIso} min={addDays(state.todayIso, 1)} onChange={(e) => setF({ ...f, publishIso: e.target.value })} /></Field> : null}
              <Field label="Expires (optional)"><input type="date" value={f.expireIso ?? ""} onChange={(e) => setF({ ...f, expireIso: e.target.value || null })} /></Field>
            </div>
            <div className="checks">
              <label><input type="checkbox" checked={f.featured} onChange={(e) => setF({ ...f, featured: e.target.checked })} />Feature it{currentFeatured ? ` (replaces “${currentFeatured.title}”)` : ""}</label>
            </div>
            {f.featured ? <Field label="Highlight (e.g. $50)"><input value={f.featuredAmount} maxLength={8} onChange={(e) => setF({ ...f, featuredAmount: e.target.value })} /></Field> : null}
            <div className="checks">
              <label><input type="checkbox" checked={f.sendEmail} onChange={(e) => setF({ ...f, sendEmail: e.target.checked })} />Also send by e-mail (adds one simulated Outbox entry on publish)</label>
            </div>
            <div className="row end">
              <button className="abtn ghost" type="button" onClick={() => save("draft")}>Save draft</button>
              <button className="abtn" type="submit">{f.scheduled ? "Schedule" : "Publish"}</button>
            </div>
          </form>
        </Card>
        <section>
          <p className="lbl">Preview · as the resident would see it</p>
          <AnnPreview items={previewItems} />
        </section>
      </div>
    </>
  );
}

/* ================= feedback ================= */

export function FeedbackView() {
  const { state, scope, can, act, ask } = useAdmin();
  const q = useQuery();
  const fs = sel.visibleFeedback(state, scope);
  const tf = q.get("status", "open");
  const shown = fs.filter((f) => (tf === "all" ? true : tf === "open" ? f.status === "new" || f.status === "in_review" : f.status === tf));
  const avg = fs.length ? (fs.reduce((a, f) => a + f.rating, 0) / fs.length).toFixed(1) : "—";
  const topics: Record<string, number> = {};
  fs.forEach((f) => (topics[f.topic] = (topics[f.topic] ?? 0) + 1));
  const mx = Math.max(1, ...Object.values(topics));
  const edit = can("edit");
  const openId = q.get("open");
  const set = (id: string, st: FeedbackStatus) => act("setFeedbackStatus", id, st);
  const reply = async (id: string) => {
    const text = await ask({ title: "Reply to resident", body: "Added to the Outbox (simulated) and to this thread.", input: { label: "Reply", required: true, multiline: true }, confirmLabel: "Send reply" });
    if (text) act("replyFeedback", id, text);
  };
  return (
    <>
      <PageHead eyebrow="Communication" title="Feedback" lead="What residents send from Feedback. Anonymous messages never show who sent them, not even to admins: the demo stores no sender for them." />
      <div className="grid2 g-side">
        <div>
          <div className="filters">
            <Seg label="Status" value={tf} onChange={(v) => q.set({ status: v === "open" ? null : v })} options={[{ value: "open", label: "Open" }, { value: "new", label: "New" }, { value: "resolved", label: "Resolved" }, { value: "archived", label: "Archived" }, { value: "all", label: "All" }]} />
          </div>
          {shown.map((f) => {
            const anon = f.sender.kind === "anonymous";
            const ctx = f.sender.kind === "resident" ? sel.residentContext(state, f.sender.residentId) : null;
            return (
              <section key={f.id} className="card" style={{ marginBottom: 10, ...(openId === f.id ? { borderColor: "var(--navy)" } : {}) }}>
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <span className="row" style={{ gap: 8 }}>
                    <Stars n={f.rating} />
                    <span className="chip">{f.topic}</span>
                    <Pill kind="feedback" status={f.status} />
                  </span>
                  <small className="muted">{fmtShort(f.createdIso)} · {f.id}</small>
                </div>
                <p style={{ margin: "10px 0" }}>{f.message}</p>
                {f.replies.map((r, i) => <Alert key={i} tone="ok" title={`Reply · ${r.by} · ${fmtStamp(r.atIso)}`}>{r.text}</Alert>)}
                <div className="row" style={{ justifyContent: "space-between", marginTop: 8 }}>
                  <span className="muted" style={{ fontSize: 12.5 }}>
                    {anon ? <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><Icon name="shield" /> Anonymous · {sel.building(state, f.buildingId)?.name} (no sender on record)</span> : ctx ? <Link className="link" href={`/admin/residents/${ctx.resident.id}?tab=feedback`}>{ctx.resident.fullName} · {ctx.building.name} {ctx.unit}</Link> : null}
                  </span>
                  <span className="row" style={{ gap: 6 }}>
                    {f.status === "new" ? <button className="rc" type="button" disabled={!edit} title={capTitle("edit", edit)} onClick={() => set(f.id, "in_review")}>Mark in review</button> : null}
                    {f.status !== "resolved" && f.status !== "archived" ? <button className="rc ok" type="button" disabled={!edit} title={capTitle("edit", edit)} onClick={() => set(f.id, "resolved")}>Resolve</button> : null}
                    {!anon && f.status !== "archived" ? <button className="rc" type="button" disabled={!edit} title={capTitle("edit", edit)} onClick={() => reply(f.id)}>Reply</button> : null}
                    {f.status !== "archived" ? <button className="rc" type="button" disabled={!edit} title={capTitle("edit", edit)} onClick={() => set(f.id, "archived")}>Archive</button> : <button className="rc" type="button" disabled={!edit} onClick={() => set(f.id, "in_review")}>Reopen</button>}
                  </span>
                </div>
              </section>
            );
          })}
          {!shown.length ? <Empty>Nothing here.</Empty> : null}
          {scope.profile.role === "staff" ? <p className="note">Front-desk profiles don&apos;t see anonymous messages.</p> : null}
        </div>
        <div className="stack">
          <div className="kpi dark" style={{ cursor: "default" }}>
            <span className="k">Average rating</span>
            <span className="v">{avg}<small style={{ fontSize: 16 }}> / 5</small></span>
            <span className="s">{fs.length} messages · {fs.filter((f) => f.status === "new").length} unread</span>
          </div>
          <Card title="By topic">
            <div className="dist">
              {Object.entries(topics).sort((a, b) => b[1] - a[1]).map(([t, n]) => (
                <div key={t}><span>{t}</span><span className="b"><i style={{ width: `${(n / mx) * 100}%` }} /></span><b>{n}</b></div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
