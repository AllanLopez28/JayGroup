import type { RefObject } from "react";
import { PortalIcon } from "@/components/portal/icons/PortalIcons";
import type { LoungeFact, LoungeRule } from "@/lib/data/portal-demo";

export interface ReservationTermsPanelProps {
  headingRef: RefObject<HTMLHeadingElement | null>;
  sectionRef: RefObject<HTMLElement | null>;
  facts: readonly LoungeFact[];
  rules: readonly LoungeRule[];
  pdfUrl: string;
  pdfFilename: string;
}

export function ReservationTermsPanel({
  headingRef,
  sectionRef,
  facts,
  rules,
  pdfUrl,
  pdfFilename,
}: ReservationTermsPanelProps) {
  return (
    <section
      ref={sectionRef}
      id="reservation-terms"
      className="rp-amen-terms"
      aria-labelledby="rp-terms-title"
    >
      <div className="text-center">
        <p className="m-0 text-[10px] font-semibold uppercase tracking-[0.22em] text-brass">
          At a glance · Resident lounge
        </p>
        <h2 id="rp-terms-title" ref={headingRef} tabIndex={-1}>
          Reservation <em>terms</em>
        </h2>
        <span
          className="mx-auto block h-px w-[68px] bg-brass"
          aria-hidden="true"
        />
      </div>

      <div className="rp-amen-facts">
        {facts.map((fact) => (
          <div
            key={fact.label}
            className="flex flex-col items-center text-center"
          >
            <span className="rp-amen-fact-ic">
              <PortalIcon name={fact.icon} size={26} strokeWidth={1.3} />
            </span>
            <strong className="font-display text-[30px] font-normal leading-[1.2]">
              {fact.value}
            </strong>
            <span className="mt-1.5 max-w-[17ch] text-[9px] uppercase leading-[1.7] tracking-[0.15em] text-[#c9cdd8]">
              {fact.label}
            </span>
          </div>
        ))}
      </div>

      <div className="rp-amen-rules" aria-label="Good to know">
        {rules.map((rule) => (
          <article key={rule.title} className="rp-amen-rule">
            <span className="rp-amen-rule-ic">
              <PortalIcon name={rule.icon} size={15} />
            </span>
            <div>
              <h3 className="m-0 mb-1 text-xs font-semibold text-white">
                {rule.title}
              </h3>
              <p className="m-0 text-[11px] leading-[1.6] text-[#c9cdd8]">
                {rule.description}
              </p>
            </div>
          </article>
        ))}
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-6">
        <p className="m-0 max-w-[65ch] text-[11px] text-[#c9cdd8]">
          Summary of The Fleet Resident Lounge Agreement and Event Rules Rider.
          Reservations require The Fleet&apos;s written approval.
        </p>
        <a
          href={pdfUrl}
          download={pdfFilename}
          className="inline-flex min-h-[48px] items-center gap-3 rounded-full border border-white/30 bg-transparent px-5 text-[10px] font-semibold uppercase tracking-[0.07em] text-white no-underline hover:bg-white/10"
        >
          <span>Full agreement (PDF)</span>
          <PortalIcon name="download" size={16} />
        </a>
      </div>
    </section>
  );
}
