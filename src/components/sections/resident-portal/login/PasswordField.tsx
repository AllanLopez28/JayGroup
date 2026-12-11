"use client";

import { useId, useState } from "react";
import type { FormEvent, RefObject } from "react";
import { useCapsLock } from "@/hooks/useCapsLock";
import { PrimeIcon } from "@/components/ui/PrimeIcon";

export interface PasswordFieldProps {
  inputRef: RefObject<HTMLInputElement | null>;
  label: string;
  placeholder: string;
  showPasswordLabel: string;
  hidePasswordLabel: string;
  capsLockWarning: string;
  error?: string;
  readOnly?: boolean;
  onInputChange?: (value: string) => void;
}

export function PasswordField({
  inputRef,
  label,
  placeholder,
  showPasswordLabel,
  hidePasswordLabel,
  capsLockWarning,
  error,
  readOnly = false,
  onInputChange,
}: PasswordFieldProps) {
  const inputId = useId();
  const errorId = useId();
  const capsId = useId();

  const [showPassword, setShowPassword] = useState(false);
  const { isCapsLockOn, onKeyDown, onKeyUp, onBlur } = useCapsLock();

  const hasError = Boolean(error);
  const describedBy =
    [hasError ? errorId : null, isCapsLockOn ? capsId : null]
      .filter(Boolean)
      .join(" ") || undefined;

  const handleToggleVisibility = () => {
    setShowPassword((prev) => !prev);
    inputRef.current?.focus();
  };

  const handleInput = (event: FormEvent<HTMLInputElement>) => {
    onInputChange?.(event.currentTarget.value);
  };

  return (
    <div className={`flex flex-col gap-2${hasError ? " login-field-bad" : ""}`}>
      <label
        htmlFor={inputId}
        className="text-xs uppercase tracking-[0.12em] text-portal-slate"
      >
        {label}
      </label>

      <div className="relative">
        <input
          ref={inputRef}
          id={inputId}
          name="password"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          placeholder={placeholder}
          readOnly={readOnly}
          aria-invalid={hasError}
          aria-describedby={describedBy}
          onInput={handleInput}
          onKeyDown={onKeyDown}
          onKeyUp={onKeyUp}
          onBlur={onBlur}
          className="login-input !pr-14"
        />
        <span aria-hidden="true" className="login-focus-line" />

        <button
          type="button"
          aria-label={showPassword ? hidePasswordLabel : showPasswordLabel}
          aria-pressed={showPassword}
          onClick={handleToggleVisibility}
          className="absolute right-[5px] top-1/2 -mt-[22px] grid h-11 w-11 cursor-pointer place-items-center rounded-[4px] border-0 bg-transparent text-portal-slate transition-colors duration-300 hover:bg-portal-bg hover:text-portal-night"
        >
          {showPassword ? (
            <PrimeIcon icon="eye-slash" className="text-[19px]" />
          ) : (
            <PrimeIcon icon="eye" className="text-[19px]" />
          )}
        </button>
      </div>

      {hasError && (
        <div
          id={errorId}
          role="alert"
          className="login-err-msg text-[13px] text-danger"
        >
          {error}
        </div>
      )}

      <div
        id={capsId}
        aria-live="polite"
        className={`text-[13px] text-brass-dark${isCapsLockOn ? " block" : " hidden"}`}
      >
        {isCapsLockOn ? capsLockWarning : ""}
      </div>
    </div>
  );
}
