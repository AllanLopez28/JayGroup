"use client";

import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { Button, Dialog } from "@/components/portal/ui";
import { formatDateNY } from "@/lib/clock";
import { RENEWAL_DEMO_CONSTANTS } from "@/lib/data/renewals-demo";

export function DeclineDialog({
  open,
  currentEndLabel,
  respondByIso,
  isPending,
  onClose,
  onConfirm,
}: {
  open: boolean;
  currentEndLabel: string;
  respondByIso: string;
  isPending: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onConfirm(reason);
  };

  return (
    <Dialog open={open} labelledBy="rp-dlg-decline-t" onClose={onClose}>
      <form className="rp-dlg-inner" onSubmit={handleSubmit}>
        <h2 id="rp-dlg-decline-t">Let us know you&apos;re moving out</h2>
        <p>
          We&apos;ll be sorry to see you go. Your Leasing Manager will contact
          you with move-out details for <strong>{currentEndLabel}</strong>. You
          can still renew if you contact us before{" "}
          <strong>{formatDateNY(respondByIso)}</strong>.
        </p>

        <div className="rp-field">
          <label htmlFor="rp-dec-reason">Reason (optional)</label>
          <select
            id="rp-dec-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          >
            <option value="">Prefer not to say</option>
            {RENEWAL_DEMO_CONSTANTS.declineReasons.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <span className="rp-field-hint">
            Your answer helps us improve. It doesn&apos;t change your options.
          </span>
        </div>

        <div
          className="rp-row"
          style={{ justifyContent: "flex-end", marginTop: 6 }}
        >
          <Button variant="ghost" size="sm" onClick={onClose}>
            Keep my offer
          </Button>
          <Button type="submit" size="sm" disabled={isPending}>
            {isPending ? "Saving..." : "Confirm I'm not renewing"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function AskManagerDialog({
  open,
  managerName,
  isPending,
  onClose,
  onSend,
}: {
  open: boolean;
  managerName: string;
  isPending: boolean;
  onClose: () => void;
  onSend: (topic: string, message: string) => void;
}) {
  const [topic, setTopic] = useState<string>(
    RENEWAL_DEMO_CONSTANTS.askTopics[0]
  );
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const msgRef = useRef<HTMLTextAreaElement>(null);

  const handleClose = () => {
    setMessage("");
    setError("");
    onClose();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!message.trim()) {
      setError("Write a message before sending.");
      msgRef.current?.focus();
      return;
    }
    onSend(topic, message.trim());
    setMessage("");
    setError("");
  };

  return (
    <Dialog open={open} labelledBy="rp-dlg-ask-t" onClose={handleClose}>
      <form className="rp-dlg-inner" onSubmit={handleSubmit} noValidate>
        <h2 id="rp-dlg-ask-t">Message {managerName}, your Leasing Manager</h2>
        <p>
          Ask about the offer, a different lease term, or anything in your
          apartment you&apos;d like taken care of before you renew. Replies
          usually arrive within 1 business day.
        </p>

        <div className="rp-field">
          <label htmlFor="rp-ask-topic">Topic</label>
          <select
            id="rp-ask-topic"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
          >
            {RENEWAL_DEMO_CONSTANTS.askTopics.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div className="rp-field">
          <label htmlFor="rp-ask-msg">Your message</label>
          <textarea
            ref={msgRef}
            id="rp-ask-msg"
            maxLength={1000}
            value={message}
            aria-describedby="rp-ask-err"
            onChange={(e) => {
              setMessage(e.target.value);
              if (error) {
                setError("");
              }
            }}
          />
          {error && (
            <p id="rp-ask-err" role="alert" className="rp-err-msg">
              {error}
            </p>
          )}
        </div>

        <div
          className="rp-row"
          style={{ justifyContent: "flex-end", marginTop: 6 }}
        >
          <Button variant="ghost" size="sm" onClick={handleClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={isPending}>
            {isPending ? "Sending..." : "Send message"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function UpdateEmailDialog({
  open,
  currentEmail,
  isPending,
  onClose,
  onSave,
}: {
  open: boolean;
  currentEmail: string;
  isPending: boolean;
  onClose: () => void;
  onSave: (newEmail: string) => void;
}) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const handleClose = () => {
    setEmail("");
    setError("");
    onClose();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError("Enter a valid email address, like name@email.com.");
      inputRef.current?.focus();
      return;
    }
    onSave(trimmed);
    setEmail("");
    setError("");
  };

  return (
    <Dialog open={open} labelledBy="rp-dlg-email-t" onClose={handleClose}>
      <form className="rp-dlg-inner" onSubmit={handleSubmit} noValidate>
        <h2 id="rp-dlg-email-t">Update your email</h2>
        <p>
          We&apos;ll correct the recipient in Dropbox Sign and send the signing
          request again. Current: <strong>{currentEmail}</strong>
        </p>

        <div className="rp-field">
          <label htmlFor="rp-new-email">Correct email</label>
          <input
            ref={inputRef}
            id="rp-new-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            aria-describedby="rp-email-err"
            onChange={(e) => {
              setEmail(e.target.value);
              if (error) {
                setError("");
              }
            }}
          />
          {error && (
            <p id="rp-email-err" role="alert" className="rp-err-msg">
              {error}
            </p>
          )}
        </div>

        <div
          className="rp-row"
          style={{ justifyContent: "flex-end", marginTop: 6 }}
        >
          <Button variant="ghost" size="sm" onClick={handleClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={isPending}>
            {isPending ? "Sending..." : "Send to the team"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function SwitchMethodDialog({
  open,
  collectedSignatures,
  isPending,
  onClose,
  onConfirm,
}: {
  open: boolean;
  collectedSignatures: number;
  isPending: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={open} labelledBy="rp-dlg-switch-t" onClose={onClose}>
      <div className="rp-dlg-inner">
        <h2 id="rp-dlg-switch-t">Sign another way?</h2>
        <p>
          {collectedSignatures > 0
            ? `${collectedSignatures} signature already collected will not carry over to a new method. Your accepted rent and term stay the same.`
            : "Your current signing request will be cancelled. Your accepted rent and term stay the same."}
        </p>

        <div
          className="rp-row"
          style={{ justifyContent: "flex-end", marginTop: 6 }}
        >
          <Button variant="ghost" size="sm" onClick={onClose}>
            Keep current method
          </Button>
          <Button size="sm" disabled={isPending} onClick={onConfirm}>
            {isPending ? "Switching..." : "Choose another way"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
