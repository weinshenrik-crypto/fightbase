// Das Karussell als Video fuer YouTube Shorts.
//
// Buffer postet auf YouTube nur Videos. Dieselben Slides wie auf Instagram
// und TikTok, je 2 Sekunden, harte Schnitte, keine Tonspur — Charts-Musik
// braechte sofort Content-ID-Ansprueche. Die 4:5-Slides stehen mittig im
// 9:16-Bild, der Rand hat die Farbe `base`.
//
// ffmpeg kommt aus ffmpeg-static. Auf Vercel muss die Datei ausdruecklich ins
// Deployment (next.config.js: serverExternalPackages und
// outputFileTracingIncludes), sonst ENOENT — lokal faellt das nicht auf.
//
// Das Paket ist eine optionalDependency und wird erst hier dynamisch geladen:
// Sein Install-Skript laedt die Binaerdatei von GitHub. Scheitert das, soll
// nur das Video fehlen — nicht npm ci, der Website-Deploy oder die Route.

import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import config from "../../tailwind.config";

export const VIDEO_SIZE = { width: 1080, height: 1920 };
export const SECONDS_PER_SLIDE = 2;
const FPS = 30;
const TIMEOUT_MS = 20000;
/** Vercel-Limit 60 s, davon 10 s Reserve fuer die Antwort. */
const BUDGET_MS = 50000;
/** Darunter lohnt Kodieren plus Upload nicht mehr. */
export const MIN_VIDEO_MS = 15000;

/** Wie viel Zeit dem Video bleibt, gemessen ab Beginn des Aufrufs. */
export function videoTimeLeft(startedAt: number, now: number): number {
  return BUDGET_MS - (now - startedAt);
}

/** Pfad zur ffmpeg-Binaerdatei, oder "ffmpeg_missing". */
export async function resolveFfmpeg(
  load: () => Promise<{ default: string | null }> = () => import("ffmpeg-static")
): Promise<string> {
  const path = await load().then((m) => m.default, () => null);
  if (!path) throw new Error("ffmpeg_missing");
  return path;
}

const colors = config.theme?.extend?.colors as Record<string, string>;

/** Argumente fuer ffmpeg: img-00.png, img-01.png, … aus `dir` nach `out`. */
export function ffmpegArgs(count: number, dir: string, out: string): string[] {
  const pad = colors.base.replace("#", "0x");
  const { width, height } = VIDEO_SIZE;
  return [
    "-y",
    "-hide_banner",
    "-loglevel", "error",
    "-framerate", `1/${SECONDS_PER_SLIDE}`,
    "-i", join(dir, "img-%02d.png"),
    "-vf", `scale=${width}:-2,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=${pad}`,
    "-t", String(count * SECONDS_PER_SLIDE),
    "-r", String(FPS),
    "-c:v", "libx264",
    "-pix_fmt", "yuv420p",
    "-an",
    "-movflags", "+faststart",
    out,
  ];
}

/** PNGs in Reihenfolge -> MP4-Bytes. `signal` bricht ffmpeg ab (Zeitbudget). */
export async function renderShort(pngs: Uint8Array[], signal?: AbortSignal): Promise<Uint8Array> {
  signal?.throwIfAborted();
  const bin = await resolveFfmpeg();
  const dir = await mkdtemp(join(tmpdir(), "fightbase-short-"));
  try {
    await Promise.all(
      pngs.map((png, i) => writeFile(join(dir, `img-${String(i).padStart(2, "0")}.png`), png))
    );
    const out = join(dir, "short.mp4");
    await new Promise<void>((resolve, reject) =>
      execFile(bin, ffmpegArgs(pngs.length, dir, out), { timeout: TIMEOUT_MS, signal }, (err, _o, stderr) =>
        err ? reject(new Error(`ffmpeg: ${stderr.trim().split("\n").pop() || err.message}`)) : resolve()
      )
    );
    return new Uint8Array(await readFile(out));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
