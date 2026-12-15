// Judo: IJF World Judo Tour.
//
// Seit dem Umbau der IJF-Seite im Dezember 2026 kommt der Kalender aus der
// JSON-Schnittstelle, die die Seite selbst im Browser abfragt:
//
//   https://ijf.org/api/v2/Competitions?AgeGroup=sen&DateFrom=<heute>&PerPage=100&Page=1
//
// Vorher stand die Tabelle unter /calendar serverseitig im HTML. Seit dem Umbau
// leitet /calendar auf /events um, und dort fuellt erst das Skript im Browser
// die Liste — im HTML stehen nur zwei Karussells mit gemischten Terminen,
// Junioren und Kadetten inklusive. Der Import fand darin keine einzige Zeile,
// meldete aber auch keinen Fehler: Zwischen Ende November und dem 15. Dezember
// fehlte deshalb unbemerkt das World Judo Masters in Dushanbe.
//
// CLAUDE.md verlangt "nur Senior/Elite eintragen". Zwei Filter, beide aus der
// Quelle, nichts geraten:
//
// - AgeGroup=sen in der Abfrage. Zur Sicherheit fliegen zusaetzlich Namen mit
//   Junior/Cadet/Youth raus — der Filter ?age=world_tour der alten Seite war
//   genau an dieser Stelle undicht (siehe CLAUDE.md, "Falle bei IJF").
// - rankGroup gs/gp/wc/mas: Grand Slam, Grand Prix, World Championships,
//   World Masters. Dasselbe Wettkampftyp-Kuerzel, das frueher als Icon im
//   Markup stand. Kontinentale Opens, Kata-Serien und Trainingslager
//   (cont_open, kata, oth, ...) wuerden den Kalender fluten.
//
// Der Abgleichschluessel bleibt "competition/<idCompetition>" wie zur Zeit der
// HTML-Tabelle — sonst legte der erste Lauf alle bestehenden Zeilen doppelt an.

import {
  type EventSource,
  type SourceEvent,
  type SourceResult,
  SkipLog,
  fetchText,
  slugify,
  today,
} from "./types";

const BASE = "https://ijf.org";
const API = `${BASE}/api/v2/Competitions`;
const PER_PAGE = 100;
// Weiter als ein paar Seiten reicht der Senior-Kalender nicht; die Grenze
// schuetzt nur vor einer Schleife, falls hasMore einmal nie false wird.
const MAX_PAGES = 5;

const TYPES: Record<string, string> = {
  gs: "Grand Slam",
  gp: "Grand Prix",
  wc: "World Championships",
  mas: "World Masters",
};

const YOUTH = /\b(junior|juniors|cadet|cadets|youth|u1[0-9]|u2[0-3]|kids)\b/i;

/** Ein Eintrag der Schnittstelle — nur die Felder, die hier gebraucht werden. */
export type IjfCompetition = {
  idCompetition: number;
  name: string;
  rankGroup: string | null;
  city: string | null;
  countryName: string | null;
  dateFrom: string;
};

const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

export function toEvents(list: IjfCompetition[], skip: SkipLog, now = today()): SourceEvent[] {
  const out: SourceEvent[] = [];
  for (const c of list) {
    const title = clean(c.name);
    if (!title || !c.idCompetition) {
      skip.add("Eintrag ohne Name oder Nummer", title || "?");
      continue;
    }
    const type = TYPES[c.rankGroup ?? ""];
    if (!type) {
      skip.add("kein World-Tour-Wettkampftyp", title);
      continue;
    }
    if (YOUTH.test(title)) {
      skip.add("Nachwuchsturnier", title);
      continue;
    }
    const date = /^\d{4}-\d{2}-\d{2}/.test(c.dateFrom ?? "") ? c.dateFrom.slice(0, 10) : null;
    if (!date) {
      skip.add("Datum nicht lesbar", title);
      continue;
    }
    if (date < now) {
      skip.add("liegt in der Vergangenheit", title);
      continue;
    }
    const city = clean(c.city);
    const country = clean(c.countryName);
    if (!city && !country) {
      skip.add("kein Austragungsort angegeben", title);
      continue;
    }

    out.push({
      slug: slugify(title),
      date,
      sport: "Judo",
      promotion: "IJF",
      title,
      // Der World Judo Tour wird ueber alle Gewichtsklassen ausgetragen. Eine
      // Paarung gibt es Monate im Voraus nicht und wird auch nicht erfunden.
      main: "Senior elite, all weight classes",
      // "Land, Stadt" — dieselbe Reihenfolge wie in den Zeilen aus der Zeit
      // der HTML-Tabelle, damit der Abgleich keine Scheinaenderung meldet.
      venue: [country, city].filter(Boolean).join(", "),
      broadcaster: "IJF TV",
      note: `IJF World Judo Tour ${type}. Senior event; dates from the official IJF calendar.`,
      sourceKey: `competition/${c.idCompetition}`,
      // www.ijf.org wie in den bestehenden Zeilen; leitet weiter auf die Eventseite.
      sourceUrl: `https://www.ijf.org/competition/${c.idCompetition}`,
    });
  }
  return out;
}

export const ijf: EventSource = {
  id: "ijf",
  label: "IJF (Judo)",
  home: BASE,

  async load(): Promise<SourceResult> {
    const base = { id: "ijf", label: "IJF (Judo)" };
    const skip = new SkipLog();
    const list: IjfCompetition[] = [];

    for (let page = 1; page <= MAX_PAGES; page++) {
      const q = new URLSearchParams({
        AgeGroup: "sen",
        DateFrom: today(),
        PerPage: String(PER_PAGE),
        Page: String(page),
        SortingField: "date_from.asc",
      });
      const res = await fetchText(`${API}?${q}`, { Accept: "application/json" });
      if ("error" in res) return { ...base, events: [], skipped: skip.list(), error: res.error };

      let body: { list?: IjfCompetition[]; hasMore?: boolean };
      try {
        body = JSON.parse(res.text);
      } catch {
        return { ...base, events: [], skipped: skip.list(), error: "IJF: Antwort ist kein JSON — Schnittstelle geaendert?" };
      }
      if (!Array.isArray(body.list)) {
        return { ...base, events: [], skipped: skip.list(), error: "IJF: Antwort ohne 'list' — Schnittstelle geaendert?" };
      }
      list.push(...body.list);
      if (!body.hasMore) break;
    }

    // Eine leere Liste ist bei der IJF nie echt: Der Senior-Kalender reicht
    // immer mindestens ein Jahr voraus. Leer heisst also kaputt — genau der
    // Fall, der nach dem Umbau wochenlang still durchlief.
    if (list.length === 0) {
      return { ...base, events: [], skipped: skip.list(), error: "IJF: Schnittstelle lieferte keinen einzigen Termin" };
    }

    return { ...base, events: toEvents(list, skip), skipped: skip.list(), error: null };
  },
};
