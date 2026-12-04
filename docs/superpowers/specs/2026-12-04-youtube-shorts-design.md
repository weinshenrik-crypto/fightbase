# YouTube Shorts aus dem Social-Karussell — Design

Stand: 4. Dezember 2026. Baut auf
`2026-12-04-social-karussell-design.md` auf.

## Wozu

Dieselbe Wochenvorschau, die montags als Karussell auf Instagram und TikTok
geht, soll auch als YouTube Short erscheinen. Zweck wie beim Karussell:
Leute auf fightbase.io bringen. Buffer postet auf YouTube nur Videos, also
wird aus den Slides ein kurzes Video.

## Ziele

- Jeden Montag, im selben Lauf von `/api/cron/social`, ein Short auf dem in
  Buffer verbundenen YouTube-Kanal.
- Dieselben Slides wie im Karussell — keine eigene Gestaltung.
- fightbase.io im Bild (steht ohnehin auf jeder Slide) und in der Beschreibung.

## Nicht-Ziele

- Keine Musik, kein Ton. (Lizenzfreie Musik kann später kommen;
  Charts-Musik nie — Content-ID.)
- Keine eigens für 9:16 gestalteten Slides.
- Kein Video für Instagram/TikTok — dort bleibt es das Karussell.

## Anti-Ziele

- Ein kaputtes Video darf das Karussell für Instagram/TikTok nicht mitreißen.
- Kein zweiter Zeitplan, keine zusätzlichen Secrets.

## Ansätze

1. **Im bestehenden Job mit `ffmpeg-static`** — gewählt. Slides liegen schon
   im Speicher; ein Ort, ein Cron. Risiko: ~75 MB Binärdatei gegen 250 MB
   Funktionslimit, und sie muss über `outputFileTracingIncludes` ins
   Deployment.
2. **GitHub Actions als zweiter Wochenjob** — Rückfallweg, falls 1 an der
   Größe scheitert. Robuster, aber zwei Zeitpläne und `CRON_SECRET` +
   `BUFFER_API_KEY` zusätzlich in GitHub.
3. Video im Browser oder per externem Dienst — verworfen, zusätzliche
   Abhängigkeit ohne Gewinn.

## Festgelegt

- **Format:** MP4, H.264, `yuv420p`, 1080×1920, 30 fps. Die 1080×1350-Slides
  mittig, oben und unten Fläche in der Token-Farbe `base`.
- **Ablauf:** 2 s je Slide, auch das Outro (Henrik, 4. Dezember 2026).
  Harte Schnitte. Bei 10 Slides also 20 s — unter der Shorts-Grenze.
- **Ton:** keine Tonspur.
- **Buffer-Post:** Upload wie die Bilder (tus, `uploads.buffer.com`), Asset
  `{ video: { id } }`. Metadaten `youtube`: `title` "This week in combat
  sports (Dec 7–13)" (≤ 100 Zeichen, ohne `<`/`>`), `categoryId` "17"
  (Sports), `privacy` "public", `type` "short", `madeForKids` false.
  Beschreibung = dieselbe Caption wie im Karussell.
- **Freigabe:** derselbe Schalter `SOCIAL_AUTOPUBLISH` — Entwurf oder
  Warteschlange.
- **Kanal:** über `service === "youtube"` gefunden, wie die anderen.
- **Fehler:** Video bauen, hochladen und posten laufen getrennt vom
  Karussell; scheitert einer der Schritte, erscheint es als Kanalfehler in
  der Antwort, Instagram und TikTok gehen trotzdem raus.
- **Vorschau:** `?dry=1&video=1` liefert das MP4, hinter `CRON_SECRET`.

## Dem Bauenden überlassen

- Wie ffmpeg die Standbilder bekommt (Temp-Dateien in `/tmp` oder concat-
  Liste), solange die Laufzeit im 60-s-Budget bleibt.
- Prüfung der Funktionsgröße vor dem Merge (Vercel-Build-Log oder
  Preview-Deploy).
