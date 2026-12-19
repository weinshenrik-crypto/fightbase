// Kickboxen: GLORY.
//
// glorykickboxing.com ist eine Nuxt-Anwendung, im HTML steht kein einziger
// Termin. Die Liste holt sich die Seite im Browser aus einer oeffentlichen
// Statamic-Schnittstelle ohne Zugangsdaten — dieselbe Abfrage wie hier:
//
//   https://glory-api.pinkyellow.computer/api/collections/events/entries
//     ?filter[ends_at:gt]=<heute>&sort=starts_at
//
// Der Filter ist Pflicht: Ungefiltert rechnet der Server am ganzen Archiv und
// bricht nach 30 Sekunden mit HTTP 504 ab. Deshalb auch das eigene Zeitlimit —
// haengt die Schnittstelle, sollen die Quellen danach trotzdem drankommen.
//
// starts_at ist UTC (GLORY 111: 17:00Z, auf der Seite "18:00 CET"). Das Feld
// "date" im selben Eintrag ist NICHT der Termin: Bei GLORY Rivals 7 steht dort
// der 4. November, ausgetragen wird am 16. Januar.

import {
  type EventSource,
  type SourceEvent,
  type SourceResult,
  SkipLog,
  slugify,
  today,
} from "./types";

const BASE = "https://glorykickboxing.com";
const API = "https://glory-api.pinkyellow.computer/api/collections/events/entries";
const TIMEOUT_MS = 10_000;

// Nur Laender mit einer einzigen Zeitzone (Spanien: Festland). Fehlt eins,
// wird das Event gemeldet statt mit geratenem Kalendertag eingetragen — dann
// hier ergaenzen.
const ZONES: Record<string, string> = {
  NL: "Europe/Amsterdam",
  BE: "Europe/Brussels",
  DE: "Europe/Berlin",
  FR: "Europe/Paris",
  ES: "Europe/Madrid",
  IT: "Europe/Rome",
  GB: "Europe/London",
  IE: "Europe/Dublin",
  CH: "Europe/Zurich",
  AT: "Europe/Vienna",
  PL: "Europe/Warsaw",
  HR: "Europe/Zagreb",
  RS: "Europe/Belgrade",
  RO: "Europe/Bucharest",
  HU: "Europe/Budapest",
  DK: "Europe/Copenhagen",
  SE: "Europe/Stockholm",
  TR: "Europe/Istanbul",
  MA: "Africa/Casablanca",
  AE: "Asia/Dubai",
  SA: "Asia/Riyadh",
  JP: "Asia/Tokyo",
  CN: "Asia/Shanghai",
};

type Corner = { title?: string | null } | null;

/** Ein Eintrag der Schnittstelle — nur die Felder, die hier gebraucht werden. */
export type GloryEntry = {
  id: number;
  title: string;
  slug: string;
  starts_at: string | null;
  venue: string | null;
  city: string | null;
  country: { value: string; label?: string } | null;
  white_corner: Corner;
  black_corner: Corner;
  tournament_title: string | null;
  published: boolean;
  private: boolean;
};

const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

/** "GLORY RIVALS 7" -> "GLORY Rivals 7", "COLLISION 10" -> "GLORY Collision 10". */
function eventTitle(raw: string): string {
  const rest = clean(raw)
    .replace(/^glory\b\s*/i, "")
    .replace(/\p{L}+/gu, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase());
  return `GLORY ${rest}`.trim();
}

/** Kalendertag in der Zone des Austragungsorts. */
const localDate = (at: Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);

export function toEvents(list: GloryEntry[], skip: SkipLog, now = today()): SourceEvent[] {
  const out: SourceEvent[] = [];
  for (const e of list) {
    if (!e.id || !clean(e.title) || !e.slug) {
      skip.add("Eintrag ohne Name oder Nummer", clean(e.title) || "?");
      continue;
    }
    const title = eventTitle(e.title);
    if (e.private || !e.published) {
      skip.add("nicht veroeffentlicht", title);
      continue;
    }
    const at = new Date(e.starts_at ?? "");
    if (Number.isNaN(at.getTime())) {
      skip.add("Datum nicht lesbar", title);
      continue;
    }
    const timezone = ZONES[e.country?.value ?? ""];
    if (!timezone) {
      skip.add(
        "Zeitzone des Landes unbekannt (ZONES in glory.ts ergaenzen)",
        `${title}: ${e.country?.value ?? "kein Land"}`
      );
      continue;
    }
    const date = localDate(at, timezone);
    if (date < now) {
      skip.add("liegt in der Vergangenheit", title);
      continue;
    }

    const a = clean(e.white_corner?.title);
    const b = clean(e.black_corner?.title);
    out.push({
      slug: slugify(title),
      date,
      sport: "Kickboxing",
      // Schreibweise der Tabelle und von promotionGuides.ts, siehe
      // "Ein Veranstalter, ein Name" in CLAUDE.md.
      promotion: "GLORY",
      title,
      // Nur eine Paarung, die GLORY selbst als Hauptkampf fuehrt.
      main: a && b ? `${a} vs. ${b}` : clean(e.tournament_title) || "Kickboxing card",
      venue: [clean(e.venue), clean(e.city)].filter(Boolean).join(", "),
      broadcaster: "-",
      note: "GLORY kickboxing card; date, start time and venue from glorykickboxing.com.",
      sourceKey: `event/${e.id}`,
      sourceUrl: `${BASE}/events/${e.slug}`,
      startsAt: at.toISOString(),
      timezone,
    });
  }
  return out;
}

export const glory: EventSource = {
  id: "glory",
  label: "GLORY (Kickboxing)",
  home: BASE,

  async load(): Promise<SourceResult> {
    const base = { id: "glory", label: "GLORY (Kickboxing)" };
    const fail = (error: string): SourceResult => ({ ...base, events: [], skipped: [], error });

    const q = new URLSearchParams({ "filter[ends_at:gt]": today(), sort: "starts_at" });
    let body: { data?: GloryEntry[] } | null;
    try {
      // Eigener Abruf statt fetchText: mit Zeitlimit und neutraler Kennung.
      const res = await fetch(`${API}?${q}`, {
        headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0 (compatible; EventCalendar/1.0)" },
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) return fail(`GLORY: Schnittstelle antwortete mit HTTP ${res.status}`);
      body = await res.json();
    } catch (e) {
      return fail(`GLORY: Schnittstelle nicht lesbar: ${(e as Error).message}`);
    }
    if (!Array.isArray(body?.data)) return fail("GLORY: Antwort ohne 'data' — Schnittstelle geaendert?");
    // GLORY kuendigt Monate im Voraus an. Leer heisst eher kaputt als echt,
    // und ein Fehler faellt auf, "0 neue Events" nicht.
    if (body.data.length === 0) return fail("GLORY: Schnittstelle lieferte keinen einzigen Termin");

    const skip = new SkipLog();
    return { ...base, events: toEvents(body.data, skip), skipped: skip.list(), error: null };
  },
};
