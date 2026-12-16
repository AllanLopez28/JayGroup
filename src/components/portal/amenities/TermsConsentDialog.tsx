"use client";

import { useEffect, useRef, useState } from "react";
import { PortalIcon } from "@/components/portal/icons/PortalIcons";
import { Dialog } from "@/components/portal/ui";
import { formatMoneyCents } from "@/lib/clock";
import type { LoungeAgreementData } from "@/lib/data/lounge-agreement";
import type { PortalSpace } from "@/lib/data/portal-demo";

export interface TermsConsentDialogProps {
  open: boolean;
  space: PortalSpace;
  unitLabel: string;
  formattedDate: string;
  formattedTime: string;
  guests: string;
  totalCents: number;
  approvalDays: number;
  agreement: LoungeAgreementData;
  isSubmitting: boolean;
  serverError?: string;
  onClose: () => void;
  onConfirm: () => void;
}

export function TermsConsentDialog({
  open,
  space,
  unitLabel,
  formattedDate,
  formattedTime,
  guests,
  totalCents,
  approvalDays,
  agreement,
  isSubmitting,
  serverError,
  onClose,
  onConfirm,
}: TermsConsentDialogProps) {
  const [checked, setChecked] = useState(false);
  const [consentError, setConsentError] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const checkboxRef = useRef<HTMLInputElement>(null);

  const isLounge = Boolean(space.pricing);

  useEffect(() => {
    if (open && bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }
  }, [open]);

  const handleClose = () => {
    if (isSubmitting) {
      return;
    }
    setChecked(false);
    setConsentError(false);
    onClose();
  };

  const handleConfirmClick = () => {
    if (isSubmitting) {
      return;
    }
    if (!checked) {
      setConsentError(true);
      checkboxRef.current?.focus();
      return;
    }
    onConfirm();
  };

  return (
    <Dialog
      open={open}
      labelledBy="rp-terms-modal-title"
      describedBy="rp-terms-modal-desc"
      className="rp-terms-dialog"
      preventClose={isSubmitting}
      onClose={handleClose}
    >
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-portal-line px-7 pb-5 pt-6">
        <div>
          <p className="m-0 mb-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-brass-dark">
            Review before reserving
          </p>
          <h2 id="rp-terms-modal-title" className="rp-terms-modal-h2">
            Terms &amp; conditions
          </h2>
        </div>
        <button
          type="button"
          onClick={handleClose}
          disabled={isSubmitting}
          aria-label="Close terms and conditions"
          className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full border border-portal-line bg-white text-portal-night disabled:cursor-not-allowed disabled:opacity-50"
        >
          <PortalIcon name="close" size={18} />
        </button>
      </header>

      <div
        ref={bodyRef}
        className="overflow-auto overscroll-contain px-7 py-6"
      >
        <div className="mb-5 grid grid-cols-2 gap-3.5 rounded-[10px] border border-portal-line bg-portal-bg p-[18px] sm:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <small className="mb-0.5 block text-[10px] text-portal-slate">
              Space
            </small>
            <b className="block text-xs">{space.name}</b>
          </div>
          <div>
            <small className="mb-0.5 block text-[10px] text-portal-slate">
              Date
            </small>
            <b className="block text-xs">{formattedDate}</b>
          </div>
          <div>
            <small className="mb-0.5 block text-[10px] text-portal-slate">
              Time
            </small>
            <b className="block text-xs">{formattedTime}</b>
          </div>
          <div>
            <small className="mb-0.5 block text-[10px] text-portal-slate">
              {space.id === "move-in-elevator" ? "Service" : "Guests"}
            </small>
            <b className="block text-xs">{guests}</b>
          </div>
          <div>
            <small className="mb-0.5 block text-[10px] text-portal-slate">
              Apartment
            </small>
            <b className="block text-xs">{unitLabel}</b>
          </div>
          <div>
            <small className="mb-0.5 block text-[10px] text-portal-slate">
              Estimated total
            </small>
            <b className="block text-xs">
              {totalCents > 0 ? formatMoneyCents(totalCents) : "No charge"}
            </b>
          </div>
        </div>

        {isLounge && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-portal-line pb-5 pt-0.5">
            <div>
              <h3 className="m-0 mb-1 text-[15px] font-bold">
                {agreement.documentTitle}
              </h3>
              <p
                id="rp-terms-modal-desc"
                className="m-0 text-[11px] text-portal-slate"
              >
                {agreement.documentSubtitle}
              </p>
            </div>
            <a
              href={agreement.pdfUrl}
              download={agreement.pdfFilename}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-portal-line-2 bg-white px-4 text-[10px] font-semibold uppercase tracking-[0.07em] text-navy no-underline hover:bg-portal-tint"
            >
              <PortalIcon name="download" size={16} />
              <span>Download full agreement</span>
            </a>
          </div>
        )}

        <p
          id={!isLounge ? "rp-terms-modal-desc" : undefined}
          className="mb-6 border-l-[3px] border-brass bg-portal-brass-soft px-4 py-3 text-xs text-[#4e4231]"
        >
          {isLounge ? agreement.headerNotice : agreement.generalSpaceNotice}
          {space.guestFee && " You can cancel online before the start time for a full refund of any guest fees."}
        </p>

        {isLounge && (
          <div>
            {agreement.sections.map((section) => (
              <div key={section.title}>
                <h3 className="rp-terms-section-title">{section.title}</h3>
                {section.clauses.map((clause) => (
                  <section
                    key={`${section.title}-${clause.number}`}
                    className="my-5 grid grid-cols-[28px_minmax(0,1fr)] gap-3"
                  >
                    <span className="pt-0.5 text-[11px] text-brass-dark">
                      {clause.number}
                    </span>
                    <div>
                      <h4 className="m-0 mb-1.5 text-xs font-semibold">
                        {clause.title}
                      </h4>
                      <p className="m-0 text-[11px] leading-[1.8] text-portal-slate">
                        {clause.body}
                      </p>
                    </div>
                  </section>
                ))}
              </div>
            ))}

            <p className="mb-0 mt-6 border-l-[3px] border-brass bg-portal-brass-soft px-4 py-3 text-xs text-[#4e4231]">
              {agreement.footerNotice}
            </p>
          </div>
        )}
      </div>

      <footer className="shrink-0 border-t border-portal-line bg-white px-7 pb-5 pt-4">
        <label className="flex min-h-[44px] cursor-pointer items-start gap-2.5 text-[11px] leading-[1.7]">
          <input
            ref={checkboxRef}
            type="checkbox"
            checked={checked}
            disabled={isSubmitting}
            aria-describedby="rp-consent-error"
            onChange={(e) => {
              setChecked(e.target.checked);
              if (e.target.checked) {
                setConsentError(false);
              }
            }}
            className="mt-0.5 h-[18px] w-[18px] shrink-0 accent-navy"
          />
          <span>
            {isLounge
              ? agreement.consentLabel
              : agreement.generalSpaceConsentLabel}
          </span>
        </label>

        {(consentError || serverError) && (
          <p
            id="rp-consent-error"
            role="alert"
            className="m-0 ml-7 mt-1 text-xs font-semibold text-danger"
          >
            {serverError ?? "Please read and accept the terms before confirming."}
          </p>
        )}

        {totalCents > 0 && (
          <p className="m-0 mt-3 rounded-[8px] border border-portal-line bg-portal-tint px-3.5 py-2.5 text-xs leading-[1.5] text-portal-slate">
            We&apos;ll place a hold of {formatMoneyCents(totalCents)} on your
            card. You&apos;re only charged if The Fleet approves your
            reservation within {approvalDays} days.
          </p>
        )}

        <div className="mt-4 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            className="rp-btn is-ghost is-sm"
            disabled={isSubmitting}
            onClick={handleClose}
          >
            Back to reservation
          </button>
          <button
            type="button"
            className="rp-btn is-sm"
            disabled={isSubmitting}
            aria-busy={isSubmitting}
            onClick={handleConfirmClick}
          >
            {isSubmitting
              ? totalCents > 0
                ? "Opening secure checkout…"
                : "Confirming..."
              : totalCents > 0 ? "Continue to Stripe" : "Confirm reservation"}
          </button>
        </div>
      </footer>
    </Dialog>
  );
}
