"use client";

import { useRouter } from "next/navigation";
import {
  useActionState,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import type { FormEvent } from "react";
import { PayNowButton } from "@/components/portal/PayNowButton";
import { BookingSummary } from "@/components/portal/amenities/BookingSummary";
import { ReservationTermsPanel } from "@/components/portal/amenities/ReservationTermsPanel";
import { TermsConsentDialog } from "@/components/portal/amenities/TermsConsentDialog";
import { YourBookingsSection } from "@/components/portal/amenities/YourBookingsSection";
import { PortalIcon } from "@/components/portal/icons/PortalIcons";
import { Alert } from "@/components/portal/ui";
import { useBookingForm } from "@/hooks/useBookingForm";
import { formatDateNY, formatHour24, formatMoneyCents } from "@/lib/clock";
import type { LoungeAgreementData } from "@/lib/data/lounge-agreement";
import type {
  LoungeFact,
  LoungeRule,
  PortalSpace,
} from "@/lib/data/portal-demo";
import {
  requestAmenityBooking,
  type AmenityBookingActionState,
} from "@/lib/portal/actions";
import type { PortalRequestRecord } from "@/lib/portal/repository";

export interface BookingCheckoutBanner {
  kind: "authorized" | "pending" | "cancelled";
  title: string;
  detail?: string;
  requestId?: string;
}

export interface AmenityFormProps {
  buildingName: string;
  unitLabel: string;
  residentName: string;
  todayDateIso: string;
  spaces: readonly PortalSpace[];
  defaultSpaceId: PortalSpace["id"];
  defaultDateIso: string;
  defaultDurationHours: number;
  defaultStartHour: number;
  defaultGuests: string;
  nowIso: string;
  guestRanges: readonly string[];
  loungeFacts: readonly LoungeFact[];
  loungeRules: readonly LoungeRule[];
  agreement: LoungeAgreementData;
  phone: string;
  phoneHref: string;
  approvalDays: number;
  bookings: readonly PortalRequestRecord[];
  checkoutBanner?: BookingCheckoutBanner;
}

const initialState: AmenityBookingActionState = { status: "idle", seq: 0 };

export function AmenityForm({
  buildingName,
  unitLabel,
  residentName,
  todayDateIso,
  spaces,
  defaultSpaceId,
  defaultDateIso,
  defaultDurationHours,
  defaultStartHour,
  defaultGuests,
  nowIso,
  guestRanges,
  loungeFacts,
  loungeRules,
  agreement,
  phone,
  phoneHref,
  approvalDays,
  bookings,
  checkoutBanner,
}: AmenityFormProps) {
  const router = useRouter();
  const form = useBookingForm({
    nowIso,
    spaces,
    defaultSpaceId,
    defaultDateIso,
    defaultDurationHours,
    defaultStartHour,
    defaultGuests,
  });

  const { elevator, startHours, durations } = form.options;
  const guestFee = form.selectedSpace.guestFee;
  const [dialogOpen, setDialogOpen] = useState(false);
  const [isTransitionPending, startTransition] = useTransition();
  const retryCountRef = useRef(0);

  const dateRef = useRef<HTMLInputElement>(null);
  const startContainerRef = useRef<HTMLDivElement>(null);
  const successRef = useRef<HTMLDivElement>(null);
  const termsSectionRef = useRef<HTMLElement>(null);
  const termsHeadingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (checkoutBanner?.kind !== "pending" || retryCountRef.current >= 3) {
      return;
    }
    const timer = window.setTimeout(() => {
      retryCountRef.current += 1;
      router.refresh();
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [checkoutBanner?.kind, router]);

  const [actionState, dispatchBooking, isActionPending] = useActionState(
    async (prev: AmenityBookingActionState, fd: FormData) => {
      const res = await requestAmenityBooking(prev, fd);
      if (res.status === "ok" && res.summaryTitle) {
        setDialogOpen(false);
        form.setSuccessTitle(res.summaryTitle);
        window.requestAnimationFrame(() => {
          successRef.current?.focus();
          const reduced = window.matchMedia(
            "(prefers-reduced-motion: reduce)"
          ).matches;
          successRef.current?.scrollIntoView({
            block: "center",
            behavior: reduced ? "auto" : "smooth",
          });
        });
      }
      return res;
    },
    initialState
  );

  const isSubmitting = isActionPending || isTransitionPending;

  const handleOpenDialog = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    let firstBad: HTMLElement | null = null;

    const notice = form.startHour === null ? "" : form.noticeError(form.dateIso, form.startHour);
    if (!form.dateIso || form.dateIso < todayDateIso) {
      form.setDateError(
        `Choose ${formatDateNY(todayDateIso, {
          month: "long",
          day: "numeric",
          year: "numeric",
        })} or a later date.`
      );
      firstBad = dateRef.current;
    } else if (notice) {
      form.setDateError(notice);
      firstBad = dateRef.current;
    } else {
      form.setDateError("");
    }

    if (form.startHour === null) {
      form.setTimeError("Choose an available start time.");
      if (!firstBad) {
        firstBad =
          startContainerRef.current?.querySelector<HTMLInputElement>(
            "input:not(:disabled)"
          ) ?? null;
      }
    } else {
      form.setTimeError("");
    }

    if (firstBad) {
      firstBad.focus();
      return;
    }

    setDialogOpen(true);
  };

  const handleConfirm = () => {
    const fd = new FormData();
    fd.set("spaceId", form.spaceId);
    fd.set("date", form.dateIso);
    fd.set("guests", form.guests);
    fd.set("duration", String(form.duration));
    fd.set("startHour", String(form.startHour ?? ""));
    fd.set("agreedToTerms", "true");
    startTransition(() => {
      dispatchBooking(fd);
    });
  };

  const scrollToTerms = () => {
    termsHeadingRef.current?.focus({ preventScroll: true });
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    termsSectionRef.current?.scrollIntoView({
      behavior: reduced ? "auto" : "smooth",
      block: "start",
    });
  };

  return (
    <div className="rp-amen">
      <header className="rp-amen-head">
        <div>
          <p className="rp-eyebrow">Amenities · {buildingName}</p>
          <h1 tabIndex={-1}>Book a space</h1>
          <p className="m-0 text-portal-slate">
            Choose a space or service to review availability and fees.
          </p>
        </div>
        <span className="rp-amen-unit">
          {residentName} · {unitLabel}
        </span>
      </header>

      {checkoutBanner?.kind === "authorized" && (
        <Alert kind="ok" title={checkoutBanner.title}>
          {checkoutBanner.detail}
        </Alert>
      )}

      {checkoutBanner?.kind === "pending" && (
        <Alert kind="info" title={checkoutBanner.title}>
          We&apos;re confirming your card authorization with Stripe. This page will update shortly.
        </Alert>
      )}

      {checkoutBanner?.kind === "cancelled" && (
        <Alert kind="warn" title={checkoutBanner.title}>
          {checkoutBanner.requestId && (
            <div style={{ marginTop: 10 }}>
              <PayNowButton requestId={checkoutBanner.requestId} label="Pay now" />
            </div>
          )}
        </Alert>
      )}

      {form.successTitle && (
        <div
          ref={successRef}
          role="status"
          tabIndex={-1}
          className="mb-5 rounded-[10px] border border-[#c9e0d1] bg-success-bg px-5 py-4 text-sm text-success"
        >
          <strong className="block">Reservation requested</strong>
          <p className="m-0 mt-1 text-xs">
            {form.successTitle}. A real reservation requires The Fleet&apos;s written approval. The
            building team will confirm by email.
          </p>
        </div>
      )}

      <form onSubmit={handleOpenDialog} noValidate>
        <div className="rp-amen-grid">
          <section className="rp-amen-card grid gap-[26px]" aria-label="Book a common space">
            <fieldset className="m-0 border-0 p-0">
              <legend className="mb-3 p-0 text-sm font-semibold">
                <span className="rp-amen-step">1</span>Choose a space
              </legend>
              <div className="rp-amen-spaces">
                {spaces.map((s) => (
                  <label key={s.id} className="rp-amen-space">
                    <input
                      type="radio"
                      name="space"
                      value={s.id}
                      checked={form.spaceId === s.id}
                      onChange={() => form.updateSpace(s.id)}
                    />
                    <span className="rp-amen-spacebox">
                      <span className="rp-amen-space-ic">
                        <PortalIcon name={s.icon} size={22} strokeWidth={1.5} />
                      </span>
                      <span className="grid gap-1 pr-2.5">
                        <small className="text-[9px] font-semibold uppercase tracking-[0.12em] text-brass-dark">
                          {s.category}
                        </small>
                        <strong className="text-sm leading-[1.4]">{s.name}</strong>
                        <span className="text-[11px] text-portal-slate">{s.hoursLabel}</span>
                        {s.guestFee && (
                          <span className="text-[11px] font-semibold">
                            {formatMoneyCents(s.guestFee.cents)} per guest
                            {s.guestFee.included
                              ? " after the first " + s.guestFee.included + " free"
                              : ""}
                          </span>
                        )}
                        {s.id === "move-in-elevator" && (
                          <span className="text-[11px] font-semibold">No charge</span>
                        )}
                        {s.pricing && (
                          <span className="mt-0.5 text-[11px] font-semibold text-brass-dark">
                            {formatMoneyCents(s.pricing.hourlyRateCents)}/hr · terms apply
                          </span>
                        )}
                      </span>
                      <span className="rp-amen-space-radio" aria-hidden="true" />
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="m-0 border-0 p-0">
              <legend className="mb-3 p-0 text-sm font-semibold">
                <span className="rp-amen-step">2</span>
                {elevator ? "Move-in date" : "Date and guests"}
              </legend>
              <div className="rp-amen-two">
                <div className="grid gap-1.5">
                  <label htmlFor="rp-amen-date" className="text-xs text-portal-slate">
                    {elevator ? "Moving date" : "Event date"}
                  </label>
                  <input
                    ref={dateRef}
                    id="rp-amen-date"
                    type="date"
                    min={todayDateIso}
                    value={form.dateIso}
                    required
                    aria-describedby="rp-amen-date-err"
                    onChange={(e) => form.updateDate(e.target.value)}
                    className="min-h-[48px] w-full rounded-[8px] border border-portal-line-2 bg-white px-3 py-2.5 text-base"
                  />
                  {form.dateError && (
                    <p id="rp-amen-date-err" role="alert" className="m-0 mt-1 text-xs text-danger">
                      {form.dateError}
                    </p>
                  )}
                </div>

                {!elevator && (
                  <div className="grid gap-1.5">
                    <label htmlFor="rp-amen-guests" className="text-xs text-portal-slate">
                      {guestFee ? "Number of guests" : "Guests"}
                    </label>
                    <select
                      id="rp-amen-guests"
                      value={form.guests}
                      onChange={(e) => form.updateGuests(e.target.value)}
                      className="min-h-[48px] w-full rounded-[8px] border border-portal-line-2 bg-white px-3 py-2.5 text-base"
                    >
                      {guestFee
                        ? Array.from({ length: guestFee.included ? 31 : 30 }, (_, i) => {
                            const count = guestFee.included ? i : i + 1;
                            return (
                              <option key={count} value={count}>
                                {count} {count === 1 ? "guest" : "guests"}
                              </option>
                            );
                          })
                        : guestRanges.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                    </select>
                  </div>
                )}
              </div>
            </fieldset>

            <fieldset className="m-0 border-0 p-0">
              <legend className="mb-3 p-0 text-sm font-semibold">
                <span className="rp-amen-step">3</span>How long?
              </legend>
              <div className="flex flex-wrap gap-2">
                {durations.map((dur) => (
                  <label key={dur} className="rp-amen-chip">
                    <input
                      type="radio"
                      name="duration"
                      value={dur}
                      checked={form.duration === dur}
                      onChange={() => form.updateDuration(dur)}
                    />
                    <span>
                      {dur} {dur === 1 ? "hour" : "hours"}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="m-0 border-0 p-0">
              <legend className="mb-3 p-0 text-sm font-semibold">
                <span className="rp-amen-step">4</span>Start time
              </legend>
              <div ref={startContainerRef} className="flex flex-wrap gap-2">
                {startHours.map((hour) => {
                  const bad = form.isStartBad(hour);
                  return (
                    <label key={hour} className="rp-amen-chip">
                      <input
                        type="radio"
                        name="start"
                        value={hour}
                        disabled={bad}
                        checked={!bad && form.startHour === hour}
                        onChange={() => form.updateStartHour(hour)}
                      />
                      <span>
                        {formatHour24(hour)}
                        {bad && <small>Outside hours</small>}
                      </span>
                    </label>
                  );
                })}
              </div>
              {form.timeError && (
                <p role="alert" className="m-0 mt-2 text-xs text-danger">
                  {form.timeError}
                </p>
              )}
              <p className="m-0 mt-2.5 text-xs text-portal-slate" aria-live="polite">
                {form.timeNote}
              </p>
            </fieldset>
          </section>

          <BookingSummary
            space={form.selectedSpace}
            buildingName={buildingName}
            unitLabel={unitLabel}
            formattedDate={form.formattedDate}
            formattedTime={form.formattedTime}
            guests={form.guestLabel}
            paidGuests={form.guestPricing?.quantity}
            duration={form.duration}
            rentalCents={form.rentalCents}
            cleaningCents={form.cleaningCents}
            totalCents={form.totalCents}
            phone={phone}
            phoneHref={phoneHref}
            onSeeTerms={scrollToTerms}
          />
        </div>
      </form>

      <YourBookingsSection nowIso={nowIso} bookings={bookings} todayDateIso={todayDateIso} />

      {form.selectedSpace.pricing && (
        <ReservationTermsPanel
          headingRef={termsHeadingRef}
          sectionRef={termsSectionRef}
          facts={loungeFacts}
          rules={loungeRules}
          pdfUrl={agreement.pdfUrl}
          pdfFilename={agreement.pdfFilename}
        />
      )}

      <TermsConsentDialog
        key={String(dialogOpen)}
        open={dialogOpen}
        space={form.selectedSpace}
        unitLabel={unitLabel}
        formattedDate={form.formattedDate}
        formattedTime={form.formattedTime}
        guests={form.guestLabel}
        totalCents={form.totalCents}
        approvalDays={approvalDays}
        agreement={agreement}
        isSubmitting={isSubmitting}
        serverError={actionState.status === "error" ? actionState.error : undefined}
        onClose={() => setDialogOpen(false)}
        onConfirm={handleConfirm}
      />
    </div>
  );
}
