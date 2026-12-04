// Prueft die reine Logik des woechentlichen Social-Karussells. Ohne Netz.
//
//   npx tsx scripts/check-social.ts
//
// Anlass: Das Karussell geht ohne Zwischenschritt an Instagram und TikTok.
// Ein falsches Datum, eine ausgedachte Uhrzeit oder das Standardbild eines
// Veranstalters statt eines Posters faellt dort erst auf, wenn es online ist.
//
// Laeuft absichtlich in einer fremden Zeitzone: Alle Datumsrechnungen muessen
// in UTC bzw. ueber Intl laufen, nicht ueber die Zone des Rechners.
process.env.TZ = "Pacific/Auckland";

import { isTba, pickSlides, standardImages, weekRange } from "../lib/social/pick";
import { caption, dateLine, rangeLine, timeLine } from "../lib/social/caption";
import { ogImageUrl } from "../lib/social/posters";
import { postInput, tusMetadata } from "../lib/social/buffer";
import type { FightEvent } from "../lib/events";

let failures = 0;
const check = (label: string, ok: boolean) => {
  if (!ok) {
    failures++;
    console.error(`FEHLGESCHLAGEN: ${label}`);
  }
};

const NOW = new Date("2026-12-07T07:00:00Z"); // Montag

let n = 0;
const ev = (over: Partial<FightEvent>): FightEvent => ({
  id: `e${n++}`,
  date: "2026-12-10",
  sport: "MMA",
  promotion: "UFC",
  title: "UFC Event",
  main: "Main event TBD",
  venue: "",
  broadcaster: "",
  note: "",
  ...over,
});

// --- weekRange ------------------------------------------------------------
{
  const r = weekRange(NOW);
  check(`weekRange (war ${JSON.stringify(r)})`, r.from === "2026-12-07" && r.to === "2026-12-13");
}

// --- pickSlides -----------------------------------------------------------
{
  const inside = ev({ date: "2026-12-13", main: "Gi divisions", promotion: "A" });
  const outside = ev({ date: "2026-12-14", main: "Gi divisions", promotion: "B" });
  const before = ev({ date: "2026-12-06", main: "Gi divisions", promotion: "C" });
  const other = ev({ date: "2026-12-08", main: "Gi divisions", promotion: "D" });
  const ids = pickSlides([inside, outside, before, other], NOW).map((s) => s.event.id);
  check("Sonntag enthalten", ids.includes(inside.id));
  check("Montag danach fehlt", !ids.includes(outside.id));
  check("Vortag fehlt", !ids.includes(before.id));

  const ibjjf = [1, 2, 3].map(() =>
    ev({ date: "2026-12-12", sport: "Jiu-Jitsu", promotion: "IBJJF", main: "Gi divisions" })
  );
  const slides = pickSlides([...ibjjf, other], NOW);
  const merged = slides.find((s) => s.event.promotion === "IBJJF");
  check("IBJJF gleicher Tag -> eine Slide", slides.length === 2 && merged?.count === 3);

  const fight = ev({ date: "2026-12-12", main: "A vs. B", fighters: ["A", "B"], promotion: "P" });
  const many = [
    ...Array.from({ length: 11 }, (_, i) =>
      ev({ date: "2026-12-08", promotion: `TBA${i}`, main: "Card TBA" })
    ),
    fight,
  ];
  const top = pickSlides(many, NOW);
  check(`zwoelf Events -> 8 Slides (war ${top.length})`, top.length === 8);
  check("Paarung verdraengt TBA", top.some((s) => s.event.id === fight.id));

  const opens = ["2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11"].map((date) =>
    ev({ date, sport: "Jiu-Jitsu", promotion: "IBJJF", main: "Gi divisions" })
  );
  const oktagon = ev({ date: "2026-12-12", promotion: "OKTAGON", main: "Card TBA" });
  const mixed = pickSlides([...opens, oktagon], NOW);
  check("hoechstens zwei Slides je Promotion", mixed.filter((s) => s.event.promotion === "IBJJF").length === 2);
  check("TBA-Karte rueckt nach statt drittem Turnier", mixed.some((s) => s.event.id === oktagon.id));

  check("ein Event -> kein Post", pickSlides([inside], NOW).length === 0);

  const sorted = pickSlides(
    [ev({ date: "2026-12-12", promotion: "X", main: "Gi" }), ev({ date: "2026-12-08", promotion: "Y", main: "Gi" })],
    NOW
  );
  check("nach Datum sortiert", sorted[0].event.date === "2026-12-08");
}

// --- isTba ----------------------------------------------------------------
check("isTba TBD", isTba(ev({ main: "Main event TBD" })));
check("isTba not yet announced", isTba(ev({ main: "Main event not yet announced" })));
check("isTba Card TBA", isTba(ev({ main: "Card TBA" })));
check("isTba Turnier nein", !isTba(ev({ main: "Gi divisions" })));

// --- standardImages -------------------------------------------------------
{
  const s = standardImages([
    { source: "matchroom", image: "X" },
    { source: "matchroom", image: "X" },
    { source: "one", image: "A" },
    { source: "one", image: "B" },
    { source: "x", image: null },
  ]);
  check("Standardbild erkannt", s.size === 1 && s.has("X"));
  const cross = standardImages([
    { source: "a", image: "Y" },
    { source: "b", image: "Y" },
  ]);
  check("gleiche URL, verschiedene Quellen zaehlt nicht", cross.size === 0);
}

// --- Datum und Uhrzeit ----------------------------------------------------
check(`dateLine (war ${dateLine("2026-12-12")})`, dateLine("2026-12-12") === "SAT DEC 12");
check(
  `timeLine Winter (war ${timeLine("2026-12-12T01:30:00Z")})`,
  timeLine("2026-12-12T01:30:00Z") === "8:30 PM ET · 1:30 AM GMT"
);
check(
  `timeLine Sommer (war ${timeLine("2026-07-12T00:30:00Z")})`,
  timeLine("2026-07-12T00:30:00Z") === "8:30 PM ET · 12:30 AM GMT"
);
check("timeLine ohne Zeit", timeLine(undefined) === null);
check(`rangeLine (war ${rangeLine("2026-12-07", "2026-12-13")})`, rangeLine("2026-12-07", "2026-12-13") === "Dec 7–13");
check(
  `rangeLine Jahreswechsel (war ${rangeLine("2026-12-29", "2027-01-04")})`,
  rangeLine("2026-12-29", "2027-01-04") === "Dec 29 – Jan 4"
);

// --- caption --------------------------------------------------------------
{
  const ufc = ev({ date: "2026-12-12", promotion: "UFC", title: "UFC 323", main: "Main event TBD" });
  const c = caption([{ event: ufc, count: 1 }], "2026-12-07", "2026-12-13");
  check("Caption Link", c.includes("fightbase.io"));
  check("Caption offen", c.includes("I built Fightbase"));
  check(`Caption Zeile (war ${JSON.stringify(c)})`, c.includes("Sat Dec 12 · UFC · UFC 323"));
  check("Caption Zeitraum", c.startsWith("This week in combat sports (Dec 7–13)"));
  const eight = Array.from({ length: 8 }, () => ({
    event: ev({ main: "X".repeat(120), promotion: "Y".repeat(40) }),
    count: 1,
  }));
  check("Caption <= 2200 Zeichen", caption(eight, "2026-12-07", "2026-12-13").length <= 2200);
}

// --- og:image -------------------------------------------------------------
check("og:image property zuerst", ogImageUrl('<meta property="og:image" content="https://a/x.jpg">') === "https://a/x.jpg");
check("og:image content zuerst", ogImageUrl('<meta content="https://a/y.png" property="og:image" />') === "https://a/y.png");
check("og:image fehlt", ogImageUrl("<html></html>") === null);
check("og:image:width zaehlt nicht", ogImageUrl('<meta property="og:image:width" content="1200">') === null);

// --- Buffer ---------------------------------------------------------------
check("tus-Metadaten", tusMetadata("a.png", "org1") === "filename YS5wbmc=,organizationId b3JnMQ==");
{
  const base = { channelId: "c", text: "t", assetIds: ["a1", "a2"], title: "T" };
  const draft = postInput({ ...base, service: "instagram", publish: false });
  check("Entwurf", draft.saveToDraft === true && draft.mode === "addToQueue");
  check("Bilder in Reihenfolge", JSON.stringify(draft.assets) === '[{"image":{"id":"a1"}},{"image":{"id":"a2"}}]');
  check("Instagram als Feed-Post", JSON.stringify(draft.metadata) === '{"instagram":{"type":"post","shouldShareToFeed":true}}');
  const live = postInput({ ...base, service: "tiktok", publish: true });
  check("Autopublish ohne Entwurf", live.saveToDraft === false && live.mode === "addToQueue");
  check("TikTok-Titel", JSON.stringify(live.metadata) === '{"tiktok":{"title":"T"}}');
}

if (failures > 0) {
  console.error(`\n${failures} Pruefung(en) fehlgeschlagen.`);
  process.exit(1);
}
console.log("Social: alle Pruefungen bestanden.");
