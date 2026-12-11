"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Avatar } from "primereact/avatar";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dropdown } from "primereact/dropdown";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputSwitch } from "primereact/inputswitch";
import { InputText } from "primereact/inputtext";
import { SelectButton } from "primereact/selectbutton";
import { Tag } from "primereact/tag";
import { useAdmin } from "@/components/admin/AdminProvider";
import { useQuery } from "@/components/admin/hooks";
import { useOpenDocument } from "@/components/admin/shared";
import { Alert, Drawer, PageHead, capTitle } from "@/components/admin/ui";
import { uploadStaffFile } from "@/components/admin/upload";
import { PrimeIcon } from "@/components/ui/PrimeIcon";
import { checkPdf, fmtBytes } from "@/lib/admin/files";
import * as sel from "@/lib/admin/selectors";
import { fmtDate } from "@/lib/admin/time";
import type { AdminDocument } from "@/lib/admin/types";

type State = ReturnType<typeof useAdmin>["state"];

function buildingsLabel(state: State, d: AdminDocument) {
  if (!d.buildings || d.buildings === "all") return "All buildings";
  return d.buildings.map((id) => sel.building(state, id)?.name ?? id).join(", ");
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

function sourceLabel(d: AdminDocument) {
  const parts = [`v${d.version}`];
  if (d.auto) parts.push("added automatically");
  if (d.source === "upload") parts.push(`local upload${d.sizeBytes ? ` · ${fmtBytes(d.sizeBytes)}` : ""}`);
  if (d.source === "sample") parts.push("sample file");
  return parts.join(" · ");
}

export function DocumentsView() {
  const { state, scope, profile, can, act, ask, toast } = useAdmin();
  const q = useQuery();
  const router = useRouter();
  const [uploading, setUploading] = useState(false);
  const replaceInput = useRef<HTMLInputElement>(null);
  const replacing = useRef<AdminDocument | null>(null);
  const openDoc = useOpenDocument();
  const tab = q.get("tab", "bld") === "lease" ? "lease" : "bld";
  const search = q.get("q");
  const edit = can("edit");
  const editTip = capTitle("edit", edit);

  const all = state.documents.filter((d) => sel.documentInScope(state, scope, d));
  const term = search.trim().toLowerCase();
  const rows = all.filter((d) => d.group === tab).filter((d) => !term || [d.title, d.meta, d.flag].some((s) => s.toLowerCase().includes(term)));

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
  const remove = async (d: AdminDocument) => {
    if (await ask({ title: `Remove “${d.title}”?`, confirmLabel: "Remove", tone: "danger" })) act("removeDocument", d.id);
  };

  const tabOptions = [
    { value: "bld", label: "Building documents", icon: "building", n: all.filter((d) => d.group === "bld").length },
    { value: "lease", label: "Lease documents", icon: "lock", n: all.filter((d) => d.group === "lease").length },
  ];
  const tip = (t: string) => ({ tooltip: edit ? t : editTip, tooltipOptions: { position: "top" as const, showOnDisabled: true } });

  return (
    <div className="an dc">
      <PageHead eyebrow="Communication" title="Documents" lead="Building documents for everyone, and private documents per unit. Receipts and renewed leases are added automatically. Files are stored privately and open through short-lived links.">
        <Button className="an-btn" label="Upload PDF" icon="pi pi-upload" rounded disabled={!edit} tooltip={editTip} tooltipOptions={{ position: "bottom", showOnDisabled: true }} onClick={() => setUploading(true)} />
      </PageHead>

      <section className="an-main" aria-label="Documents">
        <div className="an-bar">
          <SelectButton
            className="dc-tabs"
            value={tab}
            options={tabOptions}
            optionValue="value"
            allowEmpty={false}
            itemTemplate={(o: (typeof tabOptions)[number]) => (
              <span>
                <PrimeIcon icon={o.icon} /> {o.label} <em>{o.n}</em>
              </span>
            )}
            onChange={(e) => q.set({ tab: e.value === "lease" ? "lease" : null })}
          />
          <IconField iconPosition="left" className="an-search">
            <InputIcon className="pi pi-search" />
            <InputText value={search} placeholder="Search documents" aria-label="Search documents" onChange={(e) => q.set({ q: e.target.value || null })} />
          </IconField>
        </div>

        <DataTable
          className="an-table"
          value={rows}
          dataKey="id"
          rowHover
          emptyMessage={
            <div className="an-empty">
              <PrimeIcon icon="file" />
              <span>No documents here.</span>
            </div>
          }
        >
          <Column
            header="Document"
            body={(d: AdminDocument) => (
              <span className="an-what">
                <span className={`dc-file${d.lead ? " is-lead" : ""}`}>
                  <PrimeIcon icon="file-pdf" />
                </span>
                <span>
                  <b>
                    {d.title}
                    {d.flag ? <Tag value={d.flag} className="dc-flag" icon="pi pi-bookmark" /> : null}
                  </b>
                  <small>{d.meta}</small>
                  <small className="dc-src">{sourceLabel(d)}</small>
                </span>
              </span>
            )}
          />
          <Column
            header={tab === "bld" ? "Buildings" : "Unit · resident"}
            body={(d: AdminDocument) => {
              if (d.group === "bld") return <span className="dc-aud">{buildingsLabel(state, d)}</span>;
              const l = d.leaseId ? sel.lease(state, d.leaseId) : undefined;
              const r = l ? sel.primaryOf(state, l.id) : undefined;
              if (!l || !r) return <span className="muted">—</span>;
              return (
                <button type="button" className="dc-who" onClick={() => router.push(`/admin/residents/${r.id}?tab=documents`)}>
                  <Avatar label={initials(r.fullName)} shape="circle" aria-hidden />
                  <span>
                    <b>{r.fullName}</b>
                    <small>
                      {sel.building(state, l.buildingId)?.name} · {sel.unitLabel(l)}
                    </small>
                  </span>
                </button>
              );
            }}
          />
          <Column header="Updated" body={(d: AdminDocument) => <span className="dc-date">{fmtDate(d.updatedIso)}</span>} />
          <Column
            header="Downloads"
            body={(d: AdminDocument) => (
              <span className="dc-dl">
                <PrimeIcon icon="download" /> {d.downloads}
              </span>
            )}
          />
          <Column
            header="Visible"
            body={(d: AdminDocument) => (
              <span className="dc-vis" title={edit ? (d.visible ? "Residents can see it" : "Hidden from residents") : editTip}>
                <InputSwitch checked={d.visible} disabled={!edit} aria-label={`Visible to residents: ${d.title}`} onChange={() => act("toggleDocumentVisible", d.id)} />
              </span>
            )}
          />
          <Column
            header=""
            style={{ width: 170 }}
            body={(d: AdminDocument) => (
              <span className="an-actions">
                <Button className="an-ib" icon="pi pi-download" rounded text aria-label={`Download ${d.title}`} tooltip="Download" tooltipOptions={{ position: "top" }} onClick={() => openDoc(d)} />
                {d.group === "bld" ? <Button className="an-ib" icon={d.flag ? "pi pi-bookmark-fill" : "pi pi-bookmark"} rounded text aria-label="Flag" {...tip(d.flag ? "Edit flag" : "Add flag")} disabled={!edit} onClick={() => flag(d)} /> : null}
                <Button
                  className="an-ib"
                  icon="pi pi-sync"
                  rounded
                  text
                  aria-label={`Replace ${d.title}`}
                  {...tip("Replace PDF")}
                  disabled={!edit}
                  onClick={() => {
                    replacing.current = d;
                    replaceInput.current?.click();
                  }}
                />
                {d.source === "upload" && !d.auto ? <Button className="an-ib danger" icon="pi pi-trash" rounded text aria-label={`Remove ${d.title}`} {...tip("Remove")} disabled={!edit} onClick={() => remove(d)} /> : null}
              </span>
            )}
          />
        </DataTable>
      </section>

      <input
        ref={replaceInput}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        onChange={(e) => {
          if (replacing.current) replace(replacing.current, e.target.files?.[0]);
          replacing.current = null;
          e.target.value = "";
        }}
      />
      <p className="an-note dc-note">
        <PrimeIcon icon="info-circle" /> Staff downloads don&apos;t change the counter; it moves only from the resident preview (simulated). Sample files are generated demo PDFs.
      </p>
      {uploading ? <UploadDrawer onClose={() => setUploading(false)} defaultAll={profile.buildings === "all"} /> : null}
    </div>
  );
}

/* ---------------- upload drawer ---------------- */

function UploadDrawer({ onClose, defaultAll }: { onClose: () => void; defaultAll: boolean }) {
  const { state, scope, profile, act } = useAdmin();
  const blds = sel.profileBuildings(state, profile).filter((b) => !b.inDevelopment);
  const leases = state.leases.filter((l) => l.status !== "former" && sel.inScope(scope, l.buildingId));
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [f, setF] = useState({ group: "bld" as "bld" | "lease", title: "", meta: "", all: defaultAll, buildings: [] as string[], leaseId: leases[0]?.id ?? "" });
  const set = (patch: Partial<typeof f>) => setF((prev) => ({ ...prev, ...patch }));

  const pick = async (fl: File | undefined) => {
    setError("");
    setFile(null);
    if (!fl) return;
    const err = await checkPdf(fl);
    if (err) setError(err);
    else {
      setFile(fl);
      setF((prev) => (prev.title ? prev : { ...prev, title: fl.name.replace(/\.pdf$/i, "") }));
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

  const leaseOptions = leases.map((l) => ({ value: l.id, label: `${sel.building(state, l.buildingId)?.name} · ${sel.unitLabel(l)} · ${sel.primaryOf(state, l.id)?.fullName ?? ""}` }));

  return (
    <Drawer
      open
      onClose={onClose}
      eyebrow="Documents"
      title="Upload PDF"
      footer={
        <span className="an dc-foot">
          <Button type="button" className="an-btn ghost" label="Cancel" rounded onClick={onClose} />
          <Button type="button" className="an-btn" label={busy ? "Uploading…" : "Upload"} icon="pi pi-upload" rounded loading={busy} disabled={busy} onClick={save} />
        </span>
      }
    >
      <div className="an ae dc-up">
        <label
          className={`dc-drop${drag ? " is-drag" : ""}${file ? " has-file" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            pick(e.dataTransfer.files?.[0]);
          }}
        >
          <input type="file" accept="application/pdf,.pdf" aria-label="PDF file" onChange={(e) => pick(e.target.files?.[0])} />
          <span className="dc-drop-ic">
            <PrimeIcon icon={file ? "file-pdf" : "cloud-upload"} />
          </span>
          {file ? (
            <span>
              <b>{file.name}</b>
              <small>{fmtBytes(file.size)} · basic check passed · click to change</small>
            </span>
          ) : (
            <span>
              <b>Drop a PDF here or click to choose</b>
              <small>PDF only, up to 10 MB</small>
            </span>
          )}
        </label>
        <small className="ae-hint">Checks the PDF type, size and %PDF signature. This is a basic check, not a full validation or virus scan. The file stays in memory only.</small>
        {error ? <Alert tone="err">{error}</Alert> : null}

        <div className="ae-field">
          <span className="ae-label">
            <label>Type</label>
          </span>
          <SelectButton
            className="ae-seg"
            value={f.group}
            options={[
              { label: "Building document", value: "bld" },
              { label: "Private (one unit)", value: "lease" },
            ]}
            allowEmpty={false}
            onChange={(e) => set({ group: e.value as "bld" | "lease" })}
          />
        </div>
        <div className="ae-field">
          <span className="ae-label">
            <label htmlFor="dc-title">Title</label>
            <small>{f.title.length}/90</small>
          </span>
          <InputText id="dc-title" className="ae-input" value={f.title} maxLength={90} onChange={(e) => set({ title: e.target.value })} />
        </div>
        <div className="ae-field">
          <span className="ae-label">
            <label htmlFor="dc-meta">Description</label>
            <small>{f.meta.length}/120</small>
          </span>
          <InputText id="dc-meta" className="ae-input" value={f.meta} maxLength={120} placeholder="Shown under the title in the resident portal" onChange={(e) => set({ meta: e.target.value })} />
        </div>

        {f.group === "bld" ? (
          <>
            {profile.buildings === "all" ? (
              <div className={`ae-switch${f.all ? " is-on" : ""}`}>
                <label htmlFor="dc-all" className="ae-switch-head">
                  <span>
                    <b>All buildings</b>
                    <small>{f.all ? "Every resident can see it" : "Pick the buildings below"}</small>
                  </span>
                  <InputSwitch inputId="dc-all" checked={f.all} onChange={(e) => set({ all: !!e.value })} />
                </label>
              </div>
            ) : null}
            {!f.all ? (
              <div className="ae-field">
                <span className="ae-label">
                  <label>Buildings</label>
                </span>
                <SelectButton
                  className="ae-chips"
                  multiple
                  value={f.buildings}
                  options={blds.map((b) => ({ label: b.name, value: b.id }))}
                  itemTemplate={(o: { label: string; value: string }) => (
                    <span>
                      <PrimeIcon icon={f.buildings.includes(o.value) ? "check" : "plus"} /> {o.label}
                    </span>
                  )}
                  onChange={(e) => set({ buildings: (e.value as string[]) ?? [] })}
                />
              </div>
            ) : null}
          </>
        ) : (
          <div className="ae-field">
            <span className="ae-label">
              <label htmlFor="dc-lease">Lease</label>
            </span>
            <Dropdown inputId="dc-lease" className="ae-dd" panelClassName="xk-dd-panel an-dd-panel" value={f.leaseId} options={leaseOptions} filter filterPlaceholder="Search unit or resident" onChange={(e) => set({ leaseId: e.value as string })} />
          </div>
        )}
      </div>
    </Drawer>
  );
}
