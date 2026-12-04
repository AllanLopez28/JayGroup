"use client";

import Link from "next/link";
import { useState } from "react";
import { PortalIcon } from "@/components/portal/icons/PortalIcons";
import { Card, EmptyState } from "@/components/portal/ui";

export interface DocumentRowItem {
  id: string;
  group: "lease" | "bld";
  title: string;
  meta: string;
  lead?: boolean;
  flag?: string;
  linkHref?: string;
  linkLabel?: string;
  downloadUrl: string;
}

export interface DocumentsViewProps {
  unitLabel: string;
  buildingName: string;
  documents: readonly DocumentRowItem[];
}

export function DocumentsView({
  unitLabel,
  buildingName,
  documents,
}: DocumentsViewProps) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();

  const matches = (doc: DocumentRowItem) =>
    !q || `${doc.title} ${doc.meta}`.toLowerCase().includes(q);

  const leaseDocs = documents.filter((d) => d.group === "lease" && matches(d));
  const bldDocs = documents.filter((d) => d.group === "bld" && matches(d));
  const hasAny = leaseDocs.length > 0 || bldDocs.length > 0;

  const renderGroup = (heading: string, items: readonly DocumentRowItem[]) => {
    if (items.length === 0) {
      return null;
    }
    return (
      <>
        <h2 className="rp-sec-t">{heading}</h2>
        <ul className="rp-docs">
          {items.map((doc) => (
            <li
              key={doc.id}
              className={`rp-doc ${doc.lead ? "is-lead" : ""}`.trim()}
            >
              <span className="rp-doc-pdf" aria-hidden="true">
                PDF
              </span>
              <span>
                <b>
                  {doc.title}
                  {doc.flag && <span className="rp-flag">{doc.flag}</span>}
                </b>
                <small>{doc.meta}</small>
              </span>
              <span className="rp-doc-acts">
                {doc.linkHref && doc.linkLabel && (
                  <Link href={doc.linkHref} className="rp-link">
                    {doc.linkLabel}
                  </Link>
                )}
                <a
                  href={doc.downloadUrl}
                  className="rp-rc"
                  aria-label={`Download ${doc.title}, PDF`}
                >
                  <PortalIcon name="download" size={15} />
                  <span>Download</span>
                </a>
              </span>
            </li>
          ))}
        </ul>
      </>
    );
  };

  return (
    <div>
      <div className="rp-phead">
        <div>
          <p className="rp-eyebrow">
            {unitLabel} · {buildingName}
          </p>
          <h1 tabIndex={-1}>Documents</h1>
          <p className="rp-muted" style={{ margin: "8px 0 0" }}>
            Your lease, building rules and guides.
          </p>
        </div>

        <div className="rp-search">
          <label htmlFor="rp-doc-search" className="sr-only">
            Search documents
          </label>
          <PortalIcon name="search" size={17} />
          <input
            id="rp-doc-search"
            type="search"
            placeholder="Search documents"
            autoComplete="off"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
      </div>

      <Card>
        {renderGroup("Your lease", leaseDocs)}
        {renderGroup("Building guides", bldDocs)}
        {!hasAny && (
          <EmptyState
            title="No documents match"
            description="Try another word, or ask the building team."
          />
        )}
      </Card>
    </div>
  );
}
