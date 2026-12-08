import { mergeFilmStocks } from "./index";
import { DEFAULT_FILM_STOCKS } from "@/constants";
import type { FilmStock } from "@/types";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("@/services/supabase", () => ({
  supabase: { from: jest.fn(), channel: jest.fn(), removeChannel: jest.fn(), rpc: jest.fn() },
  deleteScan: jest.fn(async () => {}),
  deleteAllScans: jest.fn(async () => {}),
  removeScans: jest.fn(async () => {}),
  shrinkStoredScan: jest.fn(async () => ""),
}));
jest.mock("@/services/rollSyncApi", () => {
  class SyncSetupError extends Error {}
  return { fetchRollSnapshot: jest.fn(), runSyncOp: jest.fn(), SyncSetupError };
});

describe("mergeFilmStocks", () => {
  it("returns only the built-ins when nothing is stored", () => {
    expect(mergeFilmStocks(null)).toEqual(DEFAULT_FILM_STOCKS);
  });

  it("adds newly introduced built-ins even when the stored list lacks them", () => {
    // A stored list from an older version contains a subset of the built-ins.
    const stored = JSON.stringify(DEFAULT_FILM_STOCKS.slice(0, 3));
    expect(mergeFilmStocks(stored)).toEqual(DEFAULT_FILM_STOCKS);
  });

  it("drops stored copies of built-ins and keeps custom stocks", () => {
    const custom: FilmStock = { id: "hand-rolled", name: "Hand Rolled 400", iso: 400, isCustom: true, process: "C-41" };
    const stored = JSON.stringify([...DEFAULT_FILM_STOCKS.slice(0, 2), custom]);
    expect(mergeFilmStocks(stored)).toEqual([...DEFAULT_FILM_STOCKS, custom]);
  });

  it("keeps the stored process for custom stocks", () => {
    const custom: FilmStock = { id: "custom-bw", name: "Custom B&W", iso: 100, isCustom: true, process: "B&W" };
    const result = mergeFilmStocks(JSON.stringify([custom]));
    const kept = result.find((f) => f.id === "custom-bw");
    expect(kept?.process).toBe("B&W");
  });

  it("ignores stored built-in entries that no longer exist in the code", () => {
    const stale: FilmStock = { id: "discontinued-100", name: "Discontinued Film", iso: 100, isCustom: false, process: "C-41" };
    const result = mergeFilmStocks(JSON.stringify([stale]));
    expect(result.some((f) => f.id === "discontinued-100")).toBe(false);
    expect(result).toEqual(DEFAULT_FILM_STOCKS);
  });
});
