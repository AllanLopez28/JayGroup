import type { ReactNode } from "react";

export default function ResidentDashboardTemplate({
  children,
}: {
  children: ReactNode;
}) {
  return <div className="rp-view">{children}</div>;
}
