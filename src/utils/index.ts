import { colorScheme } from "@/theme/themedStyles";
// ── ID generation ─────────────────────────────────────────────────────────────
export function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// ── Date formatting ───────────────────────────────────────────────────────────
export function formatDate(iso?: string): string {
  if (!iso) return "—";
  // A bare date ("2026-10-20") is a calendar day, not midnight UTC: read it as local
  // so it doesn't show as the day before west of UTC.
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  const date = day ? new Date(+day[1], +day[2] - 1, +day[3]) : new Date(iso);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/** Today's calendar date where the user is (not in UTC, which is tomorrow on a US evening). */
export function todayISO(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// ── Cameras ───────────────────────────────────────────────────────────────────
/** Your own cameras, plus any built-in camera a roll already uses (`keepId` too, e.g. the roll being edited). */
export function pickableCameras<C extends { id: string; isCustom: boolean }>(
  cameras: C[], rolls: { cameraId: string }[], keepId?: string,
): C[] {
  const used = new Set(rolls.map((r) => r.cameraId));
  return cameras.filter((c) => c.isCustom || used.has(c.id) || c.id === keepId);
}

// ── Film inventory ────────────────────────────────────────────────────────────
/** A month-only expiry ("2026-06") lasts to the end of that month. */
export function isExpired(expiresAt?: string, today = todayISO()): boolean {
  if (!expiresAt) return false;
  return /^\d{4}-\d{2}$/.test(expiresAt) ? expiresAt < today.slice(0, 7) : expiresAt < today;
}

export function rollsRemaining(p: { quantity: number; quantityLoaded: number }): number {
  return Math.max(0, p.quantity - p.quantityLoaded);
}

export function hasDuplicateRollName(
  name: string,
  rolls: { id: string; name?: string }[],
  excludeId?: string,
): boolean {
  const normalized = name.trim().toLowerCase();
  return normalized.length > 0 && rolls.some(
    (roll) => roll.id !== excludeId && roll.name?.trim().toLowerCase() === normalized,
  );
}

// ── Frame validation ──────────────────────────────────────────────────────────
/**
 * Returns an error message if reducing frameCount would orphan existing shots.
 * Returns null if the change is safe.
 */
export function validateFrameCountChange(
  currentShots: number,
  newFrameCount: number
): string | null {
  if (newFrameCount < currentShots) {
    return `This roll has ${currentShots} frames already logged. Reducing to ${newFrameCount} would exceed the frame count. Delete excess frames first, or choose a higher count.`;
  }
  return null;
}

// ── Roll progress ─────────────────────────────────────────────────────────────
export function rollProgress(shotCount: number, frameCount: number): number {
  return Math.min(1, shotCount / Math.max(1, frameCount));
}

// ── Status color map ─────────────────────────────────────────────────────────
const LIGHT_STATUS: Record<string, { bg: string; fg: string }> = {
  Shooting:         { bg: "#f3e3bd", fg: "#6e4f05" },
  "To Develop":     { bg: "#efe6c4", fg: "#665410" },
  "In Development": { bg: "#f4d9d3", fg: "#8a2f20" },
  "In Lab":         { bg: "#dfdff3", fg: "#3a3a8a" },
  "In Scanning":    { bg: "#e4e4e4", fg: "#454545" },
  Archived:         { bg: "#e7e3da", fg: "#4a4a4a" },
};

export function statusColors(status: string): { bg: string; fg: string } {
  if (colorScheme() === "light") return LIGHT_STATUS[status] ?? LIGHT_STATUS.Archived;
  const map: Record<string, { bg: string; fg: string }> = {
    Shooting:         { bg: "#2a1a00", fg: "#b8860b" },
    "To Develop":     { bg: "#2a2410", fg: "#c9a227" },
    "In Development": { bg: "#2a1a1a", fg: "#e68c7c" },
    "In Lab":         { bg: "#1a1a2a", fg: "#a9a9ee" },
    "In Scanning":    { bg: "#2a2a2a", fg: "#aaaaaa" },
    Archived:         { bg: "#1a1a1a", fg: "#aaaaaa" },
  };
  return map[status] ?? { bg: "#1a1a1a", fg: "#aaaaaa" };
}
