import type { ReactNode } from "react";
import { CommercialDetailDialog } from "@/components/sections/retail/CommercialDetailDialog";

export default function CommercialOverlayLayout({ children }: { children: ReactNode }) {
  return <CommercialDetailDialog>{children}</CommercialDetailDialog>;
}
