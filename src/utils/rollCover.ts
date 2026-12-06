import type { Roll, Shot } from "@/types";

/** How rolls look in the Rolls list (Settings → Appearance → Roll cards). */
export type RollCardStyle = "compact" | "strip" | "plain";

export const ROLL_CARD_STYLES: { id: RollCardStyle; label: string; note: string }[] = [
  { id: "compact", label: "Thumbnail", note: "A small cover beside each roll" },
  { id: "strip", label: "Cover strip", note: "A bigger cover and the next few frames" },
  { id: "plain", label: "No photos", note: "Text only; loads no images" },
];

export function parseRollCardStyle(v: unknown): RollCardStyle {
  return v === "strip" || v === "plain" ? v : "compact";
}

/**
 * A roll's cover and strip: the best-rated scanned frame (earliest on a tie), then the
 * next few scanned frames in frame order. Rolls without scans have neither.
 */
export function rollCover(roll: Pick<Roll, "shots">, stripLength = 3): { cover?: Shot; strip: Shot[] } {
  const scanned = roll.shots.filter((s) => s.scanUri).sort((a, b) => a.frame - b.frame);
  if (scanned.length === 0) return { strip: [] };
  const cover = scanned.reduce((best, s) => ((s.rating ?? 0) > (best.rating ?? 0) ? s : best), scanned[0]);
  return { cover, strip: scanned.filter((s) => s.id !== cover.id).slice(0, stripLength) };
}
