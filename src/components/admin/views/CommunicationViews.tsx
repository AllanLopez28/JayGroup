"use client";

import { AnnouncementEditorView as AnnouncementEditor } from "@/components/admin/views/AnnouncementEditor";
import { AnnouncementsView as AnnouncementsList } from "@/components/admin/views/AnnouncementsList";
import { Icon, type IconName } from "@/components/admin/icons";
import type { AdminAnnouncement, AnnouncementIcon } from "@/lib/admin/types";

/* ================= documents ================= */

// PrimeReact redesign (list + upload drawer) lives in DocumentsList.tsx.
export { DocumentsView } from "./DocumentsList";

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

// PrimeReact redesign lives in AnnouncementsList.tsx; the resident preview is passed in (no circular import).
export function AnnouncementsView() {
  return <AnnouncementsList Preview={AnnPreview} />;
}

// PrimeReact redesign lives in AnnouncementEditor.tsx; the resident preview is passed in (no circular import).
export function AnnouncementEditorView() {
  return <AnnouncementEditor Preview={AnnPreview} />;
}

/* ================= feedback ================= */

// PrimeReact redesign lives in FeedbackList.tsx.
export { FeedbackView } from "./FeedbackList";
