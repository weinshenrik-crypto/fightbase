# Fightbase

Kostenloser, unabhängiger Event-Kalender für 9 Kampfsportarten (Boxen, MMA, Muay Thai,
Kickboxen, Jiu-Jitsu, Judo, Ringen, Karate, Taekwondo). Live auf https://fightbase.io.

Next.js 16 App Router + Supabase + Vercel. Zusätzlich eine native Android-App (Capacitor),
die die Live-Website in einer WebView lädt.

## Befehle

```bash
npm run dev      # Dev-Server (Port 3000)
npm run build    # Production-Build
npm run lint     # ESLint
npx tsc --noEmit # Typecheck
```

**Wichtig:** `dev` und `build` nutzen beide das `--webpack`-Flag. Das ist Absicht —
Turbopack bricht beim `/_not-found`-Route-Handling seit dem Next-16-Upgrade ab.
Das Flag nicht entfernen, ohne vorher zu prüfen, ob der Bug behoben ist.

## Deploy

Ein Push auf `main` deployed automatisch — das Vercel-Projekt (`fightcard/fightbase`)
ist seit dem 5. September 2026 mit dem GitHub-Repo verbunden. Vorher war es das nicht,
und Pushes hatten keinerlei Wirkung auf die Seite.

Manuell geht weiterhin:

```bash
vercel --prod
```

Beim Prüfen, ob etwas live ist, trotzdem gegen die **laufende Seite** testen
(`curl -s https://fightbase.io | grep ...`), nicht gegen den Git-Stand — ein Build
braucht ein bis zwei Minuten, und er kann fehlschlagen.

Das Remote ist SSH (`git@github.com:weinshenrik-crypto/fightbase.git`). Falls
`Permission denied (publickey)`: der Deploy-Key ist nicht im Agent geladen —
`ssh-add ~/.ssh/id_ed25519_fightbase`.

## Aufbau

```
app/
  page.tsx              Dünne Server-Hülle: holt die Events und reicht sie weiter
  HomeClient.tsx        Die eigentliche App (~2500 Zeilen, Client Component):
                        Events, Ergebnisse, Favoriten, Fighters, Forum,
                        Account, Auth, i18n
  events/[id]/          Event-Detailseiten
  fighters/[slug]/      Fighter-Profile
  sport/[sport]/        Eine SEO-Landingpage pro Sportart
  promotion/[promotion]/ Eine SEO-Landingpage pro Promotion
  impressum/ datenschutz/ terms/   Rechtstexte, alle über LegalShell
  about/                Was Fightbase ist, woher die Termine kommen, was
                        fehlt — die Seite, auf die Marketing-Posts verlinken
  admin/events/         Pflegemaske für die events-Tabelle
  admin/social/         Bilder + Bildunterschriften für Instagram/TikTok
                        (siehe "Social Media")
  api/cron/notify/      Vercel-Cron: Event-Erinnerungen via Resend
  api/cron/import/      Vercel-Cron: Termine aus den Verbandskalendern
  api/cron/results/     Vercel-Cron: Ergebnisse aus Wikipedia
  api/social/           Social-Bilder: event/<slug> (1080×1920), weekend (1080×1350)
  api/cron/social/      Vercel-Cron: Wochen-Karussell für Instagram/TikTok,
                        als Short für YouTube, über Buffer (siehe
                        "Social-Karussell")
  api/revalidate/       Wirft den Event-Cache weg (Bearer CRON_SECRET)
  api/calendar/         Kalenderdateien und Abos (siehe "Kalender")
  api/account/delete/   Kontolöschung
lib/
  events.ts             Typ FightEvent, Sportarten und reine Helfer — keine Daten
  eventsDb.ts           Die einzige Stelle, die Events liest
  ics.ts                Kalenderdateien (RFC 5545) aus Events
  favorites.ts          Welche Events zu einem Favoriten passen
  social/               Auswahl, Texte, Poster, Slides, Video und
                        Buffer-Zugriff des Social-Karussells
  eventSources/         Quellen des automatischen Imports, eine Datei je Quelle
  resultsSource.ts      Ergebnisse aus Wikipedia-Wikitext
  sportGuides.ts        Redaktionstexte der Sport-Landingpages
  promotionGuides.ts    dito für die Promotion-Seiten
  clientStore.ts        Sprache und Cookie-Zustimmung als externer Store
  supabaseClient.ts     Browser-Client (anon key)
  supabaseAdmin.ts      Server-Client (service role) — nur in API-Routes verwenden
components/
  EventTime.tsx         Startzeit am Austragungsort, dahinter die des Betrachters
  FighterIllustration.tsx  Generierte Darstellung statt Foto (siehe "Nicht tun")
  CookieBanner.tsx      Hinweis auf technisch notwendige Speicherung
  LegalShell.tsx        Zweisprachiger Rahmen der Rechtsseiten und von /about
  NativeAppBridge.tsx   No-op im Web; blendet in der Capacitor-App den Splash aus
  RemindMeButton.tsx    "Per E-Mail erinnern" auf der Event-Seite, mit eigener
                        Mini-Anmeldung. Besucher kommen ueber Google direkt auf
                        /events/<slug> und sahen vorher nie, wofuer ein Konto
                        gut ist. Der Wunsch wartet im localStorage
                        (lib/pendingReminder.ts) und wird nach dem Login auf
                        der Event-Seite oder der Startseite eingeloest. Die
                        Mail schickt /api/cron/notify: 3 Tage vorher, bei
                        knapperen Terminen beim naechsten Lauf.
scripts/                Prüfskripte, von Hand und in der CI
                        (u.a. check-design-tokens.ts — siehe "Konventionen",
                        check-promotion-names.ts — siehe "Events pflegen")
supabase/               SQL-Schema, Migrationen, Seeds, E-Mail-Templates
```

`app/HomeClient.tsx` ist bewusst eine große Datei. Sprach-Strings liegen dort in
einem `STRINGS`-Objekt (`en`/`de`) — neue UI-Texte immer in **beiden** Sprachen
ergänzen. Das gilt auch für die Pflegemaske, die ein eigenes `STRINGS` mitbringt.

Zustand, den nur der Browser kennt (gespeicherte Sprache, Cookie-Zustimmung,
Zeitzone), kommt über `lib/clientStore.ts` und `useSyncExternalStore` herein,
nicht über einen `useEffect`, der nach dem Mount `setState` ruft. Letzteres
kostet einen zusätzlichen Renderdurchlauf und ist das, was
`react-hooks/set-state-in-effect` anmerkt — die Regel blockiert die CI.

**`next-env.d.ts` ist nicht eingecheckt.** Next erzeugt sie bei jedem Lauf neu,
und zwar mit wechselndem Inhalt (`next dev` verweist auf `.next/dev/types`,
`next build` auf `.next/types`) — eingecheckt machte also jeder Build den
Arbeitsbaum schmutzig. Beide Pfade stehen ohnehin in `tsconfig.json` unter
`include`, und `npx tsc --noEmit` läuft ohne die Datei unverändert durch.

## Events pflegen

Events liegen in der Supabase-Tabelle `events`, **nicht mehr im Code**. Neue Termine
gehen also ohne Deploy live: Zeile im Supabase Table Editor anlegen (`slug`, `date`,
`sport`, `promotion`, `title`, `main` sind Pflicht), fertig. `venue` darf leer
bleiben — die Oberfläche und die Strukturdaten kommen seit der Matchroom-Quelle
damit zurecht (siehe unten).

Die Seiten holen die Events per ISR alle 60 Minuten neu. Wer nicht warten will,
schiebt die Änderung sofort live:

```bash
curl -X POST https://fightbase.io/api/revalidate -H "Authorization: Bearer $CRON_SECRET"
```

`CRON_SECRET` liegt in Vercel als **Sensitive** und lässt sich weder per
`vercel env pull` noch im Dashboard zurücklesen — ohne eigene Kopie geht der
Befehl also nicht. Alternative: einmal pushen, der Rebuild erledigt dasselbe.

Die Detailseite eines frisch eingetragenen Events (`/events/<slug>`) ist davon
nicht mehr betroffen: Fehlt der Slug in der gecachten Liste, fragt die Seite die
eine Zeile direkt nach (`getEventBySlug`), statt `notFound()` zu rufen.
Sie ist also sofort erreichbar. Die **Listen** — Startseite, Sport- und
Promotion-Seiten — zeigen das neue Event weiterhin erst nach der Revalidierung.

### Pflegemaske

`/admin/events` ist eine Maske fuer dieselbe Tabelle — mit den Regeln dieses
Projekts an den Feldern, die der Supabase Table Editor nicht kennt: Pflichtfelder,
dass `fighter_a`/`fighter_b` nur als Paar zaehlen, dass `undercard` nur
bestaetigte Kaempfe enthaelt, und dass eine geschaetzte Anfangszeit schlechter
ist als keine. Importierte Zeilen sind gekennzeichnet und warnen beim
Bearbeiten, dass der naechste Cron-Lauf sie ueberschreibt.

Die Seite prueft **keine** Rechte. Wer schreiben darf, entscheiden die
RLS-Policies der `events`-Tabelle (`role = 'admin'` im Profil). Ein Nicht-Admin
sieht das Formular und bekommt beim Speichern eine Fehlermeldung von Postgres.
Nicht indexiert (`robots: noindex`).

### Ein Veranstalter, ein Name

Dreimal standen zwei Schreibweisen derselben Organisation nebeneinander:
`IJF` / `IJF Judo Grand Slam`, `WKF` / `WKF Karate 1`, `ONE` /
`ONE Championship`. Jedes Mal entstanden daraus zwei dünne Promotion-Seiten,
und `PROMOTION_LINKS` musste doppelt gepflegt werden — was es nie wurde: Die
14 importierten ONE-Zeilen hatten monatelang keinen Veranstalter-Link, auch
nicht im JSON-LD.

`scripts/check-promotion-names.ts` blockiert das jetzt in der CI. Es prüft
zuerst die Erkennung gegen genau diese drei Fälle (ohne Netz), dann die
laufende Tabelle. Zwei Veranstalter, die wirklich verschieden sind und nur
gleich anfangen, kommen in die `ALLOWED`-Liste im Skript — mit Begründung.

**Welcher Name gewinnt, entscheidet der Import**, nicht der Geschmack: Steht
in `lib/eventSources/*.ts` `promotion: "ONE"`, dann muss die Tabelle "ONE"
heißen, sonst legt der nächste tägliche Lauf die Spaltung wieder an.

Zusammenlegen geht in zwei Schritten — eine Datei nach `supabase/` (Vorlage:
`migration-one-promotion.sql`) und eine Weiterleitung der alten URL in
`next.config.js`.

### Automatischer Import

Der Cron-Job `/api/cron/import` (täglich 9:00 UTC, `vercel.json`) trägt Termine
aus den Quellen unten selbst ein. Eine Quelle je Datei unter
`lib/eventSources/`, der Abgleich steckt in `lib/eventSources/plan.ts`.

**Vor dem ersten Lauf muss `supabase/migration-event-import.sql` im
SQL-Editor laufen** — sie legt `source`, `source_key` und `source_url` an. Ohne
sie antwortet der Job mit `migration_missing`.

Trockenlauf, schreibt nichts:

```bash
npx tsx scripts/import-dry-run.ts                 # alle Quellen, ausführlich
npx tsx scripts/import-dry-run.ts ibjjf           # nur eine
curl -H "Authorization: Bearer $CRON_SECRET" \
     "https://fightbase.io/api/cron/import?dry=1" # dasselbe über die Route
```

Drei Regeln, auf die man sich verlassen kann:

- **Handzeilen sind tabu.** Zeilen mit `source IS NULL` fasst der Job nie an.
  Steht dort schon derselbe Termin (gleicher Tag, gleiche Sportart, gemeinsames
  unterscheidendes Wort in Name oder Ort), legt er nichts an und meldet es.
- **Abgeglichen wird über `(source, source_key)`, nicht über den Slug.** Sonst
  entstünde bei jeder Umbenennung eines Turniers eine zweite Zeile. Der Slug
  einer bestehenden Zeile bleibt dadurch stabil.
- **Es werden keine Kämpfe erfunden.** `fighter_a`/`fighter_b` und `undercard`
  bleiben leer — die Kalender nennen Monate im Voraus keine Paarungen.
  `starts_at` bleibt bei den Verbandsquellen ebenfalls leer, weil sie keine
  Zeiten nennen; ONE liefert eine und sie wird übernommen. Geschätzt wird nie.
  Der Abgleich fasst `starts_at` nur an, wenn die Quelle selbst eine Zeit
  mitbringt — sonst würde ein Lauf eine von Hand eingetragene Uhrzeit löschen.

Alternativ kann der Job vom NAS aus angestoßen werden statt per Vercel-Cron —
fertige n8n-Workflows liegen unter `homeserver/n8n-workflows/`, die Anleitung
in `homeserver/README.md`. n8n ruft dabei denselben Endpunkt auf und baut die
Logik nicht nach.

Was bewusst gefiltert wird, steht als Kommentar in der jeweiligen Quelldatei.
Kurz: Nachwuchs raus (IBJJF-Kids, WKF Youth League, IJF nur `age=sen`, UWW nur
Einträge mit Senior-Klasse), und bei IJF/UWW zusätzlich nur die bedeutenden
Turniertypen, damit der Kalender nicht mit nationalen Opens volläuft.

**Falle bei IJF:** `AgeGroup=sen` allein reicht nicht — dort stehen auch Opens,
Kata-Serien und Trainingslager. Erst `rankGroup` (`gs`/`gp`/`wc`/`mas`) macht
daraus den World Judo Tour.

**Stille Ausfälle.** Im Herbst 2026 bauten IJF und UWW ihre Seiten um. Die IJF-
Quelle fand danach **ohne Fehlermeldung** null Zeilen, UWW scheiterte mit einem
Fehler im Bericht — den niemand liest. Beides fiel erst im Dezember auf. Eine
Quelle, deren Kalender ein ganzes Jahr lang leer ist, meldet deshalb jetzt einen
Fehler statt "0 neue Events"; die Fehler stehen außerdem auf Stufe `error` in
den Vercel-Logs (`vercel logs --level error`).

### Belegte Quellen

Vor dem Eintragen gegen die Organisation selbst prüfen, nicht gegen einen
Sammel-Kalender. Was sich bewährt hat:

| Sportart | Quelle | Hinweis |
|---|---|---|
| Jiu-Jitsu | `ibjjf.com/api/v1/events/calendar.json` | Kompletter Kalender als JSON. Braucht `X-Requested-With: XMLHttpRequest`, sonst `{"error":"Denied"}`. Beste Quelle im ganzen Projekt. |
| Judo | `ijf.org/api/v2/Competitions?AgeGroup=sen` | JSON, aus dem `ijf.org/events` sich selbst füllt (`/calendar` leitet seit Dezember 2026 dorthin um und ist JS-gerendert). Nur `rankGroup` `gs`/`gp`/`wc`/`mas`. |
| Karate | `wkf.net/karate-one` | Premier League, Series A und Youth League, zwei Jahre im Voraus. |
| Muay Thai, Kickboxen | `onefc.com/sitemap_index.xml` + `ld+json` je Einzelseite | Zweistufig: Die Events-Seite ist JS-gerendert, die Sitemap nicht. Einzige Quelle mit **Anfangszeit** und Zeitzone. Cloudflare drosselt schnelle Serien — deshalb 200 ms Pause und ein Wiederholungsversuch. |
| Boxen | `matchroomboxing.com/events/` + die Einzelseiten | Nur Matchroom. Die Uebersicht traegt die aktuellen Karten, kommende zuerst; die Einzelseite nennt Datum und Paarung als **Fliesstext**, nicht als Strukturdaten. Austragungsort nur im Ticketlink, und nur bei etwa jeder dritten Karte. |
| Ringen | `POST uwworg-api.uww.org/rpc/v1/event/calendar` mit `{"json":{"year":2027}}` | Der oRPC-Dienst hinter `uww.org/events`, öffentlich und ohne Zugangsdaten. Ein Jahr je Abruf, mit eigenen Feldern für Altersklasse, Turniertyp und Stil. Ohne `User-Agent` antwortet CloudFront mit 403. |

IBJJF, IJF und WKF sind JS-gerendert; ein simpler Fetch liefert bei WKF trotzdem
Text, bei IBJJF und IJF nur über die JSON-APIs oben.

**Ringen: `athena.uww.org` bleibt tabu.** Die Wettkampf-API dort antwortet ohne
Zugangsdaten mit 401 — daran nicht vorbeibauen. Der Kalender-Dienst oben ist ein
anderer: der, den die öffentliche Seite aus jedem Browser ohne Anmeldung ruft.
Von September bis Dezember 2026 kamen nur drei Termine aus einem `ld+json`-Block;
der ist mit dem zweiten Umbau verschwunden. Bewerberstädte (`candidate: true`)
sind kein Austragungsort — dann bleibt `venue` leer, die Kandidaten stehen in
der Notiz.

**Muay Thai kommt von ONE, nicht von einem Verband.** Hier stand lange, die
Sportart lasse sich nicht befüllen. Das war falsch: Geprüft worden war
`rank.rajadamnern.com` — die Ranglisten-Subdomain, nicht ein Kalender. Und ONE
veröffentlicht seine Lumpinee-Karten **drei Monate im Voraus**, samt Uhrzeit
und Ort. Sie stehen nur nicht im HTML, weil `onefc.com/events` JS-gerendert
ist. Lesbar sind sie über die **Sitemap** plus den `ld+json`-Block auf jeder
Einzelseite (siehe `lib/eventSources/one.ts`).

Die Weltverbände **IFMA** (Muay Thai) und **WAKO** (Kickboxen) liefern zwar
sauber lesbare Daten — IFMA sogar per REST-API unter
`muaythai.sport/wp-json/tribe/events/v1/events` —, führen aber nur je drei
Termine, davon einen im Nachwuchsbereich. Für einen täglichen Abruf zu wenig;
wenn die Kalender wachsen, ist der Weg dorthin kurz.

Weiterhin gilt: Termine **nicht** durch Hochrechnen von Wochenrhythmen
erfinden. Was ONE nicht veröffentlicht, steht nicht im Kalender.

**Boxen deckt nur Matchroom ab.** Hier stand lange, Boxen bleibe vollständig
Handarbeit. Für den Sport als Ganzes stimmt das weiter — geprüft am
6. November 2026:

| Promotion | Befund |
|---|---|
| Matchroom | lesbar, siehe oben |
| Top Rank | `/events/upcoming` ist eine Nuxt-Anwendung: 612 KB Seite, davon 1327 Zeichen sichtbarer Text, kein einziges Datum im HTML |
| Ring Magazine | JS-gerendert; im HTML steht nur das historische Archiv, nicht der Spielplan |
| Queensberry | keine Event-Links auf der Seite |
| PBC, Golden Boy, BoxRec | antworten mit **403** — daran nicht vorbeibauen, dieselbe Linie wie bei `athena.uww.org` |

**Matchroom nennt den Austragungsort meist nicht.** Er steht nur im
Ticketlink (`events365.com/…tickets_<stadt>_<halle>_…`) und damit bei etwa
jeder dritten Karte. Das ist hier **kein** Ausschlussgrund, anders als bei
ONE: Dort ist der Ort der eigentliche Inhalt (welches Stadion in Bangkok),
bei einer Boxkarte sind es die Namen. `venueLine()` in `lib/events.ts` baut
die Zeile "Ort · Sender" deshalb ohne führendes Trennzeichen, und die
Event-Detailseite lässt bei leerem Ort das `location`-Feld im JSON-LD ganz
weg — ein `Place` ohne Namen wäre ein ungültiges Event, und Google verwürfe
dann die Strukturdaten der ganzen Seite.

**Achtung beim lokalen Build:** `npm run build` bedient sich aus
`.next/cache/fetch-cache`. Wer gerade Events in Supabase geändert hat und dann
baut, bekommt Seiten aus den alten Daten — inklusive Seiten für Promotions, die
es so nicht mehr gibt. Vor dem Verifizieren einer Datenänderung also
`rm -rf .next/cache/fetch-cache` und neu bauen.

`lib/eventsDb.ts` ist die einzige Stelle, die liest. `lib/events.ts` enthält nur noch
Typ und reine Helfer — Funktionen, die eine Eventliste brauchen, bekommen sie als
Parameter übergeben.

**Beim Eintragen keine Kämpfe erfinden.** Die Seitenbeschreibungen werben ausdrücklich
mit "no fabricated fights". Termine gehören belegt, und im Zweifel lieber weggelassen.
Kampftermine verschieben sich häufig — vor dem Eintragen gegen die Promotion selbst
prüfen, nicht gegen einen Sammel-Kalender.

## Kalender

Drei Wege in den Kalender, alle aus `lib/ics.ts` (RFC 5545, ohne Bibliothek):

```
/api/calendar/event/<slug>.ics       ein Event, als Download
/api/calendar/sport/<slug>.ics       Abo je Sportart (Slugs wie /sport/)
/api/calendar/promotion/<slug>.ics   Abo je Promotion, nur mit Landingpage
/api/calendar/u/<token>.ics          persönlicher Feed der eigenen Favoriten
```

Dazu der Google-Link (`googleEventUrl`), den die Knöpfe in
`components/CalendarButtons.tsx` direkt bauen.

- **Keine geratene Uhrzeit.** Ohne `starts_at` ist ein Termin ganztägig. Mit
  Uhrzeit endet er nach drei Stunden — die einzige Schätzung, und sie steht
  im Termin ("End time estimated"). Erinnerung eine Stunde vorher, nur bei
  Terminen mit Uhrzeit.
- **`UID` ist `<slug>@fightbase.io`.** Der Slug muss stabil bleiben, sonst
  verdoppeln Kalender die Termine — ein Grund mehr, warum der Import über
  `(source, source_key)` abgleicht und nicht über den Slug.
- **Welche Events zu Favoriten passen, entscheidet `lib/favorites.ts`** — für
  E-Mail-Erinnerung und Kalender-Feed dieselbe Funktion.
- **Der Token des persönlichen Feeds liegt in `calendar_tokens`, nicht in
  `profiles`** — `profiles` ist zeilenweise für alle lesbar (siehe "RLS ist
  zeilenweise"). Vor dem ersten Einsatz `supabase/migration-calendar-tokens.sql`
  im SQL-Editor ausführen; bis dahin antwortet `POST /api/calendar/token` mit
  503 `migration_missing`, und der Knopf sagt "Noch nicht verfügbar".
  `scripts/check-profile-privacy.ts` prüft, dass `anon` keine Tokens liest.
- **Der persönliche Feed antwortet bei Datenbankfehlern mit 503, nie mit
  einem leeren Kalender** (`lib/personalFeed.ts`). Kalender ersetzen ein Abo
  beim Abruf komplett — ein leerer 200-Feed löschte alle Termine, bis zum
  nächsten Abruf. Vor der Migration heißt das auch: jeder Token gibt 503.
- **Für Apple und Outlook gibt es beim persönlichen Feed kein `webcal://`.**
  Die Clients machen daraus `http://` und kennen das HSTS des Browsers nicht;
  der Token ginge im WLAN im Klartext raus. Sie bekommen den kopierten
  https-Link.
- **Google lässt sich nur mit `cid=webcal://…` abonnieren.** Eine
  `https`-Adresse ignoriert Google kommentarlos, nicht einmal der Dialog
  erscheint (am 12. November 2026 ausprobiert, eine Annahme darüber war
  falsch). Google holt den Feed dann per `http://` und folgt Vercels 308.
- **Google Kalender aktualisiert Abos nur etwa alle 12 bis 24 Stunden** und
  ignoriert `REFRESH-INTERVAL` und mitgeschickte Erinnerungen. Daran lässt sich
  nichts ändern; die Knöpfe sagen es.
- **In der Android-App gibt es nur den Google-Knopf und "Link kopieren".**
  Capacitor 8 setzt keinen `DownloadListener`, ein `.ics`-Download bleibt in
  der WebView stumm, und `webcal://` verpufft ohne passende App. Der
  Google-Link geht über `Bridge.launchIntent` als Intent nach draußen.
  Erkannt wird die App über `useIsNativeApp()` in `lib/clientStore.ts`.

`scripts/check-ics.ts` prüft Escaping, Faltung nach Bytes (nicht Zeichen —
Umlaute und Emoji), CRLF, `UID`-Stabilität und die Regeln oben, ohne Netz.

## Social Media

`/admin/social` sammelt, was auf Instagram und TikTok geht: das Bild des
kommenden Wochenendes (Fr–So, alle Sportarten) und je ein Hochformat-Bild für
Kämpfe mit Paarung, jeweils mit fertiger Bildunterschrift auf Englisch und
Deutsch. Gezeichnet wird mit denselben Schriften wie die Linkvorschau
(`lib/socialCard.tsx`), die Regeln stehen in `lib/socialPosts.ts` und werden von
`scripts/check-social-posts.ts` in der CI geprüft.

- **Einzelposts nur für Kämpfe.** Ein Event zählt als Kampf, wenn es ein
  Kämpferpaar hat oder "vs" im Hauptkampf steht (Matchroom füllt keine
  `fighter_a`/`fighter_b`). Turniere laufen über den Wochenend-Post — ein Post
  je IBJJF-Open wäre Spam.
- **Fotos nur aus der fighters-Tabelle**, also nur frei lizenzierte
  Commons-Bilder (`scripts/find-fighter-photos.ts`). Die Nennung steht
  ungekürzt unten auf dem Bild, weil ein geteiltes Bild ohne Bildunterschrift
  weiterwandert. Fotos von Promotions oder Agenturen werden hier **nicht**
  automatisch geholt. Ausnahme ist das automatische Social-Karussell
  (nächster Abschnitt), das Henrik bewusst mit Veranstalter-Postern betreibt.
- Fotos liest die Route von der Platte, nur Pfade der Form
  `/fighters/<name>.(jpg|png)` — die Spalte ist von Admins beschreibbar.

## Social-Karussell

Jeden Montag 07:00 UTC (`vercel.json`) baut `/api/cron/social` ein
englisches Bilder-Karussell (1080×1350) mit den Kämpfen der kommenden sieben
Tage und legt es über die **Buffer-API** für Instagram und TikTok an. Für
YouTube werden dieselben Slides zu einem Short (siehe unten).
Specs: `docs/superpowers/specs/2026-12-04-social-karussell-design.md`,
`docs/superpowers/specs/2026-12-04-youtube-shorts-design.md`.

```bash
# Vorschau, schreibt nichts nach Buffer:
curl -H "Authorization: Bearer $CRON_SECRET" "http://localhost:3000/api/cron/social?dry=1"
curl -H "Authorization: Bearer $CRON_SECRET" "http://localhost:3000/api/cron/social?dry=1&slide=0" > title.png
curl -H "Authorization: Bearer $CRON_SECRET" "http://localhost:3000/api/cron/social?dry=1&video=1" > short.mp4
```

- **Ohne `SOCIAL_AUTOPUBLISH=1` landet der Post als Entwurf in Buffer**
  und muss dort freigegeben werden. Erst umschalten, wenn ein paar
  Entwürfe sauber waren.
- **Auswahl** (`lib/social/pick.ts`): höchstens acht Slides, höchstens zwei
  je Promotion, Paarung vor Turnier vor „TBA“, Turniere derselben Promotion
  am selben Tag als eine Slide. Unter zwei Events kein Post.
- **fightbase.io steht auf jeder Slide** und in der Caption — der Zweck ist,
  Leute auf die Seite zu bringen.
- **Uhrzeit nur mit `starts_at`**, dann in ET und GMT. Liegt sie dort auf
  einem anderen Tag als das Datum der Slide, steht der Wochentag davor
  („SAT 8:00 PM ET“). Keine Paarung erfinden.

**Fremde Bilder — bewusste Ausnahme.** Für dieses Karussell hat Henrik die
Regel „keine Fotos echter Kämpfer“ (siehe „Nicht tun“) aufgehoben und trägt
das Risiko (Sperre, Abmahnung). Eingegrenzt bleibt es so: nur das
`og:image`, das der Veranstalter auf seiner Eventseite selbst zum Teilen
anbietet; die Bilder gehen nur an Buffer und werden von fightbase.io nicht
ausgeliefert. Für die Website gilt die Regel unverändert.

Praktisch liefert derzeit nur **ONE** echte Poster. Matchroom setzt auf
jeder Eventseite dasselbe Standardbild. `lib/social/posters.ts` liest je
Quelle mehrere Seiten (auch vergangener Events) und nimmt ein Bild nur, wenn
mindestens zwei andere Seiten derselben Quelle ein *anderes* Bild liefern —
im Zweifel kein Poster. Die Bytes müssen JPEG oder PNG sein, die ganze
Posterphase hat 15 Sekunden. Kann Satori ein Poster trotzdem nicht lesen,
bekommt nur dieses Event die eigene Karte.

Buffer hält die Bilder selbst (Upload per tus an `uploads.buffer.com`),
Kanäle werden über `service` gefunden, nicht über hart codierte IDs.
`scripts/check-social.ts` prüft die reine Logik ohne Netz, in der CI.

**YouTube Short** (`lib/social/video.ts`): Buffer postet auf YouTube nur
Videos. Dieselben Slides, 2 s je Slide, 1080×1920 mit Rand in `base`,
**ohne Ton** (Charts-Musik heißt Content-ID). Titel „This week in combat
sports (Dec 7–13)“, Kategorie Sports. Gebaut wird nur, wenn in Buffer ein
YouTube-Kanal verbunden ist; scheitert das Video, gehen Instagram und
TikTok trotzdem raus und YouTube steht als Fehler in der Antwort.

**Falle:** ffmpeg kommt aus `ffmpeg-static`, und das findet seine
Binärdatei über `__dirname`. Deshalb steht es in `serverExternalPackages`,
und die Datei steht für `/api/cron/social` in
`outputFileTracingIncludes` (`next.config.js`). Fehlt eins davon, läuft es
lokal und bricht auf Vercel mit ENOENT ab. Das Paket ist bewusst eine
**optionalDependency** und wird erst beim Video dynamisch geladen: Sein
Install-Skript lädt die Binärdatei von GitHub, und ein gescheiterter
Download soll nur das Video kosten, nicht `npm ci` und den Website-Deploy.
Das Video hat außerdem ein eigenes Zeitbudget (50 s ab Aufruf, unter 15 s
Rest wird es mit `time_budget` übersprungen).

## Linkvorschau (Open Graph)

Jede Seite erzeugt ihre Vorschaukarte selbst — `lib/ogCard.tsx` zeichnet sie,
die `opengraph-image.tsx` je Ordner liefern nur den Inhalt:

```
app/opengraph-image.tsx                    Startseite + alles ohne eigene
app/about/opengraph-image.tsx
app/events/[id]/opengraph-image.tsx        mit zwei Figuren bei Paarungen
app/sport/[sport]/opengraph-image.tsx
app/promotion/[promotion]/opengraph-image.tsx
app/fighters/[slug]/opengraph-image.tsx
```

**Zwei Fallen, beide an der gebauten Seite gemessen:**

1. **Die Dateikonvention überschreibt ein gesetztes `openGraph.images` nicht.**
   Wer in `generateMetadata` ein Bild einträgt, verdeckt damit die erzeugte
   Karte. `lib/socialMeta.ts` setzt deshalb **gar kein** `images` mehr, und
   `app/layout.tsx` auch nicht.
2. **Wer ein eigenes `openGraph` definiert, erbt die Bilddatei des
   Elternordners nicht.** `/impressum` bekommt `app/opengraph-image.tsx`, weil
   es kein `openGraph` setzt; `/about` bekam gar nichts, bis es eine eigene
   Datei hatte. Neue Seite mit `socialMeta()` heißt also: eigene
   `opengraph-image.tsx` dazu.

Die Schriften liegen als **TTF** unter `assets/fonts/` (Satori liest kein
woff2, und `next/font` gibt die Datei nicht heraus). `assets/fighter-silhouette.png`
ist aus `public/fighter-mask.png` erzeugt — gleiche Alphawerte, RGB auf das
`text`-Token: Die Seite legt die Figur als CSS-Maske über eine Farbfläche, und
Masken kennt Satori nicht.

**Jede neue Kartenroute braucht einen Eintrag in `outputFileTracingIncludes`**
(`next.config.js`). Die Pfade stehen als String im Code; was Next nicht als
Import sieht, landet nicht im Deployment, und die Route bricht auf Vercel mit
ENOENT ab, während sie lokal läuft.

`public/og-image.png` wird nicht mehr verlinkt, bleibt aber liegen: Bei
Netzwerken, die eine ältere Vorschau gespeichert haben, zeigt der alte Link
sonst ins Leere.

## Supabase

Projekt-Ref: `ewfqauarkzzhdckkbdzt`

OAuth-Login ist aktiv für Google, GitHub, Discord und Facebook. Alle nutzen dieselbe
Callback-URL: `https://ewfqauarkzzhdckkbdzt.supabase.co/auth/v1/callback`.
Provider werden im Supabase-Dashboard konfiguriert, nicht im Code.

Schema-Änderungen kommen als neue Datei nach `supabase/` und werden im Dashboard-SQL-Editor
ausgeführt — es gibt keine automatisierte Migrations-Pipeline.

### RLS ist zeilenweise, nicht spaltenweise

`schema.sql` legt für `profiles` die Regel `for select using (true)` an. Das
erlaubt **jede Spalte jeder Zeile** — auch `email`, und zwar der Rolle `anon`,
also dem `NEXT_PUBLIC_SUPABASE_ANON_KEY`, der bauartbedingt in jedem
Browser-Bundle steht. Am 6. November 2026 ließen sich so die Adressen aller
elf Konten mit einem Aufruf abrufen, während die Oberfläche
„your email stays private" verspricht.

Die Regel muss bleiben: Das Forum bindet Autorennamen über
`profiles(username)` ein und braucht dafür Lesezugriff auf **fremde** Zeilen.
Beschränkt wird deshalb über **Spaltenrechte**
(`supabase/migration-profiles-email-private.sql`) — PostgREST hält sich daran.

`scripts/check-profile-privacy.ts` prüft das gegen die laufende Datenbank und
blockiert die CI, wenn `email` wieder offen steht. Wer eine neue Tabelle mit
personenbezogenen Spalten anlegt, sollte denselben Weg gehen: Zeilenregel für
den Zugriff, Spaltenrecht für das, was niemanden angeht.

## Android-App (Capacitor)

Die App bündelt **kein** lokales Web-Build. `capacitor.config.ts` zeigt per `server.url`
direkt auf `https://fightbase.io`, weil die Seite dynamische Routes, Supabase-Auth und
API-Routes braucht, die ein statischer Export nicht abbilden kann.

**Konsequenz:** Änderungen an der Website sind sofort in der App live — ein neuer
App-Store-Release ist nur für native Änderungen nötig (Icons, Splash, Plugins, Berechtigungen).

### Was nativ dazukommt

`webDir` zeigt auf **`native-web/`**, nicht auf `out/`. Dort liegen zwei Dateien,
mehr braucht die App lokal nicht:

- `error.html` — erscheint, wenn die WebView `fightbase.io` nicht erreicht
  (`server.errorPath`). Ohne sie zeigte die App Chromes Fehlerseite samt
  Adresszeile, was nach kaputter App aussieht statt nach fehlender Verbindung.
  Bewusst ohne Schriftdatei und ohne externes Skript — sie wird genau dann
  gebraucht, wenn nichts geladen werden kann.
- `index.html` — nur da, weil Capacitor im `webDir` eine Einstiegsseite
  erwartet. Im Betrieb nie sichtbar.

`out/` ist gitignored und wäre für andere verschwunden; deshalb ein eigener,
eingecheckter Ordner.

**Die Offline-Seite kommt nur durch `npx cap sync android` in den Build.**
Capacitor löst `server.errorPath` zu `https://localhost/error.html` auf
(`Bridge.getErrorUrl()`) und liefert das aus
`android/app/src/main/assets/public/` aus — ein Ordner, der in
`android/.gitignore` steht. Auf dem Emulator lief deshalb alles außer der
Offline-Seite: Der letzte Sync war älter als `native-web/error.html`.

`android/app/build.gradle` bricht den Build jetzt ab, wenn die Datei fehlt
**oder** sich von `native-web/error.html` unterscheidet, und nennt den Befehl.
`scripts/check-android-offline-page.ts` hält in der CI fest, dass dieser
Riegel da bleibt und die Seite ohne Ressourcen von außen auskommt — sie wird
genau dann gebraucht, wenn nichts geladen werden kann.

`MainActivity.java` ist nicht mehr leer. Zwei Dinge, die Capacitor 8 in dieser
Lage nicht mitbringt:

- **Zurück-Taste.** Im Paket `@capacitor/android` kommt „BackPressed" an keiner
  Stelle mehr vor, und `@capacitor/app` ist hier nicht installiert. Ohne die
  Behandlung schließt die Zurück-Taste auf der zweiten Seite die App, statt
  zurückzugehen.
- **Deep Links.** Der Intent-Filter im Manifest sorgt dafür, dass die App
  geöffnet wird; die Ziel-URL lädt Capacitor aber nicht von selbst. Geladen
  werden nur `fightbase.io` und `www.fightbase.io` — ein Intent kommt von außen,
  und ohne Positivliste würde die App jede fremde URL in ihrer eigenen WebView
  mit der angemeldeten Supabase-Sitzung öffnen.

### Deep Links scharf schalten

Android prüft beim Installieren `https://fightbase.io/.well-known/assetlinks.json`.
Den Pfad schreibt `next.config.js` auf `app/api/assetlinks/route.ts` um, und die
Route baut die Antwort aus **`ANDROID_CERT_SHA256`**. Ist die Variable nicht
gesetzt oder kein gültiger Fingerabdruck (32 Hex-Paare mit Doppelpunkt),
antwortet sie mit 404 — dann greifen die Deep Links schlicht nicht, sonst
ändert sich nichts.

**Der richtige Wert ist der App-Signaturschlüssel aus der Play Console**
(Setup → App integrity → App signing key certificate, SHA-256), *nicht* der
Upload-Schlüssel: Beim AAB signiert Google die Auslieferung selbst neu. Mehrere
Fingerabdrücke gehen kommagetrennt (z.B. zusätzlich der Upload-Schlüssel, damit
ein selbst gebautes Release auch verifiziert).

**Nur `fightbase.io` steht im autoVerify-Filter, `www` bewusst nicht.** Vercel
leitet www mit 308 um, Googles Prüfdienst folgt dem nicht und meldet
`ERROR_CODE_REDIRECT`. Auf **Android 11 und älter** reißt ein solcher Host
alles mit — laut Android-Doku wird die App nur dann Standard-Handler, „if it
finds a matching Digital Asset Links file for *all* hosts in the manifest".
Bei `minSdk 24` waren die Deep Links dort also komplett tot, auch für die
nackte Domain. Genau deshalb musste die Verifizierung auf dem Emulator von
Hand erzwungen werden.

`scripts/check-app-links.ts` fragt denselben Dienst ab, den Android beim
Installieren nutzt, und blockiert die CI, wenn ein Host im Filter nicht
verknüpft ist. Wer www wieder aufnehmen will, muss vorher
`/.well-known/assetlinks.json` dort ohne Weiterleitung ausliefern.

Zum Testen ohne Play Console lassen sich die Links auf dem Gerät von Hand
erlauben: Einstellungen → Apps → Fightbase → Standardmäßig öffnen.

Build:
```bash
export ANDROID_HOME=/opt/homebrew/share/android-commandlinetools
export JAVA_HOME=/opt/homebrew/Cellar/openjdk@21/21.0.12.1/libexec/openjdk.jdk/Contents/Home
cd android
./gradlew assembleDebug   # APK zum Testen
./gradlew bundleRelease   # signiertes AAB für den Play Store
```

**JDK 21 ist Pflicht.** Das mit Android Studio gelieferte JDK 25 lässt Gradle 8.14 mit
`Unsupported class file major version 69` abbrechen.

### Ein Release herausgeben

0. **Erst `git pull`.** Der häufigste Fehlschlag ist ein alter Checkout: Play
   lehnt das AAB mit „Versionscode 1 wurde bereits verwendet" ab, weil die
   Erhöhung aus einem Commit stammt, den der Arbeitsbaum noch nicht hat.
   Blockiert der Pull wegen `next-env.d.ts`, ist das harmlos —
   `git checkout -- next-env.d.ts`, die Datei erzeugt Next bei jedem Lauf neu
   und ist seit `93b9a98` ohnehin nicht mehr eingecheckt.
1. **`versionCode` in `android/app/build.gradle` erhöhen.** Play verlangt eine
   streng steigende Zahl; ein AAB mit einer schon hochgeladenen Nummer wird
   abgelehnt. `versionName` ist frei und nur für Menschen.
2. **`npx cap sync android`** — kopiert `native-web/` nach
   `android/app/src/main/assets/public/`. Der Ordner ist gitignored
   (Capacitors eigene Vorlage), ein frischer Checkout hat ihn also nicht.
   Ohne den Sync baut Gradle eine App **ohne Offline-Seite**, und bei
   fehlender Verbindung erscheint Chromes Fehlerseite. Genau so ist es
   einmal passiert. Seit dem Riegel in `android/app/build.gradle` bricht der
   Build stattdessen mit einer Meldung ab, die den Befehl nennt — der Sync
   gehört trotzdem vor jeden Build.
3. `./gradlew bundleRelease` — braucht `android/keystore.properties`, die auf
   den Keystore zeigt. Beide gibt es nur lokal.

   Vorher `JAVA_HOME` setzen, sonst bricht es mit „Unable to locate a Java
   Runtime" ab — Homebrews `openjdk@21` ist keg-only und liegt nicht im
   Suchpfad:

   ```bash
   export JAVA_HOME=$(ls -d /opt/homebrew/Cellar/openjdk@21/*/libexec/openjdk.jdk/Contents/Home | tail -1)
   ```

   Fehlt `keystore.properties`, bricht der Build mit einer Meldung ab, die
   sagt, was fehlt. Bis September 2026 war das eine nackte
   `NullPointerException` in `signReleaseBundle` — falls die je wiederkommt,
   ist die Prüfung in `android/app/build.gradle` verloren gegangen.
4. Das AAB liegt unter
   `android/app/build/outputs/bundle/release/app-release.aab` und geht in der
   Play Console nach Test and release → Testing → **Closed testing** → Create
   new release. Dort muss danach die neue Nummer stehen — das ist die
   Kontrolle, ob wirklich der frische Build hochgeladen wurde. Nicht der
   interne Track: Nur Releases im geschlossenen Test zaehlen fuer den
   Produktionszugriff (siehe unten).

**Nur nötig, wenn sich etwas Natives geändert hat.** Alles unter `app/`,
`lib/` und `components/` ist über die WebView sofort in der App live und
braucht kein Release.

Vor dem ersten Release mit Deep Links muss `ANDROID_CERT_SHA256` gesetzt sein
(siehe oben) — sonst verifiziert Android die Links beim Installieren nicht.

Signierung liest `android/keystore.properties` (gitignored). Diese Datei und
`android/app/fightbase-release.jks` existieren **nur lokal** — ohne sie kein Release-Build.

Play Console: Paketname `io.fightbase.app`, Entwicklerkonto `weinshenrik@gmail.com`
(privates Konto). Aktiv ist der **geschlossene** Test — nicht der interne.
Der Unterschied ist keine Wortklauberei: Nur der geschlossene Test zahlt auf
die Bedingungen ein, die Google vor dem Produktionszugriff stellt.

Produktion steht auf "Inaktiv". Stand 2. November 2026 fordert die Console:

1. ✓ Release im geschlossenen Test veröffentlicht
2. ○ Mindestens **12 Tester** im geschlossenen Test (angemeldet: 2)
3. ○ Den Test mit diesen 12 Testern mindestens **14 Tage** laufen lassen

Die 14 Tage beginnen erst, wenn der zwölfte Tester drin ist. Am Build oder am
AAB liegt es also nicht — wer hier weiterkommen will, braucht Tester, keinen
neuen Release.

## Env-Variablen

```
NEXT_PUBLIC_SUPABASE_URL         Supabase-Projekt-URL
NEXT_PUBLIC_SUPABASE_ANON_KEY    Public anon key
SUPABASE_SERVICE_ROLE_KEY        Nur serverseitig — niemals an den Client
RESEND_API_KEY                   E-Mail-Versand für Event-Erinnerungen
CRON_SECRET                      Schützt die /api/cron/*-Routen und /api/revalidate
BUFFER_API_KEY                   Persönlicher Buffer-API-Schlüssel (Social-Karussell).
                                 Fehlt er, antwortet /api/cron/social mit 503.
SOCIAL_AUTOPUBLISH               "1": Karussell direkt in die Buffer-Warteschlange
                                 statt als Entwurf.
ANDROID_CERT_SHA256              SHA-256 des App-Signaturschlüssels, für die
                                 Deep Links der Android-App. Optional; fehlt
                                 sie, liefert /.well-known/assetlinks.json 404.
```

## Konventionen

- Tailwind mit eigenen Farb-Tokens in `tailwind.config.ts`: `base` `#0C0C0D`,
  `panel` `#151516`, `accent` `#C1272D`, `text` `#EDEAE4`. Keine rohen Hex-Werte im JSX.
- Schriften: Oswald (Headlines), Inter (Fließtext) — über `next/font` in `app/layout.tsx`.
- Dark-Theme only. Es gibt keinen Light-Mode.

### Die Farb-Tokens sind erzwungen, nicht nur empfohlen

`scripts/check-design-tokens.ts` prüft zwei Dinge und **blockiert die CI**, wenn eins
davon bricht:

1. **Kein `[#xxxxxx]` in Tailwind-Klassen** irgendwo unter `app/` oder `components/`.
2. **Jede Textfarbe erreicht auf `base` und `panel` mindestens 4,5:1** (WCAG AA für
   normalen Text). Die Werte liest das Skript aus `tailwind.config.ts`, es hält also
   keine Kopie.

```bash
npx tsx scripts/check-design-tokens.ts
```

Grund für die Prüfung: Zwei Textfarben waren genau so am durchgerechneten Token-System
vorbeigelaufen — `#5A5A5E` mit 2,66:1 und `#4A4A4E` mit 2,07:1, beide als rohe
Hex-Werte im JSX. Jedes Token im System nimmt die Hürde; die rohen Werte taten es nicht.

**Markenfarben fremder Anbieter** (`#4285F4` für Google, `#1877F2` für Facebook,
`#5865F2` für Discord und die übrigen OAuth-Logos) bleiben erlaubt. Sie stehen als
SVG-Attribut in Stringform, nicht in einer Tailwind-Klasse, und fallen deshalb nicht
unter Prüfung 1 — ein Token dafür wäre eine Lüge über ihre Herkunft.

**Wer ein neues Text-Token anlegt, trägt es in `TEXT_TOKENS` im Prüfskript nach.**
Die Liste ist von Hand gepflegt; ein Token, das dort fehlt, wird nicht geprüft.

Rahmenfarben stehen bewusst nicht in dieser Liste: Für sie gilt 4,5:1 nicht.
`borderStrong` (`#3A3A3C`) erreicht auf `panel` nur 1,61:1 und ist trotzdem in Ordnung,
weil die Kartengrenze von der Füllung getragen wird (`panel` gegen `base`) und der
Strich sie nur verstärkt.

## Nicht tun

- **Keine Fotos von echten Kämpfern kopieren oder hotlinken.** UFC/Zuffa setzen ihr
  Urheberrecht aggressiv durch (dokumentierte DMCA-Takedowns auch gegen kleine Kanäle).
  Fighter werden mit der generierten `FighterIllustration` dargestellt.
  Einzige, bewusste Ausnahme: das Social-Karussell (siehe dort) — nicht auf der Website.
- **Kein Astroturfing beim Marketing.** Posts sagen offen, dass Fightbase vom Poster
  gebaut wurde. Mehrere Subreddits haben eigene Selbstwerbungs-Regeln — vor dem Posten
  die Regeln des jeweiligen Subs lesen.
