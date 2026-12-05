import { zipSync } from "fflate";

export type ShareOutcome = "shared" | "saved" | "cancelled";

function download(name: string, bytes: Uint8Array, type: string) {
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const url = URL.createObjectURL(new Blob([buffer], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Web: the browser's share sheet with the photos where it supports sharing files (Safari,
 * Chrome on phones, Edge/Chrome on Windows and Mac). Elsewhere they're downloaded: one JPEG,
 * or a ZIP of several.
 */
export async function shareFiles(files: { name: string; bytes: Uint8Array }[], info: { title: string; text?: string }): Promise<ShareOutcome> {
  const asFiles = files.map((f) => new File([f.bytes.buffer.slice(f.bytes.byteOffset, f.bytes.byteOffset + f.bytes.byteLength) as ArrayBuffer], f.name, { type: "image/jpeg" }));
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: asFiles })) {
    try {
      await nav.share({ files: asFiles, title: info.title, text: info.text });
      return "shared";
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return "cancelled";
      // Some browsers refuse at the last step (e.g. too many files): fall back to a download.
    }
  }
  if (files.length === 1) download(files[0].name, files[0].bytes, "image/jpeg");
  else download(`${info.title.replace(/[\\/:*?"<>|]+/g, "-")}.zip`, zipSync(Object.fromEntries(files.map((f) => [f.name, f.bytes])), { level: 0 }), "application/zip");
  return "saved";
}

/** Whether this browser can hand photos to other apps (otherwise they're downloaded). */
export function canShareFiles(): boolean {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  try {
    return !!nav.share && !!nav.canShare?.({ files: [new File([new Uint8Array([0xff, 0xd8, 0xff])], "x.jpg", { type: "image/jpeg" })] });
  } catch {
    return false;
  }
}
