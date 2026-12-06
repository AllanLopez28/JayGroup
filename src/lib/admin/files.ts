// File helpers for the staff-panel simulator: CSV import/export, a tiny generated
// sample PDF, and an in-memory registry of uploaded files (object URLs).
// Uploaded bytes never go to localStorage or a server; they are lost on reload.

import type { NewResidentInput } from "@/lib/admin/commands";
import { isIsoDate } from "@/lib/admin/time";
import { MAX_UPLOAD_FILE_BYTES, validateFileMagicBytes } from "@/lib/renewals/rules";
import type { AdminBuilding } from "@/lib/admin/types";

/* ---------------- CSV ---------------- */

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cell);
      if (row.some((c) => c.trim())) rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim())) rows.push(row);
  return rows;
}

/** Escapes a cell and neutralises spreadsheet formulas (=, +, -, @). */
export function csvCell(value: string | number | boolean | null | undefined): string {
  let s = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: string[], rows: (string | number | boolean | null | undefined)[][]): string {
  return [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\n");
}

export function downloadText(fileName: string, text: string, mime = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const IMPORT_COLUMNS = [
  "building",
  "unit",
  "first_name",
  "last_name",
  "email",
  "phone",
  "lease_start",
  "lease_end",
  "monthly_rent",
  "account_number",
  "is_primary",
] as const;

export interface ImportRow {
  line: number;
  input: NewResidentInput | null;
  errors: string[];
  raw: Record<string, string>;
}

/** Validates CSV rows for the import preview. Only primary residents become leases. */
export function validateImport(text: string, buildings: AdminBuilding[]): { rows: ImportRow[]; headerError: string | null } {
  const table = parseCsv(text);
  if (!table.length) return { rows: [], headerError: "The file is empty." };
  const header = table[0].map((h) => h.trim().toLowerCase());
  const missing = IMPORT_COLUMNS.filter((c) => !header.includes(c));
  if (missing.length) return { rows: [], headerError: `Missing columns: ${missing.join(", ")}` };
  const rows: ImportRow[] = table.slice(1).map((cells, i) => {
    const raw = Object.fromEntries(header.map((h, j) => [h, (cells[j] ?? "").trim()]));
    const errors: string[] = [];
    const b = buildings.find((x) => x.name.toLowerCase() === raw.building.toLowerCase() || x.id === raw.building);
    if (!b) errors.push(`Unknown building “${raw.building}”`);
    else if (b.inDevelopment) errors.push(`${b.name} is in development`);
    if (!/^\d{1,2}[A-Za-z]{0,2}$/.test(raw.unit)) errors.push("Invalid unit");
    if (!raw.first_name || !raw.last_name) errors.push("Name is required");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(raw.email)) errors.push("Invalid e-mail");
    if (!isIsoDate(raw.lease_start) || !isIsoDate(raw.lease_end)) errors.push("Dates must be YYYY-MM-DD");
    else if (raw.lease_end <= raw.lease_start) errors.push("Lease end before start");
    const rent = Number(raw.monthly_rent.replace(/[$,]/g, ""));
    if (!Number.isFinite(rent) || rent <= 0) errors.push("Invalid rent");
    if (!/^JG-\d{6}$/i.test(raw.account_number)) errors.push("Invalid account number");
    if (raw.is_primary.toLowerCase() !== "true") errors.push("Co-residents are added from the resident file");
    const input: NewResidentInput | null =
      errors.length || !b
        ? null
        : {
            buildingId: b.id,
            unitLabel: raw.unit.toUpperCase(),
            fullName: `${raw.first_name} ${raw.last_name}`,
            email: raw.email,
            phone: raw.phone,
            leaseStartIso: raw.lease_start,
            leaseEndIso: raw.lease_end,
            rentCents: Math.round(rent * 100),
            accountNumber: raw.account_number.toUpperCase(),
          };
    return { line: i + 2, input, errors, raw };
  });
  return { rows, headerError: null };
}

/* ---------------- sample PDF ---------------- */

function pdfEscape(s: string): string {
  return s.replace(/[^\x20-\x7e]/g, "-").replace(/([\\()])/g, "\\$1");
}

/** Builds a small valid one-page PDF labelled as DEMO, so "download" works without real files. */
export function samplePdf(title: string, lines: string[]): Uint8Array {
  const text = [
    "BT /F1 20 Tf 56 760 Td",
    `(${pdfEscape(title)}) Tj`,
    "/F1 11 Tf 0 -28 Td",
    "(DEMO DOCUMENT - sample content generated by the staff panel preview.) Tj",
    ...lines.flatMap((l) => ["0 -18 Td", `(${pdfEscape(l)}) Tj`]),
    "0 -36 Td (Not a real lease, receipt or policy. The Jay Group - staff panel demo.) Tj",
    "ET",
  ].join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("");
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}

export function openBlob(bytes: Uint8Array | Blob, mime = "application/pdf") {
  const blob = bytes instanceof Blob ? bytes : new Blob([bytes as BlobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank", "noopener");
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/* ---------------- uploaded files (memory only) ---------------- */

const uploads = new Map<string, Blob>();

export function rememberUpload(key: string, file: Blob) {
  uploads.set(key, file);
}

export function uploadedFile(key: string): Blob | undefined {
  return uploads.get(key);
}

export function forgetUploads() {
  uploads.clear();
}

export function fmtBytes(n: number | null): string {
  if (!n) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/* ---------------- PDF upload check ---------------- */


/**
 * Checks a local file before the demo keeps it in memory: declared type, size and the
 * "%PDF" signature. This is a basic check only; it does not prove the PDF is well formed
 * or safe (no antivirus, no parsing). TODO(storage): scan and store privately on a server.
 */
export async function checkPdf(file: File): Promise<string | null> {
  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) return "Only PDF files are accepted.";
  if (file.size > MAX_UPLOAD_FILE_BYTES) return "The file is larger than 10 MB.";
  if (file.size === 0) return "The file is empty.";
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (!validateFileMagicBytes(head, "application/pdf")) return "This file does not start with a PDF signature (%PDF).";
  return null;
}
