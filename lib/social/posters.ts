// Poster der Veranstalter fuer das Karussell.
//
// Bewusst eng: Nur das Bild, das der Veranstalter selbst als og:image seiner
// Eventseite zum Teilen anbietet — keine Pressefotos, keine Bildersuche. Und
// die Bilder verlassen diesen Job nur Richtung Buffer; fightbase.io liefert
// sie nicht aus. Die Regel "keine Fotos echter Kaempfer" in CLAUDE.md gilt
// fuer die Website unveraendert; fuers Karussell hat Henrik sie bewusst
// aufgehoben (docs/superpowers/specs/2026-12-04-social-karussell-design.md).
//
// Jeder Fehler — Zeitueberschreitung, 404, Cloudflare, HTML statt Bild, ein
// Format, das Satori nicht liest — heisst nur: kein Poster, eigene Karte.

import { sourceHost, type FightEvent } from "../events";
import type { Slide } from "./pick";

const PER_SOURCE = 3;
const TIMEOUT_MS = 8000;
/** Die ganze Posterphase, danach geht es ohne die fehlenden weiter (Vercel: 60 s). */
export const POSTER_BUDGET_MS = 15000;
const PAUSE_MS = 200; // ONE drosselt schnelle Serien (lib/eventSources/one.ts)
const MAX_BYTES = 5 * 1024 * 1024;
const HEADERS = { "User-Agent": "Mozilla/5.0" };

/** og:image aus einer HTML-Seite, in beiden Attributreihenfolgen. */
export function ogImageUrl(html: string): string | null {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    if (!/property=["']og:image["']/i.test(tag)) continue;
    const m = tag.match(/content=["']([^"']+)["']/i);
    if (m) return m[1].replace(/&amp;/g, "&");
  }
  return null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Page = { id: string; source: string; image: string | null };

/**
 * Darf das og:image dieser Seite als Poster gelten? Nur wenn mindestens zwei
 * andere Seiten derselben Quelle ein Bild geliefert haben und keins davon
 * dasselbe ist. Faellt also zu, wenn die Quelle nur ein Event hat oder die
 * Vergleichsseiten nicht lesbar waren — sonst ginge Matchrooms Standardbild
 * in einer ruhigen Woche als Poster durch.
 */
export function posterAllowed(pages: Page[], id: string): boolean {
  const me = pages.find((p) => p.id === id);
  if (!me?.image) return false;
  const others = pages.filter((p) => p.id !== id && p.source === me.source && p.image);
  return others.length >= 2 && others.every((p) => p.image !== me.image);
}

/** JPEG oder PNG nach den ersten Bytes — der Content-Type allein luegt manchmal (WebP als image/jpeg). */
export function isDecodableImage(bytes: Uint8Array): boolean {
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => bytes[i] === b);
  return jpeg || png;
}

function signal(deadline: AbortSignal): AbortSignal {
  return AbortSignal.any([AbortSignal.timeout(TIMEOUT_MS), deadline]);
}

async function pageImage(url: string, deadline: AbortSignal): Promise<string | null> {
  try {
    const res = await fetch(url, { headers: HEADERS, signal: signal(deadline) });
    if (!res.ok) return null;
    const img = ogImageUrl(await res.text());
    return img ? new URL(img, url).toString() : null;
  } catch {
    return null;
  }
}

async function imageDataUrl(url: string, deadline: AbortSignal): Promise<string | null> {
  try {
    const res = await fetch(url, { headers: HEADERS, signal: signal(deadline) });
    if (!res.ok) return null;
    const type = (res.headers.get("content-type") ?? "").split(";")[0].trim();
    if (type !== "image/jpeg" && type !== "image/png") return null;
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length > MAX_BYTES || !isDecodableImage(bytes)) return null;
    return `data:${type};base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }
}

/**
 * Event-ID -> Poster als Data-URL. Fehlt ein Event, bekommt es die eigene
 * Karte.
 *
 * Je Quelle werden bis zu drei Seiten gelesen, die gewaehlten zuerst, dann
 * weitere aus `pool` (auch vergangene Events — deren Seiten stehen meist
 * noch): Nur im Vergleich faellt ein Standardbild auf (posterAllowed).
 * Alles zusammen hoechstens POSTER_BUDGET_MS.
 */
export async function fetchPosters(slides: Slide[], pool: FightEvent[]): Promise<Map<string, string>> {
  const deadline = AbortSignal.timeout(POSTER_BUDGET_MS);
  const chosen = slides.map((s) => s.event).filter((e) => e.sourceUrl);
  const hosts = [...new Set(chosen.map((e) => sourceHost(e.sourceUrl!)).filter(Boolean))] as string[];

  const pages: Page[] = [];
  await Promise.all(
    hosts.map(async (host) => {
      const mine = chosen.filter((e) => sourceHost(e.sourceUrl!) === host);
      const extra = pool.filter(
        (e) => e.sourceUrl && sourceHost(e.sourceUrl) === host && !mine.some((m) => m.id === e.id)
      );
      const toRead = [...mine, ...extra].slice(0, Math.max(PER_SOURCE, mine.length + 2));
      for (const [i, e] of toRead.entries()) {
        if (deadline.aborted) break;
        if (i > 0) await sleep(PAUSE_MS);
        pages.push({ id: e.id, source: host, image: await pageImage(e.sourceUrl!, deadline) });
      }
    })
  );

  const posters = new Map<string, string>();
  await Promise.all(
    chosen
      .filter((e) => posterAllowed(pages, e.id))
      .map(async (e) => {
        const data = await imageDataUrl(pages.find((p) => p.id === e.id)!.image!, deadline);
        if (data) posters.set(e.id, data);
      })
  );
  return posters;
}
