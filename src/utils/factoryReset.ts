import type { Camera, ChemicalSet, DevBatch, FilmPurchase, FilmStock, LabDropoff, Lens, LocationJournal, Roll } from "@/types";

export interface ResetSummary {
  rolls: number;
  frames: number;
  scans: number;
  stash: number;
  dropoffs: number;
  chemistry: number;
  batches: number;
  journals: number;
  gear: number;
}

/** What a factory reset would delete, for the confirmation. */
export function resetSummary(d: {
  rolls: Roll[]; purchases: FilmPurchase[]; dropoffs: LabDropoff[]; chemSets: ChemicalSet[];
  batches: DevBatch[]; journals: LocationJournal[]; lenses: Lens[]; cameras: Camera[]; filmStocks: FilmStock[];
}): ResetSummary {
  return {
    rolls: d.rolls.length,
    frames: d.rolls.reduce((n, r) => n + r.shots.length, 0),
    scans: d.rolls.reduce((n, r) => n + r.shots.filter((s) => s.scanUri).length, 0),
    stash: d.purchases.length,
    dropoffs: d.dropoffs.length,
    chemistry: d.chemSets.length,
    batches: d.batches.length,
    journals: d.journals.length,
    // Built-in cameras and film stocks aren't yours to delete; they come back with the app.
    gear: d.lenses.length + d.cameras.filter((c) => c.isCustom).length + d.filmStocks.filter((f) => f.isCustom).length,
  };
}

/** The summary as short lines, leaving out what's empty. */
export function resetSummaryLines(s: ResetSummary): string[] {
  const n = (count: number, one: string, many = `${one}s`) => (count ? `${count} ${count === 1 ? one : many}` : "");
  return [
    [n(s.rolls, "roll"), n(s.frames, "frame"), n(s.scans, "scan")].filter(Boolean).join(", "),
    n(s.stash, "film stash entry", "film stash entries"),
    n(s.dropoffs, "lab drop-off"),
    [n(s.chemistry, "chemical set"), n(s.batches, "batch", "batches")].filter(Boolean).join(", "),
    n(s.journals, "location journal"),
    n(s.gear, "piece of your own gear (lenses, cameras, film stocks)", "pieces of your own gear (lenses, cameras, film stocks)"),
  ].filter(Boolean);
}

/** Typing this word is the last step before a reset. */
export const RESET_WORD = "RESET";

export function resetConfirmed(typed: string): boolean {
  return typed.trim().toUpperCase() === RESET_WORD;
}
