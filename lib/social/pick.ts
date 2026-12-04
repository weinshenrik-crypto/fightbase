// Welche Events ins woechentliche Karussell kommen. Rein, ohne Netz —
// geprueft in scripts/check-social.ts.

import type { FightEvent } from "../events";

export type Slide = { event: FightEvent; count: number };

const MAX_SLIDES = 8;
const MIN_SLIDES = 2;
/** Sonst besteht eine IBJJF-Woche zur Haelfte aus Opens, und die MMA-Karte fliegt raus. */
const MAX_PER_PROMOTION = 2;

function addDays(iso: string, days: number): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Heute (UTC) bis einschliesslich heute + 6 Tage. */
export function weekRange(now: Date): { from: string; to: string } {
  const from = now.toISOString().slice(0, 10);
  return { from, to: addDays(from, 6) };
}

/** Hauptkampf noch nicht angekuendigt. */
export function isTba(e: FightEvent): boolean {
  return /\b(TBA|TBD)\b|not yet announced/i.test(e.main);
}

function rank(e: FightEvent): number {
  if (e.fighters) return 3;
  return isTba(e) ? 1 : 2;
}

/**
 * Hoechstens acht Slides, nach Datum sortiert; leer, wenn weniger als zwei.
 *
 * Events ohne Paarung mit gleichem Tag und gleicher Promotion werden eine
 * Slide — sonst fuellen drei IBJJF-Turniere am selben Samstag das halbe
 * Karussell. Aus demselben Grund hoechstens zwei Slides je Promotion.
 */
export function pickSlides(events: FightEvent[], now: Date): Slide[] {
  const { from, to } = weekRange(now);
  const groups = new Map<string, Slide>();
  for (const e of events) {
    if (e.date < from || e.date > to) continue;
    const key = e.fighters ? `id:${e.id}` : `day:${e.date}|${e.promotion}`;
    const g = groups.get(key);
    if (g) g.count++;
    else groups.set(key, { event: e, count: 1 });
  }
  const perPromotion = new Map<string, number>();
  const slides = [...groups.values()]
    .sort((a, b) => rank(b.event) - rank(a.event) || a.event.date.localeCompare(b.event.date))
    .filter(({ event }) => {
      const n = (perPromotion.get(event.promotion) ?? 0) + 1;
      perPromotion.set(event.promotion, n);
      return n <= MAX_PER_PROMOTION;
    })
    .slice(0, MAX_SLIDES)
    .sort((a, b) => a.event.date.localeCompare(b.event.date));
  return slides.length < MIN_SLIDES ? [] : slides;
}

/**
 * Bild-URLs, die innerhalb derselben Quelle mehr als einmal vorkommen — das
 * Standardbild einer Seite, kein Poster (Matchroom setzt auf jeder Eventseite
 * dasselbe og:image).
 */
export function standardImages(pages: { source: string; image: string | null }[]): Set<string> {
  const seen = new Map<string, number>();
  for (const { source, image } of pages) {
    if (!image) continue;
    const key = `${source}\n${image}`;
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  const out = new Set<string>();
  for (const [key, count] of seen) if (count > 1) out.add(key.split("\n")[1]);
  return out;
}
