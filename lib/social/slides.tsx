/* eslint-disable @next/next/no-img-element -- Satori rendert PNGs, kein DOM. */
import { ImageResponse } from "next/og";

import { eventHeadline } from "../events";
import { Figure, loadOgAssets, watermarkSize } from "../ogCard";
import config from "../../tailwind.config";
import { dateLine, rangeLine, timeLine } from "./caption";
import type { Slide } from "./pick";

// Die Bilder des woechentlichen Karussells, 4:5 hochkant.
//
// Gleiche Schrift, Farben und Silhouette wie die Linkvorschau (lib/ogCard.tsx),
// Farben aus der Tailwind-Konfiguration statt Hex-Literalen. Jede Slide traegt
// unten fightbase.io: Einzelne Slides werden als Screenshot weitergeschickt,
// und der Sinn des Ganzen ist, dass Leute auf die Seite kommen.

export const SLIDE_SIZE = { width: 1080, height: 1350 };

const colors = config.theme?.extend?.colors as Record<string, string>;
const POSTER_HEIGHT = 720;
const PAD = 72;

type Assets = Awaited<ReturnType<typeof loadOgAssets>>;

/** Schriftgroesse nach Laenge — "Christopher Diaz vs Alan Chaves" darf nicht aus dem Bild laufen. */
export function slideHeadlineSize(text: string): number {
  if (text.length <= 18) return 104;
  if (text.length <= 30) return 80;
  if (text.length <= 48) return 64;
  return 56;
}

function Footer() {
  return (
    <div style={{ display: "flex", alignItems: "center", padding: `0 ${PAD}px 56px` }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: 52,
          height: 52,
          borderRadius: 11,
          background: colors.accent,
          color: colors.text,
          fontSize: 32,
          fontWeight: 600,
          marginRight: 18,
        }}
      >
        F
      </div>
      <div style={{ display: "flex", fontSize: 34, letterSpacing: 2, color: colors.text, fontWeight: 600 }}>
        FIGHTBASE
      </div>
      <div style={{ display: "flex", fontSize: 34, color: colors.text, fontWeight: 500, marginLeft: "auto" }}>
        fightbase.io
      </div>
    </div>
  );
}

function Frame({ children, watermark }: { children: React.ReactNode; watermark?: string }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        position: "relative",
        overflow: "hidden",
        background: colors.base,
        borderLeft: `18px solid ${colors.accent}`,
        fontFamily: "Oswald",
      }}
    >
      {watermark ? (
        <div
          style={{
            position: "absolute",
            display: "flex",
            alignItems: "center",
            left: 40,
            top: 0,
            height: "100%",
            fontSize: watermarkSize(watermark),
            lineHeight: 1,
            fontWeight: 600,
            letterSpacing: -4,
            color: colors.text,
            opacity: 0.07,
            whiteSpace: "nowrap",
          }}
        >
          {watermark.toUpperCase()}
        </div>
      ) : null}
      {children}
      <Footer />
    </div>
  );
}

function Line({ size, color, children, mt = 0 }: { size: number; color: string; children: React.ReactNode; mt?: number }) {
  return (
    <div style={{ display: "flex", fontSize: size, color, fontWeight: 500, marginTop: mt, lineHeight: 1.15 }}>
      {children}
    </div>
  );
}

function EventText({ slide }: { slide: Slide }) {
  const e = slide.event;
  const { headline } = eventHeadline(e);
  const time = timeLine(e.startsAt, e.date);
  const broadcaster = e.broadcaster === "-" || e.broadcaster === "TBA" ? "" : e.broadcaster.trim();
  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100%" }}>
      <Line size={34} color={colors.accentText}>{dateLine(e.date)}</Line>
      <div
        style={{
          display: "flex",
          fontSize: slideHeadlineSize(headline),
          lineHeight: 1.05,
          color: colors.text,
          fontWeight: 600,
          marginTop: 14,
        }}
      >
        {headline}
      </div>
      <Line size={36} color={colors.muted} mt={20}>{`${e.promotion} · ${e.sport}`}</Line>
      {time ? <Line size={34} color={colors.text} mt={10}>{time}</Line> : null}
      {broadcaster ? <Line size={30} color={colors.faint} mt={8}>{broadcaster}</Line> : null}
      {slide.count > 1 ? (
        <Line size={30} color={colors.faint} mt={8}>{`+${slide.count - 1} more ${slide.count === 2 ? "event" : "events"} that day`}</Line>
      ) : null}
    </div>
  );
}

function EventSlide({ slide, poster, assets }: { slide: Slide; poster?: string; assets: Assets }) {
  const e = slide.event;
  if (poster) {
    return (
      <Frame>
        <img src={poster} width={SLIDE_SIZE.width - 18} height={POSTER_HEIGHT} style={{ objectFit: "cover" }} alt="" />
        <div style={{ display: "flex", flex: 1, alignItems: "center", padding: `0 ${PAD}px` }}>
          <EventText slide={slide} />
        </div>
      </Frame>
    );
  }
  const figures = e.fighters;
  return (
    <Frame watermark={e.sport}>
      <div style={{ display: "flex", flex: 1, flexDirection: "column", justifyContent: "center", padding: `0 ${PAD}px` }}>
        {figures ? (
          <div style={{ display: "flex", alignItems: "center", marginBottom: 56 }}>
            <Figure name={figures[0]} src={assets.figure} box={260} />
            <div style={{ display: "flex", fontSize: 44, fontWeight: 600, color: colors.accentText, margin: "0 28px" }}>VS</div>
            <Figure name={figures[1]} src={assets.figure} box={260} />
          </div>
        ) : null}
        <EventText slide={slide} />
      </div>
    </Frame>
  );
}

function TitleSlide({ from, to, count }: { from: string; to: string; count: number }) {
  return (
    <Frame>
      <div style={{ display: "flex", flex: 1, flexDirection: "column", justifyContent: "center", padding: `0 ${PAD}px` }}>
        <Line size={40} color={colors.accentText}>{rangeLine(from, to).toUpperCase()}</Line>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 128, lineHeight: 1, color: colors.text, fontWeight: 600, marginTop: 20 }}>
          <div style={{ display: "flex" }}>THIS WEEK IN</div>
          <div style={{ display: "flex" }}>COMBAT SPORTS</div>
        </div>
        <Line size={40} color={colors.muted} mt={32}>{`${count} events · swipe →`}</Line>
      </div>
    </Frame>
  );
}

function OutroSlide() {
  return (
    <Frame>
      <div style={{ display: "flex", flex: 1, flexDirection: "column", justifyContent: "center", padding: `0 ${PAD}px` }}>
        <Line size={44} color={colors.muted}>EVERY EVENT + CALENDAR SYNC</Line>
        <div style={{ display: "flex", fontSize: 150, lineHeight: 1, color: colors.text, fontWeight: 600, marginTop: 24 }}>
          fightbase.io
        </div>
        <Line size={40} color={colors.faint} mt={32}>Boxing · MMA · Muay Thai · Kickboxing · BJJ</Line>
        <Line size={40} color={colors.faint} mt={6}>Judo · Wrestling · Karate · Taekwondo</Line>
        <Line size={36} color={colors.accentText} mt={40}>Free. No account needed.</Line>
      </div>
    </Frame>
  );
}

async function png(node: React.ReactElement, assets: Assets): Promise<Uint8Array> {
  const res = new ImageResponse(node, {
    ...SLIDE_SIZE,
    fonts: [
      { name: "Oswald", data: assets.semibold, weight: 600, style: "normal" },
      { name: "Oswald", data: assets.medium, weight: 500, style: "normal" },
    ],
  });
  return new Uint8Array(await res.arrayBuffer());
}

/** Titel, je Slide eine, Schluss — als PNG-Bytes in dieser Reihenfolge. */
export async function renderCarousel(
  slides: Slide[],
  posters: Map<string, string>,
  range: { from: string; to: string }
): Promise<Uint8Array[]> {
  const assets = await loadOgAssets();
  const out: Uint8Array[] = [await png(<TitleSlide from={range.from} to={range.to} count={slides.length} />, assets)];
  for (const s of slides) {
    const poster = posters.get(s.event.id);
    try {
      out.push(await png(<EventSlide slide={s} poster={poster} assets={assets} />, assets));
    } catch (err) {
      // Ein Poster, das Satori nicht lesen kann, darf nicht die ganze Woche
      // kippen: dieselbe Slide ohne Poster. Ohne Poster muss es klappen.
      if (!poster) throw err;
      console.warn(`[social] Poster fuer ${s.event.id} nicht lesbar, eigene Karte`);
      out.push(await png(<EventSlide slide={s} assets={assets} />, assets));
    }
  }
  out.push(await png(<OutroSlide />, assets));
  return out;
}
