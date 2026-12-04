/**
 * Screen-size breakpoints. Below WIDE_MIN_WIDTH the app uses the phone layout
 * (bottom tabs, one screen at a time); from it up, a sidebar and side-by-side panes.
 */
export const WIDE_MIN_WIDTH = 1024;
/** Readable width for single-column screens on a wide window. */
export const CONTENT_MAX_WIDTH = 760;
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
