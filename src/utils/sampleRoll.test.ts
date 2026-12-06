import { DEFAULT_CAMERAS, DEFAULT_FILM_STOCKS } from "@/constants";
import { computeBadgeStats } from "./badges";
import { advisorSummary } from "./advisorSummary";
import { emptyMeta, pendingOps, reconcile } from "./rollMerge";
import { buildSampleRoll, hasSampleRoll } from "./sampleRoll";

const sample = buildSampleRoll("sample1", new Date("2026-12-05T12:00:00Z"));

it("uses film and a camera the app already has", () => {
  expect(DEFAULT_FILM_STOCKS.some((f) => f.id === sample.filmStockId)).toBe(true);
  expect(DEFAULT_CAMERAS.some((c) => c.id === sample.cameraId)).toBe(true);
  expect(sample.sample).toBe(true);
  expect(sample.shots.length).toBeGreaterThan(3);
  expect(new Set(sample.shots.map((s) => s.id)).size).toBe(sample.shots.length);
  expect(hasSampleRoll([sample])).toBe(true);
});

it("is never uploaded by sync", () => {
  expect(pendingOps([sample], emptyMeta())).toEqual([]);
});

it("survives a sync untouched, and isn't treated as deleted", () => {
  const result = reconcile([sample], emptyMeta(), { rolls: [], shots: [], tombstones: new Set() });
  expect(result.rolls).toEqual([sample]);
  expect(result.conflicts).toEqual([]);
  expect(result.notices).toEqual([]);
  expect(result.meta).toEqual(emptyMeta());
});

it("doesn't count towards badges or the advisor's summary", () => {
  expect(computeBadgeStats([sample], [], [], [], undefined)).toEqual(computeBadgeStats([], [], [], [], undefined));
  expect(advisorSummary([sample], { filmStocks: DEFAULT_FILM_STOCKS, cameras: DEFAULT_CAMERAS, lenses: [] }, { includeNotes: true })).toContain("Rolls: 0.");
});
