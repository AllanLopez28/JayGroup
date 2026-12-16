"use client";

import { PortalIcon } from "@/components/portal/icons/PortalIcons";
import { formatMoneyCents } from "@/lib/clock";
import type { PortalSpace } from "@/lib/data/portal-demo";

export interface BookingSummaryProps {
  space: PortalSpace;
  buildingName: string;
  unitLabel: string;
  formattedDate: string;
  formattedTime: string;
  guests: string;
  paidGuests?: number;
  duration: number;
  rentalCents: number;
  cleaningCents: number;
  totalCents: number;
  phone: string;
  phoneHref: string;
  onSeeTerms: () => void;
}

export function BookingSummary({
  space,
  buildingName,
  unitLabel,
  formattedDate,
  formattedTime,
  guests,
  paidGuests,
  duration,
  rentalCents,
  cleaningCents,
  totalCents,
  phone,
  phoneHref,
  onSeeTerms,
}: BookingSummaryProps) {
  const pricing = space.pricing;

  return (
    <aside className="rp-aside">
      <section className="rp-amen-card" aria-label="Your reservation">
        <p className="mb-4 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.13em] text-brass-dark">
          <PortalIcon name="calendar" size={17} />
          <span>Your reservation</span>
        </p>

        <h2 className="m-0 mb-1 text-[21px] font-semibold tracking-[-0.03em]">{space.name}</h2>
        <p className="m-0 mb-5 text-xs text-portal-slate">
          {buildingName} · {unitLabel}
        </p>

        <dl className="m-0">
          <div className="flex justify-between gap-3.5 py-2 text-xs">
            <dt className="text-portal-slate">Date</dt>
            <dd className="m-0 text-right font-semibold">{formattedDate}</dd>
          </div>
          <div className="flex justify-between gap-3.5 py-2 text-xs">
            <dt className="text-portal-slate">Time</dt>
            <dd className="m-0 text-right font-semibold">{formattedTime}</dd>
          </div>
          <div className="flex justify-between gap-3.5 py-2 text-xs">
            <dt className="text-portal-slate">
              {space.id === "move-in-elevator" ? "Service" : "Guests"}
            </dt>
            <dd className="m-0 text-right font-semibold">{guests}</dd>
          </div>
        </dl>

        {space.guestFee && (
          <div className="mt-4 border-t border-portal-line pt-4 text-xs">
            <div className="flex justify-between gap-2">
              <span>Guest fees</span>
              <b>
                {paidGuests} × {formatMoneyCents(space.guestFee.cents)}
              </b>
            </div>
            {space.guestFee.included > 0 && (
              <p className="mt-2">First {space.guestFee.included} guests free.</p>
            )}
            <div className="rp-amen-total mt-4 flex items-center justify-between" aria-live="polite">
              <b>Total</b>
              <strong>{formatMoneyCents(totalCents)}</strong>
            </div>
          </div>
        )}
        {pricing && (
          <div>
            <hr className="my-4 h-px border-0 bg-portal-line" />
            <dl className="m-0">
              <div className="flex justify-between gap-3.5 py-2 text-xs">
                <dt className="text-portal-slate">
                  Rental · {duration} hours × {formatMoneyCents(pricing.hourlyRateCents)}
                </dt>
                <dd className="m-0 text-right font-semibold">{formatMoneyCents(rentalCents)}</dd>
              </div>
              <div className="flex justify-between gap-3.5 py-2 text-xs">
                <dt className="text-portal-slate">Cleaning fee</dt>
                <dd className="m-0 text-right font-semibold">{formatMoneyCents(cleaningCents)}</dd>
              </div>
            </dl>
            <hr className="my-4 h-px border-0 bg-portal-line" />
            <div
              className="rp-amen-total mt-4 flex items-center justify-between gap-2.5"
              aria-live="polite"
            >
              <span className="text-xs font-semibold">Estimated total</span>
              <strong>{formatMoneyCents(totalCents)}</strong>
            </div>
          </div>
        )}

        <p className="mb-5 mt-3.5 text-[11px] text-portal-slate">
          {totalCents > 0
            ? "Authorize your card at checkout. You’ll only be charged if management approves."
            : "No charge. Your building team will review this request."}
        </p>

        <button type="submit" className="rp-btn is-arrow w-full">
          <span>Reserve</span>
          <i aria-hidden="true">→</i>
        </button>

        <p className="mb-0 mt-3 text-center text-xs text-portal-slate">
          Review the terms before confirming.
        </p>

        {pricing && (
          <button
            type="button"
            onClick={onSeeTerms}
            className="mt-3 block min-h-[30px] w-full cursor-pointer border-0 bg-transparent text-center text-[11px] text-portal-slate underline underline-offset-4"
          >
            See reservation details below
          </button>
        )}
      </section>

      <div className="flex items-start gap-2.5 px-2.5 py-1 text-xs text-portal-slate">
        <PortalIcon name="shield" size={18} className="mt-0.5 shrink-0 text-brass-dark" />
        <p className="m-0">
          <strong className="text-xs text-portal-night">Approval comes from your building team.</strong>
          <br />
          Questions? Call{" "}
          <a href={phoneHref} className="underline">
            {phone}
          </a>
          .
        </p>
      </div>
    </aside>
  );
}
