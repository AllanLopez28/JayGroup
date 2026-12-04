"use client";

import Image from "next/image";
import { PortalIcon } from "@/components/portal/icons/PortalIcons";
import {
  Button,
  Card,
  KeyValueList,
  Sheet,
  StatusPill,
  Stepper,
  type KeyValueItem,
  type SheetRow,
  type StepperItem,
} from "@/components/portal/ui";
import { daysBetweenIso, formatDateNY, formatMoneyCents } from "@/lib/clock";
import { getActiveOption } from "@/lib/renewals/rules";
import type { RenewalOffer, RenewalView } from "@/lib/renewals/types";

export const STEP_INDEX: Record<RenewalView, number> = {
  not_due: -1,
  offer: 0,
  review: 1,
  method: 2,
  esign_requested: 2,
  esign_sent: 2,
  visit_pick: 2,
  visit_requested: 2,
  visit_scheduled: 2,
  upload: 2,
  upload_review: 2,
  changes: 2,
  countersign: 3,
  completed: 4,
  declined: -1,
};

const METHOD_STEP_LABEL = {
  esign: "Signing electronically",
  visit: "Signing at a visit",
  upload: "Signing by upload",
} as const;

export function RenewalDeadlineChip({
  offer,
  view,
  todayRenewalIso,
}: {
  offer: RenewalOffer;
  view: RenewalView;
  todayRenewalIso: string;
}) {
  if (
    view === "not_due" ||
    view === "countersign" ||
    view === "completed" ||
    view === "declined"
  ) {
    return null;
  }
  const signPhase = STEP_INDEX[view] === 2;
  const targetIso = signPhase ? offer.signByIso : offer.respondByIso;
  const daysLeft = daysBetweenIso(todayRenewalIso, targetIso);

  return (
    <div className={`rp-deadline ${daysLeft <= 14 ? "is-urgent" : ""}`.trim()}>
      <span className="rp-deadline-ring">
        <PortalIcon name="calendar" size={16} />
      </span>
      <span>
        {signPhase ? "Sign by" : "Respond by"}{" "}
        <b>{formatDateNY(targetIso, { month: "short", day: "numeric" })}</b> ·{" "}
        {daysLeft} days left
      </span>
    </div>
  );
}

export function RenewalStepper({
  offer,
  view,
  draftTerm,
}: {
  offer: RenewalOffer;
  view: RenewalView;
  draftTerm: 12 | 24 | null;
}) {
  const s = STEP_INDEX[view];
  if (s < 0) {
    return null;
  }

  const chosenTerm =
    offer.acceptedTermMonths ?? draftTerm ?? offer.selectedTermMonths;

  const raw: readonly [string, string][] = [
    ["Choose term", chosenTerm ? `${chosenTerm} months` : ""],
    ["Accept", s > 1 ? "Done" : ""],
    [
      "Sign",
      s === 2 && offer.method
        ? METHOD_STEP_LABEL[offer.method]
        : s > 2
          ? "All signed"
          : "",
    ],
    ["Final signature", s >= 4 ? "Done" : s === 3 ? "In progress" : ""],
  ];

  const items: StepperItem[] = raw.map(([label, sublabel], idx) => ({
    label,
    sublabel: sublabel || undefined,
    state: idx < s ? "done" : idx === s ? "current" : "upcoming",
  }));

  return <Stepper items={items} ariaLabel="Renewal progress" />;
}

export function RenewalAside({
  offer,
  view,
  draftTerm,
  onAskManager,
}: {
  offer: RenewalOffer;
  view: RenewalView;
  draftTerm: 12 | 24 | null;
  onAskManager: () => void;
}) {
  const step = STEP_INDEX[view];
  const accepted = step >= 2;
  const termToShow =
    offer.acceptedTermMonths ?? draftTerm ?? offer.selectedTermMonths;
  const activeOption = termToShow
    ? offer.options.find((o) => o.termMonths === termToShow) ?? null
    : null;

  const items: KeyValueItem[] = [
    {
      label: "Current rent",
      value: `${formatMoneyCents(offer.currentRentCents)}/mo`,
    },
    { label: "Current lease ends", value: offer.currentEndLabel },
  ];

  if (activeOption && step >= 0) {
    items.push(
      {
        label: accepted ? "New term" : "Selected term",
        value: `${activeOption.termMonths} months`,
        highlight: true,
      },
      {
        label: "New rent",
        value: `${formatMoneyCents(activeOption.monthlyRentCents)}/mo`,
        highlight: true,
      },
      { label: "Starts", value: activeOption.startLabel }
    );
  }

  if (view === "completed") {
    items.push({ label: "Reference", value: offer.ref });
  }

  return (
    <div className="rp-aside">
      <Card className="rp-home" ariaLabel="Your home">
        {view !== "completed" && (
          <div className="rp-home-ph">
            <Image
              src={offer.photoUrl}
              alt={offer.building}
              fill
              sizes="(max-width: 1100px) 50vw, 340px"
              className="object-cover object-[center_38%]"
            />
            <span>{offer.building}</span>
          </div>
        )}
        <div className="rp-home-bd">
          <h3>{offer.unit}</h3>
          <span className="rp-muted" style={{ fontSize: 14 }}>
            {offer.residents.map((r) => r.name).join(" · ")}
          </span>
          <KeyValueList items={items} />
        </div>
      </Card>

      <Card ariaLabelledBy="rp-help-title">
        <p className="rp-lbl">Questions?</p>
        <div className="rp-mgr">
          <span className="rp-mgr-av" aria-hidden="true">
            {offer.manager.initials}
          </span>
          <div>
            <h3 id="rp-help-title" style={{ margin: "0 0 2px", fontSize: 16 }}>
              {offer.manager.name}
            </h3>
            <span className="rp-muted" style={{ fontSize: 14 }}>
              Your {offer.manager.role}
            </span>
          </div>
        </div>
        <div className="rp-row" style={{ gap: 8 }}>
          <Button size="sm" onClick={onAskManager}>
            Message {offer.manager.name}
          </Button>
        </div>
        <p className="rp-contact">
          Call {offer.manager.phone}
          <br />
          {offer.manager.email}
          <br />
          Replies within 1 business day
        </p>
      </Card>
    </div>
  );
}

export function RenewalSummarySheet({
  offer,
  draftTerm,
  editable,
  onChangeTerm,
}: {
  offer: RenewalOffer;
  draftTerm?: 12 | 24 | null;
  editable?: boolean;
  onChangeTerm?: () => void;
}) {
  const opt =
    (draftTerm
      ? offer.options.find((o) => o.termMonths === draftTerm)
      : undefined) ?? getActiveOption(offer);

  const rows: SheetRow[] = [
    {
      label: "Lease term",
      highlight: true,
      value: (
        <>
          {opt.termMonths} months
          {editable && onChangeTerm ? (
            <>
              {" "}
              ·{" "}
              <button
                type="button"
                className="rp-link"
                style={{ minHeight: 0, padding: 0, fontSize: 14 }}
                onClick={onChangeTerm}
              >
                Change
              </button>
            </>
          ) : null}
        </>
      ),
    },
    {
      label: "Monthly rent",
      highlight: true,
      value: formatMoneyCents(opt.monthlyRentCents),
    },
    { label: "Starts", value: opt.startLabel },
    { label: "Ends", value: opt.endLabel },
    { label: "Apartment", value: `${offer.unit} · ${offer.building}` },
    { label: "Reference", value: offer.ref },
  ];

  return <Sheet rows={rows} />;
}

export function RenewalSignersList({
  offer,
  allowRemind,
  pendingId,
  onRemind,
}: {
  offer: RenewalOffer;
  allowRemind: boolean;
  pendingId?: string | null;
  onRemind?: (residentId: string) => void;
}) {
  return (
    <ul className="rp-signers">
      {offer.signing.signers.map((signer) => (
        <li key={signer.residentId}>
          <span className="rp-row" style={{ gap: 10 }}>
            <span className="rp-signer-av" aria-hidden="true">
              {signer.initials}
            </span>
            <span>{signer.name}</span>
          </span>
          <span className="rp-row" style={{ gap: 10 }}>
            {signer.signed ? (
              <StatusPill tone="ok">✓ Signed</StatusPill>
            ) : (
              <StatusPill tone="pend">Waiting to sign</StatusPill>
            )}
            {allowRemind && !signer.signed && onRemind && (
              <button
                type="button"
                className="rp-link"
                disabled={signer.reminderSent || pendingId === signer.residentId}
                onClick={() => onRemind(signer.residentId)}
              >
                {signer.reminderSent ? "Reminder sent" : "Send reminder"}
              </button>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
