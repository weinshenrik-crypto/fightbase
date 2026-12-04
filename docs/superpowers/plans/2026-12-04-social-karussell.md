# Social-Karussell Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Jeden Montag baut ein Vercel-Cron ein englisches Bilder-Karussell (4:5) mit den Kämpfen der Woche und legt es über die Buffer-API für Instagram und TikTok an.

**Architecture:** Reine Logik (Auswahl, Texte, Standardbild-Erkennung) in `lib/social/*.ts`, ohne Netz testbar. Rendering mit `next/og` in `lib/social/slides.tsx`, Wiederverwendung von `loadOgAssets()`. Buffer-Zugriff gekapselt in `lib/social/buffer.ts`. Die Route `app/api/cron/social/route.ts` verbindet alles.

**Tech Stack:** Next.js 16 Route Handler, `next/og` (Satori), Buffer GraphQL API (`https://api.buffer.com`) und Upload-Dienst (`https://uploads.buffer.com/uploads`, tus in einem Request), `tsx`-Prüfskripte.

**Spec:** `docs/superpowers/specs/2026-12-04-social-karussell-design.md`

## Global Constraints

- Alles, was im Bild oder in der Caption steht, ist **Englisch**.
- Bildgröße **1080×1350** PNG; höchstens **8** Event-Slides plus Titel- und Schluss-Slide; unter **2** Events kein Post.
- Zeitraum: heute (UTC) bis einschließlich heute +6 Tage.
- Keine erfundenen Paarungen, keine geschätzten Uhrzeiten: Uhrzeit nur bei gesetztem `startsAt`.
- Veranstalter-Bilder nur aus dem `og:image` der `sourceUrl`; nie auf fightbase.io speichern oder ausliefern (außer im `?dry=1`-Vorschau-Pfad hinter `CRON_SECRET`).
- Farben nur aus `tailwind.config.ts` (wie `lib/ogCard.tsx`), keine Hex-Literale.
- Caption enthält: „I built Fightbase, a free calendar for 9 combat sports.“ und `fightbase.io`.
- Posten: Standard `saveToDraft: true`; nur mit `SOCIAL_AUTOPUBLISH=1` → `mode: addToQueue`.
- Kanäle per `channels`-Query nach `service` (`instagram`, `tiktok`) finden, nie IDs hart codieren.
- Key nur aus `process.env.BUFFER_API_KEY`; nie loggen oder in Antworten aufnehmen.

**Abweichung von der Spec (Entscheidung beim Planen):** „Uhrzeit beim Betrachter“ gibt es in einem Bild nicht. Die Slide zeigt die Zeit in **ET und GMT** („8:30 PM ET · 1:30 AM GMT“) — die beiden Zonen, in denen das englischsprachige Publikum am ehesten rechnet.

## Review Focus

1. Poster-Abruf scheitert (Timeout, 404, Cloudflare, HTML statt Bild, WebP/AVIF, das Satori nicht liest) → das Event bekommt die eigene Karte, der Job läuft weiter. (Task 2)
2. Eine Woche mit 0–1 Events → 200 mit `{ skipped: "too_few_events" }`, kein Upload, kein Post. (Task 1, Task 3)
3. Lange Paarungen („Christopher Diaz vs Alan Chaves“) und lange Turniernamen laufen nicht aus dem Bild — die Schrift wird mit der Länge kleiner. (Task 2)
4. Ein Kanal scheitert (TikTok lehnt Fotopost ab) → der andere wird trotzdem angelegt, die Antwort nennt pro Kanal Erfolg oder Fehlermeldung. (Task 3)
5. Ein Bild, das auf mehreren Eventseiten derselben Quelle identisch ist (Matchroom), wird nie als Poster gezeigt — auch wenn in dieser Woche nur ein Event dieser Quelle läuft. (Task 1, Task 2)

---

### Task 1: Reine Logik — Auswahl, Datums-/Zeitzeilen, Caption, Standardbild-Erkennung

**Files:**
- Create: `lib/social/pick.ts`, `lib/social/caption.ts`
- Create: `scripts/check-social.ts`
- Modify: `.github/workflows/ci.yml` (neuer Schritt nach „Kalenderdateien pruefen“)

**Interfaces:**
- Produces (`lib/social/pick.ts`):
  - `type Slide = { event: FightEvent; count: number }` — `count` > 1, wenn mehrere Events zusammengefasst wurden.
  - `weekRange(now: Date): { from: string; to: string }` — ISO-Daten, `to` = `from` + 6 Tage.
  - `pickSlides(events: FightEvent[], now: Date): Slide[]` — höchstens 8, nach Datum sortiert; leeres Array, wenn weniger als 2.
  - `isTba(e: FightEvent): boolean`
  - `standardImages(pages: { source: string; image: string | null }[]): Set<string>` — Bild-URLs, die innerhalb derselben Quelle mehr als einmal vorkommen.
- Produces (`lib/social/caption.ts`):
  - `dateLine(iso: string): string` → `"SAT DEC 12"`
  - `timeLine(startsAt?: string): string | null` → `"8:30 PM ET · 1:30 AM GMT"` oder `null`
  - `rangeLine(from: string, to: string): string` → `"Dec 8–14"`, monatsübergreifend `"Dec 29 – Jan 4"`
  - `caption(slides: Slide[], from: string, to: string): string`

Regeln für `pickSlides`:
- Nur Events mit `from <= date <= to`.
- Zusammenfassen: Events **ohne** `fighters` mit gleichem `date` und gleicher `promotion` werden zu einer Slide (erstes Event, `count` = Anzahl).
- Rang: Paarung (`fighters` gesetzt) = 3, sonst nicht `isTba` = 2, sonst 1. Die besten 8 nach Rang, bei Gleichstand früheres Datum. Danach nach Datum sortieren.
- `isTba`: `main` passt auf `/\b(TBA|TBD)\b|not yet announced/i`.

Caption-Aufbau (exakt):
```
This week in combat sports ({rangeLine})

{je Slide: "{Ddd Mmm D} · {promotion} · {eventHeadline(e).headline}"}

Every event + calendar sync: fightbase.io
I built Fightbase, a free calendar for 9 combat sports.

#combatsports #mma #boxing #muaythai #bjj
```
Wochentag/Monat in der Caption in normaler Schreibweise („Sat Dec 12“), auf der Slide in Großbuchstaben (`dateLine`).

- [ ] **Step 1: Write the failing test** `scripts/check-social.ts` im Stil von `scripts/check-ics.ts` (`check(label, ok)`, Exit 1 bei Fehlern). `NOW = new Date("2026-12-07T07:00:00Z")` (Montag). Prüfungen:
  - `weekRange(NOW)` → `{ from: "2026-12-07", to: "2026-12-13" }`
  - Event am `2026-12-14` fehlt in `pickSlides`; am `2026-12-13` enthalten.
  - Drei IBJJF-Events ohne Paarung am selben Tag → eine Slide mit `count === 3`.
  - Zwölf Events → genau 8 Slides; ein Event mit `fighters` verdrängt ein „Card TBA“-Event.
  - Ein einzelnes Event → `[]`.
  - Ergebnis nach `event.date` aufsteigend.
  - `isTba({main:"Main event TBD"})`, `isTba({main:"Main event not yet announced"})` true; `isTba({main:"Gi divisions"})` false.
  - `standardImages([{source:"matchroom",image:"X"},{source:"matchroom",image:"X"},{source:"one",image:"A"},{source:"one",image:"B"},{source:"x",image:null}])` enthält genau `"X"`.
  - Gleiche URL bei **verschiedenen** Quellen zählt nicht.
  - `dateLine("2026-12-12") === "SAT DEC 12"`
  - `timeLine("2026-12-12T01:30:00Z") === "8:30 PM ET · 1:30 AM GMT"`; `timeLine(undefined) === null`.
  - Sommerzeit: `timeLine("2026-07-12T00:30:00Z") === "8:30 PM ET · 12:30 AM GMT"` (ET = EDT, über `Intl` mit `America/New_York`, nicht `-5` hart).
  - `rangeLine("2026-12-07","2026-12-13") === "Dec 7–13"`; `rangeLine("2026-12-29","2027-01-04") === "Dec 29 – Jan 4"`.
  - `caption(...)` enthält `"fightbase.io"`, `"I built Fightbase"`, je Slide eine Zeile `"Sat Dec 12 · UFC · Main event TBD"`, und ist ≤ 2200 Zeichen.
  - Zeitzonenfestigkeit: Das Skript am Anfang mit `process.env.TZ = "Pacific/Auckland"` laufen lassen; alle Datumsprüfungen bleiben grün (nur UTC-/`Intl`-Rechnung).

- [ ] **Step 2: Run** `npx tsx scripts/check-social.ts` — Expected: Fehler „Cannot find module '../lib/social/pick'“.

- [ ] **Step 3: Implement** `lib/social/pick.ts` und `lib/social/caption.ts` mit den Signaturen oben. Datum immer als `YYYY-MM-DD` in UTC rechnen (wie `nextDay` in `lib/ics.ts`); Uhrzeiten über `Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" })`.

- [ ] **Step 4: Run** `npx tsx scripts/check-social.ts` — Expected: `Social: alle Pruefungen bestanden.`

- [ ] **Step 5: CI-Schritt** in `.github/workflows/ci.yml` nach „Kalenderdateien pruefen“, mit kurzem Kommentar wie die Nachbarn:
```yaml
      - name: Social-Karussell pruefen
        run: npx tsx scripts/check-social.ts
```

- [ ] **Step 6: Commit** — `git add lib/social scripts/check-social.ts .github/workflows/ci.yml && git commit -m "Social-Karussell: Auswahl, Caption, Standardbild-Erkennung"`

---

### Task 2: Poster holen und Slides rendern, Vorschau über `?dry=1`

**Files:**
- Create: `lib/social/posters.ts`, `lib/social/slides.tsx`
- Create: `app/api/cron/social/route.ts` (nur Auth + Dry-Run in diesem Task)
- Modify: `next.config.js` (`outputFileTracingIncludes`: `"/api/cron/social"` mit denselben `files` wie die Kartenrouten)

**Interfaces:**
- Consumes: `pickSlides`, `weekRange`, `standardImages`, `dateLine`, `timeLine`, `rangeLine`, `Slide` (Task 1); `loadOgAssets()` aus `lib/ogCard.tsx`; `getEvents()` aus `lib/eventsDb.ts`; `eventHeadline`.
- Produces (`lib/social/posters.ts`):
  - `ogImageUrl(html: string): string | null` — rein, `og:image` in beiden Attributreihenfolgen.
  - `fetchPosters(slides: Slide[], pool: FightEvent[]): Promise<Map<string, string>>` — Event-ID → Data-URL (`data:image/jpeg;base64,…` oder png). Fehlende Einträge = eigene Karte.
- Produces (`lib/social/slides.tsx`):
  - `SLIDE_SIZE = { width: 1080, height: 1350 }`
  - `renderCarousel(slides: Slide[], posters: Map<string, string>, range: { from: string; to: string }): Promise<Uint8Array[]>` — Titel, je Slide eine, Schluss; PNG-Bytes.
- Produces (Route): `GET /api/cron/social?dry=1` → JSON `{ range, slides: [{ id, headline, poster: boolean }] }`; `GET /api/cron/social?dry=1&slide=N` → PNG der N-ten Slide (0 = Titel).

`fetchPosters`-Regeln:
- Nur Events mit `sourceUrl`. Für jede Quelle der gewählten Slides bis zu **3** Seiten dieser Quelle aus `pool` (gewählte zuerst) abrufen, `og:image` lesen, `standardImages` anwenden — so wird Matchroom auch in einer Woche mit nur einem Matchroom-Event erkannt.
- Jeder Abruf: `AbortSignal.timeout(8000)`, `User-Agent: Mozilla/5.0`, alle Fehler → kein Poster.
- Bild nur übernehmen, wenn `content-type` `image/jpeg` oder `image/png` ist und ≤ 5 MB.
- Zwischen Abrufen derselben Quelle 200 ms Pause (ONE drosselt, siehe `lib/eventSources/one.ts`).

Slide-Aufbau (Builder gestaltet im Detail, innerhalb der Tokens `base`, `panel`, `accent`, `text` und Oswald):
- **Titel:** Eyebrow `rangeLine`, Headline „THIS WEEK IN COMBAT SPORTS“, kleines „fightbase.io“.
- **Event mit Poster:** Poster oben über die volle Breite (1080×720, `object-fit: cover`), darunter `dateLine`, Headline (`eventHeadline(e).headline`), `promotion`, `timeLine` falls vorhanden, Sender (ohne die Platzhalter „-“ und „TBA“).
- **Event ohne Poster:** wie `ogCard` hochkant — Silhouette(n) bei Paarung, sonst Wasserzeichen mit der Sportart; dieselben Textzeilen. Bei `count > 1`: Zusatz „+{count-1} more events“.
- **Schluss:** „EVERY EVENT + CALENDAR SYNC“, groß „fightbase.io“.
- Headline-Schriftgröße nach Länge: ≤ 18 Zeichen 96 px, ≤ 30 Zeichen 72 px, sonst 56 px.

- [ ] **Step 1: Write the failing test** — in `scripts/check-social.ts` ergänzen:
  - `ogImageUrl('<meta property="og:image" content="https://a/x.jpg">') === "https://a/x.jpg"`
  - `ogImageUrl('<meta content="https://a/y.png" property="og:image" />') === "https://a/y.png"`
  - `ogImageUrl("<html></html>") === null`
- [ ] **Step 2: Run** `npx tsx scripts/check-social.ts` — Expected: FAIL (Modul fehlt).
- [ ] **Step 3: Implement** `lib/social/posters.ts`.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Implement** `lib/social/slides.tsx` (`new ImageResponse(jsx, { ...SLIDE_SIZE, fonts })` → `new Uint8Array(await res.arrayBuffer())`) und die Route mit Auth wie `app/api/cron/import/route.ts` (401 ohne korrektes `Bearer $CRON_SECRET`), `export const dynamic = "force-dynamic"`, `export const maxDuration = 60`. Ohne `dry=1` antwortet sie in diesem Task mit 400 `{ error: "not_implemented" }`.
- [ ] **Step 6: Visuell prüfen** — `npm run dev`, dann:
```bash
curl -s -H "Authorization: Bearer $CRON_SECRET" "http://localhost:3000/api/cron/social?dry=1"
for i in 0 1 2 3 4 5 6 7 8 9; do curl -s -o /tmp/slide$i.png -H "Authorization: Bearer $CRON_SECRET" "http://localhost:3000/api/cron/social?dry=1&slide=$i"; done
```
  Expected: JSON mit 2–8 Slides, mindestens ein ONE-Event `poster: true`, kein Matchroom-Event `poster: true`; PNGs 1080×1350 (`sips -g pixelWidth -g pixelHeight`), kein Text abgeschnitten. Ohne Header → 401. Die PNGs dem Nutzer zeigen.
- [ ] **Step 7: Prüfen** — `npx tsc --noEmit`, `npm run lint`, `npx tsx scripts/check-design-tokens.ts` grün.
- [ ] **Step 8: Commit** — `git commit -m "Social-Karussell: Poster und Slides, Vorschau per dry=1"`

---

### Task 3: Buffer anbinden, Cron, Doku

**Files:**
- Create: `lib/social/buffer.ts`
- Modify: `app/api/cron/social/route.ts` (echter Lauf)
- Modify: `vercel.json` (Cron `{"path": "/api/cron/social", "schedule": "0 7 * * 1"}`)
- Modify: `CLAUDE.md` (Abschnitt „Social-Karussell“ + Strukturzeile `api/cron/social/`; Eintrag `BUFFER_API_KEY` und `SOCIAL_AUTOPUBLISH` unter „Env-Variablen“; Hinweis, dass die Regel „keine Fotos echter Kämpfer“ für das Karussell bewusst aufgehoben ist und warum nur `og:image`)

**Interfaces:**
- Consumes: `renderCarousel`, `fetchPosters` (Task 2); `pickSlides`, `weekRange`, `caption` (Task 1).
- Produces (`lib/social/buffer.ts`):
  - `bufferGraphql<T>(query: string, variables?: object): Promise<T>` — wirft bei `errors` mit deren `message`, nie mit dem Header.
  - `findChannels(): Promise<{ organizationId: string; channels: { id: string; service: "instagram" | "tiktok" }[] }>` — erste Organisation aus `account { organizations { id } }`, Kanäle gefiltert auf die beiden Dienste.
  - `uploadImage(organizationId: string, png: Uint8Array, filename: string): Promise<string>` — Asset-ID; tus-Einzelrequest wie in https://developers.buffer.com/guides/hosting-media.md (Header `Tus-Resumable: 1.0.0`, `Content-Type: application/offset+octet-stream`, `Upload-Length`, `Upload-Metadata` mit base64 `filename` und `organizationId`); Erfolg = 201 mit `status: "ready"`. Bei 429 einmal `Retry-After` abwarten und wiederholen.
  - `createCarouselPost(args: { channelId: string; service: "instagram" | "tiktok"; text: string; assetIds: string[]; title: string; publish: boolean }): Promise<{ ok: true; postId: string } | { ok: false; message: string }>` — `createPost` mit `schedulingType: automatic`, `assets: [{ image: { id } }…]`, bei `publish` `mode: addToQueue`, sonst `saveToDraft: true` (Feldnamen gegen https://developers.buffer.com/examples/create-draft-post.md und `create-image-post.md` prüfen); TikTok zusätzlich `metadata: { tiktok: { title } }`. `MutationError` → `{ ok: false, message }`.

Route-Ablauf (ohne `dry`): Slides wählen → bei `[]` 200 `{ skipped: "too_few_events" }` → Poster → rendern → `findChannels` → jedes Bild einmal hochladen (Asset-IDs für beide Kanäle wiederverwenden) → pro Kanal `createCarouselPost` (Fehler eines Kanals stoppt den anderen nicht) → 200 `{ range, slides: n, publish, channels: [{ service, ok, postId?, message? }] }`. Fehlt `BUFFER_API_KEY` → 503 `{ error: "buffer_not_configured" }`. `title` für TikTok = `"This week in combat sports"`.

- [ ] **Step 1: Write the failing test** — in `scripts/check-social.ts` ein reiner Helfer aus `buffer.ts`: `tusMetadata("a.png", "org1") === "filename YS5wbmc=,organizationId b3JnMQ=="`.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** `lib/social/buffer.ts` (inkl. exportiertem `tusMetadata(filename: string, organizationId: string): string`) und den echten Lauf in der Route.
- [ ] **Step 4: Run** `npx tsx scripts/check-social.ts`, `npx tsc --noEmit`, `npm run lint` — Expected: grün.
- [ ] **Step 5: Lesender Test gegen Buffer** — lokal `findChannels()` über ein kurzes Skript im Scratchpad aufrufen. Expected: eine Organisation, Kanäle `instagram` und `tiktok`.
- [ ] **Step 6: Erster echter Entwurf — nur nach ausdrücklichem OK des Nutzers** (legt Inhalte in seinem Buffer an): `npm run dev`, dann `curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/social` ohne `SOCIAL_AUTOPUBLISH`. Expected: zwei Kanaleinträge; Instagram `ok: true`; in Buffer liegt ein Entwurf mit allen Bildern in richtiger Reihenfolge. TikTok-Ergebnis dem Nutzer berichten, egal wie es ausfällt.
- [ ] **Step 7: `vercel.json` und `CLAUDE.md`** wie oben ergänzen.
- [ ] **Step 8: Commit** — `git commit -m "Social-Karussell: Buffer-Anbindung und woechentlicher Cron"`

Nach dem Merge braucht Production `BUFFER_API_KEY` (Henrik trägt ihn in Vercel ein); `SOCIAL_AUTOPUBLISH` erst setzen, wenn ein paar Entwürfe sauber waren.
