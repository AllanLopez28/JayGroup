import { PrimeIcon } from "@/components/ui/PrimeIcon";

export interface ArrowIconProps {
  className?: string;
}

/** Right arrow used on buttons and links (PrimeIcons `pi-arrow-right`). */
export function ArrowIcon({ className = "arrow-ic" }: ArrowIconProps) {
  return <PrimeIcon icon="arrow-right" className={className} />;
}
