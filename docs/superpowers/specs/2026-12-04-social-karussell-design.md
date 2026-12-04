# Wöchentliches Social-Karussell über Buffer

Stand: 4. Dezember 2026, mit Henrik abgestimmt.

## Wozu

Fightbase braucht Reichweite. Statt jede Woche von Hand Posts zu bauen, erzeugt
ein Job jeden Montag ein Bilder-Karussell mit den Kämpfen der Woche und stellt
es über Buffer auf Instagram und TikTok. Wer es sieht, soll merken: Hier stehen
alle Kampfsport-Termine an einem Ort — und auf fightbase.io gehen bzw. einen
Kalender abonnieren.

Ein KI-Video war die erste Idee; Henrik hat sich für eine Slideshow entschieden.

## Ziele / Nicht-Ziele

- Ziel: jede Woche ohne Handarbeit ein ansehnliches Karussell, auf **Englisch**.
- Ziel: Veranstalter-Poster verwenden, wo es sie gibt (siehe unten).
- Nicht-Ziel: Videos, Reels, Musik, andere Sprachen, YouTube.
- Anti-Ziel: erfundene Kämpfe. Es gelten dieselben Regeln wie überall —
  „Card TBA“-Events zeigen keine ausgedachte Paarung, keine geschätzte Uhrzeit.
- Anti-Ziel: Astroturfing. Die Caption sagt offen, dass Henrik Fightbase baut.

## Entscheidung zu fremden Bildern

`CLAUDE.md` verbietet Fotos echter Kämpfer. Henrik hebt das **für dieses
Karussell** bewusst auf und trägt das Risiko (Account-Sperre, in Deutschland
auch Abmahnungen von Fotografen). Eingegrenzt wird es so:

- Nur das Bild, das der Veranstalter selbst als `og:image` seiner Eventseite
  zum Teilen anbietet — keine Pressefotos, keine Bildersuche.
- Die Bilder landen **nicht auf fightbase.io**; sie werden nur im Job
  verarbeitet und zu Buffer hochgeladen. Die Website-Regel bleibt unverändert.

Befund vom 4.12.2026 (nächste 14 Tage):

| Quelle | og:image |
|---|---|
| ONE | eigenes Bild je Event (1800×1200, Querformat) |
| Matchroom | auf jeder Eventseite dasselbe Standardbild → **nicht verwenden** |
| IBJJF | keins |
| Handzeilen (UFC, GLORY, OKTAGON, IJF …) | keine `source_url` |

Praktisch heißt das: Poster gibt es derzeit nur für ONE. Alle anderen Slides
sind eigene Karten im Fightbase-Design. Ein Bild, das auf mehreren Eventseiten
derselben Quelle identisch ist, gilt als Standardbild und wird verworfen —
so fällt Matchroom automatisch raus und kommt automatisch rein, falls sie
einmal echte Poster setzen.

## Ablauf

1. **Vercel-Cron** `/api/cron/social` jeden Montag 07:00 UTC (`vercel.json`),
   geschützt mit `CRON_SECRET` wie die anderen Jobs. `?dry=1` erzeugt nur die
   Bilder und gibt sie zurück, ohne Buffer.
2. **Events wählen:** `getEvents()`, Zeitraum heute bis +6 Tage. Höchstens
   8 Event-Slides. Reihenfolge der Auswahl (Builder darf nachschärfen):
   bestätigte Paarung vor Turnier vor „TBA“; IBJJF-Turniere desselben Tages
   zählen als eine Slide. Sortiert wird danach nach Datum.
   Weniger als 2 Events → kein Post.
3. **Slides rendern** mit `next/og` (Satori), 1080×1350 (4:5), PNG:
   - Titel: „This Week in Combat Sports“ + Zeitraum („Dec 8–14“).
   - Je Event: Poster (falls vorhanden, eingepasst ins Hochformat) oder
     eigene Karte; unten ein Balken mit Datum, Uhrzeit beim Betrachter
     *nur wenn `starts_at` gesetzt* (sonst nur Datum), Promotion, Sender.
   - Schluss: „Every event + calendar sync → fightbase.io“.
   Fonts, Farben und Silhouette aus `lib/ogCard.tsx` wiederverwenden.
   Route in `outputFileTracingIncludes` eintragen.
4. **Hochladen zu Buffer** (`https://uploads.buffer.com/uploads`, tus in einem
   Request, Organisation aus der API). Kein eigener Bildspeicher nötig —
   Buffer hält die Bilder selbst.
5. **Post anlegen** per GraphQL `createPost` für den Instagram- und den
   TikTok-Kanal (Business-Konto bzw. TikTok-Account, beide `automatic`):
   - Phase 1 (bis Henrik umschaltet): `saveToDraft: true` — Henrik schaut in
     Buffer drüber und gibt frei.
   - Phase 2: `mode: addToQueue`. Umschalter: Env-Variable
     `SOCIAL_AUTOPUBLISH=1`.
   - TikTok: `metadata.tiktok.title` für den Fotopost.
6. **Caption** (Englisch): eine Zeile je Event („Sat Dec 12 · UFC · Main event
   TBD“), Link fightbase.io, ein Satz „I built Fightbase, a free calendar for
   9 combat sports.“, wenige Hashtags.

## Konfiguration

- `BUFFER_API_KEY` — lokal in `.env.local`, in Vercel (Production) von Henrik
  einzutragen. Braucht die Scopes `posts:write` und `assets:write`.
- Kanal-IDs nicht hart codieren: per `channels`-Query nach `service`
  (`instagram`, `tiktok`) suchen.

## Prüfungen

- Reine Logik (Auswahl, Caption, Datumszeile, Standardbild-Erkennung) in
  `lib/social/*.ts` ohne Netz, getestet in `scripts/check-social.ts`, in CI.
- Visuell: `?dry=1` lokal aufrufen und die PNGs ansehen.
- Erster echter Lauf als Entwurf in Buffer, dort ansehen.

## Offen / dem Builder überlassen

- Genaues Layout der Slides (im Rahmen der Design-Tokens).
- Ob TikTok-Fotoposts über die API wirklich angenommen werden — beim ersten
  Entwurf prüfen; scheitert TikTok, läuft Instagram trotzdem.
