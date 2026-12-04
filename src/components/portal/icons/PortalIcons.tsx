import type { SVGProps } from "react";

export type PortalIconId =
  | "home"
  | "card"
  | "doc"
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

export interface PortalIconProps extends SVGProps<SVGSVGElement> {
  name: PortalIconId;
  size?: number;
}

export function PortalIcon({
  name,
  size = 18,
  strokeWidth,
  ...rest
}: PortalIconProps) {
  const base = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: strokeWidth ?? 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
    ...rest,
  };

  switch (name) {
    case "home":
      return (
        <svg {...base}>
          <path d="M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z" />
        </svg>
      );
    case "card":
      return (
        <svg {...base}>
          <rect x="3" y="6" width="18" height="13" rx="2" />
          <path d="M3 10h18" />
        </svg>
      );
    case "doc":
      return (
        <svg {...base}>
          <path d="M7 3h7l5 5v13H7z" />
          <path d="M14 3v5h5M10 13h6M10 17h6" />
        </svg>
      );
    case "renew":
      return (
        <svg {...base}>
          <path d="M20 12a8 8 0 11-2.3-5.6M20 4v5h-5" />
        </svg>
      );
    case "key":
      return (
        <svg {...base}>
          <circle cx="8" cy="15" r="4" />
          <path d="M11 12l9-9M17 6l3 3" />
        </svg>
      );
    case "calendar":
      return (
        <svg {...base}>
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M7 3v4m10-4v4M3 11h18" />
        </svg>
      );
    case "chat":
      return (
        <svg {...base}>
          <path d="M4 5h16v11H9l-5 4z" />
        </svg>
      );
    case "mail":
      return (
        <svg {...base}>
          <rect x="3" y="6" width="18" height="13" rx="2" />
          <path d="M3 8l9 6 9-6" />
        </svg>
      );
    case "fob":
      return (
        <svg {...base}>
          <rect x="7" y="3" width="10" height="18" rx="5" />
          <circle cx="12" cy="9" r="2" />
        </svg>
      );
    case "bell":
      return (
        <svg {...base}>
          <path d="M6 16V11a6 6 0 1112 0v5l2 2H4zM10 21h4" />
        </svg>
      );
    case "menu":
      return (
        <svg {...base} strokeWidth={strokeWidth ?? 2}>
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      );
    case "ok":
      return (
        <svg {...base} strokeWidth={strokeWidth ?? 2.2}>
          <path d="M5 12l5 5 9-10" />
        </svg>
      );
    case "info":
      return (
        <svg {...base} strokeWidth={strokeWidth ?? 1.8}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v6M12 7.5v.5" />
        </svg>
      );
    case "warn":
      return (
        <svg {...base} strokeWidth={strokeWidth ?? 1.8}>
          <path d="M12 3l10 18H2z" />
          <path d="M12 10v5M12 18v.5" />
        </svg>
      );
    case "lock":
      return (
        <svg {...base}>
          <rect x="5" y="10" width="14" height="11" rx="2" />
          <path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2" />
        </svg>
      );
    case "clock":
      return (
        <svg {...base}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case "user":
      return (
        <svg {...base} strokeWidth={strokeWidth ?? 1.8}>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21c1-4 4-6 8-6s7 2 8 6" />
        </svg>
      );
    case "users":
      return (
        <svg {...base}>
          <circle cx="9" cy="8" r="3" />
          <path d="M3 21v-3a6 6 0 0 1 12 0v3m1-16a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 4v3" />
        </svg>
      );
    case "pen":
      return (
        <svg {...base}>
          <path d="M4 20h4L20 8l-4-4L4 16z" />
          <path d="M14 6l4 4" />
        </svg>
      );
    case "up":
      return (
        <svg {...base}>
          <path d="M12 16V4M6 10l6-6 6 6M4 20h16" />
        </svg>
      );
    case "close":
      return (
        <svg {...base} strokeWidth={strokeWidth ?? 2}>
          <path d="m6 6 12 12M18 6 6 18" />
        </svg>
      );
    case "flag":
      return (
        <svg {...base} strokeWidth={strokeWidth ?? 1.9}>
          <path d="M5 21V4h11l-2 4 2 4H5" />
        </svg>
      );
    case "download":
      return (
        <svg {...base}>
          <path d="M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5" />
        </svg>
      );
    case "search":
      return (
        <svg {...base}>
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-4-4" />
        </svg>
      );
    case "star":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
          {...rest}
        >
          <path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z" />
        </svg>
      );
    case "dollar":
      return (
        <svg {...base}>
          <path d="M12 2v20m5-16c-1-3-10-3-10 2 0 5 10 3 10 8 0 5-9 5-11 1" />
        </svg>
      );
    case "hourglass":
      return (
        <svg {...base}>
          <path d="M6 3h12M6 21h12M7 3v4c0 3 3 3 5 5-2 2-5 2-5 5v4m10-18v4c0 3-3 3-5 5 2 2 5 2 5 5v4" />
        </svg>
      );
    case "sparkles":
      return (
        <svg {...base}>
          <path d="m12 3 2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4L12 3ZM20 2v4m-2-2h4M3 19v3m-1.5-1.5h3" />
        </svg>
      );
    case "clipboard":
      return (
        <svg {...base}>
          <rect x="5" y="4" width="14" height="17" rx="2" />
          <rect x="9" y="2" width="6" height="4" rx="1" />
          <path d="M9 11h6m-6 4h6" />
        </svg>
      );
    case "shield":
      return (
        <svg {...base}>
          <path d="M12 3 3 7v5c0 5 9 9 9 9s9-4 9-9V7l-9-4Z" />
          <path d="m8 12 3 3 5-6" />
        </svg>
      );
    case "wall":
      return (
        <svg {...base}>
          <path d="M4 4h16v16H4zM4 9h16M4 15h16M10 4v5m5 0v6m-5 0v5M2 2l20 20" />
        </svg>
      );
    case "ban":
      return (
        <svg {...base}>
          <circle cx="12" cy="12" r="9" />
          <path d="m6 6 12 12" />
        </svg>
      );
    case "wine":
      return (
        <svg {...base}>
          <path d="M8 3h8l1 5a5 5 0 0 1-10 0l1-5Zm4 10v8m-4 0h8M7 7h10" />
        </svg>
      );
    case "volume":
      return (
        <svg {...base}>
          <path d="m3 9 4 0 5-4v14l-5-4H3V9Zm13-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14" />
        </svg>
      );
    case "roof":
      return (
        <svg {...base}>
          <path d="m3 10 9-7 9 7M5 9v12h14V9M9 21v-7h6v7" />
        </svg>
      );
    case "lounge":
      return (
        <svg {...base}>
          <path d="M4 12V9a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v3M4 19v2m16-2v2M3 11a2 2 0 0 1 2 2v2h14v-2a2 2 0 0 1 4 0v6H1v-6a2 2 0 0 1 2-2Z" />
        </svg>
      );
    case "game":
      return (
        <svg {...base}>
          <path d="M7 7h10a4 4 0 0 1 4 3l1 7a2 2 0 0 1-3 2l-4-3H9l-4 3a2 2 0 0 1-3-2l1-7a4 4 0 0 1 4-3Z" />
          <path d="M6 10v4m-2-2h4m8-1h.01m3 3h.01" />
        </svg>
      );
    case "fitness":
      return (
        <svg {...base}>
          <path d="m6 6 12 12M2 7l5-5m10 20 5-5M4 9l5-5m6 16 5-5M2 5l3-3m14 20 3-3" />
        </svg>
      );
    case "arrow":
      return (
        <svg {...base}>
          <path d="M4 12h16m-6-6 6 6-6 6" />
        </svg>
      );
    case "megaphone":
      return (
        <svg {...base}>
          <path d="M18 5v14l-7-4H6a2 2 0 0 1-2-2v-2a2 2 0 0 1 2-2h5l7-4Z" />
          <path d="M8 15v4" />
        </svg>
      );
    case "droplet":
      return (
        <svg {...base}>
          <path d="M12 3.5C12 3.5 6 10.2 6 14.5a6 6 0 0 0 12 0C18 10.2 12 3.5 12 3.5Z" />
        </svg>
      );
    case "thermometer":
      return (
        <svg {...base}>
          <path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0Z" />
          <circle cx="12" cy="17.5" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
  }
}
