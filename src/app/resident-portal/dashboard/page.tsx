import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Card, LinkButton } from "@/components/portal/ui";
import { PortalIcon } from "@/components/sections/resident-portal/dashboard/PortalIcon";
import { RequestList } from "@/components/portal/RequestList";
import { getPortalContext } from "@/lib/portal/context";
import { portalPaths, portalCopy, portalForms } from "@/lib/data/portal";
import { formatDate, formatMoney } from "@/lib/renewals/clock";
import { renewalStatusSummary } from "@/lib/renewals/rules";
import type { PortalIconName } from "@/lib/types";

export const metadata: Metadata = {
  title: { absolute: "Overview · Resident Portal · The Jay Group" },
};

export default async function OverviewPage() {
  const { resident, building, offer, requests } = await getPortalContext();
  const summary = renewalStatusSummary(offer);
  const tiles: { href: string; title: string; status: string; icon: PortalIconName }[] = [
    { href: portalPaths.payments, title: "Payments", icon: "payments", status: "Autopay on · next charge " + formatDate(resident.nextDue, { month: "short", day: "numeric" }) },
    { href: portalPaths.renewal, title: "Renew my lease", icon: "renewal", status: summary.short },
    { href: portalPaths.keys, title: "Request a key", icon: "key", status: formatMoney(portalForms.keyFeeCents, true) + " per key · " + portalForms.keyReady },
    { href: portalPaths.amenities, title: "Book a space", icon: "amenities", status: "Rooftop, lounge, game room, fitness" },
  ];

  return (
    <div className="p-stack">
      <section className="p-overview-hero" aria-labelledby="overview-title">
        <Image src={building.image.src} alt={building.image.alt} fill sizes="(max-width:960px) 100vw, (max-width:1528px) 80vw, 1192px" priority />
        <p className="p-eyebrow">Resident portal</p>
        <h1 id="overview-title" tabIndex={-1}>Welcome <em>home,</em><br />{resident.firstName}.</h1>
        <div className="p-home-chips">
          <span>{building.name}</span><span>{resident.unit}</span>
          <span>Lease ends {formatDate(resident.leaseEnd)}</span>
          <span className="p-rent-chip">Next rent {formatMoney(resident.rentCents, true)} · {formatDate(resident.nextDue, { month: "short", day: "numeric" })}</span>
        </div>
        <div className="p-tiles">
          {tiles.map(tile => (
            <Link href={tile.href} key={tile.href}>
              <PortalIcon name={tile.icon} size={21} />
              <strong>{tile.title}</strong><small>{tile.status}</small>
            </Link>
          ))}
        </div>
      </section>
      <div className="p-two">
        <Card className={"p-overview-card p-renewal-summary p-summary-" + summary.tone}>
          <span className="p-card-icon"><PortalIcon name={summary.icon} size={20} /></span>
          <p className="p-label">Lease renewal</p>
          <h2>{summary.title}</h2><p className="p-muted">{summary.description}</p>
          <LinkButton href={portalPaths.renewal} arrow>{summary.cta}</LinkButton>
        </Card>
        <Card className="p-overview-card">
          <span className="p-card-icon"><PortalIcon name="payments" size={20} /></span>
          <p className="p-label">Next rent</p>
          <strong className="p-large">{formatMoney(resident.rentCents, true)}</strong>
          <p className="p-muted">Due {formatDate(resident.nextDue)}. Charged automatically from your {resident.bank}.</p>
          <div className="p-row"><span className="p-autopay">Autopay on</span><Link href={portalPaths.payments}>Payment history</Link></div>
        </Card>
      </div>
      <div className="p-two">
        <Card className="p-overview-card"><h2>Your requests</h2><RequestList requests={requests} description={portalCopy.emptyRequests} /></Card>
        <Card className="p-overview-card">
          <h2>Building team</h2><p className="p-muted">For questions about your apartment, rent or the building.</p>
          <p><a href={building.manager.phoneHref}>{building.manager.phone}</a><br /><a href={"mailto:" + building.manager.email}>{building.manager.email}</a></p>
          <div className="p-row"><LinkButton href={portalPaths.documents} ghost>House rules &amp; guides</LinkButton><Link href={portalPaths.feedback}>Share feedback</Link></div>
        </Card>
      </div>
    </div>
  );
}
