"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { PayNowButton } from "@/components/portal/PayNowButton";
import { PortalIcon } from "@/components/portal/icons/PortalIcons";
import { Alert, Card, Dialog, StatusPill } from "@/components/portal/ui";
import { formatMoneyCents } from "@/lib/clock";
import { refundForCancellation } from "@/lib/payments/refund";
import { guideBookingStarted } from "@/lib/portal/guide-bookings";
import { cancelResidentBookingAction } from "@/lib/portal/actions";
import type { PortalRequestRecord } from "@/lib/portal/repository";

export interface YourBookingsSectionProps {
  bookings: readonly PortalRequestRecord[];
  /** Business date (demo clock), used for the refund preview. */
  nowIso: string;
  todayDateIso: string;
}

function bookingPillTone(
  booking: PortalRequestRecord
): "ok" | "pend" | "err" | "muted" {
  switch (booking.lifecycleStatus) {
    case "approved":
      return "ok";
    case "declined":
    case "payment_not_completed":
      return "err";
    case "cancelled":
      return "muted";
    default:
      return "pend";
  }
}

function isCancellable(booking: PortalRequestRecord): boolean {
  return (
    booking.lifecycleStatus !== "cancelled" &&
    booking.lifecycleStatus !== "declined"
  );
}

function needsPayment(booking: PortalRequestRecord): boolean {
  return (
    Boolean(booking.paymentId) &&
    (booking.lifecycleStatus === "pending_payment" ||
      booking.lifecycleStatus === "payment_not_completed")
  );
}

export function YourBookingsSection({ bookings, todayDateIso, nowIso }: YourBookingsSectionProps) {
  const router = useRouter();
  const [cancelTarget, setCancelTarget] = useState<PortalRequestRecord | null>(
    null
  );
  const [feedback, setFeedback] = useState<{
    kind: "ok" | "err";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  if (bookings.length === 0) {
    return null;
  }

  const computeCancelSummary = (booking: PortalRequestRecord): string => {
    if (!booking.paymentId || booking.feeCents === undefined) {
      return "This reservation has no charge attached. Cancelling will remove your request.";
    }
    if (booking.lifecycleStatus === "pending_approval") {
      return `Your card has not been charged. Cancelling now releases the ${formatMoneyCents(booking.feeCents)} hold immediately.`;
    }
    if (
      booking.lifecycleStatus === "pending_payment" ||
      booking.lifecycleStatus === "payment_not_completed"
    ) {
      return "No payment was completed. Cancelling will close this reservation request.";
    }
    if (
      booking.lifecycleStatus === "approved" &&
      booking.quote &&
      booking.eventDateIso
    ) {
      try {
        const calc = refundForCancellation(
          {
            eventDateIso: booking.eventDateIso,
            totalCents: booking.feeCents,
            freeCancellationDays: booking.quote.freeCancellationDays,
            lateCancellationFeeCents: booking.quote.lateCancellationFeeCents,
          },
          todayDateIso
        );
        if (calc.isFullRefund) {
          if (!calc.freeCancellationDays) return `You will receive a full refund of ${formatMoneyCents(calc.refundCents)}.`;
          return `You are cancelling at least ${calc.freeCancellationDays} days before your event. You will receive a full refund of ${formatMoneyCents(calc.refundCents)}.`;
        }
        return `Because your event is fewer than ${calc.freeCancellationDays} days away, a ${formatMoneyCents(calc.retainedFeeCents)} late cancellation fee applies. You will be refunded ${formatMoneyCents(calc.refundCents)}.`;
      } catch {
        return `Cancelling will refund according to the reservation’s cancellation policy.`;
      }
    }
    return "Are you sure you want to cancel this reservation?";
  };

  const handleConfirmCancel = () => {
    if (!cancelTarget) {
      return;
    }
    const targetId = cancelTarget.id;
    startTransition(async () => {
      const res = await cancelResidentBookingAction(targetId);
      setCancelTarget(null);
      if (res.ok) {
        const refundNote =
          res.refundCents && res.refundCents > 0
            ? ` Refund of ${formatMoneyCents(res.refundCents)} initiated.`
            : "";
        setFeedback({
          kind: "ok",
          text: `Reservation cancelled.${refundNote}`,
        });
        router.refresh();
      } else {
        setFeedback({
          kind: "err",
          text: res.error ?? "We couldn't cancel this reservation.",
        });
      }
    });
  };

  return (
    <div style={{ marginTop: 24 }}>
      <Card ariaLabelledBy="rp-bookings-title">
        <p className="rp-lbl">Reservations</p>
        <h2 className="rp-sec-t" id="rp-bookings-title" style={{ marginTop: 0 }}>
          Your bookings
        </h2>

        {feedback && <Alert kind={feedback.kind === "ok" ? "ok" : "err"} title={feedback.text} />}

        <ul className="rp-reqs">
          {bookings.map((booking) => (
            <li key={booking.id}>
              <span>
                <b>{booking.title}</b>
                <small>{booking.meta}</small>
                {booking.declineReason && (
                  <small style={{ color: "var(--color-danger)" }}>{booking.declineReason}</small>
                )}
              </span>

              <div className="rp-req-right">
                <StatusPill tone={bookingPillTone(booking)}>{booking.status}</StatusPill>

                {!guideBookingStarted(booking, new Date(nowIso)) && (
                  <div className="rp-row" style={{ gap: 8 }}>
                    {needsPayment(booking) && <PayNowButton requestId={booking.id} label="Pay now" />}
                    {isCancellable(booking) && (
                      <button
                        type="button"
                        className="rp-link is-quiet"
                        style={{ fontSize: 13 }}
                        onClick={() => {
                          setFeedback(null);
                          setCancelTarget(booking);
                        }}
                      >
                        Cancel reservation
                      </button>
                    )}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      </Card>

      <Dialog
        open={Boolean(cancelTarget)}
        labelledBy="rp-cancel-booking-title"
        preventClose={isPending}
        onClose={() => setCancelTarget(null)}
      >
        <div className="rp-dlg-inner">
          <div className="rp-ann-dialog-head">
            <div>
              <p className="rp-lbl" style={{ marginBottom: 4 }}>
                Cancel reservation
              </p>
              <h2 id="rp-cancel-booking-title">Cancel this booking?</h2>
            </div>
            <button
              type="button"
              className="rp-ann-dialog-x"
              disabled={isPending}
              aria-label="Close cancel dialog"
              onClick={() => setCancelTarget(null)}
            >
              <PortalIcon name="close" size={18} />
            </button>
          </div>

          {cancelTarget && (
            <>
              <p style={{ margin: "0 0 8px", fontWeight: 700, fontSize: 14.5 }}>{cancelTarget.title}</p>
              <p className="rp-muted" style={{ margin: "0 0 20px", fontSize: 14 }}>
                {computeCancelSummary(cancelTarget)}
              </p>
            </>
          )}

          <div className="rp-row" style={{ justifyContent: "flex-end" }}>
            <button
              type="button"
              className="rp-btn is-ghost is-sm"
              disabled={isPending}
              onClick={() => setCancelTarget(null)}
            >
              Keep reservation
            </button>
            <button
              type="button"
              className="rp-btn is-sm"
              disabled={isPending}
              aria-busy={isPending}
              onClick={handleConfirmCancel}
            >
              {isPending ? "Cancelling…" : "Confirm cancellation"}
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
