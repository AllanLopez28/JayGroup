"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useAdminData, type AdminSnapshot } from "@/components/admin/store";
import { IconSprite } from "@/components/admin/icons";
import { can } from "@/lib/admin/demo-profiles";
import type { Scope } from "@/lib/admin/selectors";
import { runAdminCommand, type AdminActionResult } from "@/lib/admin/server/actions";
import type { CommandArgs, CommandName } from "@/lib/admin/server/registry";
import type { AdminState, Capability, DemoProfile } from "@/lib/admin/types";

/* ---------------- dialog ---------------- */

export interface AskOptions {
  title: string;
  body?: ReactNode;
  confirmLabel?: string;
  tone?: "default" | "danger" | "gold";
  /** Optional text input; the promise resolves with its value. */
  input?: { label: string; placeholder?: string; required?: boolean; multiline?: boolean; initial?: string };
}

interface UiApi {
  toast(message: string, tone?: "ok" | "err"): void;
  ask(options: AskOptions): Promise<string | null>;
}

const UiContext = createContext<UiApi | null>(null);

function Dialog({ req, onClose }: { req: AskOptions & { resolve: (v: string | null) => void }; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [value, setValue] = useState(req.input?.initial ?? "");
  const [error, setError] = useState("");
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  const close = (v: string | null) => {
    req.resolve(v);
    ref.current?.close();
    onClose();
  };
  const submit = () => {
    if (req.input?.required && !value.trim()) {
      setError(`${req.input.label} is required.`);
      return;
    }
    close(req.input ? value.trim() : "ok");
  };
  const btn = req.tone === "danger" ? "abtn danger" : req.tone === "gold" ? "abtn gold" : "abtn";
  return (
    <dialog ref={ref} aria-labelledby="adm-dlg-title" onCancel={(e) => { e.preventDefault(); close(null); }}>
      <form className="dlg" method="dialog" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <h2 id="adm-dlg-title">{req.title}</h2>
        {req.body ? <div className="muted">{req.body}</div> : null}
        {req.input ? (
          <label className="field">
            {req.input.label}
            {req.input.multiline ? (
              <textarea autoFocus value={value} placeholder={req.input.placeholder} onChange={(e) => setValue(e.target.value)} aria-invalid={!!error} />
            ) : (
              <input autoFocus value={value} placeholder={req.input.placeholder} onChange={(e) => setValue(e.target.value)} aria-invalid={!!error} />
            )}
            {error ? <span className="ferr" role="alert">{error}</span> : null}
          </label>
        ) : null}
        <div className="row">
          <button type="button" className="abtn ghost sm" onClick={() => close(null)}>Cancel</button>
          <button type="submit" className={`${btn} sm`}>{req.confirmLabel ?? "Confirm"}</button>
        </div>
      </form>
    </dialog>
  );
}

/* ---------------- root provider ---------------- */

export function AdminUiProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ id: number; message: string; tone: "ok" | "err" } | null>(null);
  const [req, setReq] = useState<(AskOptions & { resolve: (v: string | null) => void; id: number }) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const api = useMemo<UiApi>(
    () => ({
      toast(message, tone = "ok") {
        if (timer.current) clearTimeout(timer.current);
        setToast({ id: Date.now(), message, tone });
        timer.current = setTimeout(() => setToast(null), tone === "err" ? 5200 : 3400);
      },
      ask(options) {
        return new Promise((resolve) => setReq({ ...options, resolve, id: Date.now() }));
      },
    }),
    []
  );

  return (
    <UiContext.Provider value={api}>
      <IconSprite />
      {children}
      {req ? <Dialog key={req.id} req={req} onClose={() => setReq(null)} /> : null}
      <div className={`toast${toast ? " show" : ""}${toast?.tone === "err" ? " err" : ""}`} role="status" aria-live="polite">
        {toast ? (
          <>
            <i aria-hidden="true">{toast.tone === "err" ? "!" : "✓"}</i>
            {toast.message}
          </>
        ) : null}
      </div>
    </UiContext.Provider>
  );
}

export function useUi(): UiApi {
  const ui = useContext(UiContext);
  if (!ui) throw new Error("useUi must be used inside AdminUiProvider");
  return ui;
}

/* ---------------- data hook ---------------- */

export interface AdminApi {
  snapshot: AdminSnapshot;
  state: AdminState;
  profile: DemoProfile;
  scope: Scope;
  can(cap: Capability): boolean;
  /** Runs a staff command on the server; toasts its message or error. */
  act<K extends CommandName>(name: K, ...args: CommandArgs<K>): Promise<AdminActionResult>;
  /** Same as act without the success toast. */
  actQuiet<K extends CommandName>(name: K, ...args: CommandArgs<K>): Promise<AdminActionResult>;
  toast: UiApi["toast"];
  ask: UiApi["ask"];
}

/** Only valid under the panel layout, which guarantees a signed-in staff member. */
export function useAdmin(): AdminApi {
  const data = useAdminData();
  const ui = useUi();
  const exec = useCallback(
    async (name: CommandName, args: unknown[], quiet: boolean): Promise<AdminActionResult> => {
      let res: AdminActionResult;
      try {
        res = await runAdminCommand(name, args);
      } catch {
        res = { ok: false, error: "We couldn't reach the server. Check your connection and try again." };
      }
      if (!res.ok) ui.toast(res.error, "err");
      else {
        data?.setState(res.state);
        if (!quiet && res.message) ui.toast(res.message);
      }
      return res;
    },
    [ui, data]
  );
  if (!data) throw new Error("useAdmin requires the staff panel data provider");
  const { snapshot } = data;
  const profile = snapshot.profile;
  return {
    snapshot,
    state: snapshot.state,
    profile,
    scope: { profile, selected: snapshot.selected },
    can: (cap) => can(profile, cap),
    act: (name, ...args) => exec(name, args as unknown[], false),
    actQuiet: (name, ...args) => exec(name, args as unknown[], true),
    toast: ui.toast,
    ask: ui.ask,
  };
}
