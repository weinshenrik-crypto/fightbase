// Seitentitel und Beschreibungen fuer die Google-Suche.
//
// Search Console (Dezember 2026): Event-Seiten rankten auf Position 7–9 und
// wurden trotzdem nur zu ~1 % angeklickt. Wer nach "one samurai 8" sucht,
// will zuerst wissen, wann es ist — also steht das Datum direkt hinter dem
// Namen, und die Beschreibung nennt es lesbar statt als ISO-Datum.
//
// Datum immer ueber UTC (das Datum in der Tabelle ist der Tag am
// Austragungsort), Uhrzeit nur mit Zone des Austragungsorts — sonst stuende
// die Zone des Servers da. Geprueft in scripts/check-seo-meta.ts.

import { eventHeadline, venueTime, type FightEvent } from "./events";

const noon = (iso: string) => new Date(`${iso}T12:00:00Z`);

/** "Jan 16, 2027", lang "Saturday, January 16, 2027". */
export function humanDate(iso: string, long = false): string {
  return noon(iso).toLocaleDateString(
    "en-US",
    long
      ? { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }
      : { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }
  );
}

/**
 * "ONE SAMURAI 7 — Jan 16, 2027 · Mixed martial arts card | Fightbase".
 * Der Zusatz bleibt: Er unterscheidet Gi- und No-Gi-Seiten desselben
 * Turniers, sonst hiessen Dutzende Seiten gleich.
 */
export function eventTitle(e: FightEvent): string {
  const { headline, sub } = eventHeadline(e);
  return `${headline} — ${humanDate(e.date)}${sub ? ` · ${sub}` : ""} | Fightbase`;
}

/** "ONE SAMURAI 7 (ONE): Saturday, January 16, 2027, 19:00 GMT+9 at <Ort>. <Hinweis>" */
export function eventDescription(e: FightEvent): string {
  const time = e.startsAt && e.timezone ? `, ${venueTime(e.startsAt, e.timezone)}` : "";
  const where = e.venue.trim() ? ` at ${e.venue.trim()}` : "";
  const note = e.note.trim() ? ` ${e.note.trim()}` : "";
  return `${e.title} (${e.promotion}): ${humanDate(e.date, true)}${time}${where}.${note}`;
}

const today = (now: Date) => now.toISOString().slice(0, 10);

function upcoming(promotion: string, events: FightEvent[], now: Date): FightEvent[] {
  return events
    .filter((e) => e.promotion === promotion && e.date >= today(now))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * "GLORY Schedule 2026–2027 — Upcoming Events & Dates | Fightbase". Die
 * Jahre reichen vom aktuellen bis zum Jahr des letzten kommenden Events —
 * gesucht wird oft mit Jahreszahl ("glory schedule 2027").
 */
export function promotionTitle(promotion: string, events: FightEvent[], now: Date): string {
  const first = now.getUTCFullYear();
  const list = upcoming(promotion, events, now);
  const last = list.length ? Number(list[list.length - 1].date.slice(0, 4)) : first;
  const years = last > first ? `${first}–${last}` : String(first);
  return `${promotion} Schedule ${years} — Upcoming Events & Dates | Fightbase`;
}

export function promotionDescription(promotion: string, events: FightEvent[], now: Date): string {
  const list = upcoming(promotion, events, now);
  const all = `Every upcoming ${promotion} event tracked on Fightbase — dates, fight cards and where to watch.`;
  if (!list.length) return all;
  const next = list[0];
  const where = next.venue.trim() ? ` at ${next.venue.trim()}` : "";
  const count = list.length === 1 ? `1 upcoming ${promotion} event` : `${list.length} upcoming ${promotion} events`;
  return `Next ${promotion} event: ${next.title} on ${humanDate(next.date)}${where}. ${count} with dates, venues and free calendar sync on Fightbase.`;
}
