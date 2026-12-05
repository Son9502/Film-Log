import type { ImageKind } from "@/utils/scanUploadSafety";

/** Long edge of the preview Film Log keeps in the cloud; enough for the app, film strip and contact sheet. */
export const PREVIEW_MAX_EDGE = 2048;
/** JPEG quality for previews (0–1). */
export const PREVIEW_QUALITY = 0.85;
/** A JPEG this small is uploaded as it is. */
export const SMALL_JPEG_BYTES = 1.5 * 1024 * 1024;

/** Whether a scan should be shrunk to a preview before upload. */
export function needsPreview(kind: ImageKind | null, bytes: number): boolean {
  return !(kind === "jpeg" && bytes <= SMALL_JPEG_BYTES);
}

/** The preview's size: the long edge capped at `max`, aspect kept, never enlarged. */
export function previewSize(width: number, height: number, max = PREVIEW_MAX_EDGE): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width, height };
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
