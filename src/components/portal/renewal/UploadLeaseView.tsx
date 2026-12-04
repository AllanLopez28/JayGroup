"use client";

import { useRef, useState } from "react";
import { PortalIcon } from "@/components/portal/icons/PortalIcons";
import { Alert, Button, LinkButton, Tag } from "@/components/portal/ui";
import { formatDateNY } from "@/lib/clock";
import { RENEWAL_DEMO_CONSTANTS } from "@/lib/data/renewals-demo";
import { validateUploadFiles } from "@/lib/renewals/rules";
import type { RenewalOffer } from "@/lib/renewals/types";

export interface UploadLeaseViewProps {
  offer: RenewalOffer;
  isChanges: boolean;
  isPending: boolean;
  onSubmit: (formData: FormData) => void;
  onChangeMethod: () => void;
}

export function UploadLeaseView({
  offer,
  isChanges,
  isPending,
  onSubmit,
  onChangeMethod,
}: UploadLeaseViewProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [isOver, setIsOver] = useState(false);
  const [fileError, setFileError] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [chkError, setChkError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const chkRef = useRef<HTMLInputElement>(null);

  const addFileList = (list: FileList | null) => {
    if (!list || list.length === 0) {
      return;
    }
    const incoming = Array.from(list);
    const { accepted, errors } = validateUploadFiles(
      files.length,
      incoming.map((f) => ({ name: f.name, type: f.type, size: f.size }))
    );

    const acceptedSet = new Set(accepted.map((a) => `${a.name}:${a.size}`));
    const nextFiles = incoming.filter((f) =>
      acceptedSet.has(`${f.name}:${f.size}`)
    );

    setFiles((prev) => [...prev, ...nextFiles]);
    setFileError(errors.join(" "));
  };

  const handleSubmit = () => {
    const noFiles = files.length === 0;
    const noChk = !confirmed;
    setFileError(noFiles ? "Add your signed pages first." : "");
    setChkError(noChk ? "Please confirm every resident signed." : "");
    if (noFiles) {
      inputRef.current?.focus();
      return;
    }
    if (noChk) {
      chkRef.current?.focus();
      return;
    }

    const fd = new FormData();
    fd.set("confirmAll", "on");
    files.forEach((f) => fd.append("files", f));
    onSubmit(fd);
  };

  const reasons =
    offer.signing.changeReasons.length > 0
      ? offer.signing.changeReasons
      : RENEWAL_DEMO_CONSTANTS.defaultChangeReasons;
  const comment =
    offer.signing.changeComment ?? RENEWAL_DEMO_CONSTANTS.defaultChangeComment;

  return (
    <div>
      <Tag icon="up">Upload</Tag>

      {isChanges && (
        <Alert kind="err" title="We need a few fixes to finish your renewal">
          <ul>
            {reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          <span style={{ display: "block", marginTop: 6, fontSize: 13.5 }}>
            {offer.manager.name}: “{comment}”
          </span>
        </Alert>
      )}

      <h2 className="rp-h2" tabIndex={-1}>
        {isChanges ? "Upload your lease again" : "Print, sign and upload"}
      </h2>
      <p className="rp-sub">
        Please upload by <strong>{formatDateNY(offer.signByIso)}</strong>.
      </p>

      <ol className="rp-num">
        <li>
          <div>
            <b>Download and print every page</b>
            <div className="rp-dl">
              <span className="rp-row" style={{ gap: 12 }}>
                <i className="rp-dl-badge" aria-hidden="true">
                  PDF
                </i>
                <span>
                  <b style={{ padding: 0 }}>Renewal lease</b>
                  <span className="rp-muted" style={{ fontSize: 13 }}>
                    {offer.ref} · 8 pages
                  </span>
                </span>
              </span>
              <LinkButton
                href="/resident-portal/dashboard/renewal/lease"
                variant="ghost"
                size="sm"
                download={`Renewal_Lease_${offer.ref}.pdf`}
              >
                Download
              </LinkButton>
            </div>
          </div>
        </li>
        <li>
          <div>
            <b>Every resident signs and initials where marked</b>
            <p>Please don&apos;t change or cross out anything.</p>
          </div>
        </li>
        <li>
          <div>
            <b>Scan or photograph all pages</b>
            <p>Good light, flat pages. A phone scanning app works best.</p>
          </div>
        </li>
      </ol>

      <div
        className={`rp-drop ${isOver ? "is-over" : ""}`.trim()}
        onDragEnter={(e) => {
          e.preventDefault();
          setIsOver(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsOver(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setIsOver(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setIsOver(false);
          addFileList(e.dataTransfer.files);
        }}
      >
        <div className="mx-auto mb-1 grid place-items-center">
          <PortalIcon name="up" size={24} strokeWidth={1.8} />
        </div>
        <div>
          <b>Drop your signed pages here</b>
        </div>
        <p className="rp-muted" style={{ margin: "6px 0 0", fontSize: 13.5 }}>
          One PDF or several photos · PDF, JPG or PNG up to 10 MB each
        </p>
        <label
          htmlFor="rp-upload-files"
          className="rp-btn is-ghost is-sm"
          style={{ marginTop: 12, cursor: "pointer" }}
        >
          Choose files
        </label>
        <input
          ref={inputRef}
          id="rp-upload-files"
          type="file"
          accept="application/pdf,image/jpeg,image/png"
          multiple
          className="sr-only"
          onChange={(e) => {
            addFileList(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {fileError && (
        <p role="alert" className="rp-err-msg">
          {fileError}
        </p>
      )}

      {files.length > 0 && (
        <ul className="rp-files">
          {files.map((f, idx) => (
            <li key={`${f.name}-${idx}`}>
              <span>
                {f.name}{" "}
                <span className="rp-muted" style={{ fontSize: 13 }}>
                  · {(f.size / 1_000_000).toFixed(1)} MB
                </span>
              </span>
              <button
                type="button"
                aria-label={`Remove ${f.name}`}
                onClick={() =>
                  setFiles((prev) => prev.filter((_, i) => i !== idx))
                }
                className="grid h-10 w-10 cursor-pointer place-items-center rounded-[8px] border-0 bg-transparent text-portal-slate hover:bg-portal-tint"
              >
                <PortalIcon name="close" size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <label className="rp-chk" style={{ marginTop: 16 }}>
        <input
          ref={chkRef}
          type="checkbox"
          checked={confirmed}
          onChange={(e) => {
            setConfirmed(e.target.checked);
            if (e.target.checked) {
              setChkError("");
            }
          }}
        />
        <span>I confirm every resident signed all pages of this lease.</span>
      </label>

      {chkError && (
        <p role="alert" className="rp-err-msg">
          {chkError}
        </p>
      )}

      <div className="rp-row is-ctas" style={{ marginTop: 16 }}>
        <Button arrow disabled={isPending} onClick={handleSubmit}>
          {isPending ? "Submitting..." : "Submit for review"}
        </Button>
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
