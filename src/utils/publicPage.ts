import type { FrameHit } from "@/utils/frameSearch";
import { frameLensId } from "@/utils/lens";

/** One frame as visitors see it: these fields and nothing else (no GPS, notes, places, lab or prices). */
export interface PublicFrame {
  frame: number;
  film?: string;
  camera?: string;
  lens?: string;
  iso?: string;
  shutter?: string;
  aperture?: string;
  /** Storage path of the scan; the server only signs paths in the owner's own folder. */
  scanPath?: string;
}

export const PAGE_ID_LENGTH = 12;
const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

/**
 * A random, unguessable link id (12 characters from 36 ≈ 62 bits). `randomBytes` must be a
 * cryptographic source: crypto.getRandomValues on the web, expo-crypto on phones.
 */
export function newPageId(randomBytes: (n: number) => Uint8Array): string {
  let id = "";
  while (id.length < PAGE_ID_LENGTH) {
    for (const b of randomBytes(PAGE_ID_LENGTH * 2)) {
      if (b < 252 && id.length < PAGE_ID_LENGTH) id += ALPHABET[b % 36]; // 252 = 7 × 36: no bias
    }
  }
  return id;
}

/** The frames a page shows: scanned ones only, in the project's order, with only the public fields. */
export function publicFrames(
  hits: FrameHit[],
  names: { film: (id: string) => string; camera: (id: string) => string; lens: (id: string) => string | undefined },
): PublicFrame[] {
  return hits
    .filter((h) => h.shot.scanUri)
    .map(({ roll, shot }) => {
      const lensId = frameLensId(shot, roll);
      const f: PublicFrame = {
        frame: shot.frame,
        film: names.film(roll.filmStockId),
        camera: names.camera(roll.cameraId),
        lens: lensId ? names.lens(lensId) : undefined,
        iso: roll.iso || undefined,
        shutter: shot.shutter || undefined,
        aperture: shot.aperture || undefined,
        scanPath: shot.scanUri,
      };
      // Drop empty fields so the stored page holds exactly what's shown.
      return Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined && v !== "")) as unknown as PublicFrame;
    });
}

/** "HP5+ · ISO 800 · Nikon FM2 · 50mm · 1/125 · f/5.6" */
export function publicCaption(f: Pick<PublicFrame, "film" | "iso" | "camera" | "lens" | "shutter" | "aperture">): string {
  return [f.film, f.iso ? `ISO ${f.iso}` : undefined, f.camera, f.lens, f.shutter, f.aperture].filter(Boolean).join(" · ");
}

/** Where a page lives: this site on the web, else the configured web address. */
export function pageUrl(id: string, base: string): string {
  return `${base.replace(/\/+$/, "")}/p/${id}`;
}

/**
 * What a visitor sees when "Report this page" fails. The server's own message (e.g. a rate limit)
 * wins; a request that never reached the server says to check the connection, not "try later".
 */
export function reportFailureMessage(error: unknown, serverMessage?: string): string {
  if (serverMessage) return serverMessage;
  const name = error && typeof error === "object" ? (error as { name?: unknown }).name : undefined;
  if (name === "FunctionsFetchError") return "Couldn't reach Film Log. Check your connection and try again.";
  return "Couldn't send the report. Try again in a moment.";
}

/**
 * Lets one send run at a time. Held in a ref rather than state: a fast double tap can fire twice
 * before React re-renders the button as disabled. `run` returns false when a send was already
 * running (the tap is ignored); the guard is released when the task settles, so a retry works.
 */
export function createInFlightGuard() {
  let busy = false;
  return {
    get busy() { return busy; },
    async run(task: () => Promise<void>): Promise<boolean> {
      if (busy) return false;
      busy = true;
      try {
        await task();
        return true;
      } finally {
        busy = false;
      }
    },
  };
}
