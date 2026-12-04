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

import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ffmpegPath from "ffmpeg-static";

import config from "../../tailwind.config";

export const VIDEO_SIZE = { width: 1080, height: 1920 };
export const SECONDS_PER_SLIDE = 2;
const FPS = 30;
const TIMEOUT_MS = 20000;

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

/** PNGs in Reihenfolge -> MP4-Bytes. */
export async function renderShort(pngs: Uint8Array[]): Promise<Uint8Array> {
  if (!ffmpegPath) throw new Error("ffmpeg_missing");
  const bin = ffmpegPath as unknown as string;
  const dir = await mkdtemp(join(tmpdir(), "fightbase-short-"));
  try {
    await Promise.all(
      pngs.map((png, i) => writeFile(join(dir, `img-${String(i).padStart(2, "0")}.png`), png))
    );
    const out = join(dir, "short.mp4");
    await new Promise<void>((resolve, reject) =>
      execFile(bin, ffmpegArgs(pngs.length, dir, out), { timeout: TIMEOUT_MS }, (err, _o, stderr) =>
        err ? reject(new Error(`ffmpeg: ${stderr.trim().split("\n").pop() || err.message}`)) : resolve()
      )
    );
    return new Uint8Array(await readFile(out));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
