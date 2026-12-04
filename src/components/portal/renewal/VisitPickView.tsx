"use client";

import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { Button, Tag } from "@/components/portal/ui";
import { formatDateNY } from "@/lib/clock";
import { availableVisitSlots, type VisitDateOption } from "@/lib/renewals/rules";
import type { RenewalOffer } from "@/lib/renewals/types";

export interface VisitPickViewProps {
  offer: RenewalOffer;
  visitDates: readonly VisitDateOption[];
  isPending: boolean;
  onSubmit: (formData: FormData) => void;
  onAskManager: () => void;
  onChangeMethod: () => void;
}

export function VisitPickView({
  offer,
  visitDates,
  isPending,
  onSubmit,
  onAskManager,
  onChangeMethod,
}: VisitPickViewProps) {
  const existing = offer.signing.visit;
  const [dateIso, setDateIso] = useState(existing?.dateIso ?? "");
  const [windowStart, setWindowStart] = useState(existing?.windowStart ?? "");
  const [attendees, setAttendees] = useState<string[]>(
    existing?.attendeeIds ?? offer.residents.map((r) => r.id)
  );
  const [phone, setPhone] = useState(existing?.phone ?? "");
  const [language, setLanguage] = useState(existing?.language ?? "English");
  const [notes, setNotes] = useState(existing?.notes ?? "");

  const [errors, setErrors] = useState<{
    date?: string;
    win?: string;
    att?: string;
    phone?: string;
  }>({});

  const dateErrRef = useRef<HTMLParagraphElement>(null);
  const winErrRef = useRef<HTMLParagraphElement>(null);
  const attErrRef = useRef<HTMLParagraphElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);

  const slots = availableVisitSlots(dateIso || null);
  const chosenSlot = slots.find((s) => s.start === windowStart && !s.disabled);

  const toggleAttendee = (id: string) => {
    setAttendees((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
    setErrors((prev) => ({ ...prev, att: undefined }));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrs: typeof errors = {};
    if (!dateIso) {
      nextErrs.date = "Choose a day.";
    }
    if (!chosenSlot) {
      nextErrs.win = "Choose a time window.";
    }
    if (attendees.length === 0) {
      nextErrs.att = "At least one resident needs to be there.";
    }
    if (phone.replace(/\D/g, "").length < 10) {
      nextErrs.phone = "Enter a 10-digit phone number.";
    }

    setErrors(nextErrs);

    if (nextErrs.date) {
      dateErrRef.current?.scrollIntoView({ block: "center" });
      return;
    }
    if (nextErrs.win) {
      winErrRef.current?.scrollIntoView({ block: "center" });
      return;
    }
    if (nextErrs.att) {
      attErrRef.current?.scrollIntoView({ block: "center" });
      return;
    }
    if (nextErrs.phone) {
      phoneRef.current?.focus();
      return;
    }

    const fd = new FormData();
    fd.set("date", dateIso);
    fd.set("win", chosenSlot!.start);
    fd.set("phone", phone.trim());
    fd.set("language", language);
    fd.set("notes", notes.trim());
    attendees.forEach((id) => fd.append("att", id));
    onSubmit(fd);
  };

  return (
    <div>
      <Tag icon="home">Visit</Tag>
      <h2 className="rp-h2" tabIndex={-1}>
        Schedule a signing visit
      </h2>
      <p className="rp-sub">
        A team member brings your printed lease to your apartment. It takes
        about 20 minutes.
      </p>

      <form onSubmit={handleSubmit} noValidate>
        <fieldset className="rp-fieldset" aria-describedby="rp-v-date-err">
          <legend>1. Choose a day</legend>
          <div className="rp-chips">
            {visitDates.map((d) => (
              <label key={d.iso} className="rp-chip">
                <input
                  type="radio"
                  name="date"
                  value={d.iso}
                  checked={dateIso === d.iso}
                  onChange={() => {
                    setDateIso(d.iso);
                    setWindowStart("");
                    setErrors((prev) => ({ ...prev, date: undefined }));
                  }}
                />
                <span>
                  {d.weekdayShort}
                  <small>{d.monthDay}</small>
                </span>
              </label>
            ))}
          </div>
          {errors.date && (
            <p
              ref={dateErrRef}
              id="rp-v-date-err"
              role="alert"
              className="rp-err-msg"
            >
              {errors.date}
            </p>
          )}
        </fieldset>

        <fieldset className="rp-fieldset" aria-describedby="rp-v-win-err">
          <legend>2. Choose a time window</legend>
          <div className="rp-chips">
            {slots.map((slot) => (
              <label key={slot.start} className="rp-chip">
                <input
                  type="radio"
                  name="win"
                  value={slot.start}
                  disabled={slot.disabled}
                  checked={!slot.disabled && windowStart === slot.start}
                  onChange={() => {
                    setWindowStart(slot.start);
                    setErrors((prev) => ({ ...prev, win: undefined }));
                  }}
                />
                <span>
                  {slot.label}
                  {slot.full && <small>Full</small>}
                </span>
              </label>
            ))}
          </div>
          {errors.win && (
            <p
              ref={winErrRef}
              id="rp-v-win-err"
              role="alert"
              className="rp-err-msg"
            >
              {errors.win}
            </p>
          )}
        </fieldset>

        <fieldset className="rp-fieldset" aria-describedby="rp-v-att-err">
          <legend>3. Who will be there?</legend>
          {offer.residents.map((res) => (
            <label key={res.id} className="rp-chk">
              <input
                type="checkbox"
                name="att"
                value={res.id}
                checked={attendees.includes(res.id)}
                onChange={() => toggleAttendee(res.id)}
              />
              <span>{res.name}</span>
            </label>
          ))}
          {errors.att && (
            <p
              ref={attErrRef}
              id="rp-v-att-err"
              role="alert"
              className="rp-err-msg"
            >
              {errors.att}
            </p>
          )}
          <p className="rp-muted" style={{ fontSize: 13.5, margin: "4px 0 0" }}>
            Anyone who can&apos;t make it can sign at another visit or by
            upload.
          </p>
        </fieldset>

        <div className="rp-field">
          <label htmlFor="rp-v-phone">Phone number for the visit</label>
          <input
            ref={phoneRef}
            id="rp-v-phone"
            type="tel"
            autoComplete="tel"
            value={phone}
            aria-describedby="rp-v-phone-err"
            onChange={(e) => {
              setPhone(e.target.value);
              setErrors((prev) => ({ ...prev, phone: undefined }));
            }}
          />
          {errors.phone && (
            <p id="rp-v-phone-err" role="alert" className="rp-err-msg">
              {errors.phone}
            </p>
          )}
        </div>

        <div className="rp-field">
          <label htmlFor="rp-v-lang">Preferred language</label>
          <select
            id="rp-v-lang"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            <option value="English">English</option>
            <option value="Español">Español</option>
          </select>
        </div>

        <div className="rp-field">
          <label htmlFor="rp-v-notes">
            Anything we should know?{" "}
            <span className="rp-muted" style={{ fontWeight: 500 }}>
              (optional)
            </span>
          </label>
          <textarea
            id="rp-v-notes"
            maxLength={500}
            value={notes}
            placeholder="Building access, pets, parking…"
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <div className="rp-pick">
          <p>
            {!dateIso ? (
              <span className="rp-muted">
                Choose a day, then a time window.
              </span>
            ) : chosenSlot ? (
              <>
                <b>
                  {formatDateNY(dateIso, {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                  })}
                </b>
                , {chosenSlot.label}
              </>
            ) : (
              <>
                <b>
                  {formatDateNY(dateIso, {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                  })}
                </b>{" "}
                · <span className="rp-muted">now choose a time window</span>
              </>
            )}
          </p>
          <Button type="submit" arrow disabled={isPending}>
            {isPending ? "Requesting..." : "Request visit"}
          </Button>
        </div>
      </form>

      <div className="rp-row" style={{ marginTop: 14, gap: "6px 22px" }}>
        <span className="rp-muted" style={{ fontSize: 14 }}>
          No time works?
        </span>
        <button type="button" className="rp-link" onClick={onAskManager}>
          Message {offer.manager.name}
        </button>
        <button
          type="button"
          className="rp-link is-quiet"
          onClick={onChangeMethod}
        >
          Sign another way
        </button>
      </div>
    </div>
  );
}
