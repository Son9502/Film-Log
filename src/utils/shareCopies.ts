import type { Roll, Shot } from "@/types";
import { addExif, shotMetadata, stripExif, type Names } from "@/utils/exportZip";

export interface ShareOptions {
  /** Leave GPS in the copies (off by default). */
  keepLocation: boolean;
  /** Write camera, film, lens, exposure and date into each copy's EXIF. */
  filmDetails: boolean;
}

export const DEFAULT_SHARE_OPTIONS: ShareOptions = { keepLocation: false, filmDetails: true };

export const isJpeg = (b: Uint8Array) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

/**
 * A copy of a frame's JPEG to send to other apps. Everything already in the file is removed
 * first (a phone photo can carry its own GPS), then the frame's details are written back if
 * wanted: never its location unless keepLocation, and never its notes.
 */
export function shareCopy(jpeg: Uint8Array, roll: Roll, shot: Shot, names: Names, opts: ShareOptions): Uint8Array {
  const clean = stripExif(jpeg);
  if (!opts.filmDetails && !opts.keepLocation) return clean;
  const meta = shotMetadata(roll, shot, names);
  if (!opts.keepLocation) { meta.latitude = undefined; meta.longitude = undefined; }
  if (!opts.filmDetails) {
    // Location only: blank out the descriptive fields addExif would write.
    return addExif(clean, { ...meta, camera: "", film: "", rollName: "", lens: undefined, iso: "", shutter: undefined, aperture: undefined, shotAt: undefined });
  }
  return addExif(clean, meta);
}

const safe = (v: string) => v.trim().replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "") || "roll";

/** "Lisbon-spring_07.jpg": the roll's name (or film) and the frame number. */
export function shareFileName(roll: Roll, shot: Shot, filmName: string): string {
  return `${safe(roll.name?.trim() || filmName)}_${String(shot.frame).padStart(2, "0")}.jpg`;
}

/**
 * Text to go with the share, where the app takes some: film and exposure for one frame,
 * a short line for several. Place names only when location is kept.
 */
export function shareCaption(
  frames: { roll: Roll; shot: Shot }[],
  names: { film: (id: string) => string; camera: (id: string) => string },
  opts: ShareOptions,
  title?: string,
): string {
  if (frames.length === 1) {
    const { roll, shot } = frames[0];
    const iso = roll.iso ? ` @ ${roll.iso}` : "";
    return [
      `${names.film(roll.filmStockId)}${iso}`,
      names.camera(roll.cameraId),
      shot.shutter, shot.aperture,
      opts.keepLocation ? shot.locationLabel ?? roll.locationLabel : undefined,
    ].filter(Boolean).join(" · ");
  }
  const films = [...new Set(frames.map((f) => names.film(f.roll.filmStockId)))];
  const filmText = films.length > 2 ? `${films.slice(0, 2).join(", ")} and more` : films.join(" and ");
  return `${title ? `${title}: ` : ""}${frames.length} frames on ${filmText}`;
}
