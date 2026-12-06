import type { Metadata } from "next";
import { AdminRoot } from "@/components/admin/AdminRoot";
import "./admin.css";

// Staff panel DEMO. Server Component: only wraps the client simulator.
// Not linked from the public menu; reach it at /admin. Not indexed.
export const metadata: Metadata = {
  title: "Staff portal (demo)",
  robots: { index: false, follow: false, nocache: true },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminRoot>{children}</AdminRoot>;
}
