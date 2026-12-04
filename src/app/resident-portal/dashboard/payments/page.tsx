import type { Metadata } from "next";
import { Alert, Card, LinkButton } from "@/components/portal/ui";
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

      <div className="rp-g2" style={{ marginBottom: 20 }}>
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
          <span className="rp-muted">{nextDueYear}</span>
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
        <p className="rp-muted" style={{ margin: "0 0 18px" }}>
          Pay rent, view receipts or manage your payment methods in ManageGo.
        </p>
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
