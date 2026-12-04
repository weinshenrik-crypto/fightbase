import { NextResponse } from "next/server";
import { eventHeadline } from "@/lib/events";
import { getEvents } from "@/lib/eventsDb";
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
// Die Poster der Veranstalter stehen nur in dieser Vorschau hinter dem
// Secret und in Buffer — nie oeffentlich auf fightbase.io.

async function build(now: Date) {
  const events = await getEvents({ fresh: true });
  const range = weekRange(now);
  const slides = pickSlides(events, now);
  const posters = slides.length ? await fetchPosters(slides, events.filter((e) => e.date >= range.from)) : new Map();
  return { range, slides, posters };
}

export async function GET(req: Request) {
  const auth = req.headers.get("authorization");
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  if (url.searchParams.get("dry") !== "1") {
    return NextResponse.json({ error: "not_implemented" }, { status: 400 });
  }

  const { range, slides, posters } = await build(new Date());
  if (!slides.length) return NextResponse.json({ range, skipped: "too_few_events" });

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
