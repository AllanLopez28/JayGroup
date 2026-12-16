import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { AnnouncementsCard } from "@/components/portal/AnnouncementsCard";
import { RequestList } from "@/components/portal/RequestList";
import { PortalIcon } from "@/components/portal/icons/PortalIcons";
import { Alert, Card, LinkButton, StatusPill } from "@/components/portal/ui";
import { formatDateNY, formatMoneyCents } from "@/lib/clock";
import { GUIDE_BUILDING, GUIDE_PATH } from "@/lib/data/portal-demo";
import { requirePortalPage } from "@/lib/portal/data";
import { getPortalRepository } from "@/lib/portal/repository";
import { getRenewalRepository } from "@/lib/renewals";
import { renewalStatusSummary } from "@/lib/renewals/rules";

export const metadata: Metadata = {
  title: "Overview",
};

export default async function ResidentDashboardOverviewPage() {
  const { session, data } = await requirePortalPage();
  const [offer, requests] = await Promise.all([
    getRenewalRepository().getOffer(data.leaseId),
    getPortalRepository().listRequests(undefined, session.residentId),
  ]);
  const autopay = data.lease.autopayEnabled ? "Autopay on" : "Autopay off";
  const spaceNames = data.spaces.items.map((s) => s.name.split(" ")[0].toLowerCase());
  const spacesLine = spaceNames.length
    ? spaceNames.map((n, i) => (i === 0 ? n.charAt(0).toUpperCase() + n.slice(1) : n)).join(", ")
    : "No bookable spaces in your building";

  const renewal = renewalStatusSummary(offer);
  const nextDueShort = formatDateNY(data.lease.nextDueIso, {
    month: "short",
    day: "numeric",
  });
  const nextDueFull = formatDateNY(data.lease.nextDueIso);
  const rentFormatted = formatMoneyCents(
    data.lease.monthlyRentCents,
    true
  );
  const keyFeeFormatted = formatMoneyCents(
    data.keys.feePerKeyCents,
    true
  );
  const readyKeys = requests.filter(
    (req) => req.kind === "key" && req.lifecycleStatus === "ready_for_pickup"
  );
  const readyKeysTotalQty = readyKeys.reduce(
    (sum, item) => sum + (item.quantity ?? 1),
    0
  );

  return (
    <div>
      <section className="rp-hero" aria-labelledby="rp-overview-h1">
        <Image
          src={data.building.photoUrl}
          alt={data.building.photoAlt}
          fill
          priority
          sizes="(max-width: 960px) 100vw, 1000px"
          className="object-cover object-[center_30%]"
        />
        <div className="rp-hero-scrim" aria-hidden="true" />
        <div className="rp-hero-content">
          <p className="rp-hero-eyebrow">Resident portal</p>
          <h1 id="rp-overview-h1" tabIndex={-1} className="rp-hero-h1">
            Welcome <em>home,</em>
            <br />
            {data.primaryResident.firstName}.
          </h1>

          <div className="rp-chips2">
            <span>{data.building.name}</span>
            <span>{data.building.unit}</span>
            <span>Lease ends {data.lease.currentEndLabel}</span>
            <span className="is-gold">
              Next rent {rentFormatted} · {nextDueShort}
            </span>
          </div>

          <div className="rp-tiles">
            <Link href="/resident-portal/dashboard/payments" className="rp-tile">
              <PortalIcon name="card" size={22} />
              <b>Payments</b>
              <span>{autopay} · next charge {nextDueShort}</span>
            </Link>

            <Link href="/resident-portal/dashboard/renewal" className="rp-tile">
              <PortalIcon name="renew" size={22} />
              <b>Renew my lease</b>
              <span>{renewal.shortLabel}</span>
            </Link>

            <Link
              href="/resident-portal/dashboard/extra-key"
              className="rp-tile"
            >
              <PortalIcon name="key" size={22} />
              <b>Request a key</b>
              <span>
                {readyKeys.length > 0
                  ? "Ready for pickup at the front desk"
                  : `${keyFeeFormatted} per key${data.keys.types.some((k) => k.unitPriceCents) ? " · Fobs priced separately" : " · " + data.keys.pickupWindowLabel}`}
              </span>
            </Link>

            <Link
              href="/resident-portal/dashboard/amenities"
              className="rp-tile"
            >
              <PortalIcon name="calendar" size={22} />
              <b>Book a space</b>
              <span>{spacesLine}</span>
            </Link>
          </div>
        </div>
      </section>

      {readyKeys.length > 0 && (
        <div style={{ marginTop: 20 }}>
          <Alert
            kind="ok"
            title={
              readyKeysTotalQty > 1
                ? "Your keys are ready for pickup"
                : "Your key is ready for pickup"
            }
          >
            <p style={{ margin: "4px 0 0" }}>
              {readyKeys.map((k) => k.title).join(", ")} — ready at the front
              desk. Stop by during office hours and bring a photo ID.{" "}
              <Link
                href="/resident-portal/dashboard/extra-key"
                className="rp-link"
                style={{ fontSize: "inherit", minHeight: 0, padding: 0 }}
              >
                View key request
              </Link>
            </p>
          </Alert>
        </div>
      )}

      <div className="rp-g2" style={{ marginTop: 20 }}>
        <Card
          className={`rp-att ${renewal.tone ? `is-${renewal.tone}` : ""}`.trim()}
          ariaLabelledBy="rp-att-title"
        >
          <span className="rp-att-ic">
            <PortalIcon name={renewal.icon} size={18} />
          </span>
          <p className="rp-lbl">Lease renewal</p>
          <h3 id="rp-att-title">{renewal.title}</h3>
          <p>{renewal.description}</p>
          <div>
            <LinkButton href="/resident-portal/dashboard/renewal" arrow>
              {renewal.ctaLabel}
            </LinkButton>
          </div>
        </Card>

        <Card className="rp-att" ariaLabelledBy="rp-rent-title">
          <span className="rp-att-ic">
            <PortalIcon name="card" size={20} />
          </span>
          <p className="rp-lbl" id="rp-rent-title">
            Next rent
          </p>
          <span className="rp-big">{rentFormatted}</span>
          <p>
            Due {nextDueFull}.{" "}
            {data.lease.autopayEnabled
              ? `Charged automatically from your ${data.lease.bankLabel}.`
              : "Pay through Manage Go."}
          </p>
          <div className="rp-row">
            <span className="rp-dotok">{autopay}</span>
            <Link
              href="/resident-portal/dashboard/payments"
              className="rp-link"
            >
              Payment history
            </Link>
          </div>
        </Card>
      </div>

      <AnnouncementsCard
        featured={data.announcements.featured}
        items={data.announcements.items}
      />

      <div style={{ marginTop: 20 }}>
        <Card ariaLabelledBy="rp-req-title">
          <div className="rp-req-head">
            <h2 className="rp-sec-t" id="rp-req-title" style={{ margin: 0 }}>
              Your requests
            </h2>
            {readyKeys.length > 0 && (
              <StatusPill tone="ok">
                {readyKeys.length === 1
                  ? "1 key ready for pickup"
                  : `${readyKeys.length} keys ready for pickup`}
              </StatusPill>
            )}
          </div>
          <RequestList requests={requests} />
        </Card>
      </div>

      <footer className="rp-support-bar" aria-label="Resident support">
        <div className="rp-support-info">
          <p className="rp-support-lead">
            For questions about your apartment, rent or the building.
          </p>
          <div className="rp-support-contact">
            <a
              href={data.buildingTeam.phoneHref}
              className="rp-support-phone"
            >
              {data.buildingTeam.phone}
            </a>
            <span className="rp-support-dot" aria-hidden="true">
              ·
            </span>
            <a
              href={data.buildingTeam.emailHref}
              className="rp-support-email"
            >
              {data.buildingTeam.email}
            </a>
          </div>
        </div>

        <div className="rp-support-actions">
          <LinkButton
            href={data.building.id === GUIDE_BUILDING ? GUIDE_PATH : "/resident-portal/dashboard/documents"}
            variant="ghost"
            size="sm"
          >
            House rules &amp; guides
          </LinkButton>
          <Link
            href="/resident-portal/dashboard/feedback"
            className="rp-link"
          >
            Feedback
          </Link>
        </div>
      </footer>
    </div>
  );
}
