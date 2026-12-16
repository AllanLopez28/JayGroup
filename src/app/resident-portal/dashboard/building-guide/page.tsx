import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LinkButton } from "@/components/portal/ui";
import { PrimeIcon } from "@/components/ui/PrimeIcon";
import { GUIDE_BUILDING } from "@/lib/data/portal-demo";
import { formatMoneyCents } from "@/lib/clock";
import { FLEET_FOB_CENTS, guestFees } from "@/lib/portal/guide-bookings";
import { requirePortalPage } from "@/lib/portal/data";
import { GuideHeader, GuideTabs, AmenityHours, WifiCard } from "@/components/portal/guide/Guide";
import { FloorDirectory } from "@/components/portal/guide/FloorDirectory";
import { HouseRules } from "@/components/portal/guide/HouseRules";
import "./guide.css";
import "./directory.css";

const elevatorHref = "/resident-portal/dashboard/amenities?space=move-in-elevator";
const fobHref = "/resident-portal/dashboard/extra-key?type=fob";
const saunaHref = "/resident-portal/dashboard/amenities?space=sauna";
const theaterHref = "/resident-portal/dashboard/amenities?space=theater";

export const metadata: Metadata = { title: "Building guide" };

export default async function BuildingGuidePage() {
  const { data } = await requirePortalPage();
  if (data.building.id !== GUIDE_BUILDING) notFound();
  const { manageGoUrl } = data.buildingTeam;
  const password = process.env.THE_FLEET_WIFI_PASSWORD;
  return (
    <div className="rp-guide">
      <GuideHeader unit={data.building.unit} />
      <GuideTabs />
      <section className="rp-gd-sec" id="essentials" aria-labelledby="ess-t">
        <div className="rp-gd-sec-head">
          <div>
            <p className="rp-lbl">Getting settled</p>
            <h2 id="ess-t">Essentials</h2>
            <p>Set up your utilities, get online and learn how access works in the building.</p>
          </div>
        </div>

        <div className="rp-gd-g3">
          <WifiCard password={password} />

          <article className="rp-gd-card" aria-labelledby="util-t">
            <span className="rp-att-ic">
              <PrimeIcon icon="bolt" />
            </span>
            <p className="rp-lbl">Utilities</p>
            <h3 id="util-t">Internet &amp; electricity</h3>
            <ul className="rp-gd-kv">
              <li>
                <PrimeIcon icon="globe" />
                <div>
                  <b>Internet &amp; Wi-Fi</b>
                  <span>
                    Verizon Fios, Spectrum and RPM are available. For a quick setup, call the building sales
                    team.
                  </span>
                  <a href="tel:+17186874293">718·687·4293</a>
                </div>
              </li>
              <li>
                <PrimeIcon icon="bolt" />
                <div>
                  <b>Con Edison — Electricity</b>
                  <span>Open service using the address on your lease agreement.</span>
                  <a href="tel:+18007526633">1·800·752·6633</a> ·{" "}
                  <a href="https://www.coned.com" target="_blank" rel="noopener noreferrer">
                    ConEd.com
                  </a>
                </div>
              </li>
            </ul>
          </article>

          <article className="rp-gd-card" aria-labelledby="svc-t">
            <span className="rp-att-ic">
              <PrimeIcon icon="mobile" />
            </span>
            <p className="rp-lbl">Resident services</p>
            <h3 id="svc-t">ManageGo & resident portal</h3>
            <ul className="rp-gd-kv">
              <li>
                <PrimeIcon icon="credit-card" />
                <div>
                  <b>Rent &amp; payments</b>
                  <span>Pay rent, review your balance and send rent questions.</span>
                </div>
              </li>
              <li>
                <PrimeIcon icon="wrench" />
                <div>
                  <b>Maintenance requests</b>
                  <span>Submit every request or question as a ticket.</span>
                </div>
              </li>
              <li>
                <PrimeIcon icon="calendar" />
                <div>
                  <b>Amenity reservations</b>
                  <span>
                    Use Book a space for the theater and sauna. Reserve the party room and pickleball court in
                    ManageGo.
                  </span>
                </div>
              </li>
            </ul>
          </article>
        </div>

        <div className="rp-gd-g2" style={{ marginTop: 32 }}>
          <article className="rp-gd-card" aria-labelledby="move-t">
            <span className="rp-att-ic">
              <PrimeIcon icon="key" />
            </span>
            <p className="rp-lbl">Arrivals</p>
            <h3 id="move-t">Move-in &amp; access</h3>
            <ul className="rp-gd-kv">
              <li>
                <PrimeIcon icon="truck" />
                <div>
                  <b>Move-in hours · Daily 9:00 AM – 5:00 PM</b>
                  <span>Reserve the elevator at least 48 hours in advance. No charge.</span>
                </div>
              </li>
              <li>
                <PrimeIcon icon="id-card" />
                <div>
                  <b>Key fobs</b>
                  <span>
                    One fob per tenant for building and amenity access. Pay for a replacement securely with
                    Stripe.
                  </span>
                </div>
              </li>
            </ul>
            <div className="rp-gd-fees">
              <div className="rp-gd-fee">
                <strong>{formatMoneyCents(FLEET_FOB_CENTS)}</strong>
                <span>Replacement fob</span>
              </div>
              <div className="rp-gd-fee">
                <strong>$150</strong>
                <span>Lock-out fee</span>
              </div>
            </div>
            <div className="rp-gd-actions">
              <LinkButton href={elevatorHref} size="sm">
                Reserve elevator
              </LinkButton>
              <LinkButton href={fobHref} variant="ghost" size="sm">
                Replace fob
              </LinkButton>
            </div>
          </article>

          <article className="rp-gd-card" aria-labelledby="guest-t">
            <span className="rp-att-ic">
              <PrimeIcon icon="users" />
            </span>
            <p className="rp-lbl">Visitors &amp; guests</p>
            <h3 id="guest-t">Bringing people over</h3>
            <ul className="rp-gd-kv">
              <li>
                <PrimeIcon icon="shield" />
                <div>
                  <b>Guests staying more than a week</b>
                  <span>Must be authorized by management. Send the request through the portal.</span>
                </div>
              </li>
              <li>
                <PrimeIcon icon="ticket" />
                <div>
                  <b>Amenity guest fees</b>
                  <span>Authorize payment when booking. Your card is charged upon approval.</span>
                </div>
              </li>
            </ul>
            <div className="rp-gd-fees">
              <div className="rp-gd-fee">
                <strong>{formatMoneyCents(guestFees.sauna.cents)}</strong>
                <span>Sauna · per guest</span>
              </div>
              <div className="rp-gd-fee">
                <strong>{formatMoneyCents(guestFees.theater.cents)}</strong>
                <span>Theater · after {guestFees.theater.included} free guests</span>
              </div>
            </div>
            <div className="rp-gd-actions">
              <LinkButton href={saunaHref} size="sm">
                Book sauna
              </LinkButton>
              <LinkButton href={theaterHref} variant="ghost" size="sm">
                Book theater
              </LinkButton>
            </div>
          </article>
        </div>
      </section>

      <AmenityHours />
      <FloorDirectory />
      <HouseRules />
      <section className="rp-gd-sec" id="help" aria-labelledby="help-t">
        <div className="rp-gd-sec-head">
          <div>
            <p className="rp-lbl">Quick answers</p>
            <h2 id="help-t">What to do if…</h2>
            <p>The most common situations and exactly who handles them.</p>
          </div>
        </div>

        <div className="rp-gd-sos" role="note">
          <PrimeIcon icon="exclamation-triangle" />
          <span>
            <b>Emergency — fire, gas smell or medical?</b> Call <a href="tel:911">911</a> first, then let the
            front desk concierge know at <a href="tel:+17187017292">718-701-7292</a> (24 hours).
          </span>
        </div>

        <div className="rp-gd-do">
          <article className="rp-gd-case">
            <span className="rp-att-ic">
              <PrimeIcon icon="lock" />
            </span>
            <div>
              <h3>I’m locked out of my apartment</h3>
              <p>Go to the front desk concierge in the 165 Willoughby main lobby — they’re there 24 hours.</p>
              <div className="rp-gd-case-meta">
                <span className="rp-gd-tag is-fee">$150 lock-out fee</span>
                <span className="rp-gd-tag">
                  <PrimeIcon icon="clock" />
                  24 hours
                </span>
                <a className="rp-gd-case-act" href="tel:+17187017292">
                  Call concierge <PrimeIcon icon="arrow-right" />
                </a>
              </div>
            </div>
          </article>
          <article className="rp-gd-case">
            <span className="rp-att-ic">
              <PrimeIcon icon="id-card" />
            </span>
            <div>
              <h3>I lost or broke my key fob</h3>
              <p>Request a replacement in Extra key and pay securely with Stripe.</p>
              <div className="rp-gd-case-meta">
                <span className="rp-gd-tag is-fee">{formatMoneyCents(FLEET_FOB_CENTS)} replacement</span>
                <Link className="rp-gd-case-act" href={fobHref}>
                  Replace fob <PrimeIcon icon="arrow-right" />
                </Link>
              </div>
            </div>
          </article>
          <article className="rp-gd-case">
            <span className="rp-att-ic">
              <PrimeIcon icon="wrench" />
            </span>
            <div>
              <h3>Something in my apartment needs fixing</h3>
              <p>
                All maintenance requests and questions are handled as tickets through ManageGo, so the team
                can track them.
              </p>
              <div className="rp-gd-case-meta">
                <span className="rp-gd-tag">
                  <PrimeIcon icon="ticket" />
                  Maintenance ticket
                </span>
                <a className="rp-gd-case-act" href={manageGoUrl} target="_blank" rel="noopener noreferrer">
                  Submit a ticket <PrimeIcon icon="arrow-right" />
                </a>
              </div>
            </div>
          </article>
          <article className="rp-gd-case">
            <span className="rp-att-ic">
              <PrimeIcon icon="box" />
            </span>
            <div>
              <h3>I’m picking up a package</h3>
              <p>Packages go to the package concierge at 283 Flatbush Ave, first floor.</p>
              <div className="rp-gd-case-meta">
                <span className="rp-gd-tag">
                  <PrimeIcon icon="clock" />
                  Daily 8 AM – 9 PM
                </span>
                <a className="rp-gd-case-act" href="mailto:Packageconcierge@thefleetbk.com">
                  Email <PrimeIcon icon="arrow-right" />
                </a>
              </div>
            </div>
          </article>
          <article className="rp-gd-case">
            <span className="rp-att-ic">
              <PrimeIcon icon="users" />
            </span>
            <div>
              <h3>A guest is staying more than a week</h3>
              <p>
                For everyone’s security, management must authorize them. Send the request through the portal.
              </p>
              <div className="rp-gd-case-meta">
                <span className="rp-gd-tag">
                  <PrimeIcon icon="shield" />
                  Authorization required
                </span>
                <a className="rp-gd-case-act" href={manageGoUrl} target="_blank" rel="noopener noreferrer">
                  Request authorization <PrimeIcon icon="arrow-right" />
                </a>
              </div>
            </div>
          </article>
          <article className="rp-gd-case">
            <span className="rp-att-ic">
              <PrimeIcon icon="truck" />
            </span>
            <div>
              <h3>I’m moving in or getting a large delivery</h3>
              <p>Moves happen daily 9:00 AM – 5:00 PM. Reserve the elevator at least 48 hours ahead.</p>
              <div className="rp-gd-case-meta">
                <span className="rp-gd-tag">
                  <PrimeIcon icon="calendar" />
                  48h notice
                </span>
                <Link className="rp-gd-case-act" href={elevatorHref}>
                  Reserve elevator <PrimeIcon icon="arrow-right" />
                </Link>
              </div>
            </div>
          </article>
          <article className="rp-gd-case">
            <span className="rp-att-ic">
              <PrimeIcon icon="envelope" />
            </span>
            <div>
              <h3>I’m not getting building emails</h3>
              <p>
                Notices like scheduled maintenance and fire drills are sent by email. Check your spam folder
                and mark portal emails as safe.
              </p>
              <div className="rp-gd-case-meta">
                <a className="rp-gd-case-act" href="mailto:Devoiry@jaygroupny.com">
                  Contact management <PrimeIcon icon="arrow-right" />
                </a>
              </div>
            </div>
          </article>
          <article className="rp-gd-case">
            <span className="rp-att-ic">
              <PrimeIcon icon="file" />
            </span>
            <div>
              <h3>I have a question about my lease or bill</h3>
              <p>Lease questions go to the leasing team; billing and payment questions go to billing.</p>
              <div className="rp-gd-case-meta">
                <a className="rp-gd-case-act" style={{ marginLeft: 0 }} href="mailto:Devoiry@jaygroupny.com">
                  Leasing <PrimeIcon icon="arrow-right" />
                </a>
                <a className="rp-gd-case-act" href="mailto:Rachel@jaygroupny.com">
                  Billing <PrimeIcon icon="arrow-right" />
                </a>
              </div>
            </div>
          </article>
        </div>
      </section>

      <section className="rp-gd-sec" id="contacts" aria-labelledby="contacts-t">
        <div className="rp-gd-sec-head">
          <div>
            <p className="rp-lbl">Management &amp; contacts</p>
            <h2 id="contacts-t">Who to contact</h2>
          </div>
        </div>
        <div className="rp-gd-contacts">
          <div className="rp-gd-contact is-dark">
            <p className="rp-lbl">Front desk concierge</p>
            <b>Open 24 hours</b>
            <span>165 Willoughby · Main lobby</span>
            <a href="tel:+17187017292">718-701-7292</a>
            <a href="mailto:Concierge@thefleetbk.com" style={{ paddingTop: 2 }}>
              Concierge@thefleetbk.com
            </a>
          </div>
          <div className="rp-gd-contact">
            <p className="rp-lbl">Package concierge</p>
            <b>Daily · 8 AM – 9 PM</b>
            <span>283 Flatbush Ave · First floor</span>
            <a href="mailto:Packageconcierge@thefleetbk.com">Packageconcierge@thefleetbk.com</a>
          </div>
          <div className="rp-gd-contact">
            <p className="rp-lbl">Property management</p>
            <b>General &amp; lease inquiries</b>
            <span>All general questions about your residency.</span>
            <a href="mailto:Devoiry@jaygroupny.com">Devoiry@jaygroupny.com</a>
          </div>
          <div className="rp-gd-contact">
            <p className="rp-lbl">Billing &amp; payments</p>
            <b>Rent and balances</b>
            <span>Questions about charges or payments.</span>
            <a href="mailto:Rachel@jaygroupny.com">Rachel@jaygroupny.com</a>
          </div>
        </div>
      </section>

      <footer className="rp-support-bar" aria-label="Resident support">
        <div className="rp-support-info">
          <p className="rp-support-lead">For questions about your apartment, rent or the building.</p>
          <div className="rp-support-contact">
            <a href={data.buildingTeam.phoneHref} className="rp-support-phone">
              {data.buildingTeam.phone}
            </a>
            <span className="rp-support-dot" aria-hidden="true">
              ·
            </span>
            <a href={data.buildingTeam.emailHref} className="rp-support-email">
              {data.buildingTeam.email}
            </a>
          </div>
        </div>

        <div className="rp-support-actions">
          <LinkButton href="/resident-portal/dashboard/documents" variant="ghost" size="sm">
            Documents
          </LinkButton>
          <Link href="/resident-portal/dashboard/feedback" className="rp-link">
            Feedback
          </Link>
        </div>
      </footer>
    </div>
  );
}
