import { NextResponse } from "next/server";
import { eventHeadline } from "@/lib/events";
import { getEvents } from "@/lib/eventsDb";
import { createCarouselPost, findChannels, uploadImage } from "@/lib/social/buffer";
import { caption } from "@/lib/social/caption";
import { pickSlides, weekRange } from "@/lib/social/pick";
import { fetchPosters } from "@/lib/social/posters";
import { renderCarousel } from "@/lib/social/slides";

export const dynamic = "force-dynamic";
// Poster abrufen und zehn PNGs zeichnen dauert laenger als die Vorgabe.
export const maxDuration = 60;

// Woechentliches Karussell fuer Instagram und TikTok (Spec:
// docs/superpowers/specs/2026-12-04-social-karussell-design.md).
//
// Vorschau ohne Buffer, nur mit CRON_SECRET:
//   curl -H "Authorization: Bearer $CRON_SECRET" ".../api/cron/social?dry=1"
//   curl -H "Authorization: Bearer $CRON_SECRET" ".../api/cron/social?dry=1&slide=0" > title.png
//
// Echter Lauf (Vercel-Cron, montags 07:00 UTC): Bilder zu Buffer hochladen
// und je Kanal (Instagram, TikTok) einen Post anlegen. Ohne
// SOCIAL_AUTOPUBLISH=1 als Entwurf, den Henrik in Buffer freigibt; damit in
// die Warteschlange. Scheitert ein Kanal, wird der andere trotzdem angelegt.
//
// Die Poster der Veranstalter stehen nur in dieser Vorschau hinter dem
// Secret und in Buffer — nie oeffentlich auf fightbase.io.

async function build(now: Date) {
  const events = await getEvents({ fresh: true });
  const range = weekRange(now);
  const slides = pickSlides(events, now);
  // Der ganze Bestand als Vergleich, nicht nur die kommenden: Hat eine Quelle
  // gerade nur ein Event, faellt ihr Standardbild sonst nicht auf.
  const posters = slides.length ? await fetchPosters(slides, events) : new Map();
  return { range, slides, posters };
}

export async function GET(req: Request) {
  const auth = req.headers.get("authorization");
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const dry = url.searchParams.get("dry") === "1";
  if (!dry && !process.env.BUFFER_API_KEY) {
    return NextResponse.json({ error: "buffer_not_configured" }, { status: 503 });
  }

  const { range, slides, posters } = await build(new Date());
  if (!slides.length) return NextResponse.json({ range, skipped: "too_few_events" });

  if (!dry) {
    const publish = process.env.SOCIAL_AUTOPUBLISH === "1";
    try {
      const images = await renderCarousel(slides, posters, range);
      const { organizationId, channels } = await findChannels();
      // Parallel: zehn Uploads nacheinander kosten sonst einen guten Teil der
      // 60 Sekunden. Buffer erlaubt 30 je Minute.
      const assetIds = await Promise.all(
        images.map((png, i) => uploadImage(organizationId, png, `fightbase-${range.from}-${i}.png`))
      );
      const text = caption(slides, range.from, range.to);
      const results = await Promise.all(
        channels.map(async (c) => ({
          service: c.service,
          ...(await createCarouselPost({
            channelId: c.id,
            service: c.service,
            text,
            assetIds,
            title: "This week in combat sports",
            publish,
          })),
        }))
      );
      return NextResponse.json({ range, slides: slides.length, publish, channels: results });
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      console.error("[cron/social]", message);
      return NextResponse.json({ range, error: message }, { status: 502 });
    }
  }

  const slideParam = url.searchParams.get("slide");
  if (slideParam !== null) {
    const images = await renderCarousel(slides, posters, range);
    const png = images[Number(slideParam)];
    if (!png) return NextResponse.json({ error: "no_such_slide", count: images.length }, { status: 404 });
    return new Response(Buffer.from(png), {
      headers: { "Content-Type": "image/png", "Cache-Control": "no-store" },
    });
  }

  return NextResponse.json({
    range,
    slides: slides.map((s) => ({
      id: s.event.id,
      headline: eventHeadline(s.event).headline,
      count: s.count,
      poster: posters.has(s.event.id),
    })),
  });
}
