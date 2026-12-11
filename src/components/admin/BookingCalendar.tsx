"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Calendar, type CalendarDateTemplateEvent } from "primereact/calendar";
import { useAdmin } from "@/components/admin/AdminProvider";
import * as sel from "@/lib/admin/selectors";
import { statusDef } from "@/lib/admin/status";
import { fmtDate, fmtHour } from "@/lib/admin/time";

const pad = (n: number) => String(n).padStart(2, "0");
const isoOf = (d: { year: number; month: number; day: number }) => `${d.year}-${pad(d.month + 1)}-${pad(d.day)}`;
const dateOf = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const isoFromDate = (d: Date) => isoOf({ year: d.getFullYear(), month: d.getMonth(), day: d.getDate() });

/** Inline month calendar (PrimeReact v10 Calendar) for the admin overview: each date cell shows how many bookings it holds. */
export function BookingCalendar() {
  const { state, scope } = useAdmin();
  const byDate = useMemo(() => sel.bookingsByDate(state, scope), [state, scope]);
  const [selectedIso, setSelectedIso] = useState(state.todayIso);
  const items = byDate.get(selectedIso) ?? [];

  const dateTemplate = (date: CalendarDateTemplateEvent) => {
    const iso = isoOf(date);
    const list = date.otherMonth ? [] : byDate.get(iso) ?? [];
    const needs = list.some((b) => statusDef("booking", b.status).t === "warn");
    return (
      <span className={`bcal-cell${iso === state.todayIso ? " is-today" : ""}`}>
        <b>{date.day}</b>
        {list.length ? (
          <small className={needs ? "warn" : "ok"} title={`${list.length} booking${list.length > 1 ? "s" : ""}`}>
            {list.length} bkg
          </small>
        ) : (
          <small aria-hidden="true">&nbsp;</small>
        )}
      </span>
    );
  };

  return (
    <div className="bcal">
      <Calendar
        inline
        value={dateOf(selectedIso)}
        onChange={(e) => {
          if (e.value instanceof Date) setSelectedIso(isoFromDate(e.value));
        }}
        dateTemplate={dateTemplate}
        showOtherMonths
        selectOtherMonths={false}
        prevIcon="pi pi-chevron-left"
        nextIcon="pi pi-chevron-right"
      />

      <div className="bcal-day">
        <h4>{fmtDate(selectedIso, { weekday: "long", month: "short", day: "numeric" })}</h4>
        {items.length ? (
          items.map((b) => (
            <Link key={b.id} className={`ev ${statusDef("booking", b.status).t}`} href={`/admin/bookings?open=${b.id}`} style={{ textDecoration: "none" }}>
              <span>
                <b>{sel.space(state, b.spaceId)?.name}</b> · {fmtHour(b.startHour)}–{fmtHour(sel.bookingEnd(b))}
              </span>
              <span className="muted">{sel.residentName(state, b.residentId).split(" ")[0]}</span>
            </Link>
          ))
        ) : (
          <span className="muted" style={{ fontSize: 12.5 }}>No bookings</span>
        )}
      </div>
    </div>
  );
}
