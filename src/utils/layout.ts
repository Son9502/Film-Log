/**
 * Screen-size breakpoints. Below WIDE_MIN_WIDTH the app uses the phone layout
 * (bottom tabs, one screen at a time); from it up, a sidebar and side-by-side panes.
 */
export const WIDE_MIN_WIDTH = 1024;
/** Readable width for single-column screens on a wide window. */
export const CONTENT_MAX_WIDTH = 760;
/** Width of the wide-window sidebar. */
export const SIDEBAR_WIDTH = 210;
/** Width of the roll list beside an open roll. */
export const ROLL_LIST_WIDTH = 380;

export type LayoutKind = "phone" | "wide";

export function layoutFor(width: number): LayoutKind {
  return width >= WIDE_MIN_WIDTH ? "wide" : "phone";
}

/** Columns for the frame contact sheet, given the width it has (at least 2, at most 6). */
export function contactSheetColumns(width: number, minTile = 170): number {
  return Math.max(2, Math.min(6, Math.floor(width / minTile)));
}

/** The roll to show beside the list: the chosen one if it's still there, else the first. */
export function pickOpenRoll(ids: string[], chosen: string | null): string | null {
  if (chosen && ids.includes(chosen)) return chosen;
  return ids[0] ?? null;
}

/**
 * The size an image is drawn at when fitted inside a box without cropping.
 * Before the image's real size is known, assume a 3:2 frame (35mm).
 */
export function fitContain(
  image: { width: number; height: number } | undefined,
  boxWidth: number,
  boxHeight: number,
): { width: number; height: number } {
  const w = image && image.width > 0 ? image.width : 3;
  const h = image && image.height > 0 ? image.height : 2;
  const scale = Math.min(boxWidth / w, boxHeight / h);
  return { width: Math.max(0, Math.floor(w * scale)), height: Math.max(0, Math.floor(h * scale)) };
}

/**
 * Side padding that centres a column of at most `maxWidth` in the space beside the sidebar.
 * Used instead of narrowing the screen itself: tab screens must stay full width and
 * opaque, or the inactive tabs kept underneath show through at the sides.
 */
export function centeringPadding(windowWidth: number, maxWidth: number, sidebarWidth = SIDEBAR_WIDTH): number {
  return Math.max(0, Math.floor((windowWidth - sidebarWidth - maxWidth) / 2));
}
