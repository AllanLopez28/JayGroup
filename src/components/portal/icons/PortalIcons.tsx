// Resident portal icons, rendered with PrimeIcons (https://primereact.org/icons).
import type { CSSProperties } from "react";
import { PrimeIcon } from "@/components/ui/PrimeIcon";

export type PortalIconId =
  | "home"
  | "card"
  | "doc"
  | "book"
  | "truck"
  | "video"
  | "renew"
  | "key"
  | "calendar"
  | "chat"
  | "mail"
  | "fob"
  | "bell"
  | "menu"
  | "ok"
  | "info"
  | "warn"
  | "lock"
  | "clock"
  | "user"
  | "users"
  | "pen"
  | "up"
  | "close"
  | "flag"
  | "download"
  | "search"
  | "star"
  | "dollar"
  | "hourglass"
  | "sparkles"
  | "clipboard"
  | "shield"
  | "wall"
  | "ban"
  | "wine"
  | "volume"
  | "roof"
  | "lounge"
  | "game"
  | "fitness"
  | "arrow"
  | "megaphone"
  | "droplet"
  | "thermometer";

const PI: Record<PortalIconId, string> = {
  home: "home",
  card: "credit-card",
  doc: "file",
  book: "book",
  truck: "truck",
  video: "video",
  renew: "refresh",
  key: "key",
  calendar: "calendar",
  chat: "comment",
  mail: "envelope",
  fob: "id-card",
  bell: "bell",
  menu: "bars",
  ok: "check-circle",
  info: "info-circle",
  warn: "exclamation-triangle",
  lock: "lock",
  clock: "clock",
  user: "user",
  users: "users",
  pen: "pencil",
  up: "upload",
  close: "times",
  flag: "flag",
  download: "download",
  search: "search",
  star: "star-fill",
  dollar: "dollar",
  hourglass: "hourglass",
  sparkles: "sparkles",
  clipboard: "clipboard",
  shield: "shield",
  wall: "image",
  ban: "ban",
  wine: "gift",
  volume: "volume-up",
  roof: "sun",
  lounge: "comments",
  game: "trophy",
  fitness: "bolt",
  arrow: "arrow-right",
  megaphone: "megaphone",
  droplet: "cloud",
  thermometer: "sun",
};

export interface PortalIconProps {
  name: PortalIconId;
  size?: number;
  className?: string;
  style?: CSSProperties;
  /** Ignored: PrimeIcons is a font with a fixed stroke. Kept so existing call sites compile. */
  strokeWidth?: number;
}

export function PortalIcon({ name, size = 18, className, style }: PortalIconProps) {
  return <PrimeIcon icon={PI[name]} size={size} className={className} style={style} />;
}
