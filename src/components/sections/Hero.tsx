import { HeroFacadeReel } from "@/components/sections/hero/HeroFacadeReel";
import { heroContent } from "@/lib/data/hero";

export function Hero() {
  return (
    <HeroFacadeReel>
      <h1 className="hero-h1">
        <span className="hero-line">
          <span className="hero-line-inner">
            <span className="hero-anton">{heroContent.headline.line1Bold}</span>{" "}
            <em>{heroContent.headline.line1Italic}</em>
          </span>
        </span>
        <span className="hero-line">
          <span className="hero-line-inner hero-line-delay">
            <em>{heroContent.headline.line2Italic}</em>{" "}
            <span className="hero-anton">{heroContent.headline.line2Bold}</span>
          </span>
        </span>
      </h1>

      <div className="hero-fade">
        <p className="hero-lead">{heroContent.description}</p>
      </div>
    </HeroFacadeReel>
  );
}
