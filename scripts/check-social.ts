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

import { isTba, pickSlides, weekRange } from "../lib/social/pick";
import { caption, dateLine, rangeLine, timeLine } from "../lib/social/caption";
import { isDecodableImage, ogImageUrl, posterAllowed } from "../lib/social/posters";
import { renderCarousel } from "../lib/social/slides";
import { postInput, settle, tusMetadata, uploadFile, youtubeTitle } from "../lib/social/buffer";
import {
  ffmpegArgs,
  MIN_VIDEO_MS,
  renderShort,
  resolveFfmpeg,
  SECONDS_PER_SLIDE,
  VIDEO_SIZE,
  videoTimeLeft,
} from "../lib/social/video";
import type { FightEvent } from "../lib/events";
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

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

// --- Datum und Uhrzeit ----------------------------------------------------
check(`dateLine (war ${dateLine("2026-12-12")})`, dateLine("2026-12-12") === "SAT DEC 12");
// Review I3: Die Uhrzeit darf nicht stillschweigend auf einem anderen Tag
// liegen als das Datum der Slide.
check(
  `timeLine gleicher Tag (war ${timeLine("2026-12-12T01:30:00Z", "2026-12-11")})`,
  timeLine("2026-12-12T01:30:00Z", "2026-12-11") === "8:30 PM ET · SAT 1:30 AM GMT"
);
check(
  `timeLine ONE Bangkok -> US am Vortag (war ${timeLine("2026-12-13T01:00:00Z", "2026-12-13")})`,
  timeLine("2026-12-13T01:00:00Z", "2026-12-13") === "SAT 8:00 PM ET · 1:00 AM GMT"
);
check(
  `timeLine US-Karte -> GMT am Folgetag (war ${timeLine("2026-12-13T03:00:00Z", "2026-12-12")})`,
  timeLine("2026-12-13T03:00:00Z", "2026-12-12") === "10:00 PM ET · SUN 3:00 AM GMT"
);
check(
  `timeLine Sommer (war ${timeLine("2026-07-12T00:30:00Z", "2026-07-11")})`,
  timeLine("2026-07-12T00:30:00Z", "2026-07-11") === "8:30 PM ET · SUN 12:30 AM GMT"
);
check(
  `timeLine beide am Tag (war ${timeLine("2026-12-12T18:00:00Z", "2026-12-12")})`,
  timeLine("2026-12-12T18:00:00Z", "2026-12-12") === "1:00 PM ET · 6:00 PM GMT"
);
check("timeLine ohne Zeit", timeLine(undefined, "2026-12-12") === null);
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

// --- Poster: fail closed (Review I2) -------------------------------------
{
  const p = (id: string, source: string, image: string | null) => ({ id, source, image });
  check("einzige Seite der Quelle -> kein Poster", !posterAllowed([p("a", "m", "X")], "a"));
  check(
    "andere Seiten der Quelle nicht lesbar -> kein Poster",
    !posterAllowed([p("a", "m", "X"), p("b", "m", null), p("c", "m", null)], "a")
  );
  check(
    "zwei andere Seiten mit eigenem Bild -> Poster",
    posterAllowed([p("a", "one", "A"), p("b", "one", "B"), p("c", "one", "C")], "a")
  );
  check(
    "Standardbild -> kein Poster",
    !posterAllowed([p("a", "m", "X"), p("b", "m", "X"), p("c", "m", "Y")], "a")
  );
  check(
    "gleiche URL bei anderer Quelle zaehlt nicht als Vergleich",
    !posterAllowed([p("a", "m", "X"), p("b", "n", "Y"), p("c", "n", "Z")], "a")
  );
  check("Seite ohne Bild -> kein Poster", !posterAllowed([p("a", "one", null), p("b", "one", "B"), p("c", "one", "C")], "a"));
}

// --- Bildbytes (Review I1) -------------------------------------------------
check("JPEG erkannt", isDecodableImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0])));
check("PNG erkannt", isDecodableImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])));
check("WebP als image/jpeg abgelehnt", !isDecodableImage(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ")));
check("Muell abgelehnt", !isDecodableImage(new Uint8Array([1, 2, 3])));

// --- Buffer ---------------------------------------------------------------
check("tus-Metadaten", tusMetadata("a.png", "org1") === "filename YS5wbmc=,organizationId b3JnMQ==");
{
  const base = { channelId: "c", text: "t", assetIds: ["a1", "a2"], title: "T", kind: "image" as const };
  const draft = postInput({ ...base, service: "instagram", publish: false });
  check("Entwurf", draft.saveToDraft === true && draft.mode === "addToQueue");
  check("Bilder in Reihenfolge", JSON.stringify(draft.assets) === '[{"image":{"id":"a1"}},{"image":{"id":"a2"}}]');
  check("Instagram als Feed-Post", JSON.stringify(draft.metadata) === '{"instagram":{"type":"post","shouldShareToFeed":true}}');
  const live = postInput({ ...base, service: "tiktok", publish: true });
  check("Autopublish ohne Entwurf", live.saveToDraft === false && live.mode === "addToQueue");
  check("TikTok-Titel", JSON.stringify(live.metadata) === '{"tiktok":{"title":"T"}}');

  const yt = postInput({
    ...base,
    service: "youtube",
    kind: "video",
    assetIds: ["v1"],
    publish: true,
    title: youtubeTitle("2026-12-07", "2026-12-13"),
  });
  check("YouTube: Video-Asset", JSON.stringify(yt.assets) === JSON.stringify([{ video: { id: "v1" } }]));
  check(
    "YouTube: Metadaten",
    JSON.stringify(yt.metadata) ===
      JSON.stringify({
        youtube: {
          title: "This week in combat sports (Dec 7–13)",
          categoryId: "17",
          privacy: "public",
          type: "short",
          madeForKids: false,
        },
      })
  );
  const longTitle = youtubeTitle("2026-12-29", "2027-01-04");
  check("YouTube: Titel <= 100, ohne <>", longTitle.length <= 100 && !/[<>]/.test(longTitle));
}

// --- Video fuer YouTube Shorts -------------------------------------------
{
  const args = ffmpegArgs(10, "/tmp/x", "/tmp/x/out.mp4").join(" ");
  check("ffmpeg: 2 s je Bild", SECONDS_PER_SLIDE === 2 && args.includes("-framerate 1/2"));
  check("ffmpeg: 1080x1920 mit Rand", args.includes("pad=1080:1920") && VIDEO_SIZE.height === 1920);
  check("ffmpeg: Randfarbe aus Token base", args.toLowerCase().includes("0x0c0c0d"));
  check(
    "ffmpeg: H.264 yuv420p 30 fps ohne Ton",
    args.includes("libx264") && args.includes("yuv420p") && args.includes("-r 30") && args.includes("-an")
  );
}

// Review I1: ffmpeg-static ist optional. Fehlt es (Download beim Install
// gescheitert), darf das nur das Video kosten, nicht den Import der Route.
let ffmpegBin: string | null = null;

async function reviewChecks() {
  for (const [label, load] of [
    ["Modul fehlt", () => Promise.reject(new Error("Cannot find module 'ffmpeg-static'"))],
    ["Pfad null", () => Promise.resolve({ default: null })],
  ] as const) {
    const err = await resolveFfmpeg(load as () => Promise<{ default: string | null }>).catch((e: Error) => e.message);
    check(`ffmpeg ${label} -> ffmpeg_missing (war ${err})`, err === "ffmpeg_missing");
  }
  ffmpegBin = await resolveFfmpeg().catch(() => null);

  // Review I2: Zeitbudget. 60 s Vercel, 10 s Reserve fuer die Antwort.
  check("Budget: frisch 50 s", videoTimeLeft(1000, 1000) === 50000);
  check("Budget: nach 40 s unter Mindestzeit", videoTimeLeft(0, 40000) < MIN_VIDEO_MS);
  const aborted = AbortSignal.abort();
  const r = await renderShort([new Uint8Array([1])], aborted).then(() => "ok", () => "abgebrochen");
  check(`renderShort mit abgelaufenem Signal bricht ab (war ${r})`, r === "abgebrochen");

  process.env.BUFFER_API_KEY ||= "test";
  const realFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (async () => {
    calls++;
    return new Response("{}", { status: 429, headers: { "retry-after": "1" } });
  }) as typeof fetch;
  try {
    await uploadFile("org", new Uint8Array([1]), "v.mp4", { retry: false }).catch(() => null);
  } finally {
    globalThis.fetch = realFetch;
  }
  check(`Video-Upload ohne 429-Wiederholung (Aufrufe: ${calls})`, calls === 1);

  // Review I3: Scheitert das Karussell, bleibt das Ergebnis der anderen sichtbar.
  const failed = settle({ status: "rejected", reason: new Error("upload kaputt") }, ["instagram", "tiktok"]);
  check(
    "Karussell-Fehler je Kanal",
    JSON.stringify(failed) ===
      JSON.stringify([
        { service: "instagram", ok: false, message: "upload kaputt" },
        { service: "tiktok", ok: false, message: "upload kaputt" },
      ])
  );
  const fine = settle({ status: "fulfilled", value: [{ service: "youtube" as const, ok: true }] }, ["youtube"]);
  check("Erfolg unveraendert", JSON.stringify(fine) === '[{"service":"youtube","ok":true}]');
}

/** Dauer eines MP4 in Sekunden, aus der Ausgabe von ffmpeg -i. */
async function mp4DurationSeconds(mp4: Uint8Array): Promise<number> {
  const dir = await mkdtemp(join(tmpdir(), "check-social-"));
  try {
    const file = join(dir, "v.mp4");
    await writeFile(file, mp4);
    const stderr = await new Promise<string>((resolve) =>
      execFile(ffmpegBin!, ["-hide_banner", "-i", file], (_e, _o, err) => resolve(err))
    );
    const m = stderr.match(/Duration: (\d+):(\d+):([\d.]+)/);
    return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : NaN;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

// --- Rendering: kaputtes Poster kippt nicht die Woche (Review I1) --------
async function renderChecks() {
  const a = ev({ date: "2026-12-08", promotion: "ONE", title: "ONE Fight Night 40" });
  const b = ev({ date: "2026-12-09", promotion: "UFC", title: "UFC 323" });
  // Gueltiger PNG-Kopf, danach Muell: besteht die Byte-Pruefung, Satori scheitert.
  const broken = "data:image/png;base64," + Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]).toString("base64");
  try {
    const images = await renderCarousel(
      [{ event: a, count: 1 }, { event: b, count: 1 }],
      new Map([[a.id, broken]]),
      { from: "2026-12-07", to: "2026-12-13" }
    );
    check(`kaputtes Poster -> eigene Karte, 4 Bilder (war ${images.length})`, images.length === 4);

    if (!ffmpegBin) {
      console.warn("WARNUNG: ffmpeg-static nicht installiert, Video-Test uebersprungen");
      return;
    }
    const t0 = Date.now();
    const mp4 = await renderShort(images);
    const ms = Date.now() - t0;
    check("Video: MP4 (ftyp)", Buffer.from(mp4.subarray(4, 8)).toString() === "ftyp");
    const secs = await mp4DurationSeconds(mp4);
    check(`Video: 4 Slides = 8 s (war ${secs})`, Math.abs(secs - 8) < 0.1);
    console.log(`Video kodiert in ${ms} ms`);
  } catch (e) {
    check(`kaputtes Poster wirft nicht (${e instanceof Error ? e.message : e})`, false);
  }
}

reviewChecks().then(renderChecks).then(() => {
  if (failures > 0) {
    console.error(`\n${failures} Pruefung(en) fehlgeschlagen.`);
    process.exit(1);
  }
  console.log("Social: alle Pruefungen bestanden.");
});
