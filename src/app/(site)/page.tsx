// import { AmenitySpotlight } from "@/components/sections/AmenitySpotlight";
// import { Approach } from "@/components/sections/Approach";
// import { FindHome } from "@/components/sections/FindHome";
import { Collage } from "@/components/sections/Collage";
import { Hero } from "@/components/sections/Hero";
// import { InDevelopment } from "@/components/sections/InDevelopment";
import { Locations } from "@/components/sections/Locations";
import { Portfolio } from "@/components/sections/Portfolio";
import { Residents } from "@/components/sections/Residents";
import { Retail } from "@/components/sections/Retail";
import { Story } from "@/components/sections/Story";

export default function HomePage() {
  return (
    <>
      <Hero />
      <Story />
      <Portfolio />
      {/* <Approach /> */}
      {/* <InDevelopment /> */}
      {/* <FindHome /> */}
      {/* <AmenitySpotlight /> */}
      <Retail />
      <Collage />
      <Locations />
      <Residents />
    </>
  );
}
