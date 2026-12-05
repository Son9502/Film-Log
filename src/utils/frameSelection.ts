import type { Roll } from "@/types";

/** Adds the id to the selection, or removes it if it's already there. */
export function toggleSelected(selected: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(selected);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

/** Drops ids that no longer match a frame (deleted here or by another device's sync). */
export function pruneSelection(selected: ReadonlySet<string>, roll: Pick<Roll, "shots">): Set<string> {
  const ids = new Set(roll.shots.map((s) => s.id));
  return new Set([...selected].filter((id) => ids.has(id)));
}

/**
 * Removes the given frames from a roll. Remaining frames keep their numbers, so they
 * still match the numbers printed on the negatives.
 */
export function withoutShots(roll: Roll, shotIds: Iterable<string>, now: string): Roll {
  const remove = new Set(shotIds);
  if (!roll.shots.some((s) => remove.has(s.id))) return roll;
  return { ...roll, shots: roll.shots.filter((s) => !remove.has(s.id)), updatedAt: now };
}

/** The confirmation line shown before deleting the selected frames. */
export function deleteConfirmText(roll: Pick<Roll, "shots">, selected: ReadonlySet<string>): string {
  const picked = roll.shots.filter((s) => selected.has(s.id));
  const n = picked.length;
  const scanned = picked.filter((s) => s.scanUri).length;
  const what = n === 1 ? "this frame" : `these ${n} frames`;
  const scans = scanned === 0 ? "" : scanned === n ? (n === 1 ? " and its scan" : " and their scans") : ` and ${scanned} scan${scanned === 1 ? "" : "s"}`;
  return `Delete ${what}${scans}? Other frames keep their numbers. This can't be undone.`;
}
