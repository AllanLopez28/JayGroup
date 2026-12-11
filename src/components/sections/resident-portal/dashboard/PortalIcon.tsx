// Resident dashboard icons, rendered with PrimeIcons (https://primereact.org/icons).
import type { PortalIconName } from "@/lib/types";
import { PrimeIcon } from "@/components/ui/PrimeIcon";

const PI: Record<PortalIconName, string> = {
  overview: "home",
  payments: "credit-card",
  documents: "file",
  renewal: "refresh",
  key: "key",
  amenities: "calendar",
  feedback: "comment",
  bell: "bell",
  arrow: "arrow-right",
  download: "download",
  upload: "upload",
  check: "check",
  star: "star",
  close: "times",
  dollar: "dollar",
  hourglass: "hourglass",
  sparkles: "sparkles",
  users: "users",
  clock: "clock",
  "calendar-cancel": "calendar-times",
  clipboard: "clipboard",
  "clock-overtime": "stopwatch",
  "calendar-minus": "calendar-minus",
  "shield-check": "verified",
  "no-wall": "image",
  ban: "ban",
  wine: "gift",
  volume: "volume-up",
  lock: "lock",
};

export interface PortalIconProps {
  name: PortalIconName;
  size?: number;
  className?: string;
  /** Solid variant where PrimeIcons has one (star → star-fill). */
  filled?: boolean;
  /** Ignored: PrimeIcons is a font with a fixed stroke. Kept so existing call sites compile. */
  strokeWidth?: number;
}

export function PortalIcon({ name, size = 18, className, filled = false }: PortalIconProps) {
  const icon = filled && name === "star" ? "star-fill" : PI[name];
  return <PrimeIcon icon={icon} size={size} className={className} />;
}
