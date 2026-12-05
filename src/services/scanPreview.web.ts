import UTIF from "utif";
import { PREVIEW_QUALITY, previewSize } from "@/utils/scanPreview";

export type PreviewResult = { uri: string } | { data: Uint8Array } | null;

async function toBytes(data: Blob | Uint8Array): Promise<Uint8Array> {
  return data instanceof Uint8Array ? data : new Uint8Array(await data.arrayBuffer());
}

/** First page of a TIFF as pixels; browsers can't decode TIFF themselves. */
function decodeTiff(bytes: Uint8Array): ImageData | null {
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const ifds = UTIF.decode(buffer);
  const page = ifds[0];
  if (!page) return null;
  UTIF.decodeImage(buffer, page);
  const rgba = UTIF.toRGBA8(page);
  if (!page.width || !page.height) return null;
  return new ImageData(new Uint8ClampedArray(rgba), page.width, page.height);
}

/**
 * Web: a JPEG preview of a scan, drawn on a canvas. JPEG and PNG decode in every browser,
 * TIFF through UTIF, HEIC only where the browser supports it (Safari). Null when it can't
 * be decoded, so the original is uploaded instead.
 */
export async function makeScanPreview(input: { uri?: string; data?: Blob | Uint8Array }): Promise<PreviewResult> {
  try {
    const bytes = input.data ? await toBytes(input.data) : input.uri ? new Uint8Array(await (await fetch(input.uri)).arrayBuffer()) : null;
    if (!bytes) return null;
    const isTiff = (bytes[0] === 0x49 && bytes[1] === 0x49) || (bytes[0] === 0x4d && bytes[1] === 0x4d);
    let source: CanvasImageSource;
    let width: number;
    let height: number;
    if (isTiff) {
      const pixels = decodeTiff(bytes);
      if (!pixels) return null;
      const full = new OffscreenCanvas(pixels.width, pixels.height);
      full.getContext("2d")!.putImageData(pixels, 0, 0);
      source = full; width = pixels.width; height = pixels.height;
    } else {
      const bitmap = await createImageBitmap(new Blob([bytes as BlobPart]));
      source = bitmap; width = bitmap.width; height = bitmap.height;
    }
    const size = previewSize(width, height);
    const canvas = new OffscreenCanvas(size.width, size.height);
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, 0, 0, size.width, size.height);
    const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: PREVIEW_QUALITY });
    return { data: new Uint8Array(await blob.arrayBuffer()) };
  } catch (e) {
    console.warn("Couldn't make a scan preview in this browser; uploading the original:", e);
    return null;
  }
}

/** Web: fetches a stored scan once and makes its preview. */
export async function previewFromUrl(url: string): Promise<PreviewResult> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`download failed (HTTP ${response.status})`);
  return makeScanPreview({ data: new Uint8Array(await response.arrayBuffer()) });
}

/** Web: a stored scan as JPEG bytes (JPEGs as they are; other formats turned into a preview). */
export async function storedScanAsJpeg(url: string): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`download failed (HTTP ${response.status})`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return bytes;
  const preview = await makeScanPreview({ data: bytes });
  if (!preview || !("data" in preview)) throw new Error("this browser can't open this scan's format (try Safari or the phone app)");
  return preview.data;
}
