// Buffer-API fuer das Social-Karussell (https://developers.buffer.com).
//
// GraphQL unter api.buffer.com, Bilder ueber den Upload-Dienst
// uploads.buffer.com (tus, eine Datei in einem Request). Buffer haelt die
// Bilder selbst — fightbase.io muss sie nirgends ausliefern.
//
// Der Schluessel kommt nur aus BUFFER_API_KEY und landet weder in Logs noch
// in Fehlermeldungen.

import { rangeLine } from "./caption";

const API = "https://api.buffer.com";
const UPLOADS = "https://uploads.buffer.com/uploads";

export type Service = "instagram" | "tiktok" | "youtube";
const SERVICES: Service[] = ["instagram", "tiktok", "youtube"];

function key(): string {
  const k = process.env.BUFFER_API_KEY;
  if (!k) throw new Error("buffer_not_configured");
  return k;
}

export async function bufferGraphql<T>(query: string, variables?: object): Promise<T> {
  const res = await fetch(API, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key()}` },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(20000),
  });
  const body = (await res.json().catch(() => ({}))) as { data?: T; errors?: { message: string }[] };
  if (body.errors?.length) throw new Error(`buffer: ${body.errors.map((e) => e.message).join("; ")}`);
  if (!res.ok || !body.data) throw new Error(`buffer: HTTP ${res.status}`);
  return body.data;
}

export async function findChannels(): Promise<{
  organizationId: string;
  channels: { id: string; service: Service }[];
}> {
  const orgs = await bufferGraphql<{ account: { organizations: { id: string }[] } }>(
    "query { account { organizations { id } } }"
  );
  const organizationId = orgs.account.organizations[0]?.id;
  if (!organizationId) throw new Error("buffer: no organization");
  const { channels } = await bufferGraphql<{ channels: { id: string; service: string }[] }>(
    "query($o: OrganizationId!) { channels(input: { organizationId: $o }) { id service } }",
    { o: organizationId }
  );
  return {
    organizationId,
    channels: channels.filter((c): c is { id: string; service: Service } =>
      SERVICES.includes(c.service as Service)
    ),
  };
}

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");

/** Upload-Metadata-Header nach tus: Schluessel und base64-Wert, kommagetrennt. */
export function tusMetadata(filename: string, organizationId: string): string {
  return `filename ${b64(filename)},organizationId ${b64(organizationId)}`;
}

/**
 * Laedt eine Datei (PNG oder MP4) hoch und gibt die Asset-ID zurueck. Bei
 * Datei-Uploads meldet Buffer sofort "ready"; alles andere ist ein Fehler.
 */
export async function uploadFile(
  organizationId: string,
  bytes: Uint8Array,
  filename: string,
  opts: { signal?: AbortSignal; retry?: boolean } = {}
): Promise<string> {
  const retry = opts.retry ?? true;
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(UPLOADS, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key()}`,
        "Tus-Resumable": "1.0.0",
        "Content-Type": "application/offset+octet-stream",
        "Upload-Length": String(bytes.byteLength),
        "Upload-Metadata": tusMetadata(filename, organizationId),
      },
      body: Buffer.from(bytes),
      signal: opts.signal ? AbortSignal.any([AbortSignal.timeout(30000), opts.signal]) : AbortSignal.timeout(30000),
    });
    if (res.status === 429 && attempt === 0 && retry) {
      const wait = Math.min(30, Number(res.headers.get("retry-after")) || 5);
      await new Promise((r) => setTimeout(r, wait * 1000));
      continue;
    }
    const body = (await res.json().catch(() => ({}))) as { id?: string; status?: string; message?: string };
    if (res.status === 201 && body.id && body.status === "ready") return body.id;
    throw new Error(`buffer upload: HTTP ${res.status}${body.message ? ` ${body.message}` : ""}`);
  }
  throw new Error("buffer upload: rate limited");
}

export type ChannelResult = { service: Service; ok: boolean; postId?: string; message?: string };

/**
 * Ergebnis eines Kanalzweigs (Karussell oder Video) aus Promise.allSettled.
 * Scheitert ein Zweig als Ganzes, wird er zu einem Fehler je Kanal — so
 * verdeckt ein kaputter Bild-Upload nicht, was mit YouTube passiert ist.
 */
export function settle<T extends { service: Service }>(
  r: PromiseSettledResult<T[]>,
  services: Service[]
): (T | ChannelResult)[] {
  if (r.status === "fulfilled") return r.value;
  const message = r.reason instanceof Error ? r.reason.message : String(r.reason);
  return services.map((service) => ({ service, ok: false, message }));
}

export type CarouselPost = {
  channelId: string;
  service: Service;
  text: string;
  /** image: Karussell aus Bildern. video: genau eine ID, ein Video (YouTube). */
  kind: "image" | "video";
  assetIds: string[];
  /** Titel des TikTok-Fotoposts bzw. des YouTube-Videos. */
  title: string;
  /** false: Entwurf in Buffer, den Henrik freigibt. true: in die Warteschlange. */
  publish: boolean;
};

/** Die Eingabe fuer createPost — rein, damit sie ohne Netz pruefbar ist. */
export function postInput(p: CarouselPost) {
  return {
    channelId: p.channelId,
    text: p.text,
    schedulingType: "automatic",
    mode: "addToQueue",
    saveToDraft: !p.publish,
    assets: p.assetIds.map((id) => (p.kind === "video" ? { video: { id } } : { image: { id } })),
    metadata: metadata(p),
  };
}

function metadata(p: CarouselPost) {
  switch (p.service) {
    case "instagram":
      return { instagram: { type: "post", shouldShareToFeed: true } };
    case "tiktok":
      return { tiktok: { title: p.title } };
    case "youtube":
      // categoryId 17 = Sports. type "short" ist Buffers Vorgabe, wird aber
      // laut Doku Pflicht — deshalb ausdruecklich.
      return {
        youtube: { title: p.title, categoryId: "17", privacy: "public", type: "short", madeForKids: false },
      };
  }
}

/** Titel des Shorts: hoechstens 100 Zeichen, ohne < und > (YouTube). */
export function youtubeTitle(from: string, to: string): string {
  return `This week in combat sports (${rangeLine(from, to)})`.replace(/[<>]/g, "").slice(0, 100);
}

export async function createCarouselPost(
  p: CarouselPost
): Promise<{ ok: true; postId: string } | { ok: false; message: string }> {
  try {
    const data = await bufferGraphql<{
      createPost: { post?: { id: string }; message?: string };
    }>(
      `mutation($input: CreatePostInput!) {
        createPost(input: $input) {
          ... on PostActionSuccess { post { id } }
          ... on MutationError { message }
        }
      }`,
      { input: postInput(p) }
    );
    const r = data.createPost;
    return r.post ? { ok: true, postId: r.post.id } : { ok: false, message: r.message ?? "unknown error" };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}
