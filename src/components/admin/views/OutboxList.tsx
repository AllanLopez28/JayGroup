"use client";

import { Button } from "primereact/button";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { SelectButton } from "primereact/selectbutton";
import { Tag } from "primereact/tag";
import { useAdmin } from "@/components/admin/AdminProvider";
import { useQuery } from "@/components/admin/hooks";
import { PageHead, capTitle } from "@/components/admin/ui";
import { PrimeIcon } from "@/components/ui/PrimeIcon";
import { fmtStamp } from "@/lib/admin/time";
import type { AdminMessage, OutboxStatus } from "@/lib/admin/types";

const SOURCE_ICON: Record<string, string> = { Renewal: "refresh", Key: "key", Rent: "dollar", Announcement: "megaphone", Invite: "user-plus", Booking: "calendar", Feedback: "comments", Document: "file" };
const ST_LABEL: Record<OutboxStatus, string> = { failed: "Failed", queued: "Queued", not_sent: "Not sent" };
const FILTERS = [
  { value: "all", label: "All" },
  { value: "failed", label: "Failed" },
  { value: "not_sent", label: "Not sent" },
  { value: "queued", label: "Queued" },
] as const;

const noAddress = (m: AdminMessage) => !m.to.includes("@") && !m.to.startsWith("All ");

export function OutboxView() {
  const { state, can, act } = useAdmin();
  const q = useQuery();
  const edit = can("edit");
  const filter = q.get("status", "all");
  const search = q.get("q");
  const term = search.trim().toLowerCase();
  const all = state.outbox;
  const rows = all.filter((m) => filter === "all" || m.status === filter).filter((m) => !term || [m.subject, m.to, m.source, m.id].some((s) => s.toLowerCase().includes(term)));
  const open = rows.find((m) => m.id === q.get("open")) ?? rows[0];
  const failed = all.filter((m) => m.status === "failed").length;

  const options = FILTERS.map((f) => ({ ...f, n: f.value === "all" ? all.length : all.filter((m) => m.status === f.value).length })).filter((f) => f.value === "all" || f.n > 0 || f.value === filter);

  return (
    <div className="an ob">
      <PageHead eyebrow="System" title="Outbox" lead="Every e-mail and notification the panel would send. In this demo nothing leaves the browser: “sent” means simulated." />

      {failed ? (
        <div className="ob-alert" role="status">
          <PrimeIcon icon="exclamation-circle" />
          <span>
            <b>
              {failed} message{failed === 1 ? "" : "s"} failed
            </b>{" "}
            · usually a resident with no e-mail on file. Fix the address, then resend.
          </span>
          {filter !== "failed" ? <Button className="an-btn ghost" label="Show failed" rounded size="small" onClick={() => q.set({ status: "failed", open: null })} /> : null}
        </div>
      ) : null}

      <div className="ob-layout">
        <section className="an-main ob-list" aria-label="Messages">
          <div className="an-bar">
            <SelectButton
              className="an-filter"
              value={filter}
              options={options}
              optionValue="value"
              allowEmpty={false}
              itemTemplate={(o: (typeof options)[number]) => (
                <span>
                  {o.label} <em>{o.n}</em>
                </span>
              )}
              onChange={(e) => q.set({ status: e.value === "all" ? null : (e.value as string), open: null })}
            />
            <IconField iconPosition="left" className="an-search">
              <InputIcon className="pi pi-search" />
              <InputText value={search} placeholder="Search subject or recipient" aria-label="Search outbox" onChange={(e) => q.set({ q: e.target.value || null, open: null })} />
            </IconField>
          </div>
          {rows.length ? (
            <ul className="ob-items">
              {rows.map((m) => (
                <li key={m.id}>
                  <button type="button" className={`ob-item${m === open ? " is-on" : ""}${m.status === "failed" ? " is-failed" : ""}`} aria-current={m === open ? "true" : undefined} onClick={() => q.set({ open: m.id })}>
                    <span className="ob-ic">
                      <PrimeIcon icon={SOURCE_ICON[m.source] ?? "envelope"} />
                    </span>
                    <span className="ob-item-t">
                      <b>{m.subject}</b>
                      <small className={noAddress(m) ? "is-missing" : undefined}>{m.to}</small>
                    </span>
                    <span className="ob-item-m">
                      <small>{fmtStamp(m.createdIso)}</small>
                      {m.status !== "not_sent" && m.status !== filter ? <Tag value={ST_LABEL[m.status]} className={`ob-st s-${m.status}`} /> : null}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="an-empty">
              <PrimeIcon icon="inbox" />
              <span>{all.length ? "No messages match." : "Nothing sent yet."}</span>
            </div>
          )}
        </section>

        <section className="an-main ob-read" aria-label="Message">
          {open ? (
            <>
              <header className="ob-head">
                <span className="ob-src">
                  <PrimeIcon icon={SOURCE_ICON[open.source] ?? "envelope"} /> {open.source} · {open.id}
                </span>
                <h2>{open.subject}</h2>
                <dl className="ob-meta">
                  <div>
                    <dt>To</dt>
                    <dd className={noAddress(open) ? "is-missing" : undefined}>{open.to}</dd>
                  </div>
                  <div>
                    <dt>Created</dt>
                    <dd>{fmtStamp(open.createdIso)}</dd>
                  </div>
                  <div>
                    <dt>Status</dt>
                    <dd>
                      <Tag value={open.status === "not_sent" ? "Not sent · e-mail off" : ST_LABEL[open.status]} className={`ob-st s-${open.status}`} />
                    </dd>
                  </div>
                  <div>
                    <dt>Attempts</dt>
                    <dd>{open.attempts}</dd>
                  </div>
                </dl>
                {open.status === "failed" ? (
                  <div className="ob-actions">
                    <Button className="an-btn" label="Resend" icon="pi pi-send" rounded disabled={!edit} tooltip={capTitle("edit", edit)} tooltipOptions={{ position: "top", showOnDisabled: true }} onClick={() => act("resendMessage", open.id)} />
                  </div>
                ) : null}
              </header>
              <pre className="ob-body">{open.body}</pre>
              <p className="an-note ob-note">
                <PrimeIcon icon="info-circle" /> Simulated message. No e-mail provider is connected.
              </p>
            </>
          ) : (
            <div className="an-empty">
              <PrimeIcon icon="envelope" />
              <span>Select a message to read it.</span>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
