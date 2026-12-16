"use client";

import { useState } from "react";
import {
  bookingOptions,
  describeGuests,
  fitsHours,
  guestQuote,
  hasBookingNotice,
} from "@/lib/portal/guide-bookings";
import { formatDateNY, formatHour24 } from "@/lib/clock";
import type { PortalSpace } from "@/lib/data/portal-demo";

export interface UseBookingFormParams {
  spaces: readonly PortalSpace[];
  defaultSpaceId: PortalSpace["id"];
  defaultDateIso: string;
  defaultDurationHours: number;
  defaultStartHour: number;
  nowIso: string;
  defaultGuests: string;
}

export function useBookingForm({
  spaces,
  defaultSpaceId,
  defaultDateIso,
  defaultDurationHours,
  defaultStartHour,
  defaultGuests,
  nowIso,
}: UseBookingFormParams) {
  function defaults(space: PortalSpace) {
    const options = bookingOptions(space);
    const hours = options.guided ? 1 : defaultDurationHours;
    const start =
      options.startHours.includes(defaultStartHour) && fitsHours(space, defaultStartHour, hours)
        ? defaultStartHour
        : (options.startHours.find((hour) => fitsHours(space, hour, hours)) ?? null);
    return { hours, start, guests: space.guestFee ? "1" : defaultGuests };
  }
  const initial = defaults(spaces.find((s) => s.id === defaultSpaceId) ?? spaces[0]);
  const [spaceId, setSpaceId] = useState<PortalSpace["id"]>(defaultSpaceId);
  const [dateIso, setDateIso] = useState(defaultDateIso);
  const [guests, setGuests] = useState(initial.guests);
  const [duration, setDuration] = useState(initial.hours);
  const [startHour, setStartHour] = useState<number | null>(initial.start);
  const [timeNote, setTimeNote] = useState("");
  const [dateError, setDateError] = useState("");
  const [timeError, setTimeError] = useState("");
  const [successTitle, setSuccessTitle] = useState<string | null>(null);

  const selectedSpace = spaces.find((s) => s.id === spaceId) ?? spaces[0];

  const options = bookingOptions(selectedSpace);
  const isStartBad = (hour: number, dur = duration) => !fitsHours(selectedSpace, hour, dur);
  const noticeError = (date: string, hour: number) => {
    if (!options.guided || !date || hasBookingNotice(selectedSpace, date, hour, new Date(nowIso))) return "";
    return options.elevator ? "Reserve the elevator at least 48 hours in advance." : "Choose a future time.";
  };

  const updateSpace = (nextId: PortalSpace["id"]) => {
    const nextSpace = spaces.find((s) => s.id === nextId) ?? spaces[0];
    setSpaceId(nextId);
    setSuccessTitle(null);
    setDateError("");
    setTimeError("");
    setTimeNote("");
    const next = defaults(nextSpace);
    setGuests(next.guests);
    if (options.guided || bookingOptions(nextSpace).guided) {
      setDuration(next.hours);
      setStartHour(next.start);
    } else if (startHour !== null && !fitsHours(nextSpace, startHour, duration)) {
      setStartHour(null);
      setTimeNote("Choose a start time within opening hours.");
    }
  };

  const updateDuration = (nextDur: number) => {
    setDuration(nextDur);
    setSuccessTitle(null);
    if (startHour !== null && isStartBad(startHour, nextDur)) {
      setStartHour(null);
      setTimeNote("Your start time no longer fits before closing. Please choose another.");
    } else {
      setTimeNote("");
    }
  };

  const updateStartHour = (nextHour: number) => {
    setDateError("");
    setStartHour(nextHour);
    setTimeError("");
    setTimeNote("");
    setSuccessTitle(null);
  };

  const updateDate = (nextDate: string) => {
    setDateIso(nextDate);
    setDateError("");
    setSuccessTitle(null);
  };

  const updateGuests = (nextGuests: string) => {
    setGuests(nextGuests);
    setSuccessTitle(null);
  };

  const formattedDate = dateIso ? formatDateNY(dateIso) : "Choose a date";
  const formattedTime =
    startHour !== null
      ? `${formatHour24(startHour)}–${formatHour24(startHour + duration)}`
      : "Choose a start time";

  const rentalCents = selectedSpace.pricing ? duration * selectedSpace.pricing.hourlyRateCents : 0;
  const cleaningCents = selectedSpace.pricing ? selectedSpace.pricing.cleaningFeeCents : 0;
  const guestPricing = guestQuote(selectedSpace, Number(guests));
  const totalCents = guestPricing?.totalCents ?? rentalCents + cleaningCents;

  return {
    selectedSpace,
    options,
    noticeError,
    guestPricing,
    guestLabel: describeGuests(selectedSpace, guests),
    spaceId,
    dateIso,
    guests,
    duration,
    startHour,
    timeNote:
      timeNote ||
      (options.guided ? selectedSpace.hoursLabel : "Setup and cleanup are included in your reserved time."),
    dateError,
    timeError,
    successTitle,
    formattedDate,
    formattedTime,
    rentalCents,
    cleaningCents,
    totalCents,
    isStartBad,
    updateSpace,
    updateDuration,
    updateStartHour,
    updateDate,
    updateGuests,
    setDateError,
    setTimeError,
    setSuccessTitle,
  };
}
