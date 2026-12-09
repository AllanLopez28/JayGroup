import { signOutAction } from "@/app/resident-portal/login/actions";

/** Shown while staff look at the portal as a resident: read-only, with a way back. */
export function StaffPreviewStrip({ staffName, residentName }: { staffName: string; residentName: string }) {
  return (
    <div className="rp-demo-bar" role="status" aria-live="polite">
      <div className="rp-demo-top">
        <span>
          <b>Staff preview</b> · {staffName} is viewing the portal as {residentName}. Read-only: actions are
          disabled.
        </span>
        <form action={signOutAction}>
          <button type="submit">Exit preview</button>
        </form>
      </div>
    </div>
  );
}
