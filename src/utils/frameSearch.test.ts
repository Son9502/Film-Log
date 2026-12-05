import type { Roll, Shot } from "@/types";
import { KEEPER_RATING, normalizeAperture, orderFrames, searchFrames } from "./frameSearch";

const shot = (o: Partial<Shot>): Shot => ({ id: `s${o.frame}`, frame: 1, ...o } as Shot);
const roll = (o: Partial<Roll>): Roll => ({
  id: "r", filmStockId: "hp5", cameraId: "fm2", iso: "400", frameCount: 36, status: "Archived",
  loadedAt: "2026-11-01", shots: [], createdAt: "", updatedAt: "", ...o,
} as Roll);
const names = {
  film: (id: string) => ({ hp5: "Ilford HP5 Plus", portra: "Kodak Portra 400" } as Record<string, string>)[id] ?? id,
  camera: (id: string) => ({ fm2: "Nikon FM2", xa: "Olympus XA" } as Record<string, string>)[id] ?? id,
  lens: (id: string) => ({ l50: "Nikkor 50mm f/1.4", l28: "Nikkor 28mm f/2.8" } as Record<string, string>)[id],
};

const street = roll({
  id: "street", name: "Night Walk", lensId: "l50", locationLabel: "Atlanta",
  shots: [
    shot({ frame: 1, aperture: "f/2.8", shutter: "1/60", lighting: "Night", tags: ["street"], rating: 5, timestamp: "2026-11-02 21:00" }),
    shot({ frame: 2, aperture: "f/8", lighting: "Golden Hour", subject: "Bridge", rating: 3, lensId: "l28", timestamp: "2026-11-02 18:00" }),
    shot({ frame: 3, subject: "Market", tags: ["streetfood"], scanUri: "u/a.jpg", timestamp: "2026-11-03 10:00" }),
  ],
});
const portra = roll({
  id: "portra", filmStockId: "portra", cameraId: "xa", loadedAt: "2026-10-01",
  shots: [shot({ frame: 7, subject: "Portrait", rating: 4, locationLabel: "Savannah" })],
});
const all = [street, portra];
const frames = (q: Parameters<typeof searchFrames>[1]) => searchFrames(all, q, names).map((h) => `${h.roll.id}:${h.shot.frame}`);

describe("searchFrames", () => {
  it("returns every frame, newest first, with no query", () => {
    expect(frames({})).toEqual(["street:3", "street:1", "street:2", "portra:7"]);
  });
  it("matches an aperture however it's typed", () => {
    expect(frames({ text: "f/2.8" })).toEqual(["street:1"]);
    expect(frames({ text: "F2.8" })).toEqual(["street:1"]);
    expect(normalizeAperture("ƒ2,8")).toBe("f2.8");
  });
  it("needs every word to match", () => {
    expect(frames({ text: "golden hour" })).toEqual(["street:2"]);
    expect(frames({ text: "golden atlanta" })).toEqual(["street:2"]);
    expect(frames({ text: "golden savannah" })).toEqual([]);
  });
  it("matches a #tag as a whole tag, plain words anywhere", () => {
    expect(frames({ text: "#street" })).toEqual(["street:1"]);
    // A plain word also matches inside tags ("streetfood").
    expect(frames({ text: "street" })).toEqual(["street:3", "street:1"]);
  });
  it("finds the lens a frame was actually shot with", () => {
    expect(frames({ text: "28mm" })).toEqual(["street:2"]);
    expect(frames({ text: "50mm" })).toEqual(["street:3", "street:1"]);
  });
  it("finds by film, camera and place, falling back to the roll's place", () => {
    expect(frames({ text: "portra" })).toEqual(["portra:7"]);
    expect(frames({ text: "olympus" })).toEqual(["portra:7"]);
    expect(frames({ text: "atlanta" })).toEqual(["street:3", "street:1", "street:2"]);
  });
  it("filters keepers and scanned frames", () => {
    expect(frames({ minRating: KEEPER_RATING })).toEqual(["street:1", "portra:7"]);
    expect(frames({ scannedOnly: true })).toEqual(["street:3"]);
  });
  it("sorts best first, unrated last, ties by newest", () => {
    expect(frames({ sort: "best" })).toEqual(["street:1", "portra:7", "street:2", "street:3"]);
  });
});

describe("orderFrames", () => {
  const shots = [shot({ frame: 3 }), shot({ frame: 1, rating: 2 }), shot({ frame: 2, rating: 5 })];
  it("orders by number or best-rated first", () => {
    expect(orderFrames(shots, "number").map((s) => s.frame)).toEqual([1, 2, 3]);
    expect(orderFrames(shots, "best").map((s) => s.frame)).toEqual([2, 1, 3]);
  });
});
