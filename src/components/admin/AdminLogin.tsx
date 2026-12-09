"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { staffDemoSignInAction, staffSignInAction, type StaffSignInState } from "@/app/admin/login/actions";
import type { StaffRole } from "@/lib/admin/types";

const ROLE_TONE = { admin: "t-brass", manager: "t-info", staff: "t-neutral", readonly: "t-neutral" } as const;

export interface LoginProfile {
  id: string;
  email: string;
  roleLabel: string;
  role: StaffRole;
}

const INITIAL: StaffSignInState = { status: "idle" };

/**
 * DEMO sign-in. The server picks a staff profile from the database and sets a signed
 * session cookie. The password is never checked, stored or logged.
 */
export function AdminLogin({ demo, profiles, currentName, nextPath }: { demo: boolean; profiles: LoginProfile[]; currentName: string | null; nextPath?: string }) {
  const [state, action, pending] = useActionState(staffSignInAction, INITIAL);
  const [remember, setRemember] = useState(true);
  const error = state.status === "error" ? state.message : "";

  return (
    <section className="login" aria-label="Staff sign in">
      <div className="login-card">
        <span className="logo" aria-hidden="true" />
        <div className="aeyebrow">The Jay Group</div>
        <h1>Staff portal</h1>
        <p className="sub">For property managers, leasing and front-desk staff. Residents sign in on the resident portal.</p>
        {demo ? (
          <div className="alert warn" style={{ marginBottom: 18 }}>
            <div>
              <b>Demo sign-in</b>
              Picks a demo staff profile. The password is not checked or stored.
            </div>
          </div>
        ) : null}
        {currentName ? (
          <div className="alert info" style={{ marginBottom: 18 }}>
            <div>
              <b>Signed in as {currentName}</b>
              <Link className="link" href="/admin">
                Continue to the panel
              </Link>
            </div>
          </div>
        ) : null}
        <form className="stack" style={{ gap: 14 }} noValidate action={action}>
          {nextPath ? <input type="hidden" name="next" value={nextPath} /> : null}
          <label className="field">
            Work email
            <input name="email" type="email" autoComplete="username" placeholder="name@jaygroupny.com" maxLength={254} aria-invalid={!!error} />
          </label>
          <label className="field">
            Password
            <input name="password" type="password" autoComplete="off" placeholder="Any password (demo)" maxLength={256} />
          </label>
          {error ? (
            <p className="ferr" role="alert" style={{ margin: 0 }} key={state.status === "error" ? state.seq : 0}>
              {error}
            </p>
          ) : null}
          <label className="row" style={{ gap: 8, fontSize: 13.5, color: "var(--slate)" }}>
            <input type="checkbox" name="remember" checked={remember} onChange={(e) => setRemember(e.target.checked)} style={{ width: 16, height: 16, accentColor: "var(--navy)" }} />
            Keep me signed in on this device
          </label>
          <button className="abtn" type="submit" style={{ width: "100%", minHeight: 50 }} disabled={pending} aria-busy={pending}>
            {pending ? "Signing in…" : "Sign in"}
          </button>
        </form>
        {demo && profiles.length ? (
          <div className="demo-users" aria-label="Demo accounts">
            <div className="aeyebrow" style={{ margin: 0 }}>
              Demo accounts · no password needed
            </div>
            {profiles.map((p) => (
              <form key={p.id} action={staffDemoSignInAction}>
                <input type="hidden" name="staffId" value={p.id} />
                {remember ? <input type="hidden" name="remember" value="on" /> : null}
                {nextPath ? <input type="hidden" name="next" value={nextPath} /> : null}
                <button type="submit" style={{ width: "100%" }}>
                  <span>
                    <b>{p.email}</b>
                    <br />
                    <small>{p.roleLabel}</small>
                  </span>
                  <span className={`pill ${ROLE_TONE[p.role]}`}>{p.role}</span>
                </button>
              </form>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
