import Link from "next/link";
import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  ReactNode,
} from "react";

export interface PortalButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "ghost";
  size?: "md" | "sm";
  arrow?: boolean;
  children: ReactNode;
}

export function Button({
  variant = "primary",
  size = "md",
  arrow = false,
  className = "",
  type = "button",
  children,
  ...rest
}: PortalButtonProps) {
  const classes = [
    "rp-btn",
    variant === "ghost" ? "is-ghost" : "",
    size === "sm" ? "is-sm" : "",
    arrow ? "is-arrow" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button type={type} className={classes} {...rest}>
      <span>{children}</span>
      {arrow && <i aria-hidden="true">→</i>}
    </button>
  );
}

export interface PortalLinkButtonProps
  extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  href: string;
  variant?: "primary" | "ghost";
  size?: "md" | "sm";
  arrow?: boolean;
  external?: boolean;
  children: ReactNode;
}

export function LinkButton({
  href,
  variant = "primary",
  size = "md",
  arrow = false,
  external = false,
  download,
  className = "",
  children,
  ...rest
}: PortalLinkButtonProps) {
  const classes = [
    "rp-btn",
    variant === "ghost" ? "is-ghost" : "",
    size === "sm" ? "is-sm" : "",
    arrow ? "is-arrow" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const content = (
    <>
      <span>{children}</span>
      {arrow && <i aria-hidden="true">→</i>}
    </>
  );

  if (external || download) {
    return (
      <a
        href={href}
        download={download}
        target={external ? "_blank" : undefined}
        rel={external ? "noopener noreferrer" : undefined}
        className={classes}
        {...rest}
      >
        {content}
      </a>
    );
  }

  return (
    <Link href={href} className={classes} {...rest}>
      {content}
    </Link>
  );
}
