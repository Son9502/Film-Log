import type { Roll } from "@/types";
import { needsPreview, SMALL_JPEG_BYTES } from "@/utils/scanPreview";

/** A file in the scans bucket, as listed (size from Storage's metadata). */
export interface StoredScan {
  path: string;
  size: number;
  mimetype?: string;
}

/** A stored scan worth shrinking, and the frame that shows it. */
export interface ShrinkItem extends StoredScan {
  rollId: string;
  shotId: string;
}

/** A preview is usually around this size; used only for the estimate shown before shrinking. */
export const TYPICAL_PREVIEW_BYTES = 400 * 1024;

const isJpeg = (s: StoredScan) => s.mimetype === "image/jpeg" || /\.jpe?g$/i.test(s.path);

/**
 * Stored scans that are bigger than a preview needs to be: anything that isn't a small JPEG,
 * and that a frame still shows. Files no frame points at are left for Settings → Reset.
 */
export function planShrink(files: StoredScan[], rolls: Roll[]): ShrinkItem[] {
  const shownBy = new Map<string, { rollId: string; shotId: string }>();
  for (const roll of rolls) for (const shot of roll.shots) if (shot.scanUri) shownBy.set(shot.scanUri, { rollId: roll.id, shotId: shot.id });
  const items: ShrinkItem[] = [];
  for (const file of files) {
    const frame = shownBy.get(file.path);
    if (!frame) continue;
    if (!needsPreview(isJpeg(file) ? "jpeg" : null, file.size)) continue;
    // A JPEG just over the limit gains little; only shrink ones clearly bigger than a preview.
    if (isJpeg(file) && file.size <= SMALL_JPEG_BYTES * 1.5) continue;
    items.push({ ...file, ...frame });
  }
  return items.sort((a, b) => b.size - a.size);
}

/** Where the preview goes: the same frame, as a JPEG. */
export function previewPathFor(item: ShrinkItem, userId: string): string {
  return `${userId}/${item.rollId}/${item.shotId}.jpg`;
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 ** 2) return `${Math.round(bytes / 1024 ** 2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** "12 scans use 640 MB; as previews they'd be about 5 MB." */
export function shrinkSummary(items: ShrinkItem[], storedCount: number): string {
  if (storedCount === 0) return "You have no scans in the cloud. Nothing to shrink.";
  if (items.length === 0) return "All your scans are already previews. Nothing to shrink.";
  const total = items.reduce((n, i) => n + i.size, 0);
  const after = items.length * TYPICAL_PREVIEW_BYTES;
  return `${items.length} ${items.length === 1 ? "scan uses" : "scans use"} ${formatBytes(total)}; as previews they'd be about ${formatBytes(after)}.`;
}
