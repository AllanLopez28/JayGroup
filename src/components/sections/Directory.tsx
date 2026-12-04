import { Container } from "@/components/ui/Container";
import { Section } from "@/components/ui/Section";
import { DirectoryInteractive } from "@/components/sections/directory/DirectoryInteractive";
import { directory, directorySection } from "@/lib/data/directory";

export function Directory() {
  return (
    <Section
      id="directory"
      tone="light"
      ariaLabel={`${directorySection.titlePrefix} ${directorySection.titleEmphasis}`}
      className="dir-section"
    >
      <Container>
        <DirectoryInteractive
          entries={directory.slice(0, directorySection.visibleEntryCount)}
          copy={directorySection}
        />
      </Container>
    </Section>
  );
}
