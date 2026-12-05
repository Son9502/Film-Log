import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import { File, Paths } from "expo-file-system";
import { PREVIEW_QUALITY, previewSize } from "@/utils/scanPreview";

/** What to upload instead of the original: a local file (phones) or bytes (web). */
export type PreviewResult = { uri: string } | { data: Uint8Array } | null;

/**
 * Phones: a JPEG preview of a scan file, made with the system image decoder
 * (JPEG, PNG and HEIC everywhere; TIFF on iOS). Null when it can't be read, so the
 * original is uploaded instead.
 */
export async function makeScanPreview(input: { uri?: string; data?: Blob | Uint8Array }): Promise<PreviewResult> {
  if (!input.uri) return null;
  try {
    const probe = await manipulateAsync(input.uri, [], {});
    const size = previewSize(probe.width, probe.height);
    const resized = await manipulateAsync(
      input.uri,
      size.width < probe.width ? [{ resize: size }] : [],
      { compress: PREVIEW_QUALITY, format: SaveFormat.JPEG },
    );
    return { uri: resized.uri };
  } catch (e) {
    console.warn("Couldn't make a scan preview; uploading the original:", e);
    return null;
  }
}

/** Phones: downloads a stored scan to the cache once and makes its preview. */
export async function previewFromUrl(url: string): Promise<PreviewResult> {
  const temp = new File(Paths.cache, `shrink_${Date.now()}_${Math.random().toString(36).slice(2)}`);
  try {
    const downloaded = await File.downloadFileAsync(url, temp);
    return await makeScanPreview({ uri: downloaded.uri });
  } finally {
    try { if (temp.exists) temp.delete(); } catch { /* cache is cleared by the system anyway */ }
  }
}

/** Phones: a stored scan as JPEG bytes (JPEGs as they are; other formats turned into a preview). */
export async function storedScanAsJpeg(url: string): Promise<Uint8Array> {
  const temp = new File(Paths.cache, `share_${Date.now()}_${Math.random().toString(36).slice(2)}`);
  try {
    const downloaded = await File.downloadFileAsync(url, temp);
    const bytes = await downloaded.bytes();
    if (bytes[0] === 0xff && bytes[1] === 0xd8) return bytes;
    const preview = await makeScanPreview({ uri: downloaded.uri });
    if (!preview || !("uri" in preview)) throw new Error("this phone can't open this scan's format");
    return await new File(preview.uri).bytes();
  } finally {
    try { if (temp.exists) temp.delete(); } catch { /* the system clears the cache anyway */ }
  }
}
