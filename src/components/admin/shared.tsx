"use client";

// Pieces shared by several views: document download, resident preview, request labels.

import { useAdmin } from "@/components/admin/AdminProvider";
import { Icon } from "@/components/admin/icons";
import { Alert, Drawer } from "@/components/admin/ui";
import { recordDocumentDownload } from "@/lib/admin/commands";
import { openBlob, samplePdf, uploadedFile } from "@/lib/admin/files";
import * as sel from "@/lib/admin/selectors";
import { fmtDate, fmtHour, fmtShort } from "@/lib/admin/time";
import type { AdminDocument } from "@/lib/admin/types";

/** Opens a document: the real public PDF, the in-memory upload, or a generated DEMO PDF. */
export function useOpenDocument() {
  const { toast, act } = useAdmin();
  return (doc: AdminDocument, asResident = false) => {
    if (doc.source === "public" && doc.publicHref) {
      window.open(doc.publicHref, "_blank", "noopener");
    } else if (doc.source === "upload") {
      const blob = uploadedFile(doc.id);
      if (!blob) {
        toast("This upload only lived in memory and was lost on reload. Upload it again.", "err");
        return;
      }
      openBlob(blob);
    } else {
      openBlob(samplePdf(doc.title, [doc.meta, `Updated ${fmtDate(doc.updatedIso)} · v${doc.version}`]));
    }
    if (asResident) act((s, c) => recordDocumentDownload(s, c, doc.id), { quiet: true });
  };
}

/**
 * "View as resident": an EXAMPLE of what this resident would see, built from the panel's
 * demo data. It does not impersonate anyone and does not touch the jg_session cookie.
 */
export function ResidentPreviewDrawer({ residentId, open, onClose }: { residentId: string; open: boolean; onClose: () => void }) {
  const { state } = useAdmin();
  const openDoc = useOpenDocument();
  const p = open ? sel.residentPreview(state, residentId) : null;
  return (
    <Drawer open={open} onClose={onClose} eyebrow="Example view · not the real portal" title={p ? `${p.resident.fullName.split(" ")[0]}'s portal` : "Resident preview"}>
      {p ? (
        <>
          <Alert tone="warn" title="Preview only">
            Built from this panel&apos;s demo data. It does not sign you in as the resident, does not change their session and is not connected to the real resident portal.
          </Alert>
          <div className="rprev">
            <h3>{p.building.name} · Unit {p.unit}</h3>
            <div className={`alert ${p.balance ? "err" : "ok"}`}>
              <Icon name={p.balance ? "clock" : "check"} />
              <span>
                <b>{p.balance ? `Balance due ${sel.money(p.balance)}` : `Next rent ${sel.money(p.lease.rentCents)}`}</b>
                {p.balance
                  ? p.overdue
                    ? `Past the ${state.policies.lateFeeGraceDays}-day grace period`
                    : "Pay before the grace period ends"
                  : `Due ${fmtDate(p.nextDue)}${p.lease.autopay ? " · charged automatically" : ""}`}
              </span>
            </div>
            {p.renewalLabel ? (
              <div className="alert info">
                <Icon name="renew" />
                <span>
                  <b>Lease renewal</b>
                  {p.renewalLabel}
                </span>
              </div>
            ) : null}
          </div>
          <div className="rprev">
            <h3>Announcements ({p.announcements.length})</h3>
            {p.announcements.length ? p.announcements.map((a) => (
              <div className="ln" key={a.id}>
                <span>{a.featured ? "★ " : ""}{a.title}</span>
                <span className="muted">{a.dateLabel}</span>
              </div>
            )) : <span className="muted">None</span>}
          </div>
          <div className="rprev">
            <h3>Requests</h3>
            {p.bookings.map(({ booking, label }) => (
              <div className="ln" key={booking.id}>
                <span>{sel.space(state, booking.spaceId)?.name} · {fmtShort(booking.dateIso)} · {fmtHour(booking.startHour)}</span>
                <span className="muted">{label}</span>
              </div>
            ))}
            {p.keys.map(({ key, label }) => (
              <div className="ln" key={key.id}>
                <span>{key.quantity} × {key.keyType}</span>
                <span className="muted">{label}</span>
              </div>
            ))}
            {!p.bookings.length && !p.keys.length ? <span className="muted">No requests</span> : null}
          </div>
          <div className="rprev">
            <h3>Documents ({p.documents.length})</h3>
            {p.documents.map((d) => (
              <div className="ln" key={d.id}>
                <span>{d.title}</span>
                <button type="button" className="link" onClick={() => openDoc(d, true)}>Download</button>
              </div>
            ))}
            <span className="note">Downloads here count as resident downloads (simulated).</span>
          </div>
        </>
      ) : null}
    </Drawer>
  );
}
