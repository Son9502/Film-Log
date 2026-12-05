import type { Roll } from "@/types";
import { resetConfirmed, resetSummary, resetSummaryLines } from "./factoryReset";

const data = {
  rolls: [{ shots: [{ scanUri: "a" }, {}] }, { shots: [] }] as unknown as Roll[],
  purchases: [{}] as any, dropoffs: [] as any, chemSets: [{}, {}] as any, batches: [{}] as any, journals: [] as any,
  lenses: [{}] as any, cameras: [{ isCustom: true }, { isCustom: false }] as any, filmStocks: [{ isCustom: false }] as any,
};

describe("resetSummary", () => {
  it("counts what a reset deletes, but not built-in gear", () => {
    expect(resetSummary(data)).toEqual({ rolls: 2, frames: 2, scans: 1, stash: 1, dropoffs: 0, chemistry: 2, batches: 1, journals: 0, gear: 2 });
  });
  it("lists only what's there", () => {
    expect(resetSummaryLines(resetSummary(data))).toEqual([
      "2 rolls, 2 frames, 1 scan",
      "1 film stash entry",
      "2 chemical sets, 1 batch",
      "2 pieces of your own gear (lenses, cameras, film stocks)",
    ]);
  });
});

describe("resetConfirmed", () => {
  it("needs the word typed, in any case", () => {
    expect(resetConfirmed("reset ")).toBe(true);
    expect(resetConfirmed("res")).toBe(false);
    expect(resetConfirmed("")).toBe(false);
  });
});
