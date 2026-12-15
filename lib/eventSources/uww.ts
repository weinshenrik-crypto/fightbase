// Ringen: United World Wrestling.
//
// Quelle ist der Kalender-Dienst, aus dem uww.org/events selbst seine Tabelle
// füllt: `POST https://uwworg-api.uww.org/rpc/v1/event/calendar` mit
// `{"json":{"year":2027}}` (oRPC). Antwort: `{"json":[…]}` mit allen Terminen
// des Jahres. Öffentlich, ohne Zugangsdaten — die Seite ruft ihn aus jedem
// Browser so auf. Geprüft am 15.12.2026.
//
// Geschichte, damit niemand die alten Wege noch einmal versucht:
//
//   bis Sept. 2026  serverseitig gerenderte Tabelle auf /events.
//   Sept. 2026      Umbau auf React. Übrig blieb ein ld+json-Block mit den
//                   nächsten **drei** Terminen; daran hing dieser Parser.
//   Dez. 2026       zweiter Umbau (Next.js). Der ld+json-Block ist weg, der
//                   Import meldete "kein SportsEvent im ld+json" und legte
//                   seit Mitte November nichts mehr an. Im HTML steckt jetzt
//                   nur noch das laufende Jahr als RSC-Payload — für Termine
//                   im nächsten Jahr reicht das nicht.
//
//   athena.uww.org/api/public/competitions antwortet weiter mit 401 — daran
//   nicht vorbeibauen. Der Dienst hier ist ein anderer: der, den die
//   öffentliche Seite ohne Anmeldung benutzt.
//
// Der Dienst liefert wieder eigene Felder für Altersklasse (`age`), Turniertyp
// (`event_type`) und Stile (`sport`) — gefiltert wird also über Daten, nicht
// mehr über den Turniernamen:
//
//   Altersklasse  `age` muss "senior" enthalten. Kombinierte Turniere ("U17,
//                 U20, Senior African Championships") zählen damit.
//   Turniertyp    WM, Kontinentalmeisterschaften, Ranking Series, Spiele
//                 (Olympia, Kontinentalspiele) und die Beach World Series.
//                 Nicht: "international-tournament" (nationale Opens, ~75 im
//                 Jahr — sie würden den Kalender fluten) und "championships"
//                 (dort stehen U15-Turniere und Kazaq Kuresi).
//   Disziplin     mindestens ein Ringstil: fs, gr, ww oder bw (Beach). Gürtel-
//                 ringen (al_*), Kazaq Kuresi (kk), Grappling (gp*),
//                 Pankration (pk) und Amateur-MMA (amma) regelt die UWW auch,
//                 sie sind aber kein Ringen.
//
// `candidate: true` heißt: Der Ausrichter steht noch nicht fest, die Städte
// sind Bewerber. Dann bleibt `venue` leer und die Kandidaten stehen in der
// Notiz — ein Bewerber ist kein Austragungsort.

import {
  type EventSource,
  type SourceEvent,
  type SourceResult,
  SkipLog,
  UA,
  slugify,
  today,
} from "./types";

const BASE = "https://uww.org";
const API = "https://uwworg-api.uww.org/rpc/v1/event/calendar";

const KEEP_TYPES: Record<string, string> = {
  "world-championships": "World Championships",
  "continental-championships": "Continental Championships",
  "ranking-series": "Ranking Series",
  games: "Games",
  "beach-wrestling-world-series": "Beach Wrestling World Series",
};

const STYLES: Record<string, string> = {
  fs: "Freestyle",
  gr: "Greco-Roman",
  ww: "Women's wrestling",
  bw: "Beach wrestling",
};

/** Verschoben oder abgesagt steht bei der UWW nur im Titel. */
const NOT_ON = /\b(postponed|cancell?ed)\b/i;

export type UwwEvent = {
  title?: unknown;
  slug?: unknown;
  date?: { start?: unknown } | null;
  location?: {
    city?: { name?: unknown; country?: { name?: unknown } | null }[] | null;
    candidate?: unknown;
  } | null;
  event_type?: unknown;
  age?: unknown;
  sport?: unknown;
};

const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

function places(e: UwwEvent): string[] {
  return (e.location?.city ?? [])
    .map((c) => {
      const city = typeof c?.name === "string" ? c.name.trim() : "";
      const country = typeof c?.country?.name === "string" ? c.country.name.trim() : "";
      return [city, country].filter(Boolean).join(", ");
    })
    .filter(Boolean);
}

/** Reine Umwandlung, ohne Netz — `scripts/check-uww.ts` prüft sie. */
export function toEvents(list: UwwEvent[], skip: SkipLog, now = today()): SourceEvent[] {
  const events: SourceEvent[] = [];
  const seen = new Set<string>();

  for (const e of list) {
    const title = typeof e.title === "string" ? e.title.trim() : "";
    const key = typeof e.slug === "string" ? e.slug.trim() : "";
    if (!title || !key) {
      skip.add("Eintrag ohne Namen oder Slug", title || key || "leer");
      continue;
    }
    if (seen.has(key)) continue;
    seen.add(key);

    const type = typeof e.event_type === "string" ? KEEP_TYPES[e.event_type] : undefined;
    if (!type) {
      skip.add("Turniertyp zu klein für den Kalender", `${title} (${String(e.event_type)})`);
      continue;
    }
    if (!strings(e.age).includes("senior")) {
      skip.add("keine Senior-Klasse", title);
      continue;
    }
    const styles = strings(e.sport).filter((s) => s in STYLES);
    if (styles.length === 0) {
      skip.add("keine Ringer-Disziplin (Gürtelringen, Grappling, Pankration)", title);
      continue;
    }
    if (NOT_ON.test(title)) {
      skip.add("verschoben oder abgesagt", title);
      continue;
    }

    const m = typeof e.date?.start === "string" ? e.date.start.match(/^(\d{4}-\d{2}-\d{2})/) : null;
    if (!m) {
      skip.add("Datum nicht lesbar", title);
      continue;
    }
    const date = m[1];
    if (date < now) continue; // Vergangenes kommt jedes Mal mit, kein Protokoll wert.

    const where = places(e);
    const candidate = e.location?.candidate === true;
    if (where.length === 0) {
      skip.add("kein Austragungsort angegeben", title);
      continue;
    }

    events.push({
      // Die UWW-Titel sind generisch ("Senior World Championships"); Verband und
      // Jahr machen sie eindeutig — dieselbe Form wie bisher.
      slug: slugify(`uww-${title}-${date.slice(0, 4)}`),
      date,
      sport: "Wrestling",
      promotion: "UWW",
      title,
      main: styles.map((s) => STYLES[s]).join(", "),
      venue: candidate ? "" : where.join(" / "),
      broadcaster: "-",
      note: candidate
        ? `United World Wrestling ${type}. Host not decided yet (candidates: ${where.join(" / ")}). Dates from the official UWW calendar.`
        : `United World Wrestling ${type}. Dates from the official UWW calendar.`,
      // Derselbe Schlüssel wie beim alten Parser (letztes Pfadsegment der
      // Event-URL = Slug der UWW), damit die bestehenden Zeilen passen.
      sourceKey: key,
      sourceUrl: `${BASE}/events/${key}`,
    });
  }
  return events;
}

async function loadYear(year: number): Promise<{ list: UwwEvent[] } | { error: string }> {
  try {
    const res = await fetch(API, {
      method: "POST",
      headers: {
        "User-Agent": UA,
        "Content-Type": "application/json",
        "Accept-Language": "en",
      },
      body: JSON.stringify({ json: { year } }),
      cache: "no-store",
    });
    if (!res.ok) return { error: `UWW-Kalender ${year} antwortete mit HTTP ${res.status}` };
    const body = (await res.json()) as { json?: unknown };
    if (!Array.isArray(body?.json)) return { error: `UWW-Kalender ${year}: kein "json"-Array` };
    return { list: body.json as UwwEvent[] };
  } catch (e) {
    return { error: `UWW-Kalender ${year} nicht lesbar: ${(e as Error).message}` };
  }
}

export const uww: EventSource = {
  id: "uww",
  label: "UWW (Ringen)",
  home: BASE,

  async load(): Promise<SourceResult> {
    const base = { id: "uww", label: "UWW (Ringen)" };
    const year = Number(today().slice(0, 4));

    // Laufendes und nächstes Jahr: Im Dezember steht das meiste im nächsten.
    const list: UwwEvent[] = [];
    for (const y of [year, year + 1]) {
      const r = await loadYear(y);
      if ("error" in r) return { ...base, events: [], skipped: [], error: r.error };
      list.push(...r.list);
    }
    // Ein ganzes Jahr ohne einen Termin gibt es bei der UWW nicht. Leer heißt
    // kaputt — lautstark melden statt "0 neue Events".
    if (list.length === 0) {
      return { ...base, events: [], skipped: [], error: "UWW: Kalender-Dienst lieferte keine Termine" };
    }

    const skip = new SkipLog();
    const events = toEvents(list, skip);
    return { ...base, events, skipped: skip.list(), error: null };
  },
};
