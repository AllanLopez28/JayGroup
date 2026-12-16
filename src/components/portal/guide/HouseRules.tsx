"use client";

import { useState } from "react";
import { PrimeIcon } from "@/components/ui/PrimeIcon";
import { RULES } from "./rules";

function highlight(text: string, query: string) {
  if (!query) return text;
  const result = [];
  const lower = text.toLowerCase();
  let start = 0;
  for (let pos = lower.indexOf(query); pos !== -1; pos = lower.indexOf(query, start)) {
    result.push(text.slice(start, pos), <mark key={pos}>{text.slice(pos, pos + query.length)}</mark>);
    start = pos + query.length;
  }
  return [...result, text.slice(start)];
}

export function HouseRules() {
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState([RULES[0].title]);
  const [collapsedHits, setCollapsedHits] = useState<string[]>([]);
  const query = search.trim().toLowerCase();
  const groups = RULES.map((group) => {
    const titleMatch = group.title.toLowerCase().includes(query);
    return {
      ...group,
      titleMatch,
      rows: titleMatch ? group.rules : group.rules.filter((rule) => rule.toLowerCase().includes(query)),
    };
  }).filter((group) => group.rows.length);
  const isOpen = (title: string) => (query ? !collapsedHits.includes(title) : expanded.includes(title));
  const allOpen = groups.every((group) => isOpen(group.title));
  function toggle(title: string) {
    const set = query ? setCollapsedHits : setExpanded;
    set((prev) => (prev.includes(title) ? prev.filter((item) => item !== title) : [...prev, title]));
  }
  function toggleAll() {
    const titles = groups.map((group) => group.title);
    if (query) setCollapsedHits(allOpen ? titles : []);
    else setExpanded(allOpen ? [] : titles);
  }
  return (
    <section className="rp-gd-sec" id="rules" aria-labelledby="rules-t">
      <div className="rp-gd-sec-head">
        <div>
          <p className="rp-lbl">House rules</p>
          <h2 id="rules-t">Amenity rules</h2>
          <p>
            Keep every space safe and enjoyable for everyone. Search for a specific rule, like “guests” or
            “dogs”.
          </p>
        </div>
        <div className="rp-gd-tools">
          <label className="rp-search">
            <span className="sr-only">Search house rules</span>
            <PrimeIcon icon="search" />
            <input
              type="search"
              placeholder="Search rules"
              autoComplete="off"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setCollapsedHits([]);
              }}
            />
          </label>
          {groups.length > 0 && (
            <button type="button" className="rp-link" onClick={toggleAll}>
              {allOpen ? "Collapse all" : "Expand all"}
            </button>
          )}
        </div>
      </div>
      <div className="rp-gd-rules">
        {groups.map(({ title, icon, subtitle, rows, titleMatch }) => (
          <details className="rp-gd-rule" key={title} open={isOpen(title)}>
            <summary
              onClick={(e) => {
                e.preventDefault();
                toggle(title);
              }}
            >
              <span className="rp-gd-ic">
                <PrimeIcon icon={icon} />
              </span>
              <span>
                <b>{title}</b>
                <small>{subtitle}</small>
              </span>
              <span className="rp-gd-count">
                {rows.length} {titleMatch ? "rules" : rows.length === 1 ? "match" : "matches"}
              </span>
              <PrimeIcon icon="chevron-down" />
            </summary>
            <div className="rp-gd-rule-body">
              <ul>
                {rows.map((row) => (
                  <li key={row}>{highlight(row, titleMatch ? "" : query)}</li>
                ))}
              </ul>
            </div>
          </details>
        ))}
      </div>
      {!groups.length && (
        <div role="status" className="rp-gd-noresults is-on">
          <b>No rules match your search</b>Try a different word, or contact the front desk concierge.
        </div>
      )}
      <p className="rp-gd-fine">
        <PrimeIcon icon="info-circle" />
        <span>
          These rules are intended to ensure the safety, comfort and enjoyment of all residents. Management
          reserves the right to amend, modify or interpret these rules at any time without prior notice.
        </span>
      </p>
    </section>
  );
}
