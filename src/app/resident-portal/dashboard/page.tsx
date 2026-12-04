import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { AnnouncementsCard } from "@/components/portal/AnnouncementsCard";
import { RequestList } from "@/components/portal/RequestList";
import { PortalIcon } from "@/components/portal/icons/PortalIcons";
import { Card, LinkButton } from "@/components/portal/ui";
import { formatDateNY, formatMoneyCents } from "@/lib/clock";
import { portalDemoData } from "@/lib/data/portal-demo";
import { getPortalRepository } from "@/lib/portal/repository";
import { getRenewalRepository } from "@/lib/renewals";
import { renewalStatusSummary } from "@/lib/renewals/rules";

export const metadata: Metadata = {
  title: "Overview",
};

export default async function ResidentDashboardOverviewPage() {
  const [offer, requests] = await Promise.all([
    getRenewalRepository().getOffer(portalDemoData.leaseId),
    getPortalRepository().listRequests(),
  ]);

  const renewal = renewalStatusSummary(offer);
  const nextDueShort = formatDateNY(portalDemoData.lease.nextDueIso, {
    month: "short",
    day: "numeric",
  });
  const nextDueFull = formatDateNY(portalDemoData.lease.nextDueIso);
  const rentFormatted = formatMoneyCents(
    portalDemoData.lease.monthlyRentCents,
    true
  );
  const keyFeeFormatted = formatMoneyCents(
    portalDemoData.keys.feePerKeyCents,
    true
  );

  return (
    <div>
      <section className="rp-hero" aria-labelledby="rp-overview-h1">
        <Image
          src={portalDemoData.building.photoUrl}
          alt={portalDemoData.building.photoAlt}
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
            {portalDemoData.primaryResident.firstName}.
          </h1>

          <div className="rp-chips2">
            <span>{portalDemoData.building.name}</span>
            <span>{portalDemoData.building.unit}</span>
            <span>Lease ends {portalDemoData.lease.currentEndLabel}</span>
            <span className="is-gold">
              Next rent {rentFormatted} · {nextDueShort}
            </span>
          </div>

          <div className="rp-tiles">
            <Link href="/resident-portal/dashboard/payments" className="rp-tile">
              <PortalIcon name="card" size={22} />
              <b>Payments</b>
              <span>Autopay on · next charge {nextDueShort}</span>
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
                {keyFeeFormatted} per key ·{" "}
                {portalDemoData.keys.pickupWindowLabel}
              </span>
            </Link>

            <Link
              href="/resident-portal/dashboard/amenities"
              className="rp-tile"
            >
              <PortalIcon name="calendar" size={22} />
              <b>Book a space</b>
              <span>Rooftop, lounge, game room, fitness</span>
            </Link>
          </div>
        </div>
      </section>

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
            Due {nextDueFull}. Charged automatically from your{" "}
            {portalDemoData.lease.bankLabel}.
          </p>
          <div className="rp-row">
            <span className="rp-dotok">Autopay on</span>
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
        featured={portalDemoData.announcements.featured}
        items={portalDemoData.announcements.items}
      />

      <div style={{ marginTop: 20 }}>
        <Card ariaLabelledBy="rp-req-title">
          <h2 className="rp-sec-t" id="rp-req-title">
            Your requests
          </h2>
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
              href={portalDemoData.buildingTeam.phoneHref}
              className="rp-support-phone"
            >
              {portalDemoData.buildingTeam.phone}
            </a>
            <span className="rp-support-dot" aria-hidden="true">
              ·
            </span>
            <a
              href={portalDemoData.buildingTeam.emailHref}
              className="rp-support-email"
            >
              {portalDemoData.buildingTeam.email}
            </a>
          </div>
        </div>

        <div className="rp-support-actions">
          <LinkButton
            href="/resident-portal/dashboard/documents"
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
