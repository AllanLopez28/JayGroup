// Small valid one-page PDFs for fictitious demo documents. Every page says it is not a
// legal document. Standard Helvetica only covers ASCII, so other characters become "-".

function esc(s: string): string {
  return s.replace(/[^\x20-\x7e]/g, "-").replace(/([\()])/g, "\$1");
}

export const DEMO_PDF_NOTICE = "DEMO - NOT A LEGAL DOCUMENT";

export function demoPdf(title: string, lines: readonly string[] = []): Uint8Array {
  const text = [
    "BT /F1 16 Tf 56 750 Td",
    `(${esc(DEMO_PDF_NOTICE)}) Tj`,
    "/F1 20 Tf 0 -34 Td",
    `(${esc(title)}) Tj`,
    "/F1 11 Tf",
    ...lines.flatMap((l) => ["0 -18 Td", `(${esc(l)}) Tj`]),
    "0 -36 Td (Fictitious sample generated for The Jay Group portal demo.) Tj",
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
