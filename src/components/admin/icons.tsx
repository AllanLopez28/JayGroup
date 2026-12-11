// Staff panel icons, rendered with PrimeIcons (https://primereact.org/icons).
import { PrimeIcon } from "@/components/ui/PrimeIcon";

export type IconName = "home" | "users" | "bld" | "ledger" | "card" | "cal" | "key" | "renew" | "mega" | "doc" | "chat" | "sliders" | "mail" | "shield" | "gear" | "flask" | "search" | "bell" | "close" | "check" | "clock" | "up" | "down" | "eye" | "plus" | "drop" | "therm" | "dollar" | "menu";

const PI: Record<IconName, string> = {
  home: "home",
  users: "users",
  bld: "building",
  ledger: "book",
  card: "credit-card",
  cal: "calendar",
  key: "key",
  renew: "refresh",
  mega: "megaphone",
  doc: "file",
  chat: "comment",
  sliders: "sliders-h",
  mail: "envelope",
  shield: "shield",
  gear: "cog",
  flask: "wrench",
  search: "search",
  bell: "bell",
  close: "times",
  check: "check",
  clock: "clock",
  up: "upload",
  down: "download",
  eye: "eye",
  plus: "plus",
  drop: "cloud",
  therm: "sun",
  dollar: "dollar",
  menu: "bars",
};

export function Icon({ name, className = "" }: { name: IconName; className?: string }) {
  return <PrimeIcon icon={PI[name]} className={`i${className ? ` ${className}` : ""}`} />;
}
