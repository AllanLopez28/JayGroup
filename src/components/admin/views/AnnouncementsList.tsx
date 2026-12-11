"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dropdown } from "primereact/dropdown";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { ProgressBar } from "primereact/progressbar";
import { SelectButton } from "primereact/selectbutton";
import { Tag } from "primereact/tag";
import { useAdmin } from "@/components/admin/AdminProvider";
import { useQuery } from "@/components/admin/hooks";
import { PageHead, capTitle } from "@/components/admin/ui";
import { PrimeIcon } from "@/components/ui/PrimeIcon";
import * as sel from "@/lib/admin/selectors";
import { fmtShort } from "@/lib/admin/time";
import type { AdminAnnouncement, AnnouncementIcon } from "@/lib/admin/types";

const ICON: Record<AnnouncementIcon, string> = { drop: "cloud", cal: "calendar", therm: "sun", dollar: "dollar", mega: "megaphone" };

type St = ReturnType<typeof sel.announcementStatus>;
const ST_LABEL: Record<St, string> = { draft: "Draft", scheduled: "Scheduled", published: "Live", expired: "Expired", archived: "Archived" };

const FILTERS: { value: string; label: string; match: St[] }[] = [
  { value: "", label: "All", match: ["draft", "scheduled", "published", "expired", "archived"] },
  { value: "live", label: "Live", match: ["published"] },
  { value: "scheduled", label: "Scheduled", match: ["scheduled"] },
  { value: "draft", label: "Drafts", match: ["draft"] },
  { value: "past", label: "Past", match: ["expired", "archived"] },
];

interface Row {
  a: AdminAnnouncement;
  st: St;
  audience: string;
}

export function AnnouncementsView({ Preview }: { Preview: (p: { items: AdminAnnouncement[] }) => ReactNode }) {
  const { state, scope, can, act, ask } = useAdmin();
  const q = useQuery();
  const router = useRouter();
  const publish = can("publish");
  const search = q.get("q");
  const filter = FILTERS.find((f) => f.value === q.get("status")) ?? FILTERS[0]!;

  const all: Row[] = state.announcements
    .filter((a) => sel.announcementInScope(scope, a))
    .map((a) => ({ a, st: sel.announcementStatus(state, a), audience: sel.audienceLabel(state, a) }));
  const term = search.trim().toLowerCase();
  const rows = all.filter((r) => filter.match.includes(r.st)).filter((r) => !term || [r.a.title, r.a.category, r.audience].some((s) => s.toLowerCase().includes(term)));

  const blds = sel.profileBuildings(state, scope.profile).filter((b) => !b.inDevelopment);
  const previewFor = q.get("preview") || (scope.selected !== "all" ? scope.selected : (blds[0]?.id ?? ""));
  const previewItems = all.filter((r) => r.st === "published" && (r.a.audience.buildings === "all" || r.a.audience.buildings.includes(previewFor))).map((r) => r.a);

  const tip = { tooltipOptions: { position: "top" as const, showOnDisabled: true } };
  const archive = async (a: AdminAnnouncement) => {
    if (await ask({ title: `Archive “${a.title}”?`, body: "It disappears from the resident preview.", confirmLabel: "Archive" })) act("archiveAnnouncement", a.id);
  };

  const filterOptions = FILTERS.map((f) => ({ ...f, n: all.filter((r) => f.match.includes(r.st)).length }));

  return (
    <div className="an">
      <PageHead eyebrow="Communication" title="Announcements" lead="What residents see on the Announcements card of their Overview (preview — the real portal keeps its own content for now).">
        <Button
          className="an-btn"
          label="New announcement"
          icon="pi pi-plus"
          rounded
          disabled={!publish}
          tooltip={capTitle("publish", publish)}
          tooltipOptions={{ position: "bottom", showOnDisabled: true }}
          onMouseEnter={() => router.prefetch("/admin/announcements/new")}
          onClick={() => router.push("/admin/announcements/new")}
        />
      </PageHead>

      <div className="an-layout">
        <section className="an-main" aria-label="Announcements">
          <div className="an-bar">
            <IconField iconPosition="left" className="an-search">
              <InputIcon className="pi pi-search" />
              <InputText value={search} placeholder="Search title, category or audience" aria-label="Search announcements" onChange={(e) => q.set({ q: e.target.value || null })} />
            </IconField>
            <SelectButton
              className="an-filter"
              value={filter.value}
              options={filterOptions}
              optionValue="value"
              allowEmpty={false}
              itemTemplate={(o: (typeof filterOptions)[number]) => (
                <span>
                  {o.label} <em>{o.n}</em>
                </span>
              )}
              onChange={(e) => q.set({ status: (e.value as string) || null })}
            />
          </div>

          <DataTable
            className="an-table"
            value={rows}
            dataKey="a.id"
            rowHover
            emptyMessage={
              <div className="an-empty">
                <PrimeIcon icon="megaphone" />
                <span>No announcements here.</span>
              </div>
            }
          >
            <Column
              header="Announcement"
              body={(r: Row) => (
                <span className="an-what">
                  <span className="an-ic">
                    <PrimeIcon icon={ICON[r.a.icon]} />
                  </span>
                  <span>
                    <b>{r.a.title}</b>
                    <small>
                      {r.a.category} · {r.audience}
                    </small>
                    {r.a.featured || r.a.sendEmail ? (
                      <span className="an-flags">
                        {r.a.featured ? (
                          <span>
                            <PrimeIcon icon="star-fill" /> Featured
                          </span>
                        ) : null}
                        {r.a.sendEmail ? (
                          <span>
                            <PrimeIcon icon="envelope" /> E-mail
                          </span>
                        ) : null}
                      </span>
                    ) : null}
                  </span>
                </span>
              )}
            />
            <Column
              header="Status"
              body={(r: Row) => (
                <Tag value={ST_LABEL[r.st]} className={`an-st s-${r.st}`} title={r.st === "published" ? "Showing to residents now" : undefined} />
              )}
            />
            <Column
              header="Runs"
              body={(r: Row) => (
                <span className="an-dates">
                  {fmtShort(r.a.publishIso)}
                  <PrimeIcon icon="arrow-right" />
                  {r.a.expireIso ? fmtShort(r.a.expireIso) : "No end"}
                </span>
              )}
            />
            <Column
              header="Read"
              body={(r: Row) =>
                r.st === "published" ? (
                  <span className="an-read">
                    <ProgressBar value={r.a.readPct} showValue={false} aria-label={`${r.a.readPct}% read`} />
                    <b>{r.a.readPct}%</b>
                  </span>
                ) : (
                  <span className="muted">—</span>
                )
              }
            />
            <Column
              header=""
              style={{ width: 132 }}
              body={(r: Row) => (
                <span className="an-actions">
                  {r.st === "draft" || r.st === "scheduled" ? (
                    <Button className="an-ib" icon="pi pi-send" rounded text aria-label="Publish now" tooltip={publish ? "Publish now" : capTitle("publish", publish)} {...tip} disabled={!publish} onClick={() => act("publishAnnouncementNow", r.a.id)} />
                  ) : null}
                  {r.st !== "archived" ? (
                    <Button className="an-ib" icon="pi pi-pencil" rounded text aria-label="Edit" tooltip={publish ? "Edit" : capTitle("publish", publish)} {...tip} disabled={!publish} onClick={() => router.push(`/admin/announcements/new?id=${r.a.id}`)} />
                  ) : null}
                  {r.st === "published" || r.st === "expired" ? (
                    <Button className="an-ib" icon="pi pi-inbox" rounded text aria-label="Archive" tooltip={publish ? "Archive" : capTitle("publish", publish)} {...tip} disabled={!publish} onClick={() => archive(r.a)} />
                  ) : null}
                </span>
              )}
            />
          </DataTable>
        </section>

        <aside className="an-side" aria-label="Live preview">
          <div className="an-side-head">
            <span>
              <PrimeIcon icon="eye" /> Resident preview
            </span>
            <Dropdown
              className="an-dd"
              panelClassName="xk-dd-panel an-dd-panel"
              value={previewFor}
              options={blds.map((b) => ({ label: b.name, value: b.id }))}
              onChange={(e) => q.set({ preview: e.value as string })}
              aria-label="Preview building"
            />
          </div>
          <Preview items={previewItems} />
          <p className="an-note">Floor-targeted items show here for every floor; the resident file preview applies the floor range.</p>
        </aside>
      </div>
    </div>
  );
}
