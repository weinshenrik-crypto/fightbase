// Prueft Seitentitel und Beschreibungen fuer die Google-Suche. Ohne Netz.
//
//   npx tsx scripts/check-seo-meta.ts
//
// Anlass (Search Console, 28 Tage bis 17.12.2026): Event-Seiten standen auf
// Position 7–9, wurden aber nur zu ~1 % angeklickt. Der Titel nannte kein
// Datum, die Beschreibung ein ISO-Datum ("on 2027-01-16"). Wer nach einem
// Event sucht, will zuerst wissen, wann es ist.
//
// Laeuft in einer fremden Zeitzone: Datumsrechnung nur ueber UTC bzw. die
// Zone des Austragungsorts, nie ueber die des Rechners.
process.env.TZ = "Pacific/Auckland";

import { eventDescription, eventTitle, humanDate, promotionDescription, promotionTitle } from "../lib/seoMeta";
import type { FightEvent } from "../lib/events";

let failures = 0;
const check = (label: string, ok: boolean, got?: unknown) => {
  if (!ok) {
    failures++;
    console.error(`FEHLGESCHLAGEN: ${label}${got === undefined ? "" : ` — war: ${JSON.stringify(got)}`}`);
  }
};

const ev = (over: Partial<FightEvent>): FightEvent => ({
  id: "x",
  date: "2027-01-16",
  sport: "MMA",
  promotion: "ONE",
  title: "ONE SAMURAI 7",
  main: "Mixed martial arts card",
  venue: "EBARA WAVE Arena Ota",
  broadcaster: "",
  note: "ONE Championship event; date, start time and venue from onefc.com.",
  ...over,
});

// --- Datum ---------------------------------------------------------------
check("humanDate kurz", humanDate("2027-01-16") === "Jan 16, 2027", humanDate("2027-01-16"));
check("humanDate lang", humanDate("2027-01-16", true) === "Saturday, January 16, 2027", humanDate("2027-01-16", true));

// --- Event-Titel ---------------------------------------------------------
{
  const t = eventTitle(ev({}));
  check("Titel: Datum direkt nach dem Namen", t === "ONE SAMURAI 7 — Jan 16, 2027 · Mixed martial arts card | Fightbase", t);

  // Gi und No-Gi desselben Turniers duerfen nicht gleich heissen.
  const gi = eventTitle(ev({ title: "World Master IBJJF 2027", main: "Gi divisions", date: "2027-08-26" }));
  const nogi = eventTitle(ev({ title: "World Master IBJJF 2027", main: "No-gi divisions", date: "2027-08-26" }));
  check("Titel: Gi und No-Gi unterscheidbar", gi !== nogi && gi.includes("Gi divisions"), [gi, nogi]);

  // Paarung: Kaempfer vorne, Karte als Zusatz (wie eventHeadline).
  const fight = eventTitle(ev({ fighters: ["A. Fighter", "B. Fighter"], main: "A. Fighter vs B. Fighter", title: "UFC 330" }));
  check("Titel: Paarung", fight === "A. Fighter vs B. Fighter — Jan 16, 2027 · UFC 330 | Fightbase", fight);

  const same = eventTitle(ev({ main: "ONE SAMURAI 7" }));
  check("Titel: ohne doppelten Zusatz", same === "ONE SAMURAI 7 — Jan 16, 2027 | Fightbase", same);
}

// --- Event-Beschreibung ---------------------------------------------------
{
  const d = eventDescription(
    ev({ startsAt: "2027-01-16T10:00:00Z", timezone: "Asia/Tokyo" })
  );
  check(
    "Beschreibung: lesbares Datum, Ortszeit, Ort",
    d.startsWith("ONE SAMURAI 7 (ONE): Saturday, January 16, 2027, 19:00 GMT+9 at EBARA WAVE Arena Ota."),
    d
  );
  check("Beschreibung: kein ISO-Datum", !/\d{4}-\d{2}-\d{2}/.test(d), d);
  check("Beschreibung: Hinweis bleibt", d.includes("from onefc.com"), d);

  const noVenue = eventDescription(ev({ venue: "" }));
  check("Beschreibung: ohne Ort kein ' at '", !noVenue.includes(" at .") && !noVenue.includes(" at  "), noVenue);
  // Ohne Zone keine Uhrzeit — sonst stuende die Zone des Servers da.
  const noZone = eventDescription(ev({ startsAt: "2027-01-16T10:00:00Z" }));
  check("Beschreibung: ohne Zone keine Uhrzeit", !/\d{2}:\d{2}/.test(noZone), noZone);
}

// --- Promotion-Seiten -----------------------------------------------------
{
  const now = new Date("2026-12-19T09:00:00Z");
  const glory = [
    ev({ promotion: "GLORY", title: "GLORY 105", date: "2026-12-12", venue: "Rotterdam" }), // vorbei
    ev({ promotion: "GLORY", title: "GLORY 106", date: "2027-02-07", venue: "Ahoy, Rotterdam" }),
    ev({ promotion: "GLORY", title: "GLORY 107", date: "2027-03-14", venue: "" }),
    ev({ promotion: "ONE", title: "ONE 200", date: "2027-01-01" }),
  ];
  const t = promotionTitle("GLORY", glory, now);
  check("Promotion-Titel mit Jahren", t === "GLORY Schedule 2026–2027 — Upcoming Events & Dates | Fightbase", t);

  const d = promotionDescription("GLORY", glory, now);
  check(
    "Promotion-Beschreibung: naechstes Event zuerst",
    d.startsWith("Next GLORY event: GLORY 106 on Feb 7, 2027 at Ahoy, Rotterdam."),
    d
  );
  check("Promotion-Beschreibung: Anzahl kommender", d.includes("2 upcoming GLORY events"), d);

  const none = promotionDescription("GLORY", glory.slice(0, 1), now);
  check("Promotion ohne kommende Events", !none.includes("Next GLORY event") && none.includes("GLORY"), none);
  const tNone = promotionTitle("GLORY", [], now);
  check("Promotion-Titel ohne Events: aktuelles Jahr", tNone.startsWith("GLORY Schedule 2026 —"), tNone);
}

if (failures > 0) {
  console.error(`\n${failures} Pruefung(en) fehlgeschlagen.`);
  process.exit(1);
}
console.log("SEO-Metadaten: alle Pruefungen bestanden.");
