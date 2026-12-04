/** @type {import('next').NextConfig} */
const nextConfig = {
  // Verrät sonst per Header, dass hier Next.js läuft — kostenlose Vorarbeit
  // für jeden, der nach Framework-spezifischen Lücken scannt.
  poweredByHeader: false,

  // ffmpeg-static liefert den Pfad seiner Binaerdatei per __dirname. Gebuendelt
  // zeigte der ins .next-Verzeichnis, wo keine Datei liegt — also nicht
  // buendeln, und die Datei unten ausdruecklich ins Deployment nehmen.
  serverExternalPackages: ["ffmpeg-static"],

  // Die Schriftdateien fuer die Event-Vorschaubilder.
  //
  // app/events/[id]/opengraph-image.tsx liest Oswald mit readFile() zur
  // Laufzeit. Next verfolgt nur, was importiert wird — ein Dateipfad als
  // String faellt durch. Ohne diesen Eintrag liegt assets/fonts/ nicht im
  // Deployment, und die Route bricht auf Vercel mit ENOENT ab, waehrend sie
  // lokal laeuft.
  outputFileTracingIncludes: (() => {
    // Jede Route, die eine Vorschaukarte zeichnet, braucht die Schriften und
    // die Silhouette. Die Pfade stehen in lib/ogCard.tsx als String, und was
    // Next nicht als Import sieht, verfolgt es nicht — ohne diese Eintraege
    // bricht die Route auf Vercel mit ENOENT ab, waehrend sie lokal laeuft.
    const files = ["./assets/fonts/**", "./assets/fighter-silhouette.png"];
    return Object.fromEntries(
      [
        "/opengraph-image",
        "/about/opengraph-image",
        "/beta/opengraph-image",
        "/events/[id]/opengraph-image",
        "/sport/[sport]/opengraph-image",
        "/promotion/[promotion]/opengraph-image",
        "/fighters/[slug]/opengraph-image",
        "/api/social/weekend",
        // Das woechentliche Social-Karussell zeichnet mit denselben Dateien.
        "/api/cron/social",
      ]
        .map((route) => [route, files])
        // Die Social-Karte eines Events liest zusaetzlich die Fighter-Fotos
        // von der Platte (lib/socialCard.tsx).
        .concat([["/api/social/event/[slug]", [...files, "./public/fighters/**"]]])
        // Das Karussell baut zusaetzlich den YouTube-Short (lib/social/video.ts).
        .map(([route, list]) =>
          route === "/api/cron/social" ? [route, [...list, "./node_modules/ffmpeg-static/ffmpeg"]] : [route, list]
        )
    );
  })(),

  // Vercel setzt HSTS bereits selbst, der Rest fehlte.
  // Bewusst ohne Content-Security-Policy: Next.js injiziert Inline-Skripte für
  // die Hydration, eine CSP bräuchte also Nonces per Middleware. Das ist ein
  // eigener Umbau mit echtem Risiko, die Seite kaputtzumachen — die Header
  // hier wirken sofort und können nichts brechen.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Verhindert, dass der Browser Dateitypen errät und z.B. einen
          // hochgeladenen Text als Skript ausführt.
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Kein Fremd-Einbetten in iframes (Clickjacking). Die Android-App
          // ist davon nicht betroffen: eine WebView ist kein iframe.
          { key: "X-Frame-Options", value: "DENY" },
          // Beim Klick auf einen externen Link nur die Domain mitgeben,
          // nicht die volle URL.
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Die Seite braucht nichts davon.
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
          },
        ],
      },
    ];
  },

  async rewrites() {
    return [
      // Android erwartet die Digital Asset Links genau unter diesem Pfad. Die
      // Antwort baut app/api/assetlinks/route.ts aus ANDROID_CERT_SHA256 —
      // eine Datei in public/ haette bedeutet, einen Fingerabdruck zu
      // erfinden oder einen Debug-Wert dauerhaft einzuchecken.
      {
        source: "/.well-known/assetlinks.json",
        destination: "/api/assetlinks",
      },
    ];
  },

  async redirects() {
    return [
      // Die IJF stand früher unter zwei Promotion-Namen in der Datenbank
      // ("IJF" und "IJF Judo Grand Slam"), was den Kalender desselben
      // Verbands auf zwei dünne Seiten aufgeteilt hat. Seit der
      // Zusammenlegung existiert nur noch /promotion/ijf — die alte URL war
      // aber live und indexierbar, also bleibt sie als Weiterleitung.
      {
        source: "/promotion/ijf-judo-grand-slam",
        destination: "/promotion/ijf",
        permanent: true,
      },
      // Gleicher Fall wie die IJF: "WKF Karate 1" ist der Name der Turnierserie,
      // nicht des Verbands. Der World Cup ist ein WKF-Event ausserhalb dieser
      // Serie und haette sonst ein zweites Promotion-Label gebraucht.
      {
        source: "/promotion/wkf-karate-1",
        destination: "/promotion/wkf",
        permanent: true,
      },
      // Und derselbe Fall ein drittes Mal: "ONE" (so schreibt es der Import)
      // und "ONE Championship" (so wurde es von Hand eingetragen) standen als
      // zwei Promotions nebeneinander. Zusammengelegt in
      // supabase/migration-one-promotion.sql.
      {
        source: "/promotion/one-championship",
        destination: "/promotion/one",
        permanent: true,
      },
    ];
  },
};
module.exports = nextConfig;
