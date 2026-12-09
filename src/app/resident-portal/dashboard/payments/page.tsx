import type { Metadata } from "next";
import { PayNowButton } from "@/components/portal/PayNowButton";
import { Alert, Card, LinkButton, StatusPill } from "@/components/portal/ui";
import { formatDateNY, formatMoneyCents } from "@/lib/clock";
import { requirePortalPage } from "@/lib/portal/data";
import { getPaymentRepository } from "@/lib/payments/repository";
import { getPortalRepository } from "@/lib/portal/repository";

export const metadata: Metadata = {
  title: "Payments",
};

export default async function ResidentDashboardPaymentsPage() {
  const { session, data } = await requirePortalPage();
  const residentId = session.residentId;
  const [keyRequests, payments] = await Promise.all([
    getPortalRepository().listRequests("key", residentId),
    getPaymentRepository().listForResident(residentId),
  ]);

  const paymentByRequestId = new Map(payments.map((p) => [p.requestId, p]));

  // Only unpaid key requests remain in "Pending charges"; paid keys move to card history.
  const pendingKeyRequests = keyRequests.filter((item) => {
    const p = paymentByRequestId.get(item.id);
    if (p) {
      return (
        p.status === "pending_payment" ||
        p.status === "expired" ||
        p.status === "failed"
      );
    }
    return (
      item.lifecycleStatus !== "paid_pending_pickup" &&
      item.lifecycleStatus !== "ready_for_pickup" &&
      item.lifecycleStatus !== "picked_up" &&
      item.lifecycleStatus !== "refunded"
    );
  });

  const pendingTotalCents = pendingKeyRequests.reduce(
    (sum, item) => sum + (item.feeCents ?? 0),
    0
  );

  const cardHistoryPayments = payments.filter(
    (p) =>
      p.status === "paid" ||
      p.status === "captured" ||
      p.status === "authorized" ||
      p.status === "refunded" ||
      p.status === "partially_refunded"
  );

  const rentFormatted = formatMoneyCents(
    data.lease.monthlyRentCents,
    true
  );
  const nextDueMonthDay = formatDateNY(data.lease.nextDueIso, {
    month: "short",
    day: "numeric",
  });
  const nextDueYear = formatDateNY(data.lease.nextDueIso, {
    year: "numeric",
  });

  return (
    <div>
      <div className="rp-phead">
        <div>
          <p className="rp-eyebrow">Account {data.accountNumber}</p>
          <h1 tabIndex={-1}>Payments</h1>
        </div>
      </div>

      <div className="rp-g2" style={{ marginBottom: 20 }}>
        <div className="rp-stat is-dark">
          <p className="rp-lbl">Monthly rent</p>
          <span className="rp-big">{rentFormatted}</span>
          <span className="rp-muted">
            {data.building.unit} · {data.building.name}
          </span>
        </div>

        <div className="rp-stat">
          <p className="rp-lbl">Next rent due</p>
          <span className="rp-big">{nextDueMonthDay}</span>
          <span className="rp-muted">{nextDueYear}</span>
        </div>
      </div>

      {pendingKeyRequests.length > 0 && (
        <Alert
          kind="warn"
          title={`Pending charges: ${formatMoneyCents(pendingTotalCents, true)}`}
        >
          <ul
            style={{
              listStyle: "none",
              margin: "8px 0 0",
              padding: 0,
              display: "grid",
              gap: 8,
            }}
          >
            {pendingKeyRequests.map((item) => (
              <li
                key={item.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  flexWrap: "wrap",
                }}
              >
                <span>
                  <strong>{item.title}</strong> — Payment pending
                </span>
                {item.paymentId && (
                  <PayNowButton requestId={item.id} label="Pay now" />
                )}
              </li>
            ))}
          </ul>
        </Alert>
      )}

      {cardHistoryPayments.length > 0 && (
        <div style={{ marginBottom: 20 }}>
          <Card ariaLabelledBy="rp-card-history-title">
            <p className="rp-lbl">Card payments</p>
            <h2
              className="rp-sec-t"
              id="rp-card-history-title"
              style={{ marginTop: 0 }}
            >
              Portal charges
            </h2>
            <ul className="rp-reqs">
              {cardHistoryPayments.map((p) => {
                const label =
                  p.lineItems.map((li) => li.label).join(" + ") ||
                  (p.purpose === "extra_key"
                    ? "Extra key request"
                    : "Space reservation");
                const cardSuffix = p.cardLast4
                  ? ` · ${p.cardBrand ? `${p.cardBrand.toUpperCase()} ` : ""}•••• ${p.cardLast4}`
                  : "";
                const statusInfo =
                  p.status === "paid" || p.status === "captured"
                    ? { text: "Paid by card", tone: "ok" as const }
                    : p.status === "authorized"
                      ? { text: "Card hold placed", tone: "pend" as const }
                      : p.status === "partially_refunded"
                        ? {
                            text: `Partially refunded (${formatMoneyCents(p.refundedCents, true)})`,
                            tone: "muted" as const,
                          }
                        : { text: "Refunded", tone: "muted" as const };

                return (
                  <li key={p.id}>
                    <span>
                      <b>{label}</b>
                      <small>
                        {formatMoneyCents(p.amountCents, true)}
                        {cardSuffix}
                      </small>
                    </span>
                    <StatusPill tone={statusInfo.tone}>
                      {statusInfo.text}
                    </StatusPill>
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>
      )}

      <Card>
        <p className="rp-muted" style={{ margin: "0 0 18px" }}>
          Pay rent, view receipts or manage your payment methods in ManageGo.
        </p>
        <div className="rp-row">
          <LinkButton
            href={data.buildingTeam.manageGoUrl}
            external
            arrow
          >
            Open ManageGo
          </LinkButton>
        </div>
      </Card>
    </div>
  );
}
