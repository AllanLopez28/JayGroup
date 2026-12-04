import Image from "next/image";
import Link from "next/link";
import type { DirectoryEntry } from "@/lib/types";

export interface DirectoryCardProps {
  entry: DirectoryEntry;
  tag: string;
}

export function DirectoryCard({ entry, tag }: DirectoryCardProps) {
  const content = (
    <>
      <div className="dir-photo">
        <Image
          src={entry.image.src}
          alt={entry.image.alt}
          fill
          loading="lazy"
          sizes="(max-width: 860px) 50vw, (max-width: 1200px) 33vw, 25vw"
          className={entry.image.focusTop ? "dir-image dir-image-top" : "dir-image"}
        />
        <span className="dir-tag">{tag}</span>
      </div>
      <div className="dir-body">
        <p className="dir-neighborhood">{entry.neighborhood}, {entry.borough}</p>
        <h3 className="dir-name" id={`directory-${entry.id}`}>{entry.name}</h3>
        <p className={`dir-foot${entry.status === "coming-soon" ? " dir-foot-soon" : ""}`}>
          {entry.footnote}
        </p>
      </div>
    </>
  );

  return (
    <article className="dir-card" aria-labelledby={`directory-${entry.id}`}>
      {entry.href ? <Link href={entry.href} className="dir-card-link">{content}</Link> : content}
    </article>
  );
}
