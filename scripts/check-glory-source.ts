// Prueft die GLORY-Quelle gegen ein gestubbtes fetch — ohne Netz.
//
//   npx tsx scripts/check-glory-source.ts
//
// Worauf es hier ankommt:
//
// 1. starts_at kommt in UTC. Der Kalendertag muss der am Austragungsort sein,
//    sonst rutscht eine Karte in Japan oder spaet am Abend um einen Tag.
// 2. Steht noch keine Paarung fest, darf keine dastehen.
// 3. Kaputt heisst Fehler, nicht "0 neue Events" (siehe IJF, Dezember 2026).

import { glory, toEvents, type GloryEntry } from "../lib/eventSources/glory";
import { SkipLog } from "../lib/eventSources/types";

let failures = 0;
const check = (label: string, ok: boolean, got?: unknown) => {
  if (!ok) {
    failures++;
    console.error(`FEHLGESCHLAGEN: ${label}`, got === undefined ? "" : JSON.stringify(got));
  }
};

const NOW = "2026-12-19";
const entry = (o: Partial<GloryEntry> = {}): GloryEntry => ({
  id: 7971,
  title: "GLORY RIVALS 7",
  slug: "glory-rivals-7",
  starts_at: "2027-01-16T17:00:00.000000Z",
  venue: "Topsportcentrum",
  city: "Almere",
  country: { value: "NL", label: "Netherlands" },
  white_corner: { title: "Younes Smaili" },
  black_corner: { title: "Anouar Afakir" },
  tournament_title: null,
  published: true,
  private: false,
  ...o,
});
const one = (o: Partial<GloryEntry> = {}) => toEvents([entry(o)], new SkipLog(), NOW)[0];

// --- Abbildung ---
const r7 = one();
check("Titel wie in den bestehenden Zeilen", r7.title === "GLORY Rivals 7", r7.title);
check("Promotion exakt GLORY", r7.promotion === "GLORY");
check("Sportart", r7.sport === "Kickboxing");
check("Paarung", r7.main === "Younes Smaili vs. Anouar Afakir", r7.main);
check("Ort mit Stadt", r7.venue === "Topsportcentrum, Almere", r7.venue);
check("Datum", r7.date === "2027-01-16", r7.date);
check("Uhrzeit", Date.parse(r7.startsAt!) === Date.parse("2027-01-16T17:00:00Z"), r7.startsAt);
check("Zeitzone", r7.timezone === "Europe/Amsterdam", r7.timezone);
check("Slug", r7.slug === "glory-rivals-7", r7.slug);
check("Schluessel haengt an der ID, nicht am Namen", r7.sourceKey === "event/7971", r7.sourceKey);
check("Belegseite", r7.sourceUrl === "https://glorykickboxing.com/events/glory-rivals-7", r7.sourceUrl);
check("Nummer bleibt", one({ title: "GLORY 111" }).title === "GLORY 111");
const c10 = one({ title: "COLLISION 10", slug: "collision-10" });
check("GLORY wird ergaenzt", c10.title === "GLORY Collision 10" && c10.slug === "glory-collision-10", c10);

// --- Keine erfundene Paarung ---
const r8 = one({ white_corner: null, black_corner: null, tournament_title: "Featherweight Tournament" });
check("ohne Paarung: Turniername", r8.main === "Featherweight Tournament", r8.main);
check("halbe Paarung zaehlt nicht", one({ black_corner: null }).main === "Kickboxing card", one({ black_corner: null }).main);

// --- Kalendertag am Austragungsort ---
const jp = one({ country: { value: "JP", label: "Japan" }, starts_at: "2027-01-16T16:00:00Z" });
check("Japan: Tag am Ort", jp.date === "2027-01-17" && jp.timezone === "Asia/Tokyo", jp);

// --- Nicht uebernommen ---
const skipped = (o: Partial<GloryEntry>) => {
  const log = new SkipLog();
  return toEvents([entry(o)], log, NOW).length === 0 && log.list().length === 1;
};
check("vergangen", skipped({ starts_at: "2026-12-12T17:00:00Z" }));
check("heute bleibt", one({ starts_at: "2026-12-19T17:00:00Z" })?.date === NOW);
check("privat", skipped({ private: true }));
check("unveroeffentlicht", skipped({ published: false }));
check("ohne Datum", skipped({ starts_at: null }));
check("unlesbares Datum", skipped({ starts_at: "TBA" }));
check("unbekannte Zeitzone wird gemeldet, nicht geraten", skipped({ country: { value: "US", label: "United States" } }));
check("ohne Land", skipped({ country: null }));
check("ohne Ort geht durch", one({ venue: null, city: null })?.venue === "");

// --- Abruf ---
const realFetch = globalThis.fetch;
const run = async (respond: () => Promise<Response>) => {
  let url = "";
  let ua = "";
  globalThis.fetch = (async (u: string, init?: RequestInit) => {
    url = decodeURIComponent(String(u));
    ua = new Headers(init?.headers).get("User-Agent") ?? "";
    return respond();
  }) as typeof fetch;
  try {
    return { res: await glory.load(), url, ua };
  } finally {
    globalThis.fetch = realFetch;
  }
};
const json = (body: unknown, status = 200) => async () => new Response(JSON.stringify(body), { status });

async function main() {
  const ok = await run(json({ data: [entry({ starts_at: "2099-01-16T17:00:00Z" })] }));
  check("laedt ohne Fehler", ok.res.error === null && ok.res.events.length === 1, ok.res);
  // Ungefiltert laeuft die Schnittstelle nach 30 s in HTTP 504.
  check("fragt nur kommende Events ab", /filter\[ends_at:gt\]=\d{4}-\d{2}-\d{2}/.test(ok.url), ok.url);
  check("schickt keine Mailadresse mit", !ok.ua.includes("@"), ok.ua);

  check("leere Liste ist ein Fehler", (await run(json({ data: [] }))).res.error !== null);
  check("fehlendes data ist ein Fehler", (await run(json({ message: "x" }))).res.error !== null);
  check("kein JSON ist ein Fehler", (await run(async () => new Response("<html>"))).res.error !== null);
  check("HTTP 504 ist ein Fehler", (await run(json({}, 504))).res.error !== null);

  if (failures > 0) {
    console.error(`\n${failures} Pruefung(en) fehlgeschlagen.`);
    process.exit(1);
  }
  console.log("GLORY-Quelle: alle Pruefungen bestanden.");
}
main();
