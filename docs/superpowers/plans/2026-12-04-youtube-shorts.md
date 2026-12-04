# YouTube Shorts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Der Montags-Job `/api/cron/social` macht aus den Karussell-Slides zusätzlich ein 20-s-Video und postet es über Buffer als YouTube Short.

**Architecture:** `lib/social/video.ts` setzt die PNGs aus `renderCarousel` mit `ffmpeg-static` zu einem MP4 (1080×1920, Slides mittig, Rand in `base`) zusammen. `lib/social/buffer.ts` lernt den Dienst `youtube` und Video-Assets. Die Route baut das Video nur, wenn ein YouTube-Kanal verbunden ist, und kapselt dessen Fehler, damit Instagram/TikTok unberührt bleiben.

**Tech Stack:** Next.js 16 Route Handler (Node), `ffmpeg-static`, Buffer GraphQL + tus-Upload, `npx tsx`-Prüfskript.

**Spec:** `docs/superpowers/specs/2026-12-04-youtube-shorts-design.md`

## Global Constraints

- MP4, H.264, `yuv420p`, 1080×1920, 30 fps, keine Tonspur.
- 2 s je Slide, auch das Outro. Harte Schnitte.
- Randfarbe = Token `base` aus `tailwind.config.ts` (nicht als Literal abschreiben).
- YouTube-Metadaten: `title` "This week in combat sports (<rangeLine>)" (≤ 100 Zeichen, ohne `<`/`>`), `categoryId` "17", `privacy` "public", `type` "short", `madeForKids` false. Beschreibung = `caption(...)`.
- Derselbe Schalter `SOCIAL_AUTOPUBLISH` für Entwurf/Warteschlange.
- Kanal über `service === "youtube"`, keine harten IDs.
- Ein Fehler beim Video darf Instagram/TikTok nicht verhindern.
- Kein zweiter Zeitplan, keine neuen Secrets. `maxDuration` bleibt 60.
- Vorschau `?dry=1&video=1` liefert das MP4, nur mit `CRON_SECRET`.

## Review Focus

1. **ffmpeg fehlt im Deployment** (ENOENT auf Vercel, lokal grün): YouTube meldet einen Kanalfehler, Instagram/TikTok gehen raus. → `serverExternalPackages` + `outputFileTracingIncludes`, und Task 2 prüft das nach dem Deploy per `?dry=1&video=1`.
2. **Zeitbudget:** Poster (≤ 15 s) + Rendern + Kodieren + Uploads müssen unter 60 s bleiben. Kodieren von 10 Standbildern sollte < 5 s brauchen; Task 1 misst es lokal und schreibt die Zeit in die Ausgabe.
3. **Kein YouTube-Kanal verbunden:** kein Video bauen, kein Upload, keine Fehlermeldung.
4. **Temp-Dateien:** eigenes `mkdtemp` je Lauf, im `finally` gelöscht — zwei Läufe dürfen sich nicht überschreiben, `/tmp` auf Vercel ist klein.
5. **Videoupload-Antwort:** Buffer liefert bei Datei-Upload `status: "ready"`; kommt `processing`, ist das ein Fehler des YouTube-Kanals, kein Absturz.

---

### Task 1: Video aus den Slides

**Files:**
- Create: `lib/social/video.ts`
- Modify: `package.json` (Abhängigkeit `ffmpeg-static`, Typen `@types/ffmpeg-static` falls nötig)
- Test: `scripts/check-social.ts`

**Interfaces:**
- Consumes: `renderCarousel(...) => Promise<Uint8Array[]>` aus `lib/social/slides.tsx`.
- Produces:
  - `export const VIDEO_SIZE = { width: 1080, height: 1920 }`
  - `export const SECONDS_PER_SLIDE = 2`
  - `export function ffmpegArgs(count: number, dir: string, out: string): string[]` — rein
  - `export async function renderShort(pngs: Uint8Array[]): Promise<Uint8Array>`

- [ ] **Step 1: Tests in `scripts/check-social.ts` ergänzen**

```ts
import { ffmpegArgs, renderShort, SECONDS_PER_SLIDE, VIDEO_SIZE } from "../lib/social/video";

const args = ffmpegArgs(10, "/tmp/x", "/tmp/x/out.mp4").join(" ");
check("ffmpeg: 2 s je Bild", SECONDS_PER_SLIDE === 2 && args.includes("-framerate 1/2"));
check("ffmpeg: 1080x1920 mit Rand", args.includes("pad=1080:1920") && VIDEO_SIZE.height === 1920);
check("ffmpeg: Randfarbe aus Token base", args.toLowerCase().includes("0x0c0c0d"));
check("ffmpeg: H.264 yuv420p 30 fps ohne Ton",
  args.includes("libx264") && args.includes("yuv420p") && args.includes("-r 30") && args.includes("-an"));

// Echtes Video aus drei echten Slides (Bilder aus dem bestehenden Render-Test wiederverwenden).
const t0 = Date.now();
const mp4 = await renderShort(threeSlidePngs);
const ms = Date.now() - t0;
check("Video: MP4 (ftyp)", Buffer.from(mp4.subarray(4, 8)).toString() === "ftyp");
check("Video: 3 Slides = 6 s", Math.abs((await mp4DurationSeconds(mp4)) - 6) < 0.1);
console.log(`Video kodiert in ${ms} ms`);
```

`mp4DurationSeconds` ist ein Testhelfer im Skript: schreibt die Bytes in eine Temp-Datei, ruft das `ffmpeg-static`-Binary mit `-i <datei>` auf und liest `Duration: hh:mm:ss.cc` aus stderr.

- [ ] **Step 2: Laufen lassen, muss scheitern**

Run: `npx tsx scripts/check-social.ts`
Expected: Fehler "Cannot find module '../lib/social/video'"

- [ ] **Step 3: `npm install ffmpeg-static` und `lib/social/video.ts` schreiben**

`ffmpegArgs`: Bildfolge `img-%02d.png` mit `-framerate 1/2`, Filter `scale=1080:-2,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=0x<base>`, `-r 30 -c:v libx264 -pix_fmt yuv420p -an -movflags +faststart`. Die Farbe kommt aus `tailwind.config` (wie in `slides.tsx`), ohne `#`. Das letzte Bild hält bei `-framerate` sonst nicht volle 2 s — falls der Dauer-Test das zeigt, `-t count*2` setzen.

`renderShort`: `fs.mkdtemp(os.tmpdir()/fightbase-short-)`, PNGs als `img-00.png …` schreiben, `ffmpeg-static`-Pfad per `execFile` mit Timeout 20 s, Ergebnis lesen, Verzeichnis im `finally` mit `rm -rf` löschen. Fehlt der Pfad (`ffmpeg-static` gibt `null`), `throw new Error("ffmpeg_missing")`.

- [ ] **Step 4: Laufen lassen, muss grün sein**

Run: `npx tsx scripts/check-social.ts`
Expected: keine "FEHLGESCHLAGEN"-Zeile, "Video kodiert in … ms" unter 5000.

- [ ] **Step 5: Commit**

```bash
git add lib/social/video.ts scripts/check-social.ts package.json package-lock.json
git commit -m "Social-Karussell: Slides als Video fuer YouTube Shorts"
```

### Task 2: YouTube über Buffer und in der Route

**Files:**
- Modify: `lib/social/buffer.ts`, `app/api/cron/social/route.ts`, `next.config.js`, `CLAUDE.md`
- Test: `scripts/check-social.ts`

**Interfaces:**
- Consumes: `renderShort` aus Task 1; `rangeLine` und `caption` aus `lib/social/caption.ts`.
- Produces:
  - `Service = "instagram" | "tiktok" | "youtube"`
  - `uploadImage` wird zu `uploadFile(organizationId, bytes, filename): Promise<string>` (Verhalten gleich, nur der Name)
  - `CarouselPost` bekommt `kind: "image" | "video"`; bei `"video"` enthält `assetIds` genau eine ID
  - `export function youtubeTitle(from: string, to: string): string`

- [ ] **Step 1: Tests ergänzen**

```ts
const yt = postInput({ ...base, service: "youtube", kind: "video", assetIds: ["v1"], publish: true,
  title: youtubeTitle("2026-12-07", "2026-12-13") });
check("YouTube: Video-Asset", JSON.stringify(yt.assets) === JSON.stringify([{ video: { id: "v1" } }]));
check("YouTube: Metadaten", JSON.stringify(yt.metadata) === JSON.stringify({
  youtube: { title: "This week in combat sports (Dec 7–13)", categoryId: "17",
             privacy: "public", type: "short", madeForKids: false } }));
check("YouTube: Titel <= 100, ohne <>", youtubeTitle("2026-12-29", "2027-01-04").length <= 100
  && !/[<>]/.test(youtubeTitle("2026-12-29", "2027-01-04")));
check("Instagram unveraendert: Bild-Assets",
  JSON.stringify(postInput({ ...base, service: "instagram", kind: "image", publish: true }).assets[0]) ===
  JSON.stringify({ image: { id: base.assetIds[0] } }));
```

Bestehende `postInput`-Aufrufe im Skript bekommen `kind: "image"`.

- [ ] **Step 2: Laufen lassen, muss scheitern**

Run: `npx tsx scripts/check-social.ts`
Expected: Typ- bzw. Importfehler zu `youtubeTitle`/`kind`.

- [ ] **Step 3: `buffer.ts` erweitern**

`SERVICES` um `"youtube"`; `postInput` baut `assets` je `kind`, Metadaten für YouTube wie in Global Constraints, `title` aus `p.title`. `youtubeTitle` = `` `This week in combat sports (${rangeLine(from, to)})` `` und schneidet auf 100 Zeichen. Upload-Antwort bei Video: `status !== "ready"` ist ein Fehler (Review Focus 5).

- [ ] **Step 4: Tests grün**

Run: `npx tsx scripts/check-social.ts`
Expected: keine "FEHLGESCHLAGEN"-Zeile.

- [ ] **Step 5: Route anpassen**

Echter Lauf: Bilder-Uploads und die Bild-Posts wie bisher, aber nur für `instagram`/`tiktok`. Parallel dazu, nur wenn ein `youtube`-Kanal existiert: `renderShort(images)` → `uploadFile(..., "fightbase-<from>.mp4")` → `createCarouselPost({kind:"video", title: youtubeTitle(...)})`, alles in eigenem try/catch; ein Fehler wird `{ service: "youtube", ok: false, message }` im `channels`-Array. Dry-Lauf: `?dry=1&video=1` rendert und antwortet mit `Content-Type: video/mp4`, `Cache-Control: no-store`.

- [ ] **Step 6: Deployment-Konfiguration**

In `next.config.js`: `serverExternalPackages: ["ffmpeg-static"]` (sonst biegt webpack den Binärpfad um) und für `/api/cron/social` zusätzlich `"./node_modules/ffmpeg-static/ffmpeg"` in `outputFileTracingIncludes`.

- [ ] **Step 7: Lokal prüfen**

Run: `npx tsc --noEmit && npm run lint && npm run build`
Expected: alles grün.
Run: Dev-Server, dann `curl -H "Authorization: Bearer $CRON_SECRET" "http://localhost:3000/api/cron/social?dry=1&video=1" > short.mp4`
Expected: abspielbares MP4, Dauer = 2 s × Slideanzahl.

- [ ] **Step 8: CLAUDE.md**

Im Abschnitt "Social-Karussell": YouTube Short (2 s je Slide, 1080×1920, ohne Ton), `?dry=1&video=1`, und die Falle mit `serverExternalPackages`/Tracing für `ffmpeg-static`. Strukturzeile `lib/social/` um "Video" ergänzen.

- [ ] **Step 9: Commit**

```bash
git add lib/social/buffer.ts app/api/cron/social/route.ts next.config.js CLAUDE.md scripts/check-social.ts
git commit -m "Social-Karussell: YouTube Short ueber Buffer"
```

- [ ] **Step 10: Nach dem Deploy (nur mit Henriks Ja)**

Gegen Production: Funktionsgröße im Vercel-Build-Log unter 250 MB. `SOCIAL_AUTOPUBLISH` steht schon auf 1 — ein echter Lauf postet also sofort auf allen drei Kanälen. Deshalb kein Testlauf in dieser Woche (die Karussells sind schon draußen); der erste echte Lauf ist der Montag, danach die `channels`-Antwort im Vercel-Log prüfen.
