import Link from "next/link";
import { FeedCalendarButtons } from "@/components/CalendarButtons";
import { jsonLdHtml } from "@/lib/jsonLd";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import {
  PROMOTION_LINKS,
  promotionSlug,
  promotionBySlug,
  promotionsWithPage,
  formatDate,
  sortForCalendar,
  daysUntil,
  eventHeadline,
} from "@/lib/events";
import { getEvents } from "@/lib/eventsDb";
import { PROMOTION_GUIDES } from "@/lib/promotionGuides";
import { socialMeta } from "@/lib/socialMeta";
import { promotionDescription, promotionTitle } from "@/lib/seoMeta";

// Muss ein Literal sein — Next.js liest diesen Wert statisch aus und
// erkennt keine importierten Bezeichner. Entspricht EVENTS_REVALIDATE.
export const revalidate = 3600;

export async function generateStaticParams() {
  const events = await getEvents();
  return promotionsWithPage(events).map((p) => ({ promotion: promotionSlug(p) }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ promotion: string }>;
}): Promise<Metadata> {
  const { promotion: slug } = await params;
  const events = await getEvents();
  const promotion = promotionBySlug(events, slug);
  if (!promotion || !promotionsWithPage(events).includes(promotion)) return {};
  // Jahreszahl im Titel, naechstes Event in der Beschreibung — lib/seoMeta.ts.
  // Die Seite wird stuendlich neu gebaut (revalidate), "jetzt" bleibt also aktuell.
  const now = new Date();
  const title = promotionTitle(promotion, events, now);
  const description = promotionDescription(promotion, events, now);
  return {
    title,
    description,
    alternates: { canonical: `/promotion/${slug}` },
    ...socialMeta({ title, description, path: `/promotion/${slug}` }),
  };
}

export default async function PromotionPage({
  params,
}: {
  params: Promise<{ promotion: string }>;
}) {
  const { promotion: slug } = await params;
  const allEvents = await getEvents();
  const promotion = promotionBySlug(allEvents, slug);
  if (!promotion || !promotionsWithPage(allEvents).includes(promotion)) notFound();

  const events = sortForCalendar(
    allEvents.filter((e) => e.promotion === promotion)
  );
  const officialUrl = PROMOTION_LINKS[promotion];
  const guide = PROMOTION_GUIDES[promotion];
  const otherPromotions = promotionsWithPage(allEvents).filter(
    (p) => p !== promotion
  );

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: `${promotion} Schedule`,
    description: `Every upcoming ${promotion} event tracked on Fightbase.`,
    url: `https://fightbase.io/promotion/${promotionSlug(promotion)}`,
    ...(events.length > 0
      ? {
          mainEntity: {
            "@type": "ItemList",
            itemListElement: events.map((e, i) => ({
              "@type": "ListItem",
              position: i + 1,
              url: `https://fightbase.io/events/${e.id}`,
            })),
          },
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

      <h1 className="font-display font-bold text-[26px] text-text mt-6 mb-2">
        {promotion} Schedule
      </h1>
      <p className="text-[14px] text-muted leading-relaxed mb-2">
        Every upcoming {promotion} event tracked on Fightbase — dates, fight
        cards and where to watch.
      </p>
      {guide && (
        <p className="text-[14px] text-muted leading-relaxed mb-3">
          {guide.lede}
        </p>
      )}
      {officialUrl && (
        <a
          href={officialUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[13px] text-accentText inline-block mb-5"
        >
          {promotion} official site ↗
        </a>
      )}

      <div className="mb-8">
        <FeedCalendarButtons feedPath={`/api/calendar/promotion/${promotionSlug(promotion)}.ics`} />
      </div>

      <div className="flex flex-col gap-3">
        {events.length === 0 && (
          <p className="text-[13px] text-dim">
            No upcoming {promotion} events listed right now — check back
            soon.
          </p>
        )}
        {events.map((e) => {
          const { weekday, day, month } = formatDate(e.date);
          const { headline, sub } = eventHeadline(e);
          return (
            <Link
              key={e.id}
              href={`/events/${e.id}`}
              className="flex gap-3 border border-border bg-panel rounded-[10px] p-3.5 hover:border-accent transition-colors"
            >
              <div className="w-11 shrink-0 text-center">
                <div className="text-[10px] text-dim uppercase">
                  {weekday}
                </div>
                <div className="font-display font-semibold text-[20px] leading-none text-text">
                  {day}
                </div>
                <div className="text-[10px] text-dim">{month}</div>
              </div>
              <div>
                <p className="text-[14px] font-semibold text-text">
                  {headline}
                </p>
                <p className="text-[12px] text-faint">
                  {sub ? `${sub} · ` : ""}in {daysUntil(e.date)} days
                </p>
              </div>
            </Link>
          );
        })}
      </div>

      <Link href="/" className="text-[13px] text-accentText block my-8">
        See all combat sports events →
      </Link>

      {guide && (
        <section className="border-t border-border pt-6 mb-8">
          <h2 className="font-display font-bold text-[19px] text-text mb-5">
            About {promotion}
          </h2>
          <div className="flex flex-col gap-5">
            {guide.sections.map((section) => (
              <div key={section.heading}>
                <h3 className="font-display font-semibold text-[15px] text-text mb-1.5">
                  {section.heading}
                </h3>
                <p className="text-[13.5px] text-muted leading-relaxed">
                  {section.body}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {otherPromotions.length > 0 && (
        <div className="border-t border-border pt-5">
          <p className="text-[11px] font-semibold text-dim uppercase tracking-wide mb-2">
            Other promotions
          </p>
          <div className="flex gap-2 flex-wrap">
            {otherPromotions.map((p) => (
              <Link
                key={p}
                href={`/promotion/${promotionSlug(p)}`}
                className="text-[12px] px-2.5 py-1 rounded-md border border-borderStrong text-faint hover:border-accent hover:text-text transition-colors"
              >
                {p}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
