import Link from "next/link";
import type { CSSProperties } from "react";
import { residentsContent } from "@/lib/data/residents";
import { PrimeIcon } from "@/components/ui/PrimeIcon";

export function Residents() {
  const { sectionId, ariaLabel, cards } = residentsContent;

  return (
    <section
      id={sectionId}
      aria-label={ariaLabel}
      className="who-section who light"
    >
      <div className="who-grid">
        {cards.map((card, cardIdx) => {
          const btnClass =
            card.cta.variant === "solid"
              ? "who-btn who-btn-solid btn solid"
              : "who-btn who-btn-outline btn";

          const btnInner = (
            <>
              <span>{card.cta.label}</span>
              {card.cta.hasArrow && (
                <PrimeIcon icon="arrow-right" className="who-ar ar" />
              )}
            </>
          );

          return (
            <div
              key={card.eyebrow}
              data-reveal
              style={{ "--i": cardIdx } as CSSProperties}
              className="who-panel panel"
            >
              <span className="who-watermark big" aria-hidden="true">
                {card.watermark}
              </span>
              <div className="who-eyebrow eyebrow">{card.eyebrow}</div>
              <h3 className="who-title">{card.title}</h3>
              <p className="who-desc">{card.description}</p>
              <div className="who-act act">
                {card.cta.external ? (
                  <a
                    href={card.cta.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={btnClass}
                  >
                    {btnInner}
                  </a>
                ) : (
                  <Link href={card.cta.href} className={btnClass}>
                    {btnInner}
                  </Link>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-8 flex justify-center">
        <Link href="/admin" className="who-btn who-btn-outline btn">
          Employee Access
        </Link>
      </div>
    </section>
  );
}
