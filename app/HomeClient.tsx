"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { jsonLdHtml } from "@/lib/jsonLd";
import { useStoredLang, setStoredLang } from "@/lib/clientStore";
import Image from "next/image";
import Link from "next/link";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabaseClient";
import { applyPendingReminder } from "@/lib/pendingReminder";

import {
  SPORTS,
  formatDate,
  daysUntil,
  eventHeadline,
  groupByDay,
  watchLinks,
  fighterSlug,
  sportSlug,
  promotionSlug,
  promotionsWithPage,
  allFighterNames,
  upcomingFightsFor,
  sortForCalendar,
  venueTime,
  venueLine,
  type FightEvent,
} from "@/lib/events";
import FighterIllustration from "@/components/FighterIllustration";
import EventTime from "@/components/EventTime";
import { EventCalendarButtons, FavoritesCalendar } from "@/components/CalendarButtons";
import ConfirmEmailPending from "@/components/ConfirmEmailPending";

function FighterAvatar({
  name,
  photoUrl,
  onClick,
}: {
  name: string;
  photoUrl?: string | null;
  onClick: () => void;
}) {
  return (
    <button
      onClick={(ev) => {
        ev.stopPropagation();
        onClick();
      }}
      className="flex flex-col items-center gap-1 w-16"
    >
      <FighterIllustration name={name} size={44} photoUrl={photoUrl} />
      <span className="text-[11px] text-muted text-center leading-tight">
        {name}
      </span>
    </button>
  );
}

type FighterRow = {
  name: string;
  slug?: string | null;
  nickname: string | null;
  sport: string | null;
  record: string | null;
  bio: string | null;
  career: string | null;
  photo_url: string | null;
  photo_credit?: string | null;
  claimed_by?: string | null;
};

function FighterModal({
  name,
  canEdit,
  isFav,
  onToggleFav,
  onClose,
  onSaved,
  L,
}: {
  name: string;
  canEdit: boolean;
  isFav: boolean;
  onToggleFav?: () => void;
  onClose: () => void;
  onSaved?: (fighter: FighterRow) => void;
  L: Strings;
}) {
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fighter, setFighter] = useState<FighterRow>({
    name,
    nickname: "",
    sport: "",
    record: "",
    bio: "",
    career: "",
    photo_url: "",
  });

  useEffect(() => {
    let cancelled = false;
    supabase
      .from("fighters")
      .select("*")
      .eq("name", name)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        if (data) setFighter(data as FighterRow);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [name]);

  async function handleSave() {
    setSaving(true);
    const { data: userData } = await supabase.auth.getUser();
    const updated = { ...fighter, name, updated_by: userData.user?.id };
    await supabase
      .from("fighters")
      .upsert(updated, { onConflict: "name" });
    setSaving(false);
    setEditing(false);
    onSaved?.(updated);
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-black/70 flex items-end md:items-center justify-center z-50 p-0 md:p-5"
    >
      <div
        onClick={(ev) => ev.stopPropagation()}
        className="bg-panel border border-border rounded-t-2xl md:rounded-2xl w-full md:max-w-md max-h-[85vh] overflow-y-auto p-5"
      >
        <div className="flex justify-between items-start mb-3">
          <div className="flex items-center gap-3">
            <FighterIllustration
              name={name}
              size={48}
              photoUrl={fighter.photo_url}
            />
            <h3 className="font-display font-semibold text-[20px] text-text">
              {name}
            </h3>
            {onToggleFav && (
              <button
                onClick={onToggleFav}
                className={`text-[17px] leading-none ${
                  isFav ? "text-accentText" : "text-dim"
                }`}
                aria-label="Favorite this fighter"
              >
                {isFav ? "★" : "☆"}
              </button>
            )}
          </div>
          <button onClick={onClose} className="text-dim text-[20px] leading-none">
            ×
          </button>
        </div>

        {loading ? (
          <p className="text-[13px] text-dim">{L.loading}</p>
        ) : editing ? (
          <div className="flex flex-col gap-2.5">
            <input
              aria-label={L.nicknamePlaceholder}
              placeholder={L.nicknamePlaceholder}
              value={fighter.nickname ?? ""}
              onChange={(e) =>
                setFighter({ ...fighter, nickname: e.target.value })
              }
              className="bg-black/30 border border-border rounded-md px-3 py-2 text-[13px] text-text placeholder:text-dim outline-none focus:border-accent"
            />
            <input
              aria-label={L.sportPlaceholder}
              placeholder={L.sportPlaceholder}
              value={fighter.sport ?? ""}
              onChange={(e) =>
                setFighter({ ...fighter, sport: e.target.value })
              }
              className="bg-black/30 border border-border rounded-md px-3 py-2 text-[13px] text-text placeholder:text-dim outline-none focus:border-accent"
            />
            <input
              aria-label={L.recordPlaceholder}
              placeholder={L.recordPlaceholder}
              value={fighter.record ?? ""}
              onChange={(e) =>
                setFighter({ ...fighter, record: e.target.value })
              }
              className="bg-black/30 border border-border rounded-md px-3 py-2 text-[13px] text-text placeholder:text-dim outline-none focus:border-accent"
            />
            <input
              aria-label={L.photoUrlPlaceholder}
              placeholder={L.photoUrlPlaceholder}
              value={fighter.photo_url ?? ""}
              onChange={(e) =>
                setFighter({ ...fighter, photo_url: e.target.value })
              }
              className="bg-black/30 border border-border rounded-md px-3 py-2 text-[13px] text-text placeholder:text-dim outline-none focus:border-accent"
            />
            <textarea
              aria-label={L.bioPlaceholder}
              placeholder={L.bioPlaceholder}
              rows={3}
              value={fighter.bio ?? ""}
              onChange={(e) => setFighter({ ...fighter, bio: e.target.value })}
              className="bg-black/30 border border-border rounded-md px-3 py-2 text-[13px] text-text placeholder:text-dim outline-none focus:border-accent resize-none"
            />
            <textarea
              aria-label={L.careerPlaceholder}
              placeholder={L.careerPlaceholder}
              rows={4}
              value={fighter.career ?? ""}
              onChange={(e) =>
                setFighter({ ...fighter, career: e.target.value })
              }
              className="bg-black/30 border border-border rounded-md px-3 py-2 text-[13px] text-text placeholder:text-dim outline-none focus:border-accent resize-none"
            />
            <div className="flex gap-2 mt-1">
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex-1 bg-accent text-white text-[13px] font-semibold rounded-md py-2 disabled:opacity-50"
              >
                {saving ? L.saving : L.save}
              </button>
              <button
                onClick={() => setEditing(false)}
                className="text-[13px] text-dim px-3"
              >
                {L.cancel}
              </button>
            </div>
          </div>
        ) : (
          <div>
            {fighter.nickname && (
              <p className="text-[13px] text-accentText mb-1">
                &quot;{fighter.nickname}&quot;
              </p>
            )}
            {fighter.sport && (
              <p className="text-[12px] text-faint mb-0.5">{fighter.sport}</p>
            )}
            {fighter.record && (
              <p className="text-[12px] text-faint mb-3">
                {L.recordPlaceholder.split(" (")[0]}: {fighter.record}
              </p>
            )}
            {fighter.bio ? (
              <p className="text-[13px] text-muted leading-relaxed mb-3 whitespace-pre-wrap">
                {fighter.bio}
              </p>
            ) : (
              <p className="text-[13px] text-dim mb-3">
                {L.noProfileYet} {name}.
              </p>
            )}
            {fighter.career && (
              <>
                <h4 className="text-[12px] font-semibold text-text mb-1">
                  {L.career}
                </h4>
                <p className="text-[13px] text-muted leading-relaxed whitespace-pre-wrap">
                  {fighter.career}
                </p>
              </>
            )}
            {fighter.photo_url && fighter.photo_credit && (
              <p className="text-[10px] text-dim mt-3">
                {fighter.photo_credit}
              </p>
            )}
            <Link
              href={`/fighters/${fighterSlug(name)}`}
              className="text-[13px] text-dim underline block mt-4"
            >
              View full profile page ↗
            </Link>
            {canEdit && (
              <button
                onClick={() => setEditing(true)}
                className="text-[13px] text-accentText mt-2"
              >
                {fighter.bio ? L.editProfile : L.addProfile}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Tagesueberschrift der Zeitleiste.
 *
 * Vorher trug jede Karte ihren eigenen Datumsblock. Am 17.10. stehen neun
 * Turniere an — derselbe Tag stand dadurch neunmal untereinander, "in 33 days"
 * ebenfalls. Beides gehoert einmal an den Anfang des Tages.
 *
 * Der Strich laeuft nach rechts bis zum Rand aus. Er ist das einzige Element,
 * das die Kartenbreite bewusst durchbricht, und macht aus der Liste eine
 * Zeitleiste statt einer Kartensammlung.
 */
function DayHeading({
  date,
  count,
  open,
  onToggle,
  L,
  stickyTopClass = "top-[77px]",
}: {
  date: string;
  count: number;
  open: boolean;
  onToggle: () => void;
  L: Strings;
  stickyTopClass?: string;
}) {
  const { weekday, day, monthLong } = formatDate(date);
  const dLeft = daysUntil(date);
  const soon = dLeft >= 0 && dLeft <= 2;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-label={`${weekday} ${day} ${monthLong} — ${open ? L.hideDay : L.showDay}`}
      className={`sticky ${stickyTopClass} z-10 bg-base w-full flex items-baseline gap-2 min-[360px]:gap-3 py-3 text-left group`}
    >
      <span
        aria-hidden
        className={`text-[10px] text-dim shrink-0 transition-transform ${
          open ? "rotate-90" : ""
        }`}
      >
        ▶
      </span>
      <h2 className="font-display font-semibold text-[15px] uppercase tracking-[0.09em] text-text whitespace-nowrap group-hover:text-accentText transition-colors duration-150 motion-reduce:transition-none">
        {weekday} {day} {monthLong}
      </h2>
      {/* Unter 360px faellt diese Angabe weg. Datum und Anzahl sind beide
          whitespace-nowrap, die Trennlinie gibt schon auf null nach — auf
          Deutsch war die Zeile bei 320px trotzdem 336px breit, und die Seite
          liess sich seitlich schieben. Gekuerzt statt versteckt sah schlechter
          aus ("in 11 Tage…", "vergang…"). Ab 360px aendert sich nichts: gleicher
          Abstand, gleicher Text. truncate bleibt als Netz fuer laengere
          Uebersetzungen. */}
      <span
        className={`text-[12px] whitespace-nowrap min-w-0 truncate max-[359px]:hidden ${
          soon ? "text-accentText font-semibold" : "text-dim"
        }`}
      >
        {dLeft === 0
          ? L.today
          : dLeft > 0
          ? inDays(dLeft, L)
          : L.past}
      </span>
      <span aria-hidden className="flex-1 h-px bg-border" />
      <span className="text-[12px] text-faint whitespace-nowrap tabular-nums shrink-0">
        {count} {count === 1 ? L.eventOne : L.eventMany}
      </span>
    </button>
  );
}

function EventCard({
  e,
  isFav,
  isEventFav,
  onToggleEventFav,
  isOpen,
  onToggle,
  onSelectFighter,
  fightersData,
  results,
  showDate = true,
  L,
}: {
  e: FightEvent;
  isFav: boolean;
  isEventFav: boolean;
  onToggleEventFav?: () => void;
  isOpen: boolean;
  onToggle: () => void;
  onSelectFighter: (name: string) => void;
  fightersData: Record<string, FighterRow>;
  /** Kampfergebnisse, sofern das Event gelaufen und ausgewertet ist. */
  results?: ResultRow[];
  /**
   * Eigener Datumsblock links neben der Karte. Aus, wo eine Tagesueberschrift
   * darueber steht — dort waere er die neunte Wiederholung desselben Datums.
   */
  showDate?: boolean;
  L: Strings;
}) {
  const { weekday, day, month } = formatDate(e.date);
  const dLeft = daysUntil(e.date);
  const { headline, sub } = eventHeadline(e);
  // Rot markiert, was zeitlich draengt — nicht jede Zeile. Vorher trug jede
  // Karte ihre Sportart in Akzentrot; auf einer Liste aus 30 Karten war Rot
  // damit die haeufigste Farbe und hob nichts mehr hervor.
  const soon = dLeft >= 0 && dLeft <= 2;
  const links = watchLinks(e.broadcaster);
  const startTime = e.startsAt
    ? venueTime(e.startsAt, e.timezone)
    : null;

  // h-full statt flex-1, wo kein Datumsblock daneben steht: Die Karte ist dann
  // direktes Rasterkind und soll wie vorher auf die Hoehe der hoechsten Karte
  // ihrer Reihe gehen. Eine Kampfkarte mit zwei Kaempferbildern ist deutlich
  // hoeher als eine Turnierkarte; ohne das steht die Reihe ungleich hoch da.
  return (
    <div className={showDate ? "flex gap-3.5" : "h-full"}>
      {showDate && (
      <div className="w-12 shrink-0 text-center pt-1">
        <div className="text-[11px] text-dim uppercase">{weekday}</div>
        <div className="font-display font-semibold text-[26px] leading-none text-text">
          {day}
        </div>
        <div className="text-[11px] text-dim">{month}</div>
        {startTime && (
          <div className="text-[10px] text-faint mt-0.5 tabular-nums">
            {startTime}
          </div>
        )}
      </div>
      )}
      <div
        onClick={onToggle}
        className={`relative overflow-hidden rounded-[10px] border p-3.5 px-4 cursor-pointer ${
          showDate ? "flex-1" : "h-full"
        } ${isFav ? "border-borderFav bg-panelFav" : "border-border bg-panel"}`}
      >
        {/* Die Sportart als Schriftzug im Karteninneren.
            Nur 16 der 164 Events haben eine angekuendigte Paarung und damit
            zwei Figuren — alle anderen Karten waren reiner Text auf Schwarz.
            Derselbe Griff wie auf den Teilen-Karten (lib/ogCard.tsx): Die
            Sportart gibt jeder Karte ein Gesicht und behauptet nichts, was
            nicht stimmt.

            aria-hidden, weil die Sportart direkt darueber schon als Text
            steht — ein Screenreader wuerde sie sonst zweimal vorlesen. */}
        {/* Eine Groesse fuer alle Sportarten, bemessen an der engsten Karte.
            Eine Groesse je Wortlaenge sah uneinheitlich aus — "MMA" riesig,
            "Kickboxing" klein.

            Im Browser gemessen statt geschaetzt: Die schmalste Karte ist
            292px breit (vierspaltig ab 1280px Viewport). Das laengste Wort
            ist "KICKBOXING" und misst bei 52px 253px — bleibt also auch dort
            vollstaendig sichtbar, mit Luft nach links. Bei 56px waeren es
            272px und es stiesse an den Rand. */}
        <span
          aria-hidden
          className="pointer-events-none select-none absolute right-3 bottom-1 font-display font-bold uppercase leading-none tracking-tight text-text opacity-[0.06] text-[52px] whitespace-nowrap"
        >
          {e.sport}
        </span>

        <div className="relative flex justify-between items-center mb-1.5">
          <span className="text-[11px] font-semibold text-muted uppercase tracking-[0.08em]">
            {e.sport}
            {!showDate && e.startsAt && (
              <>
                {" \u00b7 "}
                <EventTime
                  startsAt={e.startsAt}
                  timezone={e.timezone}
                  className="text-faint normal-case tracking-normal font-normal tabular-nums"
                />
              </>
            )}
          </span>
          <div className="flex items-center gap-2">
            {showDate && (
            <span
              className={`text-[11px] ${
                soon ? "text-accentText font-semibold" : "text-dim"
              }`}
            >
              {dLeft === 0
                ? L.today
                : dLeft > 0
                ? inDays(dLeft, L)
                : L.past}
            </span>
            )}
            {onToggleEventFav && (
              <button
                onClick={(ev) => {
                  ev.stopPropagation();
                  onToggleEventFav();
                }}
                className={`text-[13px] leading-none ${
                  isEventFav ? "text-accentText" : "text-dim"
                }`}
                aria-label="Favorite this event"
              >
                {isEventFav ? "★" : "☆"}
              </button>
            )}
          </div>
        </div>

        {e.fighters && (
          <div className="relative flex items-center justify-between mb-2 px-1">
            <FighterAvatar
              name={e.fighters[0]}
              photoUrl={fightersData[e.fighters[0]]?.photo_url}
              onClick={() => onSelectFighter(e.fighters![0])}
            />
            <span className="text-[11px] text-dim font-semibold">VS</span>
            <FighterAvatar
              name={e.fighters[1]}
              photoUrl={fightersData[e.fighters[1]]?.photo_url}
              onClick={() => onSelectFighter(e.fighters![1])}
            />
          </div>
        )}

        {/* Der Titel ist ein echter Link, nicht nur klickbare Flaeche. Zwei
            Gruende: Die Startseite gibt damit ueberhaupt erst interne Links an
            die Eventseiten weiter — vorher war die Karte ein div mit onClick,
            und Google fand von hier aus keinen einzigen /events/-Pfad. Und ein
            <a> ist fokussierbar und mit Enter ausloesbar, waehrend die Karte
            selbst per Tastatur unerreichbar bleibt.
            stopPropagation, damit ein Klick auf den Titel navigiert statt
            zusaetzlich die Karte aufzuklappen. */}
        <h2 className="relative font-display font-semibold text-[18px] leading-tight mb-1">
          <Link
            href={`/events/${e.id}`}
            onClick={(ev) => ev.stopPropagation()}
            className="text-text hover:text-accentText focus-visible:text-accentText transition-colors"
          >
            {headline}
          </Link>
        </h2>
        <p className="relative text-[13px] text-muted mb-0.5">
          {sub ? `${sub} · ${e.promotion}` : e.promotion}
        </p>
        <p className="relative text-[12px] text-faint mb-1.5">
          {venueLine(e.venue, e.broadcaster)}
        </p>

        {isOpen && (
          <div onClick={(ev) => ev.stopPropagation()} className="cursor-auto">
            {e.note && (
              <p className="text-[12px] text-dim leading-relaxed mb-2">
                {e.note}
              </p>
            )}
            {results && results.length > 0 && (
              <ol className="flex flex-col gap-2 mb-2.5">
                {results.map((b) => (
                  <li key={b.id} className="border-l-2 border-border pl-2.5">
                    {b.position === 1 && (
                      <p className="text-[10px] uppercase tracking-wide text-accentText">
                        {L.mainEvent}
                      </p>
                    )}
                    <p className="text-[12px] text-text">{b.bout}</p>
                    <p className="text-[12px] text-muted">
                      {b.winner ? (
                        <>
                          <span className="font-semibold">{b.winner}</span>
                          {b.method ? ` — ${b.method}` : ""}
                        </>
                      ) : (
                        b.method ?? L.resultDraw
                      )}
                      {b.round ? `, R${b.round}` : ""}
                      {b.end_time ? ` ${b.end_time}` : ""}
                    </p>
                  </li>
                ))}
              </ol>
            )}
            {e.undercard && e.undercard.length > 0 && (
              <div className="mb-2">
                {e.undercard.map((fight, i) => (
                  <p key={i} className="text-[12px] text-muted">
                    Pre Card {i + 1}: {fight}
                  </p>
                ))}
              </div>
            )}
            {links.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1 border-t border-borderStrong mt-1.5">
                {links.map((l) =>
                  l.url ? (
                    <a
                      key={l.label}
                      href={l.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[12px] font-medium px-2.5 py-1 rounded-md bg-accent text-white"
                    >
                      {L.watchOn} {l.label} ↗
                    </a>
                  ) : (
                    <span
                      key={l.label}
                      className="text-[12px] px-2.5 py-1 rounded-md border border-borderStrong text-faint"
                    >
                      {l.label}
                    </span>
                  )
                )}
              </div>
            )}
            {daysUntil(e.date) >= 0 && (
              <div className="mt-2">
                <EventCalendarButtons event={e} compact />
              </div>
            )}
            <Link
              href={`/events/${e.id}`}
              className="text-[11px] text-dim underline block mt-2"
            >
              Permalink ↗
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

const FAQ = [
  {
    q: "What is the best way to keep track of upcoming combat sports events?",
    a: "Fightbase is a free, independent calendar that lists upcoming Boxing, MMA, Muay Thai, Kickboxing, Jiu-Jitsu, Judo, Wrestling, Karate and Taekwondo events in one place, so you don't have to check a dozen different promotion websites separately.",
  },
  {
    q: "Does Fightbase cover more than just MMA and boxing?",
    a: "Yes — Fightbase tracks nine combat sports: Boxing, MMA, Muay Thai, Kickboxing, Jiu-Jitsu, Judo, Wrestling, Karate and Taekwondo, and you can filter the calendar by any combination of them.",
  },
  {
    q: "Is Fightbase free to use?",
    a: "Yes, Fightbase is completely free and doesn't sell tickets. For each event it links to the official broadcaster or promotion so you know exactly where to watch.",
  },
  {
    q: "Can I follow a specific fighter or promotion?",
    a: "Yes — you can favorite any sport, fighter, promotion or individual event, and every fighter has their own profile page showing upcoming fights. Fighters can also register and maintain their own profile directly on Fightbase.",
  },
  {
    q: "Does Fightbase have a dedicated MMA, boxing or kickboxing calendar?",
    a: "Yes — every sport Fightbase tracks has its own calendar page listing just that sport's upcoming events, in addition to the combined calendar on the homepage.",
  },
  {
    q: "Will I get notified before an event I'm following happens?",
    a: "If you create a free account and turn on email notifications, Fightbase can email you a reminder a few days before a favorited event, or when a new event matching your favorites gets added to the calendar.",
  },
];

type ResultRow = {
  id: string;
  event_slug: string;
  position: number;
  bout: string;
  winner: string | null;
  method: string | null;
  round: number | null;
  end_time: string | null;
  note: string;
};

/**
 * Wie weit voraus Tage beim Laden offen stehen: die naechsten zwei Wochen.
 *
 * Vorher waren es schlicht die ersten drei Gruppen — das haengt aber daran, wie
 * dicht der Kalender gerade ist. In einer ruhigen Woche standen damit Termine
 * offen, die sechs Wochen weit weg sind; in einer vollen Woche war schon der
 * uebernaechste Tag zu. Ein Zeitraum ist das, was jemand meint, der "die
 * naechsten Wochen" sehen will, und er bleibt bei jeder Kalenderdichte gleich.
 */
const DAYS_AHEAD_OPEN_BY_DEFAULT = 14;

const TABS = ["events", "results", "favorites", "fighters", "forum", "account"] as const;
type TabId = (typeof TABS)[number];

type Lang = "en" | "de";

type FavoriteType = "sport" | "fighter" | "promotion" | "event";
type Favorite = { type: FavoriteType; value: string };

const STRINGS = {
  en: {
    tabEvents: "Events",
    tabFavorites: "Favorites",
    tabFighters: "Fighters",
    tabForum: "Forum",
    tabAccount: "Account",
    noEvents: "No events.",
    adjustFilter: "Adjust the filter.",
    watchOn: "Watch on",
    today: "today",
    past: "past",
    eventOne: "event",
    eventMany: "events",
    showDay: "Show events",
    hideDay: "Hide events",
    daysPrefix: "in ",
    daysSuffix: " days",
    daySuffixOne: " day",
    anonymous: "Anonymous",
    by: "by",
    footerNote:
      "Seed data researched manually, as of late Aug 2026. Cards and cancellations change — always confirm with the promotion directly.",
    favStarPrompt: "Star a promotion to follow its events here.",
    noFavYet: "No favorites yet.",
    noFavHint: "Star a sport, promotion, fighter or event to see it here.",
    favLoginPrompt:
      "Log in to save favorites and get notified about new events.",
    favSportsLabel: "Sports",
    favPromotionsLabel: "Promotions",
    favFightersLabel: "Fighters",
    favEventsLabel: "Events",
    noFavFighters: "No favorite fighters yet — star one from the Fighters tab.",
    noFavEvents: "No favorite events yet — star one on an event card.",
    favUpcomingLabel: "Upcoming",
    emailNotifLabel:
      "Email me about new events and reminders for my favorites",
    notifPromptTitle: "Stay in the loop?",
    notifPromptBody:
      "Get an email when a new event matches your favorites, or when one you're following is coming up in a few days.",
    notifPromptYes: "Yes, notify me",
    notifPromptNo: "No thanks",
    nextFight: "Next:",
    noUpcoming: "No upcoming fights listed.",
    noFightersYet: "No fighters listed yet.",
    forumTitle: "Forum",
    forumSubtitle: "Talk fights with other fans.",
    forumLoginToPost: "Log in to start a new thread.",
    threadTitlePlaceholder: "Thread title",
    firstMessagePlaceholder: "First message (optional)",
    newThread: "New thread",
    noThreadsYet: "No threads yet — start the first one.",
    backToThreads: "← Back to threads",
    deleteThread: "Delete thread",
    delete: "Delete",
    noRepliesYet: "No replies yet.",
    replyPlaceholder: "Write a reply…",
    reply: "Reply",
    forumLoginToReply: "Log in to reply to this thread.",
    createAccount: "Create account",
    logIn: "Log in",
    signupSubtitle:
      "Sign up to sync your favorites across devices and get notified before events start.",
    regEmailNotifLabel:
      "Email me about new events and reminders for my favorites",
    orContinueWith: "or continue with",
    continueWithGoogle: "Continue with Google",
    continueWithGithub: "Continue with GitHub",
    continueWithFacebook: "Continue with Facebook",
    continueWithDiscord: "Continue with Discord",
    email: "Email",
    password: "Password",
    signUp: "Sign up",
    pleaseWait: "Please wait…",
    haveAccount: "Already have an account? Log in",
    newHere: "New here? Create an account",
    loggedInAs: "Logged in as",
    adminBadge: "★ Admin — you can edit fighter profiles",
    forumUsername: "Forum username:",
    chooseUsername: "Choose a forum username (your email stays private):",
    usernamePlaceholder: "Username",
    save: "Save",
    logOut: "Log out",
    loading: "Loading…",
    noProfileYet: "No profile yet for",
    career: "Career",
    editProfile: "Edit profile",
    addProfile: "Add profile",
    cancel: "Cancel",
    saving: "Saving…",
    nicknamePlaceholder: "Nickname",
    sportPlaceholder: "Sport",
    recordPlaceholder: "Record (e.g. 18-3-0)",
    photoUrlPlaceholder: "Photo URL",
    bioPlaceholder: "Bio",
    careerPlaceholder: "Career history",
    cookieText:
      "We only store technically necessary data in your browser (login status, favorites) — no advertising or tracking cookies. More in our",
    cookieLink: "Privacy Policy",
    legalTerms: "Terms of Use",
    tabResults: "Results",
    resultsIntro:
      "What actually happened. Cards are listed newest first; each bout shows how it ended.",
    noResultsYet: "No results recorded for this event yet.",
    noPastEvents: "No finished events yet — check back after the next card.",
    mainEvent: "Main event",
    resultDraw: "Draw",
    resultNC: "No contest",
    reportPost: "Report",
    reportTitle: "Report this post",
    reportWhy: "What is wrong with it?",
    reportSpam: "Spam or advertising",
    reportHarassment: "Insults or harassment",
    reportIllegal: "Illegal content or pirated stream",
    reportPersonalData: "Someone else's personal data",
    reportOther: "Something else",
    reportDetail: "Anything else we should know? (optional)",
    reportSend: "Send report",
    reportCancel: "Cancel",
    reportThanks: "Thanks — we will look at it.",
    reportAlready: "You have already reported this post.",
    reportNeedLogin: "Sign in to report a post.",
    deleteAccount: "Delete account",
    deleteAccountWarn:
      "This removes your account, your favorites and everything you posted in the forum. It cannot be undone.",
    deleteAccountConfirm: "Yes, delete permanently",
    deleteAccountCancel: "Keep my account",
    deleteAccountFailed:
      "That did not work. Please email us and we will do it manually.",
    signupLegal: "By creating an account you agree to our",
    signupLegalAnd: "and our",
    signupLegalPrivacy: "Privacy Policy",
    signupLegalEnd: ".",
    cookieAccept: "Got it",
    legalImprint: "Legal Notice",
    legalPrivacy: "Privacy Policy",
    legalAbout: "About",
    // Was Fightbase von einem Promotion-Kalender unterscheidet. Stand bis
    // hierher nirgends auf der Seite — wer ueber einen geteilten Link kam,
    // sah eine Liste und keinen Grund, ihr zu trauen.
    //
    // Absichtlich ohne "no tracking": Die Seite misst Reichweite ueber
    // Vercel Analytics (offengelegt in /datenschutz, Abschnitt 6). Eine
    // Zeile, die mit Ehrlichkeit wirbt, darf nicht selbst geschoent sein.
    pitchLead:
      "You shouldn't need a dozen tabs to know when the next fight is.",
    pitchClaim:
      "Nine combat sports, one calendar. Free, no ads, nothing made up.",
    pitchMore: "How it works",
  },
  de: {
    tabEvents: "Events",
    tabFavorites: "Favoriten",
    tabFighters: "Kämpfer",
    tabForum: "Forum",
    tabAccount: "Konto",
    noEvents: "Keine Events.",
    adjustFilter: "Filter anpassen.",
    watchOn: "Schauen auf",
    today: "heute",
    past: "vergangen",
    eventOne: "Termin",
    eventMany: "Termine",
    showDay: "Termine einblenden",
    hideDay: "Termine ausblenden",
    daysPrefix: "in ",
    daysSuffix: " Tagen",
    daySuffixOne: " Tag",
    anonymous: "Anonym",
    by: "von",
    footerNote:
      "Daten manuell recherchiert, Stand Ende Aug 2026. Termine und Absagen ändern sich — bitte immer bei der Promotion direkt bestätigen lassen.",
    favStarPrompt: "Markiere eine Promotion, um ihre Events hier zu sehen.",
    noFavYet: "Noch keine Favoriten.",
    noFavHint:
      "Markiere eine Sportart, Promotion, Fighter oder ein Event, um es hier zu sehen.",
    favLoginPrompt:
      "Melde dich an, um Favoriten zu speichern und über neue Events benachrichtigt zu werden.",
    favSportsLabel: "Sportarten",
    favPromotionsLabel: "Promotions",
    favFightersLabel: "Kämpfer",
    favEventsLabel: "Events",
    noFavFighters:
      "Noch keine Lieblingskämpfer — markiere einen im Kämpfer-Tab.",
    noFavEvents:
      "Noch keine Lieblings-Events — markiere eins auf einer Event-Karte.",
    favUpcomingLabel: "Anstehend",
    emailNotifLabel:
      "Per E-Mail über neue Events und Erinnerungen zu meinen Favoriten informieren",
    notifPromptTitle: "Auf dem Laufenden bleiben?",
    notifPromptBody:
      "Bekomm eine E-Mail, wenn ein neues Event zu deinen Favoriten passt oder eins davon in ein paar Tagen ansteht.",
    notifPromptYes: "Ja, benachrichtigen",
    notifPromptNo: "Nein danke",
    nextFight: "Nächster Fight:",
    noUpcoming: "Keine anstehenden Fights gelistet.",
    noFightersYet: "Noch keine Fighter gelistet.",
    forumTitle: "Forum",
    forumSubtitle: "Sprich mit anderen Fans über Fights.",
    forumLoginToPost: "Melde dich an, um einen neuen Thread zu starten.",
    threadTitlePlaceholder: "Thread-Titel",
    firstMessagePlaceholder: "Erste Nachricht (optional)",
    newThread: "Neuer Thread",
    noThreadsYet: "Noch keine Threads — starte den ersten.",
    backToThreads: "← Zurück zu den Threads",
    deleteThread: "Thread löschen",
    delete: "Löschen",
    noRepliesYet: "Noch keine Antworten.",
    replyPlaceholder: "Antwort schreiben…",
    reply: "Antworten",
    forumLoginToReply: "Melde dich an, um auf diesen Thread zu antworten.",
    createAccount: "Konto erstellen",
    logIn: "Anmelden",
    signupSubtitle:
      "Registrier dich, um deine Favoriten geräteübergreifend zu synchronisieren und vor Events benachrichtigt zu werden.",
    regEmailNotifLabel:
      "Per E-Mail über neue Events und Erinnerungen zu meinen Favoriten informieren",
    orContinueWith: "oder weiter mit",
    continueWithGoogle: "Weiter mit Google",
    continueWithGithub: "Weiter mit GitHub",
    continueWithFacebook: "Weiter mit Facebook",
    continueWithDiscord: "Weiter mit Discord",
    email: "E-Mail",
    password: "Passwort",
    signUp: "Registrieren",
    pleaseWait: "Einen Moment…",
    haveAccount: "Schon ein Konto? Anmelden",
    newHere: "Neu hier? Konto erstellen",
    loggedInAs: "Angemeldet als",
    adminBadge: "★ Admin — du kannst Fighter-Profile bearbeiten",
    forumUsername: "Forum-Username:",
    chooseUsername:
      "Wähle einen Forum-Usernamen (deine E-Mail bleibt privat):",
    usernamePlaceholder: "Username",
    save: "Speichern",
    logOut: "Abmelden",
    loading: "Lädt…",
    noProfileYet: "Noch kein Profil für",
    career: "Werdegang",
    editProfile: "Profil bearbeiten",
    addProfile: "Profil hinzufügen",
    cancel: "Abbrechen",
    saving: "Speichert…",
    nicknamePlaceholder: "Spitzname",
    sportPlaceholder: "Sportart",
    recordPlaceholder: "Bilanz (z.B. 18-3-0)",
    photoUrlPlaceholder: "Foto-URL",
    bioPlaceholder: "Bio",
    careerPlaceholder: "Werdegang",
    cookieText:
      "Wir speichern nur technisch notwendige Daten in deinem Browser (Login-Status, Favoriten) — keine Werbe- oder Tracking-Cookies. Mehr dazu in unserer",
    cookieLink: "Datenschutzerklärung",
    legalTerms: "Nutzungsbedingungen",
    tabResults: "Ergebnisse",
    resultsIntro:
      "Was tatsächlich passiert ist. Neueste Karte zuerst; bei jedem Kampf steht, wie er ausgegangen ist.",
    noResultsYet: "Für dieses Event sind noch keine Ergebnisse eingetragen.",
    noPastEvents: "Noch keine abgeschlossenen Events — schau nach der nächsten Karte wieder rein.",
    mainEvent: "Hauptkampf",
    resultDraw: "Unentschieden",
    resultNC: "No Contest",
    reportPost: "Melden",
    reportTitle: "Diesen Beitrag melden",
    reportWhy: "Was stimmt damit nicht?",
    reportSpam: "Spam oder Werbung",
    reportHarassment: "Beleidigung oder Belästigung",
    reportIllegal: "Rechtswidriger Inhalt oder illegaler Stream",
    reportPersonalData: "Personenbezogene Daten anderer",
    reportOther: "Etwas anderes",
    reportDetail: "Noch etwas, das wir wissen sollten? (optional)",
    reportSend: "Meldung senden",
    reportCancel: "Abbrechen",
    reportThanks: "Danke — wir sehen es uns an.",
    reportAlready: "Du hast diesen Beitrag bereits gemeldet.",
    reportNeedLogin: "Zum Melden bitte anmelden.",
    deleteAccount: "Konto löschen",
    deleteAccountWarn:
      "Damit verschwinden dein Konto, deine Favoriten und alles, was du im Forum geschrieben hast. Das lässt sich nicht rückgängig machen.",
    deleteAccountConfirm: "Ja, endgültig löschen",
    deleteAccountCancel: "Konto behalten",
    deleteAccountFailed:
      "Das hat nicht geklappt. Schreib uns bitte eine E-Mail, dann erledigen wir es von Hand.",
    signupLegal: "Mit der Registrierung stimmst du unseren",
    signupLegalAnd: "und unserer",
    signupLegalPrivacy: "Datenschutzerklärung",
    signupLegalEnd: "zu.",
    cookieAccept: "Verstanden",
    legalImprint: "Impressum",
    legalPrivacy: "Datenschutz",
    legalAbout: "Über Fightbase",
    pitchLead:
      "Man sollte kein Dutzend Tabs brauchen, um zu wissen, wann der nächste Kampf ist.",
    pitchClaim:
      "Neun Kampfsportarten, ein Kalender. Kostenlos, ohne Werbung, nichts erfunden.",
    pitchMore: "Wie das funktioniert",
  },
} as const;

type Strings = { [K in keyof (typeof STRINGS)["en"]]: string };

/**
 * "in 1 day" statt "in 1 days".
 *
 * Die Mehrzahl stand bisher auch bei einem einzigen Tag da — auf jeder
 * Tages-Ueberschrift, die morgen faellig war, und im Fighterprofil beim
 * naechsten Kampf. Faellt erst auf, wenn man es sieht, und dann sofort.
 */
function inDays(n: number, L: Strings) {
  return `${L.daysPrefix}${n}${n === 1 ? L.daySuffixOne : L.daysSuffix}`;
}

type ForumThread = {
  id: string;
  title: string;
  created_at: string;
  created_by: string | null;
  profiles?: { username: string | null } | null;
};

type ForumPost = {
  id: string;
  thread_id: string;
  content: string;
  created_at: string;
  user_id: string | null;
  profiles?: { username: string | null } | null;
};

// Kontodaten samt der user_id, zu der sie gehoeren. Passt die id nicht zur
// aktuellen Session, gelten die Daten als veraltet — siehe activeAccount.
type AccountState = {
  userId: string;
  role: string | null;
  username: string | null;
  emailNotifications: boolean;
};

type FavoriteStore = { userId: string; rows: Favorite[] };

// Stabile leere Liste: Ein frisches [] bei jedem Rendern wuerde alles neu
// berechnen lassen, was von favorites abhaengt.
const EMPTY_FAVORITES: Favorite[] = [];

export default function HomeClient({ events }: { events: FightEvent[] }) {
  const [tab, setTab] = useState<TabId>("events");
  const lang = useStoredLang();
  const [filter, setFilter] = useState<string[]>([]);
  const [fighterSportFilter, setFighterSportFilter] = useState<string[]>([]);
  // Profil und Favoriten haengen an einer Sitzung. Sie werden deshalb
  // *zusammen mit der user_id* gehalten und beim Rendern dagegen geprueft,
  // statt sie beim Logout einzeln zurueckzusetzen. Ein Reset-Effekt braucht
  // dafuer einen zusaetzlichen Renderdurchlauf, und wer eine Zeile vergisst,
  // zeigt dem naechsten Konto kurz die Daten des vorigen.
  const [account, setAccount] = useState<AccountState | null>(null);
  const [favoriteStore, setFavoriteStore] = useState<FavoriteStore | null>(null);
  const [showNotifPrompt, setShowNotifPrompt] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Welche Tage jemand selbst auf- oder zugeklappt hat. Was hier nicht
  // drinsteht, folgt der Vorgabe unten. Bewusst ein Override-Objekt und kein
  // Anfangszustand, den ein Effekt setzt: Ein useEffect, der nach dem Mount
  // setState ruft, ist genau das, was react-hooks/set-state-in-effect anmerkt,
  // und die Regel blockiert die CI.
  const [dayOverrides, setDayOverrides] = useState<Record<string, boolean>>({});
  /**
   * Offen beim Laden: die naechsten zwei Wochen — und immer der erste Tag der
   * Liste, auch wenn er weiter weg liegt.
   *
   * Ohne die zweite Bedingung stand die Seite ganz zugeklappt da, sobald in den
   * naechsten zwei Wochen nichts stattfindet. Das ist kein Randfall: Mit einem
   * Sportfilter trifft es sechs der neun Sportarten (Muay Thai, Kickboxen,
   * Judo, Ringen, Karate, Taekwondo) — deren naechster Termin liegt zwischen 18
   * und 75 Tagen weit weg. Wer auf "Judo" tippt, bekam eine Liste aus lauter
   * zugeklappten Zeilen und keine einzige Karte. Das sieht aus wie ein Fehler.
   *
   * Vergangene Tage bleiben sonst zu: In den Favoriten koennen welche stehen,
   * und "die naechsten zwei Wochen" heisst nicht rueckwaerts.
   */
  const openByDefault = (date: string, isFirst: boolean) => {
    if (isFirst) return true;
    const dLeft = daysUntil(date);
    return dLeft >= 0 && dLeft <= DAYS_AHEAD_OPEN_BY_DEFAULT;
  };
  const isDayOpen = (date: string, isFirst: boolean) =>
    dayOverrides[date] ?? openByDefault(date, isFirst);
  const toggleDay = (date: string, isFirst: boolean) =>
    setDayOverrides((prev) => ({
      ...prev,
      [date]: !(prev[date] ?? openByDefault(date, isFirst)),
    }));
  const [authMode, setAuthMode] = useState<"login" | "signup">("signup");
  const [regEmailNotif, setRegEmailNotif] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  // Gesetzt heisst: Registrierung ist raus, wir warten auf die Bestaetigungsmail.
  // Das Formular wird dann durch ConfirmEmailPending ersetzt.
  const [confirmEmail, setConfirmEmail] = useState<string | null>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  // Nur wenn der Nutzer selbst zurueckgeht, soll der Fokus ins E-Mail-Feld
  // springen — beim ersten Rendern der Seite waere das ein Fokusdiebstahl.
  const focusEmailOnReturn = useRef(false);
  const [usernameInput, setUsernameInput] = useState("");
  const [usernameSaving, setUsernameSaving] = useState(false);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [selectedFighter, setSelectedFighter] = useState<string | null>(null);
  // null heisst "noch nicht geladen" — daraus leitet sich der Ladezustand ab,
  // statt ihn als zweites Feld mitzufuehren.
  const [threads, setThreads] = useState<ForumThread[] | null>(null);
  const [newThreadTitle, setNewThreadTitle] = useState("");
  const [newThreadBody, setNewThreadBody] = useState("");
  const [openThread, setOpenThread] = useState<ForumThread | null>(null);
  const [posts, setPosts] = useState<ForumPost[]>([]);
  const [postsLoading, setPostsLoading] = useState(false);
  const [newPost, setNewPost] = useState("");
  const [forumError, setForumError] = useState<string | null>(null);
  const [fightersData, setFightersData] = useState<
    Record<string, FighterRow>
  >({});
  const [fightersLoaded, setFightersLoaded] = useState(false);
  const [showRegisterForm, setShowRegisterForm] = useState(false);
  const [regName, setRegName] = useState("");
  const [regNickname, setRegNickname] = useState("");
  const [regSport, setRegSport] = useState("");
  const [regRecord, setRegRecord] = useState("");
  const [regBio, setRegBio] = useState("");
  const [regCareer, setRegCareer] = useState("");
  const [regError, setRegError] = useState<string | null>(null);
  const [regSaving, setRegSaving] = useState(false);
  const [fighterSearch, setFighterSearch] = useState("");
  const [eventSearch, setEventSearch] = useState("");

  useEffect(() => {
    if (fightersLoaded) return;
    supabase
      .from("fighters")
      .select("*")
      .then(({ data }) => {
        const byName: Record<string, FighterRow> = {};
        (data as FighterRow[] | null)?.forEach((f) => (byName[f.name] = f));
        setFightersData(byName);
        setFightersLoaded(true);
      });
  }, [fightersLoaded]);

  // Das <html lang> steht in layout.tsx statisch auf "en". Bleibt es das,
  // liest ein Screenreader die deutschen Texte mit englischer Aussprache vor
  // (WCAG 3.1.1). Die Sprache ist Client-State, also wird das Attribut hier
  // nachgezogen, sobald sie feststeht oder sich ändert.
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  function changeLang(next: Lang) {
    setStoredLang(next);
  }

  // Kontodaten gelten nur, solange sie zur angemeldeten Sitzung gehoeren.
  // Nach einem Logout — oder waehrend das Profil des naechsten Kontos noch
  // laedt — greift der Fallback, ohne dass irgendwo etwas zurueckgesetzt wird.
  const activeAccount =
    session && account?.userId === session.user.id ? account : null;
  const isAdmin = activeAccount?.role === "admin";
  const username = activeAccount?.username ?? null;
  const emailNotifications = activeAccount?.emailNotifications ?? false;

  // Solange nichts geladen wurde, steht threads auf null — das ist der
  // Ladezustand. Ein erneutes Laden (Tabwechsel, nach dem Anlegen eines
  // Threads) laesst die vorhandene Liste stehen, statt sie gegen einen
  // Spinner zu tauschen.
  const threadsLoading = threads === null;

  const favorites = useMemo(
    () =>
      session && favoriteStore?.userId === session.user.id
        ? favoriteStore.rows
        : EMPTY_FAVORITES,
    [session, favoriteStore]
  );

  const L = STRINGS[lang];

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, newSession) => setSession(newSession)
    );
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    // Kein Zuruecksetzen beim Logout noetig: activeAccount verwirft die Daten
    // von selbst, sobald die Session nicht mehr dazu passt.
    if (!session) return;
    const userId = session.user.id;
    supabase
      .from("profiles")
      .select("role, username, email_notifications, notif_prompt_seen")
      .eq("id", userId)
      .maybeSingle()
      .then(async ({ data }) => {
        setAccount({
          userId,
          role: data?.role ?? null,
          username: data?.username ?? null,
          emailNotifications: !!data?.email_notifications,
        });
        // "Per E-Mail erinnern" auf einer Event-Seite, vor der Anmeldung
        // geklickt. Landet der Login hier statt auf der Event-Seite (Supabase
        // weicht auf die Site-URL aus), wird der Wunsch hier eingeloest. Der
        // Klick war die Zustimmung — keine zweite Nachfrage.
        const reminded = await applyPendingReminder(userId);
        if (reminded) {
          setAccount((a) => (a ? { ...a, emailNotifications: true } : a));
          setFavoriteStore((prev) =>
            prev && prev.userId === userId &&
            !prev.rows.some((r) => r.type === "event" && r.value === reminded)
              ? { userId, rows: [...prev.rows, { type: "event", value: reminded }] }
              : prev
          );
          return;
        }
        if (!data || data.notif_prompt_seen) return;

        let pending: string | null = null;
        try {
          pending = localStorage.getItem("fightbase:pending_notif_pref");
        } catch (e) {
          // ignore
        }
        if (pending !== null) {
          const enable = pending === "true";
          setAccount((a) => (a ? { ...a, emailNotifications: enable } : a));
          await supabase
            .from("profiles")
            .update({ email_notifications: enable, notif_prompt_seen: true })
            .eq("id", userId);
          try {
            localStorage.removeItem("fightbase:pending_notif_pref");
          } catch (e) {
            // ignore
          }
        } else {
          setShowNotifPrompt(true);
        }
      });
  }, [session]);

  async function handleSaveUsername(ev: React.FormEvent) {
    ev.preventDefault();
    if (!session || !usernameInput.trim()) return;
    setUsernameSaving(true);
    setUsernameError(null);
    const { error } = await supabase
      .from("profiles")
      .update({ username: usernameInput.trim() })
      .eq("id", session.user.id);
    setUsernameSaving(false);
    if (error) {
      setUsernameError(
        error.message.includes("duplicate")
          ? "Username is already taken."
          : error.message
      );
    } else {
      setAccount((a) => (a ? { ...a, username: usernameInput.trim() } : a));
    }
  }

  async function handleRegisterFighter(ev: React.FormEvent) {
    ev.preventDefault();
    if (!session || !regName.trim()) return;
    setRegSaving(true);
    setRegError(null);
    const name = regName.trim();
    const slug = fighterSlug(name);
    const { data, error } = await supabase
      .from("fighters")
      .insert({
        name,
        slug,
        nickname: regNickname.trim() || null,
        sport: regSport.trim() || null,
        record: regRecord.trim() || null,
        bio: regBio.trim() || null,
        career: regCareer.trim() || null,
        claimed_by: session.user.id,
      })
      .select()
      .single();
    setRegSaving(false);
    if (error) {
      setRegError(
        error.message.includes("duplicate")
          ? "A fighter with that name already exists."
          : error.message
      );
      return;
    }
    setFightersData((prev) => ({ ...prev, [name]: data as FighterRow }));
    setShowRegisterForm(false);
    setRegName("");
    setRegNickname("");
    setRegSport("");
    setRegRecord("");
    setRegBio("");
    setRegCareer("");
    setSelectedFighter(name);
  }

  // Setzt bewusst keinen Ladezustand, bevor die Abfrage laeuft: Die Funktion
  // wird auch aus einem Effekt heraus aufgerufen, und ein setState direkt im
  // Effektkoerper erzwingt einen zusaetzlichen Renderdurchlauf. Der Spinner
  // ergibt sich stattdessen daraus, dass threads noch null ist.
  function loadThreads() {
    supabase
      .from("forum_threads")
      .select("id, title, created_at, created_by, profiles(username)")
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        setThreads((data as unknown as ForumThread[]) ?? []);
      });
  }

  useEffect(() => {
    if (tab === "forum" && !openThread) loadThreads();
  }, [tab, openThread]);

  async function handleCreateThread(ev: React.FormEvent) {
    ev.preventDefault();
    if (!session) return;
    setForumError(null);
    const { data: thread, error } = await supabase
      .from("forum_threads")
      .insert({ title: newThreadTitle, created_by: session.user.id })
      .select()
      .single();
    if (error || !thread) {
      setForumError(error?.message ?? "Could not create thread.");
      return;
    }
    if (newThreadBody.trim()) {
      await supabase.from("forum_posts").insert({
        thread_id: thread.id,
        user_id: session.user.id,
        content: newThreadBody,
      });
    }
    setNewThreadTitle("");
    setNewThreadBody("");
    loadThreads();
  }

  function openThreadView(t: ForumThread) {
    setOpenThread(t);
    setPostsLoading(true);
    supabase
      .from("forum_posts")
      .select("id, thread_id, content, created_at, user_id, profiles(username)")
      .eq("thread_id", t.id)
      .order("created_at", { ascending: true })
      .then(({ data }) => {
        setPosts((data as unknown as ForumPost[]) ?? []);
        setPostsLoading(false);
      });
  }

  async function handleReply(ev: React.FormEvent) {
    ev.preventDefault();
    if (!session || !openThread || !newPost.trim()) return;
    await supabase.from("forum_posts").insert({
      thread_id: openThread.id,
      user_id: session.user.id,
      content: newPost,
    });
    setNewPost("");
    openThreadView(openThread);
  }

  async function handleDeletePost(postId: string) {
    await supabase.from("forum_posts").delete().eq("id", postId);
    if (openThread) openThreadView(openThread);
  }

  async function handleDeleteThread(threadId: string) {
    await supabase.from("forum_threads").delete().eq("id", threadId);
    setOpenThread(null);
    loadThreads();
  }

  async function handleAuthSubmit(ev: React.FormEvent) {
    ev.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    const { error } =
      authMode === "signup"
        ? await supabase.auth.signUp({ email, password })
        : await supabase.auth.signInWithPassword({ email, password });
    setAuthLoading(false);
    if (error) {
      setAuthError(error.message);
    } else if (authMode === "signup") {
      try {
        localStorage.setItem(
          "fightbase:pending_notif_pref",
          String(regEmailNotif)
        );
      } catch (e) {
        // ignore
      }
      setConfirmEmail(email);
    }
  }

  // Zurueck aus dem Wartezustand ins Formular. Die Adresse steht noch im
  // email-State, ist also vorbefuellt — der haeufige Fall ist ein Tippfehler,
  // den man korrigieren und nicht neu tippen will.
  function handleUseDifferentEmail() {
    focusEmailOnReturn.current = true;
    setConfirmEmail(null);
  }

  // Das Feld existiert erst wieder, nachdem React das Formular gerendert hat —
  // deshalb hier statt direkt im Klick-Handler.
  //
  // Nur focus(), kein setSelectionRange(): Auf <input type="email"> wirft das
  // laut HTML-Spec einen InvalidStateError ("does not support selection"), und
  // der Wurf aus dem Effekt heraus reisst das Rendern mit. Der Cursor landet
  // beim Fokussieren ohnehin am Ende des vorbefuellten Werts.
  useEffect(() => {
    if (confirmEmail !== null || !focusEmailOnReturn.current) return;
    focusEmailOnReturn.current = false;
    emailInputRef.current?.focus();
  }, [confirmEmail]);

  async function handleOAuthSignIn(
    provider: "google" | "github" | "facebook" | "discord"
  ) {
    await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: window.location.origin },
    });
  }

  async function handleLogout() {
    await supabase.auth.signOut();
  }

  useEffect(() => {
    // Wie oben: Die Favoriten des abgemeldeten Kontos verfallen dadurch, dass
    // ihre user_id nicht mehr zur Session passt.
    if (!session) return;
    const userId = session.user.id;
    supabase
      .from("favorites")
      .select("type, value")
      .then(({ data }) => {
        setFavoriteStore({ userId, rows: (data as Favorite[] | null) ?? [] });
      });
  }, [session]);

  function isFavorited(type: FavoriteType, value: string) {
    return favorites.some((f) => f.type === type && f.value === value);
  }

  async function toggleFavorite(type: FavoriteType, value: string) {
    if (!session) return;
    const already = isFavorited(type, value);
    const userId = session.user.id;
    setFavoriteStore((prev) => {
      const rows = prev?.userId === userId ? prev.rows : [];
      return {
        userId,
        rows: already
          ? rows.filter((f) => !(f.type === type && f.value === value))
          : [...rows, { type, value }],
      };
    });
    if (already) {
      await supabase
        .from("favorites")
        .delete()
        .eq("user_id", session.user.id)
        .eq("type", type)
        .eq("value", value);
    } else {
      await supabase
        .from("favorites")
        .insert({ user_id: session.user.id, type, value });
    }
  }

  async function handleToggleEmailNotifications() {
    if (!session) return;
    const next = !emailNotifications;
    setAccount((a) => (a ? { ...a, emailNotifications: next } : a));
    await supabase
      .from("profiles")
      .update({ email_notifications: next })
      .eq("id", session.user.id);
  }

  async function handleNotifPromptChoice(enable: boolean) {
    if (!session) return;
    setAccount((a) => (a ? { ...a, emailNotifications: enable } : a));
    setShowNotifPrompt(false);
    await supabase
      .from("profiles")
      .update({ email_notifications: enable, notif_prompt_seen: true })
      .eq("id", session.user.id);
  }

  function toggleSport(
    sport: string,
    current: string[],
    setter: (v: string[]) => void
  ) {
    if (sport === "All") {
      setter([]);
      return;
    }
    setter(
      current.includes(sport)
        ? current.filter((s) => s !== sport)
        : [...current, sport]
    );
  }

  const allPromotions = useMemo(
    () => Array.from(new Set(events.map((e) => e.promotion))),
    []
  );

  // --- Ergebnisse vergangener Events ---------------------------------------
  // Werden erst geladen, wenn der Tab zum ersten Mal geoeffnet wird. Die
  // Startseite soll dafuer keine zusaetzliche Abfrage bezahlen.
  const [results, setResults] = useState<Record<string, ResultRow[]>>({});
  // Eine Ref statt eines State-Flags: Sie merkt sich ueber Renderdurchlaeufe
  // hinweg, dass die Abfrage schon laeuft, loest dabei aber kein erneutes
  // Rendern aus — genau das ist der Unterschied zu setState im Effektkoerper.
  const resultsRequested = useRef(false);

  useEffect(() => {
    if (tab !== "results" || resultsRequested.current) return;
    resultsRequested.current = true;
    supabase
      .from("event_results")
      .select("*")
      .order("position", { ascending: true })
      .then(({ data }) => {
        const byEvent: Record<string, ResultRow[]> = {};
        (data ?? []).forEach((r: ResultRow) => {
          (byEvent[r.event_slug] ||= []).push(r);
        });
        setResults(byEvent);
      });
  }, [tab]);

  // Abgeschlossene Events, das zuletzt gelaufene zuerst.
  const pastEvents = useMemo(
    () =>
      events
        .filter((e) => daysUntil(e.date) < 0)
        .sort((a, b) => (a.date > b.date ? -1 : 1)),
    [events]
  );

  // --- Beitrag melden --------------------------------------------------------
  const [reporting, setReporting] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState("spam");
  const [reportDetail, setReportDetail] = useState("");
  const [reportDone, setReportDone] = useState<string | null>(null);

  async function submitReport(postId: string) {
    if (!session) return;
    const { error } = await supabase.from("reports").insert({
      reporter_id: session.user.id,
      target_type: "post",
      target_id: postId,
      reason: reportReason,
      detail: reportDetail.trim(),
    });
    // 23505 ist die Unique-Verletzung: derselbe Beitrag wurde von dieser Person
    // schon gemeldet. Fuer den Meldenden ist das kein Fehler — die Meldung
    // liegt vor.
    setReportDone(error && error.code !== "23505" ? "failed" : "ok");
    setReporting(null);
    setReportDetail("");
    setReportReason("spam");
  }

  // --- Konto loeschen --------------------------------------------------------
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function handleDeleteAccount() {
    setDeleting(true);
    setDeleteError(false);
    try {
      // Das Zugangstoken der laufenden Sitzung mitschicken. Die Route loescht
      // ausschliesslich das Konto, zu dem dieses Token gehoert.
      const {
        data: { session: live },
      } = await supabase.auth.getSession();
      const res = await fetch("/api/account/delete", {
        method: "POST",
        headers: { Authorization: `Bearer ${live?.access_token ?? ""}` },
      });
      if (!res.ok) throw new Error("delete failed");
      await supabase.auth.signOut();
      setConfirmingDelete(false);
      setTab("events");
    } catch {
      setDeleteError(true);
    } finally {
      setDeleting(false);
    }
  }

  const filtered = useMemo(() => {
    const q = eventSearch.trim().toLowerCase();
    const matching = events.filter((e) => {
      if (filter.length > 0 && !filter.includes(e.sport)) return false;
      if (!q) return true;
      const haystack = [
        e.title,
        e.main,
        e.promotion,
        e.venue,
        ...(e.fighters ?? []),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
    return sortForCalendar(matching);
  }, [filter, eventSearch]);

  const favoriteFighters = useMemo(
    () => favorites.filter((f) => f.type === "fighter").map((f) => f.value),
    [favorites]
  );

  const favoriteEvents = useMemo(() => {
    return events.filter((e) =>
      favorites.some((f) => {
        if (f.type === "promotion") return f.value === e.promotion;
        if (f.type === "sport") return f.value === e.sport;
        if (f.type === "event") return f.value === e.id;
        if (f.type === "fighter") return e.fighters?.includes(f.value);
        return false;
      })
    ).sort((a, b) => (a.date > b.date ? 1 : -1));
  }, [favorites]);

  const fighterList = useMemo(() => {
    const names = Array.from(
      new Set([...allFighterNames(events), ...Object.keys(fightersData)])
    ).sort();
    return names.map((name) => ({
      name,
      upcoming: upcomingFightsFor(events, name),
    }));
  }, [fightersData]);

  const visibleFighters = useMemo(() => {
    const q = fighterSearch.trim().toLowerCase();
    return fighterList.filter(({ name }) => {
      if (q && !name.toLowerCase().includes(q)) return false;
      if (fighterSportFilter.length > 0) {
        const sport = fightersData[name]?.sport;
        if (!sport || !fighterSportFilter.includes(sport)) return false;
      }
      return true;
    });
  }, [fighterList, fighterSearch, fighterSportFilter, fightersData]);

  return (
    <div className="max-w-[480px] md:max-w-3xl lg:max-w-5xl xl:max-w-7xl 2xl:max-w-[1440px] mx-auto min-h-screen pb-10">
      {/* Header */}
      <header className="px-5 pt-5 pb-2 border-b border-border flex items-center gap-3">
        <Image
          src="/logo-header.png"
          alt="Fightbase logo"
          width={40}
          height={40}
          className="rounded-[9px] shrink-0"
        />
        <div className="flex-1">
          <h1 className="font-display font-bold text-[28px] tracking-wide text-text">
            FIGHTBASE
          </h1>
        </div>
        <div className="flex gap-1 shrink-0 border border-border rounded-md p-0.5">
          {(["en", "de"] as Lang[]).map((l) => (
            <button
              key={l}
              onClick={() => changeLang(l)}
              className={`text-[11px] font-semibold px-2 py-1 rounded ${
                lang === l ? "bg-accent text-white" : "text-dim"
              }`}
            >
              {l.toUpperCase()}
            </button>
          ))}
        </div>
      </header>

      {/* Tab bar */}
      <div className="flex gap-2 overflow-x-auto px-5 border-b border-border md:justify-center md:gap-10 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {TABS.map((id) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`shrink-0 md:flex-none text-[13px] font-semibold py-3 border-b-2 transition-colors ${
              tab === id
                ? "border-accent text-text"
                : "border-transparent text-faint"
            }`}
          >
            {
              {
                events: L.tabEvents,
                results: L.tabResults,
                favorites: L.tabFavorites,
                fighters: L.tabFighters,
                forum: L.tabForum,
                account: L.tabAccount,
              }[id]
            }
          </button>
        ))}
      </div>

      {tab === "events" && (
        <>
          {/* Positionierung
              Steht nur auf dem Events-Tab: Das ist die Ansicht, in der ein
              Besucher landet, der einem geteilten Link gefolgt ist. Auf den
              uebrigen Tabs ist die Frage "was ist das hier" schon
              beantwortet, dort waere es nur Hoehe. */}
          <div className="px-5 pt-4 pb-1">
            <p className="text-[14px] md:text-[15px] text-text leading-snug">
              {L.pitchLead}
            </p>
            <p className="text-[13px] text-faint leading-snug mt-1">
              {L.pitchClaim}{" "}
              <Link href="/about" className="text-accentText">
                {L.pitchMore} →
              </Link>
            </p>
          </div>

          {/* Search */}
          <div className="px-5 pt-3">
            <input
              type="text"
              aria-label="Search events, fighters, promotions…"
              placeholder="Search events, fighters, promotions…"
              value={eventSearch}
              onChange={(e) => setEventSearch(e.target.value)}
              className="w-full bg-panel border border-border rounded-md px-3.5 py-2 text-[14px] text-text placeholder:text-dim outline-none focus:border-accent"
            />
          </div>

          {/* Sport filter. Polster in Pixeln statt rem: die Datumszeile darunter
              klebt bei top-[77px], das ergibt sich aus dieser Reihe (pt+pb+
              min-h+Rahmen) — wer hier etwas aendert, muss dort mitziehen. */}
          <div className="flex gap-2 px-5 pt-[16px] pb-[16px] overflow-x-auto border-b border-border [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sticky top-0 z-20 bg-base">
            {SPORTS.map((s) => {
              const active = s === "All" ? filter.length === 0 : filter.includes(s);
              return (
                <button
                  key={s}
                  onClick={() => toggleSport(s, filter, setFilter)}
                  className={`inline-flex items-center min-h-[44px] text-[13px] font-medium px-4 rounded-full border transition-colors shrink-0 ${
                    active
                      ? "bg-accent border-accent text-white"
                      : "border-borderStrong text-muted"
                  }`}
                >
                  {s}
                </button>
              );
            })}
          </div>

          {/* Timeline */}
          <main className="px-5 pt-4 flex flex-col gap-[18px] md:grid md:grid-cols-2 md:gap-x-6 md:gap-y-5 lg:grid-cols-3">
            {filtered.length === 0 && (
              <div className="text-center py-10 md:col-span-full">
                <p className="text-[15px] text-text mb-1">{L.noEvents}</p>
                <p className="text-[13px] text-dim">{L.adjustFilter}</p>
              </div>
            )}
            {groupByDay(filtered).map((day, i) => (
              <section key={day.date} className="md:col-span-full">
                <DayHeading
                  date={day.date}
                  count={day.events.length}
                  open={isDayOpen(day.date, i === 0)}
                  onToggle={() => toggleDay(day.date, i === 0)}
                  L={L}
                />
                {isDayOpen(day.date, i === 0) && (
                  <div className="flex flex-col gap-[18px] mt-2 md:grid md:grid-cols-2 md:gap-x-6 md:gap-y-5 lg:grid-cols-3 xl:grid-cols-4">
                    {day.events.map((e) => (
                      <EventCard
                        key={e.id}
                        e={e}
                        isFav={isFavorited("promotion", e.promotion)}
                        isEventFav={isFavorited("event", e.id)}
                        onToggleEventFav={
                          session ? () => toggleFavorite("event", e.id) : undefined
                        }
                        isOpen={expandedId === e.id}
                        onToggle={() =>
                          setExpandedId(expandedId === e.id ? null : e.id)
                        }
                        onSelectFighter={setSelectedFighter}
                        fightersData={fightersData}
                        showDate={false}
                        L={L}
                      />
                    ))}
                  </div>
                )}
              </section>
            ))}
          </main>

          <footer className="px-5 pt-6">
            <p className="text-[12px] text-faint leading-relaxed">
              {L.footerNote}
            </p>
          </footer>
        </>
      )}

      {tab === "results" && (
        <main className="px-5 pt-4 flex flex-col gap-5">
          <p className="text-[13px] text-dim leading-relaxed">
            {L.resultsIntro}
          </p>

          {pastEvents.length === 0 && (
            <p className="text-[13px] text-dim">{L.noPastEvents}</p>
          )}

          {/* Bewusst dieselbe EventCard wie im Events-Tab: gleiche Optik,
              gleiches Aufklappen, gleiche Favoriten. Der einzige Unterschied
              ist, dass aufgeklappt die Kampfergebnisse stehen. */}
          {pastEvents.map((e) => (
            <EventCard
              key={e.id}
              e={e}
              isFav={isFavorited("promotion", e.promotion)}
              isEventFav={isFavorited("event", e.id)}
              onToggleEventFav={
                session ? () => toggleFavorite("event", e.id) : undefined
              }
              isOpen={expandedId === e.id}
              onToggle={() => setExpandedId(expandedId === e.id ? null : e.id)}
              onSelectFighter={setSelectedFighter}
              fightersData={fightersData}
              results={results[e.id]}
              L={L}
            />
          ))}
        </main>
      )}

      {tab === "favorites" && (
        <>
          {!session ? (
            <div className="px-5 pt-10 text-center">
              <p className="text-[14px] text-dim mb-4">{L.favLoginPrompt}</p>
              <button
                onClick={() => setTab("account")}
                className="bg-accent text-white text-[13px] font-semibold rounded-md px-4 py-2.5"
              >
                {L.tabAccount}
              </button>
            </div>
          ) : (
            <>
              <div className="px-5 pt-4 pb-4 border-b border-border flex flex-col gap-3.5">
                <FavoritesCalendar
                  getAccessToken={async () =>
                    (await supabase.auth.getSession()).data.session?.access_token
                  }
                />
                <div>
                  <p className="text-[11px] font-semibold text-dim uppercase tracking-wide mb-1.5">
                    {L.favSportsLabel}
                  </p>
                  <div className="flex gap-1.5 flex-wrap">
                    {SPORTS.filter((s) => s !== "All").map((s) => {
                      const isFav = isFavorited("sport", s);
                      return (
                        <button
                          key={s}
                          onClick={() => toggleFavorite("sport", s)}
                          className={`text-[12px] px-2.5 py-1 rounded-md border transition-colors ${
                            isFav
                              ? "border-accent text-text"
                              : "border-borderStrong bg-panel text-faint"
                          }`}
                        >
                          {isFav ? "★" : "☆"} {s}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="text-[11px] font-semibold text-dim uppercase tracking-wide mb-1.5">
                    {L.favPromotionsLabel}
                  </p>
                  <div className="flex gap-1.5 flex-wrap">
                    {allPromotions.map((p) => {
                      const isFav = isFavorited("promotion", p);
                      return (
                        <button
                          key={p}
                          onClick={() => toggleFavorite("promotion", p)}
                          className={`text-[12px] px-2.5 py-1 rounded-md border transition-colors ${
                            isFav
                              ? "border-accent text-text"
                              : "border-borderStrong bg-panel text-faint"
                          }`}
                        >
                          {isFav ? "★" : "☆"} {p}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="text-[11px] font-semibold text-dim uppercase tracking-wide mb-1.5">
                    {L.favFightersLabel}
                  </p>
                  {favoriteFighters.length === 0 ? (
                    <p className="text-[12px] text-dim">{L.noFavFighters}</p>
                  ) : (
                    <div className="flex gap-1.5 flex-wrap">
                      {favoriteFighters.map((name) => (
                        <button
                          key={name}
                          onClick={() => toggleFavorite("fighter", name)}
                          className="text-[12px] px-2.5 py-1 rounded-md border border-accent text-text"
                        >
                          ★ {name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <p className="text-[11px] font-semibold text-dim uppercase tracking-wide mb-1.5">
                    {L.favEventsLabel}
                  </p>
                  {favorites.filter((f) => f.type === "event").length ===
                  0 ? (
                    <p className="text-[12px] text-dim">{L.noFavEvents}</p>
                  ) : (
                    <div className="flex gap-1.5 flex-wrap">
                      {favorites
                        .filter((f) => f.type === "event")
                        .map((f) => {
                          const ev = events.find((e) => e.id === f.value);
                          return (
                            <button
                              key={f.value}
                              onClick={() => toggleFavorite("event", f.value)}
                              className="text-[12px] px-2.5 py-1 rounded-md border border-accent text-text"
                            >
                              ★ {ev ? eventHeadline(ev).headline : f.value}
                            </button>
                          );
                        })}
                    </div>
                  )}
                </div>
              </div>

              <main className="px-5 pt-4 flex flex-col gap-[18px] pb-6 md:grid md:grid-cols-2 md:gap-x-6 md:gap-y-5 lg:grid-cols-3">
                {favoriteEvents.length === 0 && (
                  <div className="text-center py-10 md:col-span-full">
                    <p className="text-[15px] text-text mb-1">{L.noFavYet}</p>
                    <p className="text-[13px] text-dim">{L.noFavHint}</p>
                  </div>
                )}
                {groupByDay(favoriteEvents).map((day, i) => (
                  <section key={day.date} className="md:col-span-full">
                    <DayHeading
                      date={day.date}
                      count={day.events.length}
                      open={isDayOpen(day.date, i === 0)}
                      onToggle={() => toggleDay(day.date, i === 0)}
                      L={L}
                      stickyTopClass="top-0"
                    />
                    {isDayOpen(day.date, i === 0) && (
                      <div className="flex flex-col gap-[18px] mt-2 md:grid md:grid-cols-2 md:gap-x-6 md:gap-y-5 lg:grid-cols-3 xl:grid-cols-4">
                        {day.events.map((e) => (
                          <EventCard
                            key={e.id}
                            e={e}
                            isFav={true}
                            isEventFav={isFavorited("event", e.id)}
                            onToggleEventFav={() => toggleFavorite("event", e.id)}
                            isOpen={expandedId === e.id}
                            onToggle={() =>
                              setExpandedId(expandedId === e.id ? null : e.id)
                            }
                            onSelectFighter={setSelectedFighter}
                            fightersData={fightersData}
                            showDate={false}
                            L={L}
                          />
                        ))}
                      </div>
                    )}
                  </section>
                ))}
              </main>
            </>
          )}
        </>
      )}

      {tab === "fighters" && (
        <>
          <div className="px-5 pt-4 pb-4 border-b border-border flex flex-col gap-3 md:flex-row md:items-center">
            <input
              type="text"
              aria-label="Search fighters…"
              placeholder="Search fighters…"
              value={fighterSearch}
              onChange={(e) => setFighterSearch(e.target.value)}
              className="flex-1 bg-panel border border-border rounded-md px-3.5 py-2 text-[14px] text-text placeholder:text-dim outline-none focus:border-accent"
            />
            {session && (
              <button
                onClick={() => setShowRegisterForm((v) => !v)}
                className="text-[13px] font-semibold text-accentText shrink-0"
              >
                {showRegisterForm ? "Cancel" : "+ Register as a fighter"}
              </button>
            )}
          </div>

          <div className="flex gap-2 px-5 pt-4 pb-4 overflow-x-auto border-b border-border [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {SPORTS.map((s) => {
              const active =
                s === "All"
                  ? fighterSportFilter.length === 0
                  : fighterSportFilter.includes(s);
              return (
                <button
                  key={s}
                  onClick={() =>
                    toggleSport(s, fighterSportFilter, setFighterSportFilter)
                  }
                  className={`inline-flex items-center min-h-[44px] text-[13px] font-medium px-4 rounded-full border transition-colors shrink-0 ${
                    active
                      ? "bg-accent border-accent text-white"
                      : "border-borderStrong text-muted"
                  }`}
                >
                  {s}
                </button>
              );
            })}
          </div>

          {showRegisterForm && session && (
            <form
              onSubmit={handleRegisterFighter}
              className="px-5 py-4 border-b border-border flex flex-col gap-2 md:max-w-md"
            >
              <input
                required
                aria-label="Full name"
                placeholder="Full name"
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                className="bg-panel border border-border rounded-md px-3 py-2 text-[13px] text-text placeholder:text-dim outline-none focus:border-accent"
              />
              <input
                aria-label="Nickname"
                placeholder="Nickname"
                value={regNickname}
                onChange={(e) => setRegNickname(e.target.value)}
                className="bg-panel border border-border rounded-md px-3 py-2 text-[13px] text-text placeholder:text-dim outline-none focus:border-accent"
              />
              <input
                aria-label="Sport (e.g. MMA, Boxing)"
                placeholder="Sport (e.g. MMA, Boxing)"
                value={regSport}
                onChange={(e) => setRegSport(e.target.value)}
                className="bg-panel border border-border rounded-md px-3 py-2 text-[13px] text-text placeholder:text-dim outline-none focus:border-accent"
              />
              <input
                aria-label="Record (e.g. 5-1-0)"
                placeholder="Record (e.g. 5-1-0)"
                value={regRecord}
                onChange={(e) => setRegRecord(e.target.value)}
                className="bg-panel border border-border rounded-md px-3 py-2 text-[13px] text-text placeholder:text-dim outline-none focus:border-accent"
              />
              <textarea
                aria-label="Short bio"
                placeholder="Short bio"
                rows={3}
                value={regBio}
                onChange={(e) => setRegBio(e.target.value)}
                className="bg-panel border border-border rounded-md px-3 py-2 text-[13px] text-text placeholder:text-dim outline-none focus:border-accent resize-none"
              />
              <textarea
                aria-label="Career history"
                placeholder="Career history"
                rows={3}
                value={regCareer}
                onChange={(e) => setRegCareer(e.target.value)}
                className="bg-panel border border-border rounded-md px-3 py-2 text-[13px] text-text placeholder:text-dim outline-none focus:border-accent resize-none"
              />
              <button
                type="submit"
                disabled={regSaving}
                className="bg-accent text-white text-[13px] font-semibold rounded-md py-2.5 disabled:opacity-50"
              >
                {regSaving ? "Creating…" : "Create my fighter profile"}
              </button>
              {regError && (
                <p className="text-[12px] text-accentText">{regError}</p>
              )}
            </form>
          )}

          {!session && (
            <p className="px-5 pt-4 text-[13px] text-dim border-b border-border pb-4">
              Log in to register your own fighter profile.
            </p>
          )}

          <main className="px-5 pt-5 pb-10 flex flex-col gap-3 md:grid md:grid-cols-2 md:gap-4 lg:grid-cols-3 xl:grid-cols-4">
          {visibleFighters.map(({ name, upcoming }) => {
            const info = fightersData[name];
            const next = upcoming[0];
            return (
              <div
                key={name}
                onClick={() => setSelectedFighter(name)}
                className="cursor-pointer text-left border border-border bg-panel rounded-[10px] p-3.5 hover:border-accent transition-colors"
              >
                <div className="flex items-center justify-between gap-3 mb-2">
                  <div className="flex items-center gap-3">
                    <FighterIllustration
                      name={name}
                      size={44}
                      photoUrl={info?.photo_url}
                    />
                    <div>
                      <p className="text-[15px] font-semibold text-text">
                        {name}
                      </p>
                      {(info?.sport || info?.record) && (
                        <p className="text-[12px] text-faint">
                          {[info?.sport, info?.record]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      )}
                    </div>
                  </div>
                  {session && (
                    <button
                      onClick={(ev) => {
                        ev.stopPropagation();
                        toggleFavorite("fighter", name);
                      }}
                      className={`text-[15px] leading-none shrink-0 ${
                        isFavorited("fighter", name)
                          ? "text-accentText"
                          : "text-dim"
                      }`}
                      aria-label="Favorite this fighter"
                    >
                      {isFavorited("fighter", name) ? "★" : "☆"}
                    </button>
                  )}
                </div>
                {next ? (
                  <p className="text-[12px] text-muted">
                    {L.nextFight}{" "}
                    <span className="text-text">
                      {next.main} · {next.promotion}
                    </span>{" "}
                    · {inDays(daysUntil(next.date), L)}
                  </p>
                ) : (
                  <p className="text-[12px] text-dim">{L.noUpcoming}</p>
                )}
                <Link
                  href={`/fighters/${fighterSlug(name)}`}
                  onClick={(ev) => ev.stopPropagation()}
                  className="text-[11px] text-dim underline mt-1 inline-block"
                >
                  Full profile page ↗
                </Link>
              </div>
            );
          })}
          {visibleFighters.length === 0 && (
            <p className="text-[13px] text-dim md:col-span-full">
              {fighterList.length === 0
                ? L.noFightersYet
                : "No fighters match your search."}
            </p>
          )}
          </main>
        </>
      )}

      {tab === "forum" && (
        <main className="px-5 pt-5 pb-10 md:max-w-2xl md:mx-auto">
          {openThread ? (
            <>
              <button
                onClick={() => setOpenThread(null)}
                className="text-[13px] text-accentText mb-3"
              >
                {L.backToThreads}
              </button>
              <div className="flex justify-between items-start mb-4">
                <h2 className="font-display font-semibold text-[19px] text-text">
                  {openThread.title}
                </h2>
                {session &&
                  (isAdmin || session.user.id === openThread.created_by) && (
                    <button
                      onClick={() => handleDeleteThread(openThread.id)}
                      className="text-[12px] text-accentText shrink-0 ml-3"
                    >
                      {L.deleteThread}
                    </button>
                  )}
              </div>

              {postsLoading ? (
                <p className="text-[13px] text-dim">{L.loading}</p>
              ) : (
                <div className="flex flex-col gap-3 mb-5">
                  {posts.map((p) => (
                    <div
                      key={p.id}
                      className="border border-border bg-panel rounded-[10px] p-3"
                    >
                      <div className="flex justify-between items-start mb-1">
                        <p className="text-[12px] text-accentText font-semibold">
                          {p.profiles?.username ?? L.anonymous}
                        </p>
                        <div className="flex gap-3 shrink-0">
                          {session && session.user.id !== p.user_id && (
                            <button
                              onClick={() => {
                                setReportDone(null);
                                setReporting(p.id);
                              }}
                              className="text-[11px] text-dim hover:text-accentText"
                            >
                              {L.reportPost}
                            </button>
                          )}
                          {session &&
                            (isAdmin || session.user.id === p.user_id) && (
                              <button
                                onClick={() => handleDeletePost(p.id)}
                                className="text-[11px] text-dim hover:text-accentText"
                              >
                                {L.delete}
                              </button>
                            )}
                        </div>
                      </div>

                      {reporting === p.id && (
                        <div className="border border-border rounded-md p-3 mb-2 bg-black/20">
                          <p className="text-[12px] font-semibold text-text mb-2">
                            {L.reportTitle}
                          </p>
                          <p className="text-[11px] text-dim mb-1.5">
                            {L.reportWhy}
                          </p>
                          <select
                            aria-label={L.reportWhy}
                            value={reportReason}
                            onChange={(ev) => setReportReason(ev.target.value)}
                            className="w-full bg-panel border border-border rounded-md px-2.5 py-1.5 text-[12px] text-text mb-2"
                          >
                            <option value="spam">{L.reportSpam}</option>
                            <option value="harassment">
                              {L.reportHarassment}
                            </option>
                            <option value="illegal">{L.reportIllegal}</option>
                            <option value="personal_data">
                              {L.reportPersonalData}
                            </option>
                            <option value="other">{L.reportOther}</option>
                          </select>
                          <textarea
                            aria-label={L.reportDetail}
                            placeholder={L.reportDetail}
                            rows={2}
                            value={reportDetail}
                            onChange={(ev) => setReportDetail(ev.target.value)}
                            className="w-full bg-panel border border-border rounded-md px-2.5 py-1.5 text-[12px] text-text placeholder:text-dim mb-2 resize-none"
                          />
                          <div className="flex gap-2">
                            <button
                              onClick={() => submitReport(p.id)}
                              className="text-[12px] font-semibold bg-accent text-white rounded-md px-3 py-1.5"
                            >
                              {L.reportSend}
                            </button>
                            <button
                              onClick={() => setReporting(null)}
                              className="text-[12px] text-dim px-2"
                            >
                              {L.reportCancel}
                            </button>
                          </div>
                        </div>
                      )}

                      {reportDone && reporting !== p.id && (
                        <p className="text-[11px] text-faint mb-1.5">
                          {reportDone === "ok" ? L.reportThanks : L.reportAlready}
                        </p>
                      )}
                      <p className="text-[13px] text-muted whitespace-pre-wrap">
                        {p.content}
                      </p>
                    </div>
                  ))}
                  {posts.length === 0 && (
                    <p className="text-[13px] text-dim">{L.noRepliesYet}</p>
                  )}
                </div>
              )}

              {session ? (
                <form onSubmit={handleReply} className="flex flex-col gap-2">
                  <textarea
                    required
                    rows={3}
                    aria-label={L.replyPlaceholder}
                    placeholder={L.replyPlaceholder}
                    value={newPost}
                    onChange={(e) => setNewPost(e.target.value)}
                    className="bg-panel border border-border rounded-md px-3.5 py-2.5 text-[14px] text-text placeholder:text-dim outline-none focus:border-accent resize-none"
                  />
                  <button
                    type="submit"
                    className="bg-accent text-white text-[14px] font-semibold rounded-md py-2.5 self-start px-5"
                  >
                    {L.reply}
                  </button>
                </form>
              ) : (
                <p className="text-[13px] text-dim">{L.forumLoginToReply}</p>
              )}
            </>
          ) : (
            <>
              <h2 className="font-display font-semibold text-[19px] text-text mb-1">
                {L.forumTitle}
              </h2>
              <p className="text-[13px] text-dim mb-5">{L.forumSubtitle}</p>

              {session ? (
                <form
                  onSubmit={handleCreateThread}
                  className="flex flex-col gap-2 mb-6 border-b border-border pb-6"
                >
                  <input
                    required
                    aria-label={L.threadTitlePlaceholder}
                    placeholder={L.threadTitlePlaceholder}
                    value={newThreadTitle}
                    onChange={(e) => setNewThreadTitle(e.target.value)}
                    className="bg-panel border border-border rounded-md px-3.5 py-2.5 text-[14px] text-text placeholder:text-dim outline-none focus:border-accent"
                  />
                  <textarea
                    rows={2}
                    aria-label={L.firstMessagePlaceholder}
                    placeholder={L.firstMessagePlaceholder}
                    value={newThreadBody}
                    onChange={(e) => setNewThreadBody(e.target.value)}
                    className="bg-panel border border-border rounded-md px-3.5 py-2.5 text-[14px] text-text placeholder:text-dim outline-none focus:border-accent resize-none"
                  />
                  <button
                    type="submit"
                    className="bg-accent text-white text-[14px] font-semibold rounded-md py-2.5 self-start px-5"
                  >
                    {L.newThread}
                  </button>
                  {forumError && (
                    <p className="text-[12px] text-accentText">{forumError}</p>
                  )}
                </form>
              ) : (
                <p className="text-[13px] text-dim mb-6 border-b border-border pb-6">
                  {L.forumLoginToPost}
                </p>
              )}

              {threadsLoading ? (
                <p className="text-[13px] text-dim">{L.loading}</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {(threads ?? []).map((t) => (
                    <button
                      key={t.id}
                      onClick={() => openThreadView(t)}
                      className="text-left border border-border bg-panel rounded-[10px] p-3.5 hover:border-accent transition-colors"
                    >
                      <p className="text-[14px] font-semibold text-text">
                        {t.title}
                      </p>
                      <p className="text-[12px] text-faint mt-0.5">
                        {L.by} {t.profiles?.username ?? L.anonymous}
                      </p>
                    </button>
                  ))}
                  {(threads ?? []).length === 0 && (
                    <p className="text-[13px] text-dim">{L.noThreadsYet}</p>
                  )}
                </div>
              )}
            </>
          )}
        </main>
      )}

      {tab === "account" && (
        <main className="px-5 pt-6 pb-10 md:max-w-sm md:mx-auto">
          {session ? (
            <>
              <h2 className="font-display font-semibold text-[20px] text-text mb-1">
                {L.tabAccount}
              </h2>
              <p className="text-[13px] text-muted mb-1">
                {L.loggedInAs} {session.user.email}
              </p>
              {isAdmin && (
                <p className="text-[12px] text-accentText font-semibold mb-4">
                  {L.adminBadge}
                </p>
              )}
              {!isAdmin && <div className="mb-4" />}

              <div className="mb-5">
                {username ? (
                  <p className="text-[13px] text-muted">
                    {L.forumUsername}{" "}
                    <span className="text-text">{username}</span>
                  </p>
                ) : (
                  <form
                    onSubmit={handleSaveUsername}
                    className="flex flex-col gap-2"
                  >
                    <label className="text-[12px] text-dim">
                      {L.chooseUsername}
                    </label>
                    <div className="flex gap-2">
                      <input
                        required
                        minLength={3}
                        aria-label={L.usernamePlaceholder}
                        placeholder={L.usernamePlaceholder}
                        value={usernameInput}
                        onChange={(e) => setUsernameInput(e.target.value)}
                        className="flex-1 bg-panel border border-border rounded-md px-3 py-2 text-[13px] text-text placeholder:text-dim outline-none focus:border-accent"
                      />
                      <button
                        type="submit"
                        disabled={usernameSaving}
                        className="bg-accent text-white text-[13px] font-semibold rounded-md px-4 disabled:opacity-50"
                      >
                        {L.save}
                      </button>
                    </div>
                    {usernameError && (
                      <p className="text-[12px] text-accentText">
                        {usernameError}
                      </p>
                    )}
                  </form>
                )}
              </div>

              <label className="flex items-start gap-2.5 mb-5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={emailNotifications}
                  onChange={handleToggleEmailNotifications}
                  className="mt-0.5 accent-accent"
                />
                <span className="text-[13px] text-muted leading-snug">
                  {L.emailNotifLabel}
                </span>
              </label>

              <button
                onClick={handleLogout}
                className="text-[14px] font-semibold rounded-md py-2.5 px-4 border border-border text-text"
              >
                {L.logOut}
              </button>

              {/* Kontoloeschung in der App ist bei Google Play und im App Store
                  Pflicht, sobald man ein Konto anlegen kann. Bewusst unten und
                  unauffaellig, aber vorhanden — und mit Rueckfrage, weil es
                  nicht rueckgaengig zu machen ist. */}
              <div className="border-t border-border pt-4 mt-2">
                {confirmingDelete ? (
                  <div className="flex flex-col gap-2.5">
                    <p className="text-[12px] text-muted leading-snug">
                      {L.deleteAccountWarn}
                    </p>
                    {deleteError && (
                      <p className="text-[12px] text-accentText">
                        {L.deleteAccountFailed}
                      </p>
                    )}
                    <div className="flex gap-2">
                      <button
                        onClick={handleDeleteAccount}
                        disabled={deleting}
                        className="text-[13px] font-semibold rounded-md py-2 px-3 bg-accent text-white disabled:opacity-50"
                      >
                        {L.deleteAccountConfirm}
                      </button>
                      <button
                        onClick={() => {
                          setConfirmingDelete(false);
                          setDeleteError(false);
                        }}
                        className="text-[13px] rounded-md py-2 px-3 border border-border text-text"
                      >
                        {L.deleteAccountCancel}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => setConfirmingDelete(true)}
                    className="text-[13px] text-dim hover:text-accentText"
                  >
                    {L.deleteAccount}
                  </button>
                )}
              </div>
            </>
          ) : confirmEmail ? (
            <ConfirmEmailPending
              email={confirmEmail}
              lang={lang}
              onUseDifferentEmail={handleUseDifferentEmail}
            />
          ) : (
            <>
              <h2 className="font-display font-semibold text-[20px] text-text mb-1">
                {authMode === "signup" ? L.createAccount : L.logIn}
              </h2>
              <p className="text-[13px] text-dim mb-5">{L.signupSubtitle}</p>

              <form onSubmit={handleAuthSubmit} className="flex flex-col gap-3">
                <input
                  ref={emailInputRef}
                  type="email"
                  required
                  aria-label={L.email}
                  placeholder={L.email}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="bg-panel border border-border rounded-md px-3.5 py-2.5 text-[14px] text-text placeholder:text-dim outline-none focus:border-accent"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  aria-label={L.password}
                  placeholder={L.password}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="bg-panel border border-border rounded-md px-3.5 py-2.5 text-[14px] text-text placeholder:text-dim outline-none focus:border-accent"
                />
                {authMode === "signup" && (
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={regEmailNotif}
                      onChange={(e) => setRegEmailNotif(e.target.checked)}
                      className="mt-0.5 accent-accent"
                    />
                    <span className="text-[13px] text-muted leading-snug">
                      {L.regEmailNotifLabel}
                    </span>
                  </label>
                )}
                {authMode === "signup" && (
                  <p className="text-[12px] text-faint leading-snug">
                    {L.signupLegal}{" "}
                    <Link href="/terms" className="text-accentText">
                      {L.legalTerms}
                    </Link>{" "}
                    {L.signupLegalAnd}{" "}
                    <Link href="/datenschutz" className="text-accentText">
                      {L.signupLegalPrivacy}
                    </Link>{" "}
                    {L.signupLegalEnd}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={authLoading}
                  className="bg-accent text-white text-[14px] font-semibold rounded-md py-2.5 disabled:opacity-50"
                >
                  {authLoading
                    ? L.pleaseWait
                    : authMode === "signup"
                    ? L.signUp
                    : L.logIn}
                </button>
                {authError && (
                  <p className="text-[12px] text-accentText text-center">
                    {authError}
                  </p>
                )}
              </form>

              <div className="flex items-center gap-3 my-4">
                <div className="h-px bg-border flex-1" />
                <span className="text-[11px] text-dim uppercase tracking-wide">
                  {L.orContinueWith}
                </span>
                <div className="h-px bg-border flex-1" />
              </div>

              <div className="flex flex-col gap-2">
                <button
                  onClick={() => handleOAuthSignIn("google")}
                  className="flex items-center justify-center gap-2 bg-panel border border-border rounded-md py-2.5 text-[14px] font-medium text-text hover:border-accent transition-colors"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                  {L.continueWithGoogle}
                </button>
                <button
                  onClick={() => handleOAuthSignIn("github")}
                  className="flex items-center justify-center gap-2 bg-panel border border-border rounded-md py-2.5 text-[14px] font-medium text-text hover:border-accent transition-colors"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.57.1.78-.25.78-.55 0-.27-.01-1.17-.02-2.12-3.2.7-3.87-1.36-3.87-1.36-.53-1.34-1.29-1.7-1.29-1.7-1.05-.72.08-.7.08-.7 1.17.08 1.78 1.2 1.78 1.2 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.56-.29-5.25-1.28-5.25-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 5.8 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.43-2.7 5.41-5.27 5.69.41.36.78 1.07.78 2.15 0 1.55-.01 2.8-.01 3.18 0 .3.2.66.79.55A10.52 10.52 0 0 0 23.5 12c0-6.35-5.15-11.5-11.5-11.5Z" />
                  </svg>
                  {L.continueWithGithub}
                </button>
                <button
                  onClick={() => handleOAuthSignIn("facebook")}
                  className="flex items-center justify-center gap-2 bg-panel border border-border rounded-md py-2.5 text-[14px] font-medium text-text hover:border-accent transition-colors"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24">
                    <path
                      fill="#1877F2"
                      d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.09 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.68.24 2.68.24v2.97h-1.51c-1.49 0-1.95.93-1.95 1.89v2.25h3.32l-.53 3.49h-2.79V24C19.61 23.09 24 18.1 24 12.07z"
                    />
                  </svg>
                  {L.continueWithFacebook}
                </button>
                <button
                  onClick={() => handleOAuthSignIn("discord")}
                  className="flex items-center justify-center gap-2 bg-panel border border-border rounded-md py-2.5 text-[14px] font-medium text-text hover:border-accent transition-colors"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="#5865F2">
                    <path d="M20.32 4.37a19.8 19.8 0 0 0-4.89-1.52.07.07 0 0 0-.08.04c-.21.38-.45.87-.61 1.26a18.3 18.3 0 0 0-5.48 0 12.6 12.6 0 0 0-.62-1.26.08.08 0 0 0-.08-.04c-1.7.29-3.35.8-4.89 1.52a.07.07 0 0 0-.03.03C.53 9.05-.32 13.58.1 18.06a.08.08 0 0 0 .03.06 19.9 19.9 0 0 0 6 3.03.08.08 0 0 0 .08-.03c.46-.63.87-1.3 1.23-2a.08.08 0 0 0-.04-.11 13.1 13.1 0 0 1-1.87-.9.08.08 0 0 1 0-.13c.13-.09.25-.19.37-.28a.07.07 0 0 1 .08 0c3.93 1.79 8.18 1.79 12.06 0a.07.07 0 0 1 .08 0c.12.1.24.19.37.28a.08.08 0 0 1 0 .13c-.6.35-1.22.65-1.87.9a.08.08 0 0 0-.04.11c.36.7.78 1.37 1.23 2a.08.08 0 0 0 .08.03 19.85 19.85 0 0 0 6.01-3.03.08.08 0 0 0 .03-.06c.5-5.18-.84-9.66-3.55-13.66a.06.06 0 0 0-.03-.03zM8.02 15.33c-1.18 0-2.16-1.08-2.16-2.42 0-1.33.96-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.34-.96 2.42-2.16 2.42zm7.97 0c-1.18 0-2.16-1.08-2.16-2.42 0-1.33.96-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.34-.95 2.42-2.16 2.42z" />
                  </svg>
                  {L.continueWithDiscord}
                </button>
              </div>

              <button
                onClick={() =>
                  setAuthMode(authMode === "signup" ? "login" : "signup")
                }
                className="text-[13px] text-accentText mt-4"
              >
                {authMode === "signup" ? L.haveAccount : L.newHere}
              </button>
            </>
          )}
        </main>
      )}

      {selectedFighter && (
        <FighterModal
          name={selectedFighter}
          canEdit={
            isAdmin ||
            (!!session &&
              fightersData[selectedFighter]?.claimed_by === session.user.id)
          }
          isFav={isFavorited("fighter", selectedFighter)}
          onToggleFav={
            session
              ? () => toggleFavorite("fighter", selectedFighter)
              : undefined
          }
          onClose={() => setSelectedFighter(null)}
          onSaved={(f) =>
            setFightersData((prev) => ({ ...prev, [f.name]: f }))
          }
          L={L}
        />
      )}

      {showNotifPrompt && session && (
        <div className="fixed inset-0 bg-black/70 flex items-end md:items-center justify-center z-50 p-0 md:p-5">
          <div className="bg-panel border border-border rounded-t-2xl md:rounded-2xl w-full md:max-w-sm p-6">
            <h3 className="font-display font-semibold text-[18px] text-text mb-2">
              {L.notifPromptTitle}
            </h3>
            <p className="text-[13px] text-muted leading-relaxed mb-5">
              {L.notifPromptBody}
            </p>
            <div className="flex flex-col gap-2">
              <button
                onClick={() => handleNotifPromptChoice(true)}
                className="bg-accent text-white text-[14px] font-semibold rounded-md py-2.5"
              >
                {L.notifPromptYes}
              </button>
              <button
                onClick={() => handleNotifPromptChoice(false)}
                className="text-[13px] text-dim py-1"
              >
                {L.notifPromptNo}
              </button>
            </div>
          </div>
        </div>
      )}

      <section className="px-5 pt-8 pb-2 border-t border-border mt-4">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: jsonLdHtml({
              "@context": "https://schema.org",
              "@type": "FAQPage",
              mainEntity: FAQ.map((f) => ({
                "@type": "Question",
                name: f.q,
                acceptedAnswer: { "@type": "Answer", text: f.a },
              })),
            }),
          }}
        />
        <h2 className="font-display font-semibold text-[16px] text-text mb-3">
          Frequently asked questions
        </h2>
        <div className="flex flex-col gap-4">
          {FAQ.map((f) => (
            <div key={f.q}>
              <p className="text-[13px] font-semibold text-text mb-1">
                {f.q}
              </p>
              <p className="text-[13px] text-muted leading-relaxed">{f.a}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="px-5 pt-6 border-t border-border mt-4">
        <p className="text-[11px] font-semibold text-dim uppercase tracking-wide mb-2">
          Browse by sport
        </p>
        <div className="flex gap-2 flex-wrap">
          {SPORTS.filter((s) => s !== "All").map((s) => (
            <Link
              key={s}
              href={`/sport/${sportSlug(s)}`}
              className="text-[12px] px-2.5 py-1 rounded-md border border-borderStrong text-faint hover:border-accent hover:text-text transition-colors"
            >
              {s}
            </Link>
          ))}
        </div>
      </div>

      <div className="px-5 pt-5 border-t border-border mt-4">
        <p className="text-[11px] font-semibold text-dim uppercase tracking-wide mb-2">
          Browse by promotion
        </p>
        <div className="flex gap-2 flex-wrap">
          {promotionsWithPage(events).map((p) => (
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

      {/* flex-wrap, nicht nur flex: Auf Deutsch heissen die vier Links
          "Ueber Fightbase", "Impressum", "Datenschutz" und
          "Nutzungsbedingungen" und passen unter ~400px nicht in eine Zeile.
          Ohne Umbruch stand die zentrierte Zeile links *und* rechts ueber
          (gemessen bei 360px: Seite 363px breit, erster Link bei -3.5px) —
          in der Android-WebView liess sich die Seite dadurch seitlich
          schieben. */}
      <div className="px-5 py-6 flex flex-wrap gap-x-4 gap-y-2 justify-center border-t border-border mt-4">
        <Link href="/about" className="text-[12px] text-dim">
          {L.legalAbout}
        </Link>
        <Link href="/impressum" className="text-[12px] text-dim">
          {L.legalImprint}
        </Link>
        <Link href="/datenschutz" className="text-[12px] text-dim">
          {L.legalPrivacy}
        </Link>
        <Link href="/terms" className="text-[12px] text-dim">
          {L.legalTerms}
        </Link>
      </div>
    </div>
  );
}
