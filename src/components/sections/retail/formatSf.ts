const numberFormat = new Intl.NumberFormat("en-US");

export function formatSf({
  value,
  approx,
  plus,
  note,
}: {
  value: number | null;
  approx?: boolean;
  plus?: boolean;
  note?: string;
}) {
  if (value === null) return note ?? "Size not disclosed";
  return `${approx ? "~" : ""}${numberFormat.format(value)}${plus ? "+" : ""}`;
}
