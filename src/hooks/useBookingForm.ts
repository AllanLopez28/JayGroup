"use client";

import { useState } from "react";
import { formatDateNY, formatHour24 } from "@/lib/clock";
import type { PortalSpace } from "@/lib/data/portal-demo";

export interface UseBookingFormParams {
  spaces: readonly PortalSpace[];
  defaultSpaceId: PortalSpace["id"];
  defaultDateIso: string;
  defaultDurationHours: number;
  defaultStartHour: number;
  defaultGuests: string;
}

export function useBookingForm({
  spaces,
  defaultSpaceId,
  defaultDateIso,
  defaultDurationHours,
  defaultStartHour,
  defaultGuests,
}: UseBookingFormParams) {
  const [spaceId, setSpaceId] = useState<PortalSpace["id"]>(defaultSpaceId);
  const [dateIso, setDateIso] = useState(defaultDateIso);
  const [guests, setGuests] = useState(defaultGuests);
  const [duration, setDuration] = useState(defaultDurationHours);
  const [startHour, setStartHour] = useState<number | null>(defaultStartHour);
  const [timeNote, setTimeNote] = useState("");
  const [dateError, setDateError] = useState("");
  const [timeError, setTimeError] = useState("");
  const [successTitle, setSuccessTitle] = useState<string | null>(null);

  const selectedSpace =
    spaces.find((s) => s.id === spaceId) ?? spaces[0];

  const isStartBad = (
    hour: number,
    sp: PortalSpace = selectedSpace,
    dur: number = duration
  ) => hour + dur > sp.closeHour || hour < sp.openHour;

  const updateSpace = (nextId: PortalSpace["id"]) => {
    const nextSpace = spaces.find((s) => s.id === nextId) ?? spaces[0];
    setSpaceId(nextId);
    setSuccessTitle(null);
    if (startHour !== null && isStartBad(startHour, nextSpace, duration)) {
      setStartHour(null);
      setTimeNote(
        "Your start time no longer fits before closing. Please choose another."
      );
    } else {
      setTimeNote("");
    }
  };

  const updateDuration = (nextDur: number) => {
    setDuration(nextDur);
    setSuccessTitle(null);
    if (startHour !== null && isStartBad(startHour, selectedSpace, nextDur)) {
      setStartHour(null);
      setTimeNote(
        "Your start time no longer fits before closing. Please choose another."
      );
    } else {
      setTimeNote("");
    }
  };

  const updateStartHour = (nextHour: number) => {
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

  const rentalCents = selectedSpace.pricing
    ? duration * selectedSpace.pricing.hourlyRateCents
    : 0;
  const cleaningCents = selectedSpace.pricing
    ? selectedSpace.pricing.cleaningFeeCents
    : 0;
  const totalCents = selectedSpace.pricing ? rentalCents + cleaningCents : 0;

  return {
    selectedSpace,
    spaceId,
    dateIso,
    guests,
    duration,
    startHour,
    timeNote:
      timeNote || "Setup and cleanup are included in your reserved time.",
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
