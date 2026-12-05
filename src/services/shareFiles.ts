import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { zipSync } from "fflate";

export type ShareOutcome = "shared" | "saved" | "cancelled";

/**
 * Phones: one photo opens the system share sheet (Messages, Instagram, AirDrop, Save Image…).
 * The share sheet here takes one file, so several are sent as a ZIP.
 */
export async function shareFiles(files: { name: string; bytes: Uint8Array }[], info: { title: string; text?: string }): Promise<ShareOutcome> {
  if (!(await Sharing.isAvailableAsync())) throw new Error("Sharing isn't available on this device.");
  const single = files.length === 1;
  const name = single ? files[0].name : `${info.title.replace(/[\\/:*?"<>|]+/g, "-")}.zip`;
  const bytes = single ? files[0].bytes : zipSync(Object.fromEntries(files.map((f) => [f.name, f.bytes])), { level: 0 });
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  file.write(bytes);
  try {
    await Sharing.shareAsync(file.uri, { mimeType: single ? "image/jpeg" : "application/zip", dialogTitle: info.title, UTI: single ? "public.jpeg" : "public.zip-archive" });
    return "shared";
  } finally {
    // Give the receiving app a moment to copy it before the cache file goes.
    setTimeout(() => { try { if (file.exists) file.delete(); } catch { /* ignore */ } }, 60_000);
  }
}

/** Phones always open the share sheet (several photos as one ZIP). */
export function canShareFiles(): boolean {
  return true;
}
