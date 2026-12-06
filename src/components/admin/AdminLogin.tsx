"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { adminStore, useAdminSnapshot } from "@/components/admin/store";
import { DEMO_PROFILES, isStaffEmail } from "@/lib/admin/demo-profiles";

const ROLE_TONE = { admin: "t-brass", manager: "t-info", staff: "t-neutral", readonly: "t-neutral" } as const;

/**
 * DEMO identity picker. The password is never checked, sent or stored: this screen
 * selects a demo profile in this browser and is NOT security.
 */
export function AdminLogin() {
  const router = useRouter();
  const snap = useAdminSnapshot();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState("");

  const enter = (value: string) => {
    const profile = adminStore.signIn(value, remember);
    if (!profile) {
      setError("Use your @jaygroupny.com work e-mail.");
      return;
    }
    router.replace("/admin");
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!isStaffEmail(email)) {
      setError("Use your @jaygroupny.com work e-mail.");
      return;
    }
    if (!password) {
      setError("Enter any password — this demo does not check it.");
      return;
    }
    setPassword("");
    enter(email);
  };

  return (
    <section className="login" aria-label="Staff sign in">
      <div className="login-card">
        <span className="logo" aria-hidden="true" />
        <div className="aeyebrow">The Jay Group</div>
        <h1>Staff portal</h1>
        <p className="sub">For property managers, leasing and front-desk staff. Residents sign in on the resident portal.</p>
        <div className="alert warn" style={{ marginBottom: 18 }}>
          <div>
            <b>Demo sign-in</b>
            Picks a demo profile in this browser. The password is not checked or stored, and this is not real security.
          </div>
        </div>
        {snap?.profile ? (
          <div className="alert info" style={{ marginBottom: 18 }}>
            <div>
              <b>Signed in as {snap.profile.name}</b>
              <button type="button" className="link" onClick={() => router.replace("/admin")}>
                Continue to the panel
              </button>
            </div>
          </div>
        ) : null}
        <form className="stack" style={{ gap: 14 }} noValidate onSubmit={submit}>
          <label className="field">
            Work email
            <input type="email" autoComplete="username" placeholder="name@jaygroupny.com" value={email} onChange={(e) => { setEmail(e.target.value); setError(""); }} aria-invalid={!!error} />
          </label>
          <label className="field">
            Password
            <input type="password" autoComplete="off" placeholder="Any password (demo)" value={password} onChange={(e) => { setPassword(e.target.value); setError(""); }} />
          </label>
          {error ? (
            <p className="ferr" role="alert" style={{ margin: 0 }}>
              {error}
            </p>
          ) : null}
          <label className="row" style={{ gap: 8, fontSize: 13.5, color: "var(--slate)" }}>
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} style={{ width: 16, height: 16, accentColor: "var(--navy)" }} />
            Remember the demo profile on this device
          </label>
          <button className="abtn" type="submit" style={{ width: "100%", minHeight: 50 }}>
            Sign in
          </button>
        </form>
        <div className="demo-users" aria-label="Demo accounts">
          <div className="aeyebrow" style={{ margin: 0 }}>
            Demo accounts · no password needed
          </div>
          {DEMO_PROFILES.map((p) => (
            <button key={p.email} type="button" onClick={() => enter(p.email)}>
              <span>
                <b>{p.email}</b>
                <br />
                <small>{p.roleLabel}</small>
              </span>
              <span className={`pill ${ROLE_TONE[p.role]}`}>{p.role}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
