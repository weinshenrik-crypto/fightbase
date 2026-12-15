import { cache } from "react";
import { jsonLdHtml } from "@/lib/jsonLd";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { supabase } from "@/lib/supabaseClient";
import {
  formatDate,
  daysUntil,
  eventHeadline,
  watchLinks,
  fighterSlug,
  PROMOTION_LINKS,
  venueLocality,
  venueLine,
  sourceHost,
} from "@/lib/events";
import { getEvents, getEventBySlug } from "@/lib/eventsDb";
import { socialMeta } from "@/lib/socialMeta";
import EventTime from "@/components/EventTime";
import { EventCalendarButtons } from "@/components/CalendarButtons";
import RemindMeButton from "@/components/RemindMeButton";
import FighterIllustration from "@/components/FighterIllustration";

// Fighter photos can be added/changed any time, so revalidate frequently
// instead of freezing the page at build time.
export const revalidate = 60;


export async function generateStaticParams() {
  const events = await getEvents();
  return events.map((e) => ({ id: e.id }));
}

// Ein frisch eingetragenes Event steckt weder in generateStaticParams noch in
// der gecachten Liste, die getEvents() liefert — ohne den zweiten Versuch
// antwortet seine Seite bis zur naechsten Revalidierung mit 404. Die
// Einzelabfrage laeuft nur, wenn der Slug in der Liste fehlt, kostet im
// Normalfall also nichts. cache() sorgt dafuer, dass generateMetadata und die
// Seite sich einen Aufruf teilen statt zweimal nachzuschlagen.
const resolveEvent = cache(async (id: string) => {
  const fromList = (await getEvents()).find((e) => e.id === id);
  return fromList ?? (await getEventBySlug(id));
});

export async function generateMetadata(
  props: {
    params: Promise<{ id: string }>;
  }
): Promise<Metadata> {
  const params = await props.params;
  const event = await resolveEvent(params.id);
  if (!event) return {};
  // Bei einem Turnier ist event.main nur die Kategorie ("No-gi divisions").
  // Als Seitentitel — in der Tableiste und im Suchergebnis — muss der
  // Turniername vorne stehen, sonst heissen Dutzende Seiten fast gleich.
  const { headline, sub } = eventHeadline(event);
  const title = sub
    ? `${headline} — ${sub} | Fightbase`
    : `${headline} | Fightbase`;
  // "at <Ort>" nur, wenn es einen gibt — sonst stand hier "on 2026-12-11 . ".
  const where = event.venue ? ` at ${event.venue}` : "";
  const description = `${event.title} (${event.promotion}) on ${event.date}${where}. ${event.note}`;
  return {
    title,
    description,
    alternates: { canonical: `/events/${event.id}` },
    ...socialMeta({ title, description, path: `/events/${event.id}` }),
  };
}

export default async function EventPage(
  props: {
    params: Promise<{ id: string }>;
  }
) {
  const params = await props.params;
  const event = await resolveEvent(params.id);
  if (!event) notFound();

  const photos: Record<
    string,
    { photo_url: string | null; photo_credit: string | null }
  > = {};
  if (event.fighters) {
    const { data } = await supabase
      .from("fighters")
      .select("name, photo_url, photo_credit")
      .in("name", event.fighters);
    for (const f of data ?? []) {
      photos[f.name] = { photo_url: f.photo_url, photo_credit: f.photo_credit };
    }
  }

  const { weekday, day, month } = formatDate(event.date);
  const dLeft = daysUntil(event.date);
  const links = watchLinks(event.broadcaster);

  const locality = venueLocality(event.venue);
  const organizerUrl = PROMOTION_LINKS[event.promotion];
  const head = eventHeadline(event);
  const sourceLabel = event.sourceUrl ? sourceHost(event.sourceUrl) : null;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SportsEvent",
    name: eventHeadline(event).headline,
    startDate: event.date,
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    // Die erzeugte Karte dieses Events statt des allgemeinen Logos — Google
    // zeigt dieses Bild im Suchergebnis und in der Event-Ansicht.
    image: [`https://fightbase.io/events/${event.id}/opengraph-image`],
    // Ohne Austragungsort gar kein location-Feld. Ein Place mit leerem Namen
    // ist ein ungueltiges Event — schlechter als ein fehlendes optionales
    // Feld, denn Google verwirft dann die ganzen Strukturdaten der Seite.
    ...(event.venue
      ? {
          location: {
            "@type": "Place",
            name: event.venue,
            ...(locality
              ? { address: { "@type": "PostalAddress", addressLocality: locality } }
              : {}),
          },
        }
      : {}),
    organizer: {
      "@type": "Organization",
      name: event.promotion,
      ...(organizerUrl ? { url: organizerUrl } : {}),
    },
    description: event.note,
    ...(event.fighters
      ? {
          competitor: event.fighters.map((name) => ({
            "@type": "Person",
            name,
          })),
        }
      : {}),
  };

  return (
    <div className="max-w-[480px] md:max-w-2xl mx-auto min-h-screen px-5 py-10 font-body text-text">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdHtml(jsonLd) }}
      />
      <Link href="/" className="text-[13px] text-accentText">
        ← Back to Fightbase
      </Link>

      {/* flex-wrap: Auf einem schmalen Display quetschte diese Zeile vier
          Angaben in vier Spalten, von denen jede umbrach ("MUAY / THAI",
          "18:30 GMT+7 · 13:30 your / time"). Umbrechen darf sie als Ganzes. */}
      <div className="mt-6 mb-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-dim">
        <span className="text-accentText font-semibold uppercase tracking-wide">
          {event.sport}
        </span>
        <span>
          {weekday} {day} {month}
        </span>
        {event.startsAt && (
          <EventTime startsAt={event.startsAt} timezone={event.timezone} />
        )}
        <span>
          {dLeft === 0 ? "today" : dLeft > 0 ? `in ${dLeft} days` : "past"}
        </span>
      </div>

      {event.fighters && (
        <div className="flex items-center justify-center gap-6 my-6">
          <Link
            href={`/fighters/${fighterSlug(event.fighters[0])}`}
            className="flex flex-col items-center gap-2"
          >
            <FighterIllustration
              name={event.fighters[0]}
              size={72}
              photoUrl={photos[event.fighters[0]]?.photo_url}
            />
            <span className="text-[14px] text-text font-medium">
              {event.fighters[0]}
            </span>
          </Link>
          <span className="text-[13px] text-dim font-semibold">VS</span>
          <Link
            href={`/fighters/${fighterSlug(event.fighters[1])}`}
            className="flex flex-col items-center gap-2"
          >
            <FighterIllustration
              name={event.fighters[1]}
              size={72}
              photoUrl={photos[event.fighters[1]]?.photo_url}
            />
            <span className="text-[14px] text-text font-medium">
              {event.fighters[1]}
            </span>
          </Link>
        </div>
      )}
      {event.fighters &&
        (photos[event.fighters[0]]?.photo_credit ||
          photos[event.fighters[1]]?.photo_credit) && (
          <p className="text-[10px] text-dim text-center mb-4">
            {[event.fighters[0], event.fighters[1]]
              .map((n) => photos[n]?.photo_credit)
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}

      <h1 className="font-display font-bold text-[26px] text-text mb-1">
        {head.headline}
      </h1>
      {/* Die Promotion verlinkt auf die Organisation selbst.
          Vorher trug diese Seite ueberhaupt keinen Link nach aussen: Bei einem
          ONE-Event stand "onefc.com" nur als Wort im Beschreibungstext, ohne
          dass man hinkam. */}
      <p className="text-[15px] text-muted mb-1">
        {head.sub ? `${head.sub} · ` : ""}
        {organizerUrl ? (
          <a
            href={organizerUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-accentText"
          >
            {event.promotion} ↗
          </a>
        ) : (
          event.promotion
        )}
      </p>
      <p className="text-[13px] text-faint mb-1">
        {venueLine(event.venue, event.broadcaster)}
      </p>

      {/* Der Beleg. Steht bei jedem importierten Termin in der Datenbank
          (source_url) und wurde bisher nirgends angezeigt — obwohl genau das
          der Unterschied zu einem Kalender ist, dem man glauben muss. */}
      {sourceLabel && event.sourceUrl ? (
        <p className="text-[12px] text-dim mb-5">
          <a
            href={event.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-accentText"
          >
            Check this date at {sourceLabel} ↗
          </a>
        </p>
      ) : (
        <div className="mb-5" />
      )}

      {event.note && (
        <p className="text-[14px] text-muted leading-relaxed mb-5">
          {event.note}
        </p>
      )}

      {event.undercard && event.undercard.length > 0 && (
        <div className="mb-5">
          <h2 className="text-[13px] font-semibold text-text mb-1.5">
            Fight card
          </h2>
          {event.undercard.map((fight, i) => (
            <p key={i} className="text-[13px] text-muted">
              Pre Card {i + 1}: {fight}
            </p>
          ))}
        </div>
      )}

      <RemindMeButton eventId={event.id} daysLeft={dLeft} />

      {dLeft >= 0 && (
        <div className="mb-3">
          <EventCalendarButtons event={event} />
        </div>
      )}

      {links.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-8">
          {links.map((l) =>
            l.url ? (
              <a
                key={l.label}
                href={l.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[13px] font-medium px-3.5 py-2 rounded-md bg-accent text-white"
              >
                Watch on {l.label} ↗
              </a>
            ) : (
              <span
                key={l.label}
                className="text-[13px] px-3.5 py-2 rounded-md border border-borderStrong text-faint"
              >
                {l.label}
              </span>
            )
          )}
        </div>
      )}

      <Link href="/" className="text-[13px] text-accentText">
        See all upcoming combat sports events →
      </Link>
    </div>
  );
}
