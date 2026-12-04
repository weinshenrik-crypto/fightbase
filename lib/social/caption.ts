// Datums-, Zeit- und Begleittexte des Karussells, auf Englisch.
//
// Alles laeuft ueber UTC oder Intl mit fester Zone, nie ueber die Zone des
// Rechners — der Job laeuft auf Vercel, getestet wird in Auckland.

import { eventHeadline } from "../events";
import type { Slide } from "./pick";

const day = (iso: string) => new Date(iso + "T12:00:00Z");

function parts(iso: string) {
  const d = day(iso);
  return {
    weekday: d.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }),
    month: d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }),
    day: d.getUTCDate(),
  };
}

/** "SAT DEC 12" */
export function dateLine(iso: string): string {
  const p = parts(iso);
  return `${p.weekday} ${p.month} ${p.day}`.toUpperCase();
}

function clock(startsAt: string, timeZone: string, date: string): string {
  const d = new Date(startsAt);
  const time = d.toLocaleTimeString("en-US", { timeZone, hour: "numeric", minute: "2-digit" });
  // en-CA liefert YYYY-MM-DD — der Kalendertag in dieser Zone.
  const local = d.toLocaleDateString("en-CA", { timeZone });
  if (local === date) return time;
  const weekday = d.toLocaleDateString("en-US", { timeZone, weekday: "short" }).toUpperCase();
  return `${weekday} ${time}`;
}

/**
 * "8:30 PM ET · 1:30 AM GMT" — oder null ohne angekuendigte Zeit. Ein Bild
 * kann nicht in die Zone des Betrachters umrechnen; ET und GMT sind die
 * beiden, in denen das englischsprachige Publikum am ehesten rechnet.
 *
 * `date` ist der Tag am Austragungsort, der gross auf der Slide steht. Faellt
 * die Uhrzeit in einer Zone auf einen anderen Tag, steht der Wochentag davor
 * ("FRI 8:00 PM ET") — sonst schaltet ein US-Zuschauer bei einer Karte aus
 * Bangkok einen Tag zu spaet ein.
 */
export function timeLine(startsAt: string | undefined, date: string): string | null {
  if (!startsAt) return null;
  return `${clock(startsAt, "America/New_York", date)} ET · ${clock(startsAt, "UTC", date)} GMT`;
}

/** "Dec 7–13", monatsuebergreifend "Dec 29 – Jan 4". */
export function rangeLine(from: string, to: string): string {
  const a = parts(from);
  const b = parts(to);
  return a.month === b.month
    ? `${a.month} ${a.day}–${b.day}`
    : `${a.month} ${a.day} – ${b.month} ${b.day}`;
}

export function caption(slides: Slide[], from: string, to: string): string {
  const lines = slides.map(({ event }) => {
    const p = parts(event.date);
    return `${p.weekday} ${p.month} ${p.day} · ${event.promotion} · ${eventHeadline(event).headline}`;
  });
  return [
    `This week in combat sports (${rangeLine(from, to)})`,
    "",
    ...lines,
    "",
    "Every event + calendar sync: fightbase.io",
    "I built Fightbase, a free calendar for 9 combat sports.",
    "",
    "#combatsports #mma #boxing #muaythai #bjj",
  ].join("\n");
}
