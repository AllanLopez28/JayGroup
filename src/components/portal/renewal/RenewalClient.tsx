"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { PortalIcon } from "@/components/portal/icons/PortalIcons";
import {
  RenewalAside,
  RenewalDeadlineChip,
  RenewalSignersList,
  RenewalStepper,
  RenewalSummarySheet,
} from "@/components/portal/renewal/RenewalChrome";
import {
  AskManagerDialog,
  DeclineDialog,
  SwitchMethodDialog,
  UpdateEmailDialog,
} from "@/components/portal/renewal/RenewalDialogs";
import { UploadLeaseView } from "@/components/portal/renewal/UploadLeaseView";
import { VisitPickView } from "@/components/portal/renewal/VisitPickView";
import {
  Alert,
  Button,
  Card,
  LinkButton,
  ProgressBar,
  Sheet,
  StatusPill,
  Tag,
  Tracker,
  type SheetRow,
  type TrackerItem,
} from "@/components/portal/ui";
import { useToast } from "@/components/sections/resident-portal/dashboard/ToastProvider";
import { formatDateNY, formatMoneyCents } from "@/lib/clock";
import { RENEWAL_DEMO_CONSTANTS } from "@/lib/data/renewals-demo";
import {
  acceptOffer,
  askManager,
  cancelVisit,
  changeSigningMethod,
  chooseSigningMethod,
  declineRenewal,
  markOfferViewed,
  reportEmailNotReceived,
  requestEmailCorrection,
  requestSignerReminder,
  requestVisit,
  type RenewalActionResult,
} from "@/lib/renewals/actions";
import {
  getActiveOption,
  signedCount,
  type VisitDateOption,
} from "@/lib/renewals/rules";
import { submitSignedLease } from "@/components/portal/renewal/submit-signed-lease";
import type {
  RenewalBanner,
  RenewalOffer,
  RenewalView,
  SigningMethod,
} from "@/lib/renewals/types";

export interface RenewalClientProps {
  offer: RenewalOffer;
  initialView: RenewalView;
  todayRenewalIso: string;
  visitDates: readonly VisitDateOption[];
}

export function RenewalClient({
  offer,
  initialView,
  todayRenewalIso,
  visitDates,
}: RenewalClientProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const [isPending, startTransition] = useTransition();

  const [draftTerm, setDraftTerm] = useState<12 | 24 | null>(
    offer.acceptedTermMonths ?? offer.selectedTermMonths
  );
  const [termError, setTermError] = useState("");
  const [draftMethod, setDraftMethod] = useState<SigningMethod | null>(
    offer.method
  );
  const [methodError, setMethodError] = useState("");
  const [banner, setBanner] = useState<RenewalBanner | null>(null);
  const [actionError, setActionError] = useState("");
  const [remindingId, setRemindingId] = useState<string | null>(null);

  const [declineOpen, setDeclineOpen] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [switchOpen, setSwitchOpen] = useState(false);

  const viewRef = useRef<HTMLDivElement>(null);
  const prevViewRef = useRef<RenewalView>(initialView);

  // Mark offer viewed once on initial offer load
  useEffect(() => {
    if (offer.stage === "offer" && !offer.viewedAtIso) {
      void markOfferViewed();
    }
  }, [offer.stage, offer.viewedAtIso]);

  // Focus h2 & scroll top on view change
  useEffect(() => {
    if (prevViewRef.current === initialView) {
      return;
    }
    prevViewRef.current = initialView;
    const raf = window.requestAnimationFrame(() => {
      const h2 = viewRef.current?.querySelector<HTMLElement>("h2");
      if (h2) {
        h2.tabIndex = -1;
        h2.focus({ preventScroll: true });
      }
      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [initialView]);

  const navigateStep = (step: string | null) => {
    const url = step
      ? `/resident-portal/dashboard/renewal?step=${encodeURIComponent(step)}`
      : "/resident-portal/dashboard/renewal";
    router.push(url);
    router.refresh();
  };

  const applyActionResult = (res: RenewalActionResult) => {
    if (!res.ok) {
      setActionError(res.error ?? "Something went wrong. Please try again.");
      return;
    }
    setActionError("");
    if (res.banner) {
      setBanner(res.banner);
    }
    if (res.toast) {
      showToast(res.toast, 3400);
    }
    if (res.redirectStep !== undefined) {
      navigateStep(res.redirectStep);
    } else {
      router.refresh();
    }
  };

  const runAction = (fn: () => Promise<RenewalActionResult>) => {
    startTransition(async () => {
      const res = await fn();
      applyActionResult(res);
    });
  };

  const activeOpt =
    (draftTerm
      ? offer.options.find((o) => o.termMonths === draftTerm)
      : undefined) ?? getActiveOption(offer);

  const collectedSignatures = signedCount(offer);
  const primaryEmail = offer.residents[0]?.email ?? "";

  const visitFallback = offer.signing.visit ?? {
    dateIso: "2027-05-12",
    windowStart: "14:00",
    windowLabel: "2–4 PM",
    phone: "(555) 010-0000",
    language: "English",
    attendeeIds: offer.residents.map((r) => r.id),
    notes: "",
  };

  const renderVisitSheet = (confirmed: boolean) => {
    const rows: SheetRow[] = [
      {
        label: "Date",
        highlight: true,
        value: formatDateNY(visitFallback.dateIso, {
          weekday: "long",
          month: "long",
          day: "numeric",
        }),
      },
      {
        label: "Time window",
        highlight: true,
        value: visitFallback.windowLabel,
      },
      ...(confirmed
        ? [{ label: "Team member", value: offer.manager.name }]
        : []),
      {
        label: "Attending",
        value: offer.residents
          .filter((r) => visitFallback.attendeeIds.includes(r.id))
          .map((r) => r.name)
          .join(", "),
      },
      { label: "Contact", value: visitFallback.phone },
    ];
    return <Sheet rows={rows} />;
  };

  const renderView = () => {
    switch (initialView) {
      case "not_due":
        return (
          <div>
            <Tag icon="clock">Coming soon</Tag>
            <h2 className="rp-h2" tabIndex={-1}>
              Your renewal offer isn&apos;t ready yet
            </h2>
            <p className="rp-sub">
              Your offer will appear here around{" "}
              <strong>{offer.estOfferLabel}</strong>, and we&apos;ll email you
              as soon as it&apos;s available. There&apos;s nothing you need to
              do for now.
            </p>
            <ol className="rp-num">
              <li>
                <div>
                  <b>Choose your term</b>
                  <p>
                    12 or 24 months, with the rent for each shown up front.
                  </p>
                </div>
              </li>
              <li>
                <div>
                  <b>Accept online</b>
                  <p>Review the details before anything is signed.</p>
                </div>
              </li>
              <li>
                <div>
                  <b>Sign your way</b>
                  <p>
                    Electronically, at a visit, or by uploading a signed copy.
                  </p>
                </div>
              </li>
            </ol>
            <div className="rp-note">
              Planning ahead? You can message {offer.manager.name} at any time
              about your renewal.
            </div>
          </div>
        );

      case "offer":
        return (
          <div>
            <h2 className="rp-h2" tabIndex={-1}>
              Daniel, we&apos;d be glad to have you stay at {offer.building}.
            </h2>
            <p className="rp-sub">
              Choose the lease term that suits you. Your new lease would start{" "}
              <strong>{offer.options[0].startLabel}</strong>, right after your
              current one ends.
            </p>

            <fieldset
              className="rp-terms-grid"
              aria-describedby="rp-term-err"
            >
              <legend className="sr-only">Lease term</legend>
              {offer.options.map((opt) => {
                const diffCents = opt.monthlyRentCents - offer.currentRentCents;
                const pct = (
                  (diffCents / offer.currentRentCents) *
                  100
                ).toFixed(1);
                return (
                  <label key={opt.termMonths} className="rp-opt">
                    <input
                      type="radio"
                      name="term"
                      value={opt.termMonths}
                      checked={draftTerm === opt.termMonths}
                      onChange={() => {
                        setDraftTerm(opt.termMonths);
                        setTermError("");
                      }}
                    />
                    <span className="rp-opt-box">
                      <span className="rp-radio-dot" aria-hidden="true" />
                      <span className="rp-term-n">{opt.termMonths}</span>
                      <span className="rp-term-u">MONTHS</span>
                      <span className="rp-term-p">
                        {formatMoneyCents(opt.monthlyRentCents)}{" "}
                        <small>/ month</small>
                      </span>
                      <span className="rp-term-chg">
                        +{formatMoneyCents(diffCents)} a month (+{pct}%)
                        compared with today
                      </span>
                      <span className="rp-term-meta">
                        <span>
                          <PortalIcon name="calendar" size={16} />
                          {opt.startLabel} – {opt.endLabel}
                        </span>
                        <span>
                          <PortalIcon name="lock" size={16} />
                          Rent stays the same until {opt.fixedUntilLabel}
                        </span>
                      </span>
                    </span>
                  </label>
                );
              })}
            </fieldset>

            <div className="rp-row is-ctas">
              <Button
                arrow
                onClick={() => {
                  if (!draftTerm) {
                    setTermError("Choose 12 or 24 months to continue.");
                    return;
                  }
                  setBanner(null);
                  navigateStep("review");
                }}
              >
                {draftTerm ? `Continue with ${draftTerm} months` : "Continue"}
              </Button>
              {termError && (
                <p id="rp-term-err" role="alert" className="rp-err-msg">
                  {termError}
                </p>
              )}
            </div>

            <hr className="rp-sep" />
            <div className="rp-row" style={{ gap: "6px 24px" }}>
              <button
                type="button"
                className="rp-link"
                onClick={() => setAskOpen(true)}
              >
                Ask about a different term
              </button>
              <button
                type="button"
                className="rp-link is-quiet"
                onClick={() => setDeclineOpen(true)}
              >
                I don&apos;t plan to renew
              </button>
            </div>
          </div>
        );

      case "review":
        return (
          <div>
            <h2 className="rp-h2" tabIndex={-1}>
              Review your renewal
            </h2>
            <p className="rp-sub">
              Check the details below. You&apos;ll choose how to sign in the
              next step.
            </p>

            <RenewalSummarySheet
              offer={offer}
              draftTerm={draftTerm}
              editable
              onChangeTerm={() => navigateStep(null)}
            />

            <p className="rp-lbl" style={{ marginTop: 24 }}>
              Residents who will sign
            </p>
            <div className="rp-row" style={{ gap: 6 }}>
              {offer.residents.map((r) => (
                <Tag key={r.id} icon="user" neutral>
                  {r.name}
                </Tag>
              ))}
            </div>

            <Alert kind="info" title="Nothing is signed yet" className="mt-3.5">
              Accepting reserves this rent and term for you. Your renewal is
              final once every resident signs and The Jay Group adds the final
              signature.
            </Alert>

            <div className="rp-row is-ctas">
              <Button
                arrow
                disabled={isPending}
                onClick={() =>
                  runAction(() => acceptOffer(activeOpt.termMonths))
                }
              >
                {isPending
                  ? "Accepting..."
                  : `Accept ${activeOpt.termMonths} months at ${formatMoneyCents(activeOpt.monthlyRentCents)}`}
              </Button>
              <Button variant="ghost" onClick={() => navigateStep(null)}>
                Back
              </Button>
            </div>
          </div>
        );

      case "method": {
        const methodOptions: readonly {
          id: SigningMethod;
          icon: "pen" | "home" | "up";
          title: string;
          subtitle: string;
          facts: readonly [icon: "clock" | "user", label: string][];
          recommended?: boolean;
          cta: string;
        }[] = [
          {
            id: "esign",
            icon: "pen",
            title: "Sign electronically",
            subtitle:
              "From your phone or computer, through Dropbox Sign. Free, no account needed.",
            facts: [
              ["clock", "About 5 minutes"],
              ["user", "Each resident gets their own email"],
            ],
            recommended: true,
            cta: "Continue with e-signature",
          },
          {
            id: "visit",
            icon: "home",
            title: "Schedule a visit",
            subtitle: "A team member brings the printed lease to your apartment.",
            facts: [
              ["clock", "About 20 minutes"],
              ["user", "Bring a photo ID"],
            ],
            cta: "Continue to pick a time",
          },
          {
            id: "upload",
            icon: "up",
            title: "Print, sign and upload",
            subtitle:
              "Download the lease, sign every page and upload a scan or photos.",
            facts: [
              ["clock", "About 20 minutes"],
              ["user", "Needs a printer"],
            ],
            cta: "Continue to upload",
          },
        ];

        const activeMethodObj = methodOptions.find((m) => m.id === draftMethod);

        return (
          <div>
            <h2 className="rp-h2" tabIndex={-1}>
              How would you like to sign?
            </h2>
            <p className="rp-sub">
              Everyone on the lease signs. Please finish by{" "}
              <strong>{formatDateNY(offer.signByIso)}</strong>. You can switch
              methods until the lease is signed.
            </p>

            <fieldset
              className="rp-methods"
              aria-describedby="rp-method-err"
            >
              <legend className="sr-only">Signing method</legend>
              {methodOptions.map((m) => (
                <label key={m.id} className="rp-opt rp-method">
                  <input
                    type="radio"
                    name="method"
                    value={m.id}
                    checked={draftMethod === m.id}
                    onChange={() => {
                      setDraftMethod(m.id);
                      setMethodError("");
                    }}
                  />
                  <span className="rp-opt-box">
                    <span className="rp-radio-dot" aria-hidden="true" />
                    <span className="rp-method-ic">
                      <PortalIcon name={m.icon} size={22} />
                    </span>
                    <span>
                      <b className="block text-base">
                        {m.title}
                        {m.recommended && (
                          <span className="rp-method-rec">Fastest</span>
                        )}
                      </b>
                      <span className="mt-0.5 block text-sm text-portal-slate">
                        {m.subtitle}
                      </span>
                      <span className="rp-method-facts">
                        {m.facts.map(([ic, label]) => (
                          <span key={label}>
                            <PortalIcon name={ic} size={16} />
                            {label}
                          </span>
                        ))}
                      </span>
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>

            <div className="rp-row is-ctas">
              <Button
                arrow
                disabled={isPending}
                onClick={() => {
                  if (!draftMethod) {
                    setMethodError("Choose how you'd like to sign.");
                    return;
                  }
                  setBanner(null);
                  runAction(() => chooseSigningMethod(draftMethod));
                }}
              >
                {activeMethodObj ? activeMethodObj.cta : "Continue"}
              </Button>
              {methodError && (
                <p id="rp-method-err" role="alert" className="rp-err-msg">
                  {methodError}
                </p>
              )}
            </div>
          </div>
        );
      }

      case "esign_requested": {
        const items: TrackerItem[] = [
          {
            title: "Offer accepted",
            subtitle: `${activeOpt.termMonths} months at ${formatMoneyCents(activeOpt.monthlyRentCents)}/month`,
            state: "done",
          },
          {
            title: "Lease sent to your email",
            subtitle: `Expected by ${formatDateNY(RENEWAL_DEMO_CONSTANTS.esignExpectedIso, { weekday: "short", month: "short", day: "numeric" })}`,
            state: "current",
          },
          {
            title: "Every resident signs",
            subtitle: "Daniel and Ana each receive their own link",
            state: "upcoming",
          },
          {
            title: "Final signature",
            subtitle: `${offer.manager.name}, ${offer.manager.role}`,
            state: "upcoming",
          },
        ];

        return (
          <div>
            <Tag icon="pen">Electronic signature</Tag>
            <h2 className="rp-h2" tabIndex={-1}>
              We&apos;re preparing your lease
            </h2>
            <p className="rp-sub">
              {offer.manager.name} will send it through Dropbox Sign within 1
              business day. We&apos;ll email you the moment it&apos;s on its
              way.
            </p>
            <Tracker items={items} />
            <p className="rp-lbl">We&apos;ll send it to</p>
            <div className="rp-mail">
              <b>{primaryEmail}</b>
              <span>
                Ana Reyes receives her own email at the address on file.
              </span>
            </div>
            <div
              className="rp-row"
              style={{ gap: "6px 22px", marginTop: 10 }}
            >
              <button
                type="button"
                className="rp-link"
                onClick={() => setEmailOpen(true)}
              >
                This email is wrong
              </button>
              <button
                type="button"
                className="rp-link is-quiet"
                onClick={() => setSwitchOpen(true)}
              >
                Sign another way
              </button>
            </div>
          </div>
        );
      }

      case "esign_sent":
        return (
          <div>
            <Tag icon="pen">Electronic signature</Tag>
            <h2 className="rp-h2" tabIndex={-1}>
              {collectedSignatures > 0
                ? "One more signature to go"
                : "Check your email to sign"}
            </h2>
            <p className="rp-sub">
              Your lease is waiting in Dropbox Sign. Please sign by{" "}
              <strong>{formatDateNY(offer.signByIso)}</strong>.
            </p>

            <div
              className="rp-row"
              style={{ justifyContent: "space-between" }}
            >
              <p className="rp-lbl" style={{ margin: 0 }}>
                Signatures
              </p>
              <span style={{ fontSize: 14, fontWeight: 700 }}>
                {collectedSignatures} of {offer.residents.length} signed
              </span>
            </div>

            <ProgressBar
              value={collectedSignatures}
              max={offer.residents.length}
              ariaLabel="Signatures collected"
            />

            <RenewalSignersList
              offer={offer}
              allowRemind
              pendingId={remindingId}
              onRemind={(id) => {
                setRemindingId(id);
                startTransition(async () => {
                  const res = await requestSignerReminder(id);
                  setRemindingId(null);
                  applyActionResult(res);
                });
              }}
            />

            <p className="rp-lbl" style={{ marginTop: 24 }}>
              Look for this email
            </p>
            <div className="rp-mail is-from">
              <span>From</span>
              <b>Dropbox Sign, on behalf of The Jay Group</b>
              <span>Subject</span>
              <b>
                Lease Renewal · {offer.unit} · {offer.building}
              </b>
              <span>Sent to</span>
              <b>{primaryEmail}</b>
            </div>

            <details className="rp-how">
              <summary>How to sign in Dropbox Sign (6 steps)</summary>
              <ol>
                <li>
                  Open the email and select <b>Review &amp; sign</b>.
                </li>
                <li>Agree to use electronic records and signatures.</li>
                <li>
                  Follow the arrows to each place to sign, initial or date.
                </li>
                <li>Type, draw or upload your signature.</li>
                <li>
                  Select <b>Finish</b>. A copy is emailed to you.
                </li>
                <li>
                  {offer.manager.name} signs last; the final lease appears in
                  Documents.
                </li>
              </ol>
            </details>

            <p className="rp-lbl" style={{ marginTop: 24 }}>
              Trouble signing?
            </p>
            <div className="rp-row" style={{ gap: "4px 22px" }}>
              <button
                type="button"
                className="rp-link"
                onClick={() => runAction(() => reportEmailNotReceived())}
              >
                I didn&apos;t get the email
              </button>
              <button
                type="button"
                className="rp-link"
                onClick={() => runAction(() => reportEmailNotReceived())}
              >
                The link expired
              </button>
              <button
                type="button"
                className="rp-link"
                onClick={() => setEmailOpen(true)}
              >
                My email is wrong
              </button>
              <button
                type="button"
                className="rp-link is-quiet"
                onClick={() => setSwitchOpen(true)}
              >
                Sign another way
              </button>
            </div>
          </div>
        );

      case "visit_pick":
        return (
          <VisitPickView
            offer={offer}
            visitDates={visitDates}
            isPending={isPending}
            onSubmit={(fd) => runAction(() => requestVisit(fd))}
            onAskManager={() => setAskOpen(true)}
            onChangeMethod={() => setSwitchOpen(true)}
          />
        );

      case "visit_requested":
        return (
          <div>
            <Tag icon="home">Visit</Tag>
            <h2 className="rp-h2" tabIndex={-1}>
              Waiting for confirmation
            </h2>
            <p className="rp-sub">
              We&apos;ll confirm your visit by email, usually within 1 business
              day.
            </p>
            {renderVisitSheet(false)}
            <div
              className="rp-row"
              style={{ marginTop: 14, gap: "6px 22px" }}
            >
              <button
                type="button"
                className="rp-link"
                onClick={() => navigateStep("visit_pick")}
              >
                Change day or time
              </button>
              <button
                type="button"
                className="rp-link is-quiet"
                onClick={() => runAction(() => cancelVisit())}
              >
                Cancel visit
              </button>
            </div>
          </div>
        );

      case "visit_scheduled":
        return (
          <div>
            <Alert kind="ok" title="Your visit is confirmed">
              A confirmation email with a calendar invite is on its way.
            </Alert>
            <h2 className="rp-h2" tabIndex={-1}>
              See you on{" "}
              {formatDateNY(visitFallback.dateIso, {
                weekday: "long",
                month: "long",
                day: "numeric",
              })}
            </h2>
            <p className="rp-sub">
              Please have every resident who&apos;s signing there with a photo
              ID. We&apos;ll send a reminder 24 hours before.
            </p>
            {renderVisitSheet(true)}
            <div className="rp-row is-ctas" style={{ marginTop: 18 }}>
              <LinkButton
                href="/resident-portal/dashboard/renewal/visit.ics"
                variant="ghost"
                download="lease-renewal-visit.ics"
              >
                Add to calendar
              </LinkButton>
              <button
                type="button"
                className="rp-link"
                onClick={() => navigateStep("visit_pick")}
              >
                Reschedule
              </button>
              <button
                type="button"
                className="rp-link is-quiet"
                onClick={() => runAction(() => cancelVisit())}
              >
                Cancel visit
              </button>
            </div>
          </div>
        );

      case "upload":
      case "changes":
        return (
          <UploadLeaseView
            offer={offer}
            isChanges={initialView === "changes"}
            isPending={isPending}
            onSubmit={(fd) => runAction(() => submitSignedLease(fd))}
            onChangeMethod={() => setSwitchOpen(true)}
          />
        );

      case "upload_review": {
        const latestUpload = offer.signing.uploads.at(-1);
        const submittedFiles = latestUpload?.files ?? [
          {
            id: "demo",
            name: "signed-lease.pdf",
            mimeType: "application/pdf",
            sizeBytes: 2_400_000,
          },
        ];

        return (
          <div>
            <Tag icon="up">Upload</Tag>
            <h2 className="rp-h2" tabIndex={-1}>
              Your signed lease is under review
            </h2>
            <p className="rp-sub">
              We check every page, usually within 1 business day, and email you
              the result.
            </p>
            <p className="rp-lbl">Submitted</p>
            <ul className="rp-files">
              {submittedFiles.map((f) => (
                <li key={f.id}>
                  <span>
                    {f.name}{" "}
                    <span className="rp-muted" style={{ fontSize: 13 }}>
                      · {(f.sizeBytes / 1_000_000).toFixed(1)} MB
                    </span>
                  </span>
                  <StatusPill tone="ok">Received</StatusPill>
                </li>
              ))}
            </ul>
            {offer.signing.uploads.length > 1 && (
              <p className="rp-muted" style={{ fontSize: 13.5, marginTop: 10 }}>
                Version {offer.signing.uploads.length}. Earlier versions are
                kept.
              </p>
            )}
          </div>
        );
      }

      case "countersign":
        return (
          <div>
            <Alert kind="ok" title="Every resident has signed">
              Thank you, that&apos;s everything we need from you.
            </Alert>
            <h2 className="rp-h2" tabIndex={-1}>
              Waiting for the final signature
            </h2>
            <p className="rp-sub">
              {offer.manager.name}, your {offer.manager.role}, adds the last
              signature, usually within 2 business days. You&apos;ll get an
              email, and the signed lease will appear in Documents.
            </p>
            <RenewalSignersList offer={offer} allowRemind={false} />
          </div>
        );

      case "completed":
        return (
          <div>
            <div className="rp-hero-done">
              <div className="rp-hero-done-tx">
                <span className="rp-big-ok">
                  <PortalIcon name="ok" size={20} />
                </span>
                <h2 tabIndex={-1}>Your lease is renewed</h2>
                <p>
                  Thank you for staying with us at {offer.building}. A copy of
                  your fully signed lease has been emailed to every resident and
                  saved in Documents.
                </p>
              </div>
              <div className="relative min-h-[240px]">
                <Image
                  src={offer.photoUrl}
                  alt={offer.building}
                  fill
                  sizes="(max-width: 700px) 100vw, 420px"
                  className="object-cover object-[center_35%]"
                />
              </div>
            </div>

            <RenewalSummarySheet offer={offer} />

            <div className="rp-row is-ctas" style={{ marginTop: 20 }}>
              <LinkButton
                href="/resident-portal/dashboard/renewal/signed-lease"
                download={`Signed_Renewal_Lease_${offer.ref}.pdf`}
                arrow
              >
                Download signed lease
              </LinkButton>
              <LinkButton
                href="/resident-portal/dashboard/documents"
                variant="ghost"
              >
                View in Documents
              </LinkButton>
            </div>
          </div>
        );

      case "declined":
        return (
          <div>
            <Tag icon="flag" neutral>
              Not renewing
            </Tag>
            <h2 className="rp-h2" tabIndex={-1}>
              We&apos;ve received your decision
            </h2>
            <p className="rp-sub">
              Your lease ends <strong>{offer.currentEndLabel}</strong>.{" "}
              {offer.manager.name} will contact you with move-out details.
            </p>
            <ol className="rp-num">
              <li>
                <div>
                  <b>Move-out details</b>
                  <p>
                    {offer.manager.name} will reach out to plan keys, the
                    walkthrough and your deposit.
                  </p>
                </div>
              </li>
              <li>
                <div>
                  <b>Apartment walkthrough</b>
                  <p>
                    Scheduled at a time that works for you, and you&apos;re
                    welcome to be there.
                  </p>
                </div>
              </li>
            </ol>
            <div className="rp-note">
              <b>Changed your mind?</b> Your offer stays open until{" "}
              {formatDateNY(offer.respondByIso)}. Call {offer.manager.phone} or{" "}
              <button
                type="button"
                className="rp-link"
                style={{ minHeight: 0, padding: 0 }}
                onClick={() => setAskOpen(true)}
              >
                message {offer.manager.name}
              </button>
              .
            </div>
          </div>
        );
    }
  };

  return (
    <div>
      <div className="rp-phead">
        <div>
          <p className="rp-eyebrow">
            {offer.unit} · {offer.building}
          </p>
          <h1 tabIndex={-1}>Lease renewal</h1>
        </div>
        <RenewalDeadlineChip
          offer={offer}
          view={initialView}
          todayRenewalIso={todayRenewalIso}
        />
      </div>

      <RenewalStepper
        offer={offer}
        view={initialView}
        draftTerm={draftTerm}
      />

      <div className="rp-grid">
        <Card>
          {banner && (
            <Alert kind={banner.kind} title={banner.title}>
              {banner.detail}
            </Alert>
          )}
          {actionError && <Alert kind="err" title={actionError} />}
          <div ref={viewRef} aria-live="polite">
            {renderView()}
          </div>
        </Card>

        <RenewalAside
          offer={offer}
          view={initialView}
          draftTerm={draftTerm}
          onAskManager={() => setAskOpen(true)}
        />
      </div>

      <DeclineDialog
        open={declineOpen}
        currentEndLabel={offer.currentEndLabel}
        respondByIso={offer.respondByIso}
        isPending={isPending}
        onClose={() => setDeclineOpen(false)}
        onConfirm={(reason) => {
          setDeclineOpen(false);
          runAction(() => declineRenewal(reason));
        }}
      />

      <AskManagerDialog
        open={askOpen}
        managerName={offer.manager.name}
        isPending={isPending}
        onClose={() => setAskOpen(false)}
        onSend={(topic, msg) => {
          setAskOpen(false);
          runAction(() => askManager(topic, msg));
        }}
      />

      <UpdateEmailDialog
        open={emailOpen}
        currentEmail={primaryEmail}
        isPending={isPending}
        onClose={() => setEmailOpen(false)}
        onSave={(nextEmail) => {
          setEmailOpen(false);
          runAction(() => requestEmailCorrection(nextEmail));
        }}
      />

      <SwitchMethodDialog
        open={switchOpen}
        collectedSignatures={collectedSignatures}
        isPending={isPending}
        onClose={() => setSwitchOpen(false)}
        onConfirm={() => {
          setSwitchOpen(false);
          runAction(() => changeSigningMethod());
        }}
      />
    </div>
  );
}
