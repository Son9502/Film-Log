import type { Roll } from "@/types";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The confirmation line before deleting the selected rolls, counting what goes with them. */
export function deleteRollsConfirmText(rolls: Roll[], selected: ReadonlySet<string>): string {
  const picked = rolls.filter((r) => selected.has(r.id));
  const frames = picked.reduce((n, r) => n + r.shots.length, 0);
  const scans = picked.reduce((n, r) => n + r.shots.filter((s) => s.scanUri).length, 0);
  const what = picked.length === 1 ? "this roll" : `these ${picked.length} rolls`;
  const extras = [frames ? plural(frames, "frame") : "", scans ? plural(scans, "scan") : ""].filter(Boolean);
  const its = picked.length === 1 ? "its" : "their";
  return `Delete ${what}${extras.length ? `, ${its} ${extras.join(" and ")}` : ""}? This can't be undone.`;
}

/** Drops selected ids whose rolls are gone (deleted here or on another device). */
export function pruneRollSelection(selected: ReadonlySet<string>, rolls: Roll[]): Set<string> {
  const ids = new Set(rolls.map((r) => r.id));
  return new Set([...selected].filter((id) => ids.has(id)));
}
