import type { Roll, Shot } from "@/types";
import { frameLensId } from "@/utils/lens";

/** A frame found by search, with the roll it belongs to. */
export interface FrameHit {
  roll: Roll;
  shot: Shot;
}

export type FrameSort = "best" | "newest";

export interface FrameQuery {
  /** Free text; every word must match something about the frame. */
  text?: string;
  /** Keepers: only frames rated at least this many stars. */
  minRating?: number;
  /** Only frames with a scan attached. */
  scannedOnly?: boolean;
  sort?: FrameSort;
}

/** Rated this high or better counts as a keeper. */
export const KEEPER_RATING = 4;

export interface FrameNames {
  film: (id: string) => string;
  camera: (id: string) => string;
  lens: (id: string) => string | undefined;
}

/** "f/2.8", "F2.8" and "ƒ2,8" all become "f2.8", so any way of typing an aperture matches. */
export function normalizeAperture(v: string): string {
  return v.trim().toLowerCase().replace(/^ƒ/, "f").replace(/^f\s*\/?\s*/, "f").replace(",", ".");
}

const isApertureWord = (w: string) => /^(f|ƒ)\s*\/?\s*\d/i.test(w);

/** Everything a frame can be found by, lower-cased in one string. */
function haystack(roll: Roll, shot: Shot, names: FrameNames): string {
  const lensId = frameLensId(shot, roll);
  return [
    roll.name, names.film(roll.filmStockId), names.camera(roll.cameraId), lensId ? names.lens(lensId) : undefined,
    shot.subject, shot.notes, shot.locationLabel ?? roll.locationLabel,
    shot.lighting, shot.weather, shot.filter, shot.shutter,
    shot.aperture, shot.aperture ? normalizeAperture(shot.aperture) : undefined,
    shot.flash ? "flash" : undefined, shot.timestamp,
    ...(shot.tags ?? []).flatMap((t) => [t, `#${t}`]),
  ].filter(Boolean).join(" \u0001 ").toLowerCase();
}

function wordMatches(word: string, hay: string, shot: Shot): boolean {
  if (word.startsWith("#") && word.length > 1) {
    // A hashtag matches a whole tag, not part of one.
    const tag = word.slice(1);
    return (shot.tags ?? []).some((t) => t.toLowerCase() === tag);
  }
  if (isApertureWord(word)) return hay.includes(normalizeAperture(word));
  return hay.includes(word);
}

/** The date a frame sorts by: when it was shot, else when its roll was loaded. */
const whenShot = (h: FrameHit) => h.shot.timestamp ?? h.roll.loadedAt ?? "";

function newestFirst(a: FrameHit, b: FrameHit): number {
  const d = whenShot(b).localeCompare(whenShot(a));
  return d !== 0 ? d : b.shot.frame - a.shot.frame;
}

/** Frames across all rolls matching the query, sorted. Deleted (tombstoned) rolls aren't in `rolls`. */
export function searchFrames(rolls: Roll[], q: FrameQuery, names: FrameNames): FrameHit[] {
  const words = (q.text ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const hits: FrameHit[] = [];
  for (const roll of rolls) {
    for (const shot of roll.shots) {
      if (q.minRating && (shot.rating ?? 0) < q.minRating) continue;
      if (q.scannedOnly && !shot.scanUri) continue;
      if (words.length > 0) {
        const hay = haystack(roll, shot, names);
        if (!words.every((w) => wordMatches(w, hay, shot))) continue;
      }
      hits.push({ roll, shot });
    }
  }
  if (q.sort === "best") {
    hits.sort((a, b) => (b.shot.rating ?? 0) - (a.shot.rating ?? 0) || newestFirst(a, b));
  } else {
    hits.sort(newestFirst);
  }
  return hits;
}

/** A roll's frames for display: by frame number, or best-rated first (unrated last, then by number). */
export function orderFrames(shots: Shot[], order: "number" | "best"): Shot[] {
  const byNumber = [...shots].sort((a, b) => a.frame - b.frame);
  if (order === "number") return byNumber;
  return byNumber.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
}
