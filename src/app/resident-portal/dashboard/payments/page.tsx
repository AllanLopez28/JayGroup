import type { Metadata } from "next";
import { PortalIcon } from "@/components/portal/icons/PortalIcons";
import { Alert, Card, LinkButton, StatusPill } from "@/components/portal/ui";
import { formatDateNY, formatMoneyCents } from "@/lib/clock";
import { portalDemoData } from "@/lib/data/portal-demo";
import { getPortalRepository } from "@/lib/portal/repository";

export const metadata: Metadata = {
  title: "Payments",
};

export default async function ResidentDashboardPaymentsPage() {
  const keyRequests = await getPortalRepository().listRequests("key");
  const pendingTotalCents = keyRequests.reduce(
    (sum, item) => sum + (item.feeCents ?? 0),
    0
  );

  const rentFormatted = formatMoneyCents(
    portalDemoData.lease.monthlyRentCents,
    true
  );
  const nextDueMonthDay = formatDateNY(portalDemoData.lease.nextDueIso, {
    month: "short",
    day: "numeric",
  });
  const nextDueYear = formatDateNY(portalDemoData.lease.nextDueIso, {
    year: "numeric",
  });

  return (
    <div>
      <div className="rp-phead">
        <div>
          <p className="rp-eyebrow">Account {portalDemoData.accountNumber}</p>
          <h1 tabIndex={-1}>Payments</h1>
        </div>
      </div>

      <div className="rp-stats">
        <div className="rp-stat is-dark">
          <p className="rp-lbl">Monthly rent</p>
          <span className="rp-big">{rentFormatted}</span>
          <span className="rp-muted">
            {portalDemoData.building.unit} · {portalDemoData.building.name}
          </span>
        </div>

        <div className="rp-stat">
          <p className="rp-lbl">Next rent due</p>
          <span className="rp-big">{nextDueMonthDay}</span>
          <span className="rp-muted">
            {nextDueYear} · charged automatically
          </span>
        </div>

        <div className="rp-stat">
          <p className="rp-lbl">Autopay</p>
          <span className="rp-big text-success">On</span>
          <span className="rp-muted">
            From your {portalDemoData.lease.bankLabel}
          </span>
        </div>
      </div>

      {keyRequests.length > 0 && (
        <Alert
          kind="warn"
          title={`Pending charges: ${formatMoneyCents(pendingTotalCents, true)}`}
        >
          {keyRequests.map((item) => item.title).join(", ")}. Added to your next
          rent statement.
        </Alert>
      )}

      <Card>
        <div
          className="rp-row"
          style={{ justifyContent: "space-between", marginBottom: 6 }}
        >
          <h2 className="rp-sec-t" style={{ margin: 0 }}>
            Payment history
          </h2>
          <span className="rp-muted" style={{ fontSize: 13.5 }}>
            Last {portalDemoData.paymentHistory.length} months
          </span>
        </div>

        <table className="rp-tbl">
          <thead>
            <tr>
              <th>Date</th>
              <th>Description</th>
              <th className="is-num">Amount</th>
              <th>Status</th>
              <th className="is-num">Receipt</th>
            </tr>
          </thead>
          <tbody>
            {portalDemoData.paymentHistory.map((row) => (
              <tr key={row.id}>
                <td>{formatDateNY(row.dateIso)}</td>
                <td>{row.description}</td>
                <td className="is-num">
                  <b>{formatMoneyCents(row.amountCents, true)}</b>
                </td>
                <td>
                  <StatusPill tone="ok">{row.status}</StatusPill>
                </td>
                <td className="is-num">
                  <a
                    href={`/resident-portal/dashboard/documents/receipt/${row.id}`}
                    className="rp-rc"
                    aria-label={`Download receipt for ${row.description}`}
                  >
                    <PortalIcon name="download" size={15} />
                    <span>Receipt</span>
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="rp-note">
          <b>Autopay is on</b>, so there&apos;s nothing to pay by hand. To make
          a one-time payment or change your bank account, use ManageGo.
        </div>

        <div className="rp-row">
          <LinkButton
            href={portalDemoData.buildingTeam.manageGoUrl}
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
