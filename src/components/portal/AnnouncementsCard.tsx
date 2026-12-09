"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { markAnnouncementsReadAction } from "@/lib/portal/actions";
import { PortalIcon } from "@/components/portal/icons/PortalIcons";
import type { PortalIconId } from "@/components/portal/icons/PortalIcons";
import { Card, Dialog } from "@/components/portal/ui";

export interface FeaturedAnnouncement {
  readonly badge: string;
  readonly amount: string;
  readonly amountNoteLine1: string;
  readonly amountNoteLine2: string;
  readonly title: string;
  readonly description: string;
  readonly nextDueLabel: string;
  readonly autopayNote: string;
}

export interface AnnouncementItem {
  readonly id: string;
  readonly icon: PortalIconId;
  readonly category: string;
  readonly title: string;
  readonly description: string;
  readonly dateLabel: string;
  readonly unread: boolean;
}

export interface AnnouncementsCardProps {
  /** Null when no announcement is featured for this building. */
  featured: FeaturedAnnouncement | null;
  items: readonly AnnouncementItem[];
}

export function AnnouncementsCard({
  featured,
  items,
}: AnnouncementsCardProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [, startTransition] = useTransition();
  const router = useRouter();
  const unreadCount = items.filter((item) => item.unread).length;

  const openAll = () => {
    setModalOpen(true);
    const unreadIds = items.filter((item) => item.unread).map((item) => item.id);
    if (unreadIds.length === 0) return;
    // Opening the list marks the items read (ignored in a staff preview).
    startTransition(async () => {
      const res = await markAnnouncementsReadAction(unreadIds);
      if (res.ok) router.refresh();
    });
  };

  return (
    <div style={{ marginTop: 20 }}>
      <Card className="rp-ann-card" ariaLabelledBy="rp-ann-title">
        <span className="rp-att-ic">
          <PortalIcon name="megaphone" size={18} />
        </span>

        <div className="rp-ann-eyebrow">
          <p className="rp-lbl">Announcements</p>
          {unreadCount > 0 && (
            <span
              className="rp-ann-count"
              aria-label={`${unreadCount} unread announcements`}
            >
              {unreadCount}
            </span>
          )}
        </div>

        <div className="rp-ann-head">
          <h2 id="rp-ann-title" className="rp-ann-title">
            From your building team
          </h2>
          <button
            type="button"
            className="rp-link rp-ann-viewall"
            onClick={openAll}
          >
            View all
          </button>
        </div>

        <div className="rp-ann-grid">
          {featured ? (
          <article className="rp-ann-featured" aria-label={featured.badge}>
            <div>
              <span className="rp-ann-pill">{featured.badge}</span>

              <div className="rp-ann-stat">
                <span className="rp-ann-amount">{featured.amount}</span>
                <span className="rp-ann-amount-note">
                  {featured.amountNoteLine1}
                  <br />
                  {featured.amountNoteLine2}
                </span>
              </div>

              <h3 className="rp-ann-feat-title">{featured.title}</h3>
              <p className="rp-ann-feat-desc">{featured.description}</p>
            </div>

            <p className="rp-ann-feat-foot">
              Next due date: <strong>{featured.nextDueLabel}</strong> ·{" "}
              {featured.autopayNote}
            </p>
          </article>
          ) : null}

          <ul className="rp-ann-list">
            {items.map((item) => (
              <li key={item.id} className="rp-ann-item">
                <span className="rp-ann-item-ic">
                  <PortalIcon name={item.icon} size={17} />
                </span>

                <div className="rp-ann-item-body">
                  <p className="rp-ann-item-cat">{item.category}</p>
                  <p className="rp-ann-item-title">
                    <span>{item.title}</span>
                    {item.unread && (
                      <span
                        className="rp-ann-dot"
                        aria-label="Unread"
                        title="Unread"
                      />
                    )}
                  </p>
                  <p className="rp-ann-item-desc">{item.description}</p>
                </div>

                <span className="rp-ann-item-date">{item.dateLabel}</span>
              </li>
            ))}
          </ul>
        </div>
      </Card>

      <Dialog
        open={modalOpen}
        labelledBy="rp-ann-dialog-title"
        onClose={() => setModalOpen(false)}
      >
        <div className="rp-dlg-inner">
          <div className="rp-ann-dialog-head">
            <div>
              <p className="rp-lbl" style={{ marginBottom: 4 }}>
                Announcements
              </p>
              <h2 id="rp-ann-dialog-title">From your building team</h2>
            </div>
            <button
              type="button"
              className="rp-ann-dialog-x"
              aria-label="Close announcements"
              onClick={() => setModalOpen(false)}
            >
              <PortalIcon name="close" size={18} />
            </button>
          </div>

          <div className="rp-ann-dialog-body">
            {featured ? (
            <div className="rp-ann-dialog-policy">
              <span className="rp-ann-pill">{featured.badge}</span>
              <p className="rp-ann-dialog-policy-t">{featured.title}</p>
              <p className="rp-muted" style={{ margin: 0, fontSize: 14 }}>
                {featured.description} Next due date:{" "}
                <strong>{featured.nextDueLabel}</strong> · {featured.autopayNote}
                .
              </p>
            </div>
            ) : null}

            <ul className="rp-ann-list">
              {items.map((item) => (
                <li key={item.id} className="rp-ann-item">
                  <span className="rp-ann-item-ic">
                    <PortalIcon name={item.icon} size={17} />
                  </span>
                  <div className="rp-ann-item-body">
                    <p className="rp-ann-item-cat">{item.category}</p>
                    <p className="rp-ann-item-title">
                      <span>{item.title}</span>
                      {/* If the item is unread, display a dot */}
                      {item.unread && <span className="rp-ann-dot" />}
                    </p>
                    <p className="rp-ann-item-desc">{item.description}</p>
                  </div>
                  <span className="rp-ann-item-date">{item.dateLabel}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
