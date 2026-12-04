"use client";

import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { PortalIcon } from "@/components/portal/icons/PortalIcons";
import { Alert, Button, Card } from "@/components/portal/ui";
import { sendFeedback, type FeedbackActionState } from "@/lib/portal/actions";

export interface FeedbackFormProps {
  topics: readonly string[];
  ratingLabels: readonly string[];
  maxLength: number;
  phone: string;
}

const initialState: FeedbackActionState = { status: "idle", seq: 0 };

export function FeedbackForm({
  topics,
  ratingLabels,
  maxLength,
  phone,
}: FeedbackFormProps) {
  const [rating, setRating] = useState(0);
  const [topic, setTopic] = useState(topics[0] ?? "Amenities");
  const [message, setMessage] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [sentResult, setSentResult] = useState<{ anonymous: boolean } | null>(
    null
  );
  const [clientRateErr, setClientRateErr] = useState("");
  const [clientMsgErr, setClientMsgErr] = useState("");

  const firstStarRef = useRef<HTMLInputElement>(null);
  const msgRef = useRef<HTMLTextAreaElement>(null);

  const [state, formAction, isPending] = useActionState(
    async (prev: FeedbackActionState, fd: FormData) => {
      const r = Number(fd.get("rating") ?? 0);
      const m = String(fd.get("message") ?? "").trim();
      const rErr = r < 1 || r > 5 ? "Choose a rating from 1 to 5." : "";
      const mErr = !m ? "Write a short message." : "";
      setClientRateErr(rErr);
      setClientMsgErr(mErr);
      if (rErr) {
        firstStarRef.current?.focus();
        return { ...prev, status: "error" as const, seq: prev.seq + 1 };
      }
      if (mErr) {
        msgRef.current?.focus();
        return { ...prev, status: "error" as const, seq: prev.seq + 1 };
      }

      const res = await sendFeedback(prev, fd);
      if (res.status === "ok") {
        setSentResult({ anonymous: Boolean(res.anonymous) });
        setRating(0);
        setMessage("");
        setAnonymous(false);
      }
      return res;
    },
    initialState
  );

  if (sentResult) {
    return (
      <div>
        <div className="rp-phead">
          <div>
            <p className="rp-eyebrow">Feedback</p>
            <h1 tabIndex={-1}>Thank you</h1>
          </div>
        </div>
        <Card className="max-w-[760px]">
          <Alert kind="ok" title="Your feedback was sent to the building team">
            {sentResult.anonymous
              ? "You sent it anonymously, so we won't be able to reply."
              : "If you asked a question, we'll reply by email."}
          </Alert>
          <div className="rp-row">
            <Button
              arrow
              onClick={() => {
                setSentResult(null);
              }}
            >
              Send more feedback
            </Button>
            <Link href="/resident-portal/dashboard" className="rp-link">
              Back to Overview
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const rateError = clientRateErr || state.ratingError || "";
  const msgError = clientMsgErr || state.messageError || "";

  return (
    <div>
      <div className="rp-phead">
        <div>
          <p className="rp-eyebrow">Feedback</p>
          <h1 tabIndex={-1}>Tell us how we&apos;re doing</h1>
          <p
            className="rp-muted"
            style={{ margin: "8px 0 0", maxWidth: "60ch" }}
          >
            Your feedback goes straight to your building team and helps us
            improve life in the building.
          </p>
        </div>
      </div>

      <div className="rp-grid">
        <Card>
          <form action={formAction} noValidate>
            <fieldset className="rp-fieldset" aria-describedby="rp-fb-rate-err">
              <legend>How would you rate living here lately?</legend>
              <div className="rp-stars">
                {[1, 2, 3, 4, 5].map((n) => (
                  <label
                    key={n}
                    className={`rp-star ${n <= rating ? "is-on" : ""}`.trim()}
                  >
                    <input
                      ref={n === 1 ? firstStarRef : undefined}
                      type="radio"
                      name="rating"
                      value={n}
                      checked={rating === n}
                      aria-label={`${n} of 5, ${ratingLabels[n]}`}
                      onChange={() => {
                        setRating(n);
                        setClientRateErr("");
                      }}
                    />
                    <PortalIcon name="star" size={40} />
                  </label>
                ))}
              </div>
              <p className="rp-rate-l">{rating ? ratingLabels[rating] : ""}</p>
              {rateError && (
                <p id="rp-fb-rate-err" role="alert" className="rp-err-msg">
                  {rateError}
                </p>
              )}
            </fieldset>

            <div className="rp-field">
              <label htmlFor="rp-fb-topic">Topic</label>
              <select
                id="rp-fb-topic"
                name="topic"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
              >
                {topics.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="rp-field">
              <label htmlFor="rp-fb-msg">Your message</label>
              <textarea
                ref={msgRef}
                id="rp-fb-msg"
                name="message"
                maxLength={maxLength}
                value={message}
                aria-describedby="rp-fb-msg-err rp-fb-count"
                placeholder="The rooftop is great. It would help to have a few more evening slots on weekends."
                onChange={(e) => {
                  setMessage(e.target.value);
                  setClientMsgErr("");
                }}
              />
              <div
                className="rp-row"
                style={{ justifyContent: "space-between" }}
              >
                {msgError ? (
                  <p id="rp-fb-msg-err" role="alert" className="rp-err-msg">
                    {msgError}
                  </p>
                ) : (
                  <span id="rp-fb-msg-err" />
                )}
                <span
                  id="rp-fb-count"
                  className="rp-count"
                  style={{ marginLeft: "auto" }}
                >
                  {message.length} / {maxLength}
                </span>
              </div>
            </div>

            <label className="rp-chk">
              <input
                type="checkbox"
                name="anonymous"
                checked={anonymous}
                onChange={(e) => setAnonymous(e.target.checked)}
              />
              <span>Send anonymously</span>
            </label>
            <p
              className="rp-muted"
              style={{ fontSize: 13.5, margin: "0 0 20px 28px" }}
            >
              Your name won&apos;t be shared, which also means we can&apos;t
              reply to you.
            </p>

            <div className="rp-row is-ctas">
              <Button type="submit" arrow disabled={isPending}>
                {isPending ? "Sending..." : "Send feedback"}
              </Button>
            </div>
          </form>
        </Card>

        <div className="rp-aside">
          <Card>
            <p className="rp-lbl">Something urgent?</p>
            <h3 style={{ margin: "0 0 6px", fontSize: 16 }}>
              Call the building team
            </h3>
            <p
              className="rp-muted"
              style={{ fontSize: 14.5, margin: "0 0 12px" }}
            >
              For repairs or anything that can&apos;t wait, call instead of
              sending feedback.
            </p>
            <p style={{ margin: 0 }}>
              <b>{phone}</b>
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
