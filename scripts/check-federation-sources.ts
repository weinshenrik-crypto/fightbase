// Prueft die Umwandlung der IJF- und UWW-Quelle, ohne Netz.
//
//   npx tsx scripts/check-federation-sources.ts
//
// Beide Verbaende haben ihre Seiten im Herbst 2026 umgebaut, und beide Male
// meldete der Import danach still "0 neue Events" (IJF) oder scheiterte an
// einem verschwundenen Block (UWW). Seit Dezember 2026 lesen beide Quellen die
// JSON-Dienste, aus denen die Seiten sich selbst fuellen. Was die Filter dort
// trennen sollen, steht hier als Beispiel und nicht nur als Kommentar.

import { toEvents as ijfEvents, type IjfCompetition } from "../lib/eventSources/ijf";
import { toEvents as uwwEvents, uww, type UwwEvent } from "../lib/eventSources/uww";
import { SkipLog } from "../lib/eventSources/types";

let failures = 0;
const check = (label: string, ok: boolean) => {
  if (!ok) { failures++; console.error(`FEHLGESCHLAGEN: ${label}`); }
};
const NOW = "2026-12-15";

// --- IJF --------------------------------------------------------------------

const comp = (o: Partial<IjfCompetition>): IjfCompetition => ({
  idCompetition: 3100, name: "Paris Grand Slam 2027", rankGroup: "gs",
  city: "Paris", countryName: "France", dateFrom: "2027-02-06", ...o,
});
{
  const skip = new SkipLog();
  const out = ijfEvents([
    comp({}),
    comp({ idCompetition: 1, name: "Casablanca African Open 2027", rankGroup: "co" }),
    comp({ idCompetition: 2, name: "Zagreb Junior Grand Prix 2027", rankGroup: "gp" }),
    comp({ idCompetition: 3, name: "Tashkent Grand Slam 2026", dateFrom: "2026-03-01" }),
    comp({ idCompetition: 4, city: null, countryName: null }),
  ], skip, NOW);
  check("IJF: genau der Grand Slam bleibt", out.length === 1);
  const e = out[0];
  check("IJF: source_key wie in den bestehenden Zeilen", e?.sourceKey === "competition/3100");
  check("IJF: Belegseite auf www.ijf.org (keine Scheinaenderung)", e?.sourceUrl === "https://www.ijf.org/competition/3100");
  check("IJF: Ort als 'Land, Stadt'", e?.venue === "France, Paris");
  check("IJF: keine Uhrzeit erfunden", !e?.startsAt);
}

// --- UWW --------------------------------------------------------------------

const ev = (o: Partial<UwwEvent> & { city?: string[]; candidate?: boolean }): UwwEvent => ({
  title: "Senior World Championships", slug: "senior-world-championships-1",
  date: { start: "2027-09-11T00:00:00.000Z" }, event_type: "world-championships",
  age: ["senior"], sport: ["fs", "gr", "ww"],
  location: {
    city: (o.city ?? ["Las Vegas|United States"]).map((c) => {
      const [name, country] = c.split("|");
      return { name, country: { name: country } };
    }),
    candidate: o.candidate ?? false,
  },
  ...o,
});
{
  const skip = new SkipLog();
  const out = uwwEvents([
    ev({}),
    ev({ slug: "senior-world-championships-1" }), // doppelt (Jahresgrenze)
    ev({ slug: "flatz", title: "Flatz Austria Open", event_type: "international-tournament" }),
    ev({ slug: "u23", title: "U23 European Championships", event_type: "continental-championships", age: ["u23"] }),
    ev({ slug: "afr", title: "U17, U20, Senior African Championships", event_type: "continental-championships", age: ["u17", "u20", "senior"] }),
    ev({ slug: "belt", title: "World Belt Wrestling Championships", sport: ["al_cs", "al_fs"] }),
    ev({ slug: "aimag", title: "Asian Indoor Games (POSTPONED TO 2027)", event_type: "games" }),
    ev({ slug: "beach", title: "Katerini Beach Wrestling World Series", event_type: "beach-wrestling-world-series", sport: ["bw"] }),
    ev({ slug: "asia", title: "Senior Asian Championships", event_type: "continental-championships", city: ["Amman|Jordan", "Tashkent|Uzbekistan"], candidate: true }),
    ev({ slug: "old", date: { start: "2026-02-04T00:00:00.000Z" } }),
  ], skip, NOW);
  const by = new Map(out.map((e) => [e.sourceKey, e]));
  check("UWW: WM, Afrika (kombiniert mit Senior), Beach, Asien — sonst nichts",
    [...by.keys()].sort().join() === ["afr", "asia", "beach", "senior-world-championships-1"].join());
  const wm = by.get("senior-world-championships-1");
  check("UWW: Slug mit Verband und Jahr", wm?.slug === "uww-senior-world-championships-2027");
  check("UWW: Belegseite", wm?.sourceUrl === "https://uww.org/events/senior-world-championships-1");
  check("UWW: Stile aus den Daten", wm?.main === "Freestyle, Greco-Roman, Women's wrestling");
  check("UWW: Ort", wm?.venue === "Las Vegas, United States");
  check("UWW: Beach nur Beach", by.get("beach")?.main === "Beach wrestling");
  check("UWW: Bewerberstaedte sind kein Austragungsort", by.get("asia")?.venue === "");
  check("UWW: Bewerber stehen in der Notiz", /Amman, Jordan \/ Tashkent, Uzbekistan/.test(by.get("asia")?.note ?? ""));
}

// Leerer Dienst: lautstark scheitern, nicht "0 neue Events".
async function emptyService() {
  const real = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify({ json: [] }), { status: 200 })) as typeof fetch;
  try {
    const r = await uww.load();
    check("UWW: leerer Kalender ist ein Fehler", r.error !== null && r.events.length === 0);
  } finally {
    globalThis.fetch = real;
  }
}

emptyService().then(() => {
  if (failures) { console.error(`${failures} Pruefung(en) fehlgeschlagen.`); process.exit(1); }
  console.log("IJF- und UWW-Quelle: alle Pruefungen bestanden.");
});
