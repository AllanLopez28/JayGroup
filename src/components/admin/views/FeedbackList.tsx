"use client";

import { useRouter } from "next/navigation";
import { Avatar } from "primereact/avatar";
import { Button } from "primereact/button";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { ProgressBar } from "primereact/progressbar";
import { Rating } from "primereact/rating";
import { SelectButton } from "primereact/selectbutton";
import { Tag } from "primereact/tag";
import { useAdmin } from "@/components/admin/AdminProvider";
import { useQuery } from "@/components/admin/hooks";
import { PageHead, capTitle } from "@/components/admin/ui";
import { PrimeIcon } from "@/components/ui/PrimeIcon";
import * as sel from "@/lib/admin/selectors";
import { fmtShort, fmtStamp } from "@/lib/admin/time";
import type { AdminFeedback, FeedbackStatus } from "@/lib/admin/types";

const FILTERS: { value: string; label: string; match: FeedbackStatus[] }[] = [
  { value: "open", label: "Open", match: ["new", "in_review"] },
  { value: "new", label: "New", match: ["new"] },
  { value: "resolved", label: "Resolved", match: ["resolved"] },
  { value: "archived", label: "Archived", match: ["archived"] },
  { value: "all", label: "All", match: ["new", "in_review", "resolved", "archived"] },
];
const ST_LABEL: Record<FeedbackStatus, string> = { new: "New", in_review: "In review", resolved: "Resolved", archived: "Archived" };

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

function Stars({ value }: { value: number }) {
  return <Rating value={value} readOnly cancel={false} onIcon="pi pi-star-fill" offIcon="pi pi-star" className="fb-stars" aria-label={`${value} of 5 stars`} />;
}

export function FeedbackView() {
  const { state, scope, can, act, ask } = useAdmin();
  const q = useQuery();
  const router = useRouter();
  const edit = can("edit");
  const editTip = capTitle("edit", edit);
  const openId = q.get("open");
  const topic = q.get("topic");
  const search = q.get("q");
  const filter = FILTERS.find((f) => f.value === q.get("status", "open")) ?? FILTERS[0]!;

  const fs = sel.visibleFeedback(state, scope);
  const term = search.trim().toLowerCase();
  const shown = fs
    .filter((f) => filter.match.includes(f.status))
    .filter((f) => !topic || f.topic === topic)
    .filter((f) => !term || [f.message, f.topic, f.id].some((s) => s.toLowerCase().includes(term)))
    .sort((a, z) => z.createdIso.localeCompare(a.createdIso));

  const avg = fs.length ? fs.reduce((a, f) => a + f.rating, 0) / fs.length : 0;
  const unread = fs.filter((f) => f.status === "new").length;
  const topics = Object.entries(
    fs.reduce<Record<string, number>>((acc, f) => {
      acc[f.topic] = (acc[f.topic] ?? 0) + 1;
      return acc;
    }, {}),
  ).sort((a, b) => b[1] - a[1]);
  const maxTopic = Math.max(1, ...topics.map(([, n]) => n));
  const byStars = [5, 4, 3, 2, 1].map((s) => ({ s, n: fs.filter((f) => f.rating === s).length }));

  const set = (id: string, st: FeedbackStatus) => act("setFeedbackStatus", id, st);
  const reply = async (id: string) => {
    const text = await ask({ title: "Reply to resident", body: "Added to the Outbox (simulated) and to this thread.", input: { label: "Reply", required: true, multiline: true }, confirmLabel: "Send reply" });
    if (text) act("replyFeedback", id, text);
  };

  const filterOptions = FILTERS.map((f) => ({ ...f, n: fs.filter((x) => f.match.includes(x.status)).length }));
  const btn = (label: string, icon: string, onClick: () => void, kind = "") => (
    <Button className={`fb-act ${kind}`} label={label} icon={`pi pi-${icon}`} size="small" rounded text disabled={!edit} tooltip={edit ? undefined : editTip} tooltipOptions={{ showOnDisabled: true, position: "top" }} onClick={onClick} />
  );

  const item = (f: AdminFeedback) => {
    const anon = f.sender.kind === "anonymous";
    const ctx = f.sender.kind === "resident" ? sel.residentContext(state, f.sender.residentId) : null;
    const bName = sel.building(state, f.buildingId)?.name ?? "";
    return (
      <article key={f.id} className={`fb-item s-${f.status}${openId === f.id ? " is-open" : ""}`}>
        {anon ? <Avatar icon="pi pi-shield" shape="circle" className="is-anon" aria-hidden /> : <Avatar label={initials(ctx?.resident.fullName ?? "?")} shape="circle" aria-hidden />}
        <div className="fb-body">
          <header className="fb-head">
            <span className="fb-who">
              {anon ? (
                <b>Anonymous</b>
              ) : ctx ? (
                <button type="button" className="fb-link" onClick={() => router.push(`/admin/residents/${ctx.resident.id}?tab=feedback`)}>
                  {ctx.resident.fullName}
                </button>
              ) : null}
              <small>{anon ? `${bName} · no sender on record` : ctx ? `${ctx.building.name} · ${ctx.unit}` : bName}</small>
            </span>
            <span className="fb-meta">
              <Tag value={ST_LABEL[f.status]} className={`fb-st s-${f.status}`} />
              <small>
                {fmtShort(f.createdIso)} · {f.id}
              </small>
            </span>
          </header>
          <div className="fb-rate">
            <Stars value={f.rating} />
            <span className="fb-topic">{f.topic}</span>
          </div>
          <p className="fb-msg">{f.message}</p>
          {f.replies.map((r, i) => (
            <div key={i} className="fb-reply">
              <PrimeIcon icon="reply" />
              <div>
                <small>
                  <b>{r.by}</b> · {fmtStamp(r.atIso)}
                </small>
                <p>{r.text}</p>
              </div>
            </div>
          ))}
          <footer className="fb-actions">
            {f.status === "new" ? btn("Mark in review", "eye", () => set(f.id, "in_review")) : null}
            {f.status !== "resolved" && f.status !== "archived" ? btn("Resolve", "check", () => set(f.id, "resolved"), "primary") : null}
            {!anon && f.status !== "archived" ? btn("Reply", "reply", () => reply(f.id)) : null}
            {f.status !== "archived" ? btn("Archive", "inbox", () => set(f.id, "archived")) : btn("Reopen", "replay", () => set(f.id, "in_review"))}
          </footer>
        </div>
      </article>
    );
  };

  return (
    <div className="an fb">
      <PageHead eyebrow="Communication" title="Feedback" lead="What residents send from Feedback. Anonymous messages never show who sent them, not even to admins: the demo stores no sender for them." />

      <div className="an-layout fb-layout">
        <section className="an-main" aria-label="Feedback messages">
          <div className="an-bar">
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
              onChange={(e) => q.set({ status: e.value === "open" ? null : (e.value as string) })}
            />
            <IconField iconPosition="left" className="an-search">
              <InputIcon className="pi pi-search" />
              <InputText value={search} placeholder="Search messages" aria-label="Search feedback" onChange={(e) => q.set({ q: e.target.value || null })} />
            </IconField>
          </div>
          {topic ? (
            <div className="fb-chip-row">
              <span className="fb-chip">
                Topic: <b>{topic}</b>
                <button type="button" aria-label="Clear topic filter" onClick={() => q.set({ topic: null })}>
                  <PrimeIcon icon="times" />
                </button>
              </span>
            </div>
          ) : null}
          <div className="fb-list">
            {shown.length ? (
              shown.map(item)
            ) : (
              <div className="an-empty">
                <PrimeIcon icon="comments" />
                <span>Nothing here.</span>
              </div>
            )}
          </div>
          {scope.profile.role === "staff" ? <p className="an-note fb-staff">Front-desk profiles don&apos;t see anonymous messages.</p> : null}
        </section>

        <aside className="an-side fb-side" aria-label="Summary">
          <section className="fb-card">
            <span className="fb-k">Average rating</span>
            <div className="fb-avg">
              <b>{fs.length ? avg.toFixed(1) : "—"}</b>
              <span>
                <Stars value={Math.round(avg)} />
                <small>
                  {fs.length} message{fs.length === 1 ? "" : "s"} · {unread} unread
                </small>
              </span>
            </div>
            <ul className="fb-dist" aria-label="Ratings breakdown">
              {byStars.map(({ s, n }) => (
                <li key={s}>
                  <span>
                    {s} <PrimeIcon icon="star-fill" />
                  </span>
                  <ProgressBar value={fs.length ? (n / fs.length) * 100 : 0} showValue={false} />
                  <b>{n}</b>
                </li>
              ))}
            </ul>
          </section>
          <section className="fb-card">
            <span className="fb-k">By topic</span>
            <ul className="fb-topics">
              {topics.map(([t, n]) => (
                <li key={t}>
                  <button type="button" className={topic === t ? "is-on" : undefined} aria-pressed={topic === t} onClick={() => q.set({ topic: topic === t ? null : t })}>
                    <span>{t}</span>
                    <ProgressBar value={(n / maxTopic) * 100} showValue={false} />
                    <b>{n}</b>
                  </button>
                </li>
              ))}
            </ul>
            <small className="fb-hint">Click a topic to filter the messages.</small>
          </section>
        </aside>
      </div>
    </div>
  );
}
