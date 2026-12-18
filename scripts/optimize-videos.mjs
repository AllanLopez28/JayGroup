// Reproducible video compression for the hero clips (src/lib/data/hero.ts → heroClips).
//
//   FFMPEG=path/to/ffmpeg node scripts/optimize-videos.mjs     (defaults to "ffmpeg" on PATH)
//
// Sources live in assets-originales/videos/ (moved there from public/videos/ on the first
// run). Each clip becomes:
//   public/videos/<name>.mp4          same resolution, H.264 CRF 27, no audio, faststart
//   public/videos/<name>-mobile.mp4   at most 720p (480p when the source is ≤ 720p; none when ≤ 480p)
// The clips play muted, so the audio track is dropped.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC = path.join(ROOT, "public");
const ORIGINALS = path.join(ROOT, "assets-originales");
const FFMPEG = process.env.FFMPEG ?? "ffmpeg";
const CRF = 27;

/** [original file under public/videos, output name] */
const CLIPS = [
  ["TheFleetBrooklyn0.mp4", "the-fleet-brooklyn"],
  ["99FleetPl-trimed.mp4", "99-fleet-pl"],
  ["SunroseTower.mp4", "sunrose-tower"],
  ["TheDome.mp4", "the-dome"],
  ["Inwood Living.mp4", "inwood-living"],
];

/** Not used by any page; kept only as originals. */
const ARCHIVE_ONLY = ["videos/99FleetPl.mp4", "videos/TheFleetBrooklyn.mp4", "images/buildings/99FleetPl - Trim.mp4"];

function locateOriginal(rel) {
  const archived = path.join(ORIGINALS, rel);
  const served = path.join(PUBLIC, rel);
  if (fs.existsSync(served)) {
    fs.mkdirSync(path.dirname(archived), { recursive: true });
    if (!fs.existsSync(archived)) fs.renameSync(served, archived);
    else fs.rmSync(served);
  }
  if (!fs.existsSync(archived)) throw new Error(`Missing original: ${rel}`);
  return archived;
}

function probeHeight(file) {
  try {
    execFileSync(FFMPEG, ["-hide_banner", "-i", file], { stdio: ["ignore", "pipe", "pipe"] });
  } catch (error) {
    // `ffmpeg -i` without an output exits 1 and prints the stream info on stderr
    const m = /Video:.*?, (\d+)x(\d+)/.exec(String(error.stderr));
    if (m) return Number(m[2]);
  }
  throw new Error(`Could not read the size of ${file}`);
}

function encode(input, output, maxHeight) {
  const scale = maxHeight ? ["-vf", `scale=-2:'min(${maxHeight},ih)'`] : [];
  execFileSync(
    FFMPEG,
    ["-y", "-hide_banner", "-loglevel", "error", "-i", input, ...scale, "-an", "-c:v", "libx264", "-preset", "slow", "-crf", String(CRF),
      "-pix_fmt", "yuv420p", "-profile:v", "high", "-movflags", "+faststart", output],
    { stdio: "inherit" },
  );
}

const kb = (f) => `${Math.round(fs.statSync(f).size / 1024)} KB`;

for (const rel of ARCHIVE_ONLY) locateOriginal(rel);

for (const [name, out] of CLIPS) {
  const input = locateOriginal(path.join("videos", name));
  const h = probeHeight(input);
  const full = path.join(PUBLIC, "videos", `${out}.mp4`);
  const mobile = path.join(PUBLIC, "videos", `${out}-mobile.mp4`);
  const mobileHeight = h > 720 ? 720 : h > 480 ? 480 : null;
  encode(input, full, null);
  if (mobileHeight) encode(input, mobile, mobileHeight);
  else fs.rmSync(mobile, { force: true });
  console.log(`${name} (${kb(input)}) -> ${out}.mp4 ${kb(full)}${mobileHeight ? `, ${out}-mobile.mp4 ${kb(mobile)}` : ""}`);
}
