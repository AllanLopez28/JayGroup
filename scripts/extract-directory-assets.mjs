import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";

const root = path.resolve(import.meta.dirname, "..");
const require = createRequire(import.meta.url);
let sharp;
try {
  sharp = require("sharp");
} catch {
  // Preserve the original format when Sharp is unavailable.
}
const hash = (buffer) => crypto.createHash("sha256").update(buffer).digest("hex");
const buildingPath = path.join(root, "public/images/buildings");
const existing = [];
for (const name of await fs.readdir(buildingPath)) {
  if (!/\.(webp|png|jpe?g|avif)$/i.test(name)) continue;
  const buffer = await fs.readFile(path.join(buildingPath, name));
  existing.push({ name, buffer, hash: hash(buffer) });
}
const reference = await fs.readFile(path.join(root, "reference/the-jay-group-movil.html"), "utf8");
const section = reference.match(/<section[^>]*id="directory"[\s\S]*?<\/section>/)?.[0];
if (!section) throw new Error("Directory reference section is missing.");
const articles = [...section.matchAll(/<article class="dcard"[\s\S]*?<\/article>/g)];
if (articles.length !== 16) throw new Error("Expected 16 directory cards.");
const buildingIds = {
  "101-fleet-place": "99-fleet",
  "102-fleet-place": "the-fleet",
  "401-west-207th-street": "inwood",
  "210-greenpoint-avenue": "dome",
  "620-west-153rd-street": "sunrose",
  "1889-atlantic-avenue": "1889-atlantic",
};
await fs.mkdir(path.join(root, "public/images/directory"), { recursive: true });
const entries = [];
const report = [];
for (const [article] of articles) {
  const name = article.match(/class="dname">([^<]+)/)[1];
  const id = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const [neighborhood, borough] = article.match(/class="dhood">([^<]+)/)[1].split(", ");
  const category = article.match(/data-cat="([^"]+)"/)[1];
  const footnote = article.match(/class="dfoot[^"]*">([^<]+)/)[1];
  const [, format, base64] = article.match(/src="data:image\/([^;]+);base64,([^"]+)"/);
  const original = Buffer.from(base64, "base64");
  const originalHash = hash(original);
  const converted = sharp ? await sharp(original).rotate().resize({ width: 1200, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer() : original;
  const outputHash = hash(converted);
  let duplicate = existing.find((item) => item.hash === originalHash || item.hash === outputHash);
  // Compare decoded pixels too, to catch identical images with different metadata.
  if (!duplicate && sharp) {
    const pixels = await sharp(original).rotate().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    for (const item of existing) {
      const candidate = await sharp(item.buffer).rotate().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      if (pixels.info.width === candidate.info.width && pixels.info.height === candidate.info.height && hash(pixels.data) === hash(candidate.data)) {
        duplicate = item;
        break;
      }
    }
  }
  const extension = sharp ? "webp" : format === "jpeg" ? "jpg" : format;
  const src = duplicate ? `/images/buildings/${duplicate.name}` : `/images/directory/${id}.${extension}`;
  if (!duplicate) await fs.writeFile(path.join(root, "public", src), converted);
  const focusTop = /class="dph ext"/.test(article);
  entries.push({ id, name, neighborhood, borough, category, footnote, status: category === "dev" ? "coming-soon" : "active", image: { src, alt: name, ...(focusTop ? { focusTop } : {}) }, ...(buildingIds[id] ? { buildingId: buildingIds[id] } : {}) });
  report.push({ name, src, bytes: duplicate ? duplicate.buffer.length : converted.length, reused: Boolean(duplicate), focusTop, sourceSha256: originalHash });
}
await fs.writeFile(path.join(root, "src/lib/data/directory.ts"), `import type { DirectoryEntry } from "@/lib/types";\n\nexport const directory: DirectoryEntry[] = ${JSON.stringify(entries, null, 2)};\n\n` + `export const directorySection = {
  visibleEntryCount: 6,
  eyebrow: "Directory",
  // TODO: confirm section title with client
  titlePrefix: "Bushwick",
  titleEmphasis: "Directory",
  description: "Every building we have developed, from Bushwick to Upper Manhattan.",
  filterLabel: "Filter buildings",
  filters: [
    { category: "all", label: "All Properties" },
    { category: "res", label: "Residential" },
    { category: "mix", label: "Mixed-Use" },
    { category: "dev", label: "In Development" },
  ],
  tags: { res: "Residential", mix: "Mixed-Use", dev: "In Development" },
  count: { singular: "building", plural: "buildings", neighborhoodPrefix: "in" },
  emptyText: "No buildings match this filter.",
  clearLabel: "Show all",
  navigation: { label: "Directory", href: "/#directory" },
} as const;
\nexport type DirectorySectionCopy = typeof directorySection;\n`);
await fs.mkdir(path.join(root, "docs"), { recursive: true });
await fs.writeFile(path.join(root, "docs/directory-assets.json"), JSON.stringify(report, null, 2) + "\n");
console.table(report.map(({ name, bytes, reused, focusTop }) => ({ name, bytes, reused, focusTop })));
