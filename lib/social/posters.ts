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
import { standardImages, type Slide } from "./pick";

const PER_SOURCE = 3;
const TIMEOUT_MS = 8000;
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

async function pageImage(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return null;
    const img = ogImageUrl(await res.text());
    return img ? new URL(img, url).toString() : null;
  } catch {
    return null;
  }
}

async function imageDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return null;
    const type = (res.headers.get("content-type") ?? "").split(";")[0].trim();
    if (type !== "image/jpeg" && type !== "image/png") return null;
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length > MAX_BYTES) return null;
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
 * weitere aus `pool`: So faellt ein Standardbild (Matchroom setzt ueberall
 * dasselbe) auch in einer Woche auf, in der nur ein Matchroom-Event laeuft.
 */
export async function fetchPosters(slides: Slide[], pool: FightEvent[]): Promise<Map<string, string>> {
  const chosen = slides.map((s) => s.event).filter((e) => e.sourceUrl);
  const hosts = [...new Set(chosen.map((e) => sourceHost(e.sourceUrl!)).filter(Boolean))] as string[];

  const pages: { id: string; source: string; image: string | null }[] = [];
  await Promise.all(
    hosts.map(async (host) => {
      const mine = chosen.filter((e) => sourceHost(e.sourceUrl!) === host);
      const extra = pool.filter(
        (e) => e.sourceUrl && sourceHost(e.sourceUrl) === host && !mine.some((m) => m.id === e.id)
      );
      const toRead = [...mine, ...extra].slice(0, Math.max(PER_SOURCE, mine.length));
      for (const [i, e] of toRead.entries()) {
        if (i > 0) await sleep(PAUSE_MS);
        pages.push({ id: e.id, source: host, image: await pageImage(e.sourceUrl!) });
      }
    })
  );

  const standard = standardImages(pages);
  const posters = new Map<string, string>();
  for (const e of chosen) {
    const image = pages.find((p) => p.id === e.id)?.image;
    if (!image || standard.has(image)) continue;
    const data = await imageDataUrl(image);
    if (data) posters.set(e.id, data);
  }
  return posters;
}
