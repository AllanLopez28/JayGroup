import type { CSSProperties } from "react";
import { demoResidentSignInAction } from "@/app/resident-portal/login/actions";
import { PortalIcon } from "@/components/sections/resident-portal/dashboard/PortalIcon";
import type { DemoResidentButton } from "@/lib/auth/directory";

/** One-click sign-in for seeded residents. Rendered only in demo mode; the action re-checks. */
export function DemoResidents({ label, residents, nextPath }: { label: string; residents: readonly DemoResidentButton[]; nextPath?: string }) {
  if (!residents.length) return null;
  return (
    <section aria-label={label} style={{ "--i": 4 } as CSSProperties} className="login-st mt-[30px]">
      <div className="flex items-center gap-3.5 text-xs uppercase tracking-[0.14em] text-portal-slate before:h-px before:flex-1 before:bg-portal-line-2 before:content-[''] after:h-px after:flex-1 after:bg-portal-line-2 after:content-['']">
        {label}
      </div>
      <div className="mt-[18px] grid gap-2.5">
        {residents.map((r) => (
          <form key={r.id} action={demoResidentSignInAction}>
            <input type="hidden" name="residentId" value={r.id} />
            {nextPath ? <input type="hidden" name="next" value={nextPath} /> : null}
            <button
              type="submit"
              className="login-alt-card flex w-full cursor-pointer flex-col gap-1.5 rounded-[4px] border border-portal-line-2 bg-white p-4 text-left"
            >
              <small className="text-[12.5px] text-portal-slate">{r.label}</small>
              <b className="flex items-center justify-between gap-2 text-[14.5px] font-semibold text-portal-night">
                <span>
                  {r.fullName} <span className="font-normal text-portal-slate">· {r.email}</span>
                </span>
                <PortalIcon name="arrow" size={16} />
              </b>
            </button>
          </form>
        ))}
      </div>
    </section>
  );
}
