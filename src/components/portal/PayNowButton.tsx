"use client";

import { useState, useTransition } from "react";
import { resumeCheckoutForRequest } from "@/lib/portal/actions";

export interface PayNowButtonProps {
  requestId: string;
  label?: string;
  className?: string;
}

export function PayNowButton({
  requestId,
  label = "Pay now",
  className = "rp-btn is-sm",
}: PayNowButtonProps) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const handleClick = () => {
    setError(null);
    startTransition(async () => {
      const res = await resumeCheckoutForRequest(requestId);
      if (res?.error) {
        setError(res.error);
      }
    });
  };

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        className={className}
        disabled={isPending}
        aria-busy={isPending}
        onClick={handleClick}
      >
        {isPending ? "Opening secure checkout…" : label}
      </button>
      {error && (
        <span role="alert" className="text-xs font-semibold text-danger">
          {error}
        </span>
      )}
    </span>
  );
}
