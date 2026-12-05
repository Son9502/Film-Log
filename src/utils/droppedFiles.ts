import { ScanFileError, checkScanFile, checkZipSize } from "@/utils/scanUploadSafety";

/** File names Film Log imports as scans. */
export const SCAN_FILE_EXTS = /\.(jpe?g|png|heic|heif|tiff?)$/i;
const ZIP_EXT = /\.zip$/i;
/** Files the system adds that aren't anyone's scans. */
const JUNK = /(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini|__MACOSX\/.*|\._.*)$/i;

export interface DroppedFile {
  name: string;
  size: number;
  /** The first bytes, to check it's really an image (as uploads do). */
  head: Uint8Array | null;
}

export interface DropSort<T> {
  images: T[];
  zips: T[];
  /** What was left out and why, one line each ("notes.txt: not a scan image"). */
  rejected: string[];
}

/**
 * Sorts dropped files into scans to import, ZIPs to unpack and the rest, with a reason for
 * each one left out. Image files get the same check as uploads (not empty, under the size
 * limit, really an image), so a bad file is caught at the drop, not halfway through uploading.
 */
export function sortDroppedFiles<T extends DroppedFile>(files: T[]): DropSort<T> {
  const out: DropSort<T> = { images: [], zips: [], rejected: [] };
  for (const f of files) {
    if (JUNK.test(f.name)) continue;
    const short = f.name.split("/").pop() ?? f.name;
    if (ZIP_EXT.test(f.name)) {
      try { checkZipSize(short, f.size); out.zips.push(f); }
      catch (e) { out.rejected.push(`${short}: ${(e as Error).message}`); }
      continue;
    }
    if (!SCAN_FILE_EXTS.test(f.name)) {
      out.rejected.push(`${short}: not a scan image (JPEG, PNG, TIFF or HEIC)`);
      continue;
    }
    try {
      checkScanFile({ size: f.size, head: f.head });
      out.images.push(f);
    } catch (e) {
      out.rejected.push(`${short}: ${e instanceof ScanFileError ? e.message : String(e)}`);
    }
  }
  // Same order the pickers use: by name, with numbers in number order (frame 2 before 10).
  out.images.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));
  return out;
}

/** "3 files left out" plus the reasons, or null when nothing was. */
export function rejectedNotice(rejected: string[]): string | null {
  if (rejected.length === 0) return null;
  const shown = rejected.slice(0, 5).join("\n");
  const more = rejected.length > 5 ? `\n…and ${rejected.length - 5} more` : "";
  return `${rejected.length} ${rejected.length === 1 ? "file" : "files"} left out:\n${shown}${more}`;
}
