import type { Roll, Shot } from "@/types";
import { advisorSummary } from "./advisorSummary";

const shot = (o: Partial<Shot>): Shot => ({ id: `s${o.frame}`, frame: 1, ...o } as Shot);
const roll = (o: Partial<Roll>): Roll => ({
  id: "r", name: "Grandma's house in Lisbon", filmStockId: "hp5", cameraId: "fm2", lensId: "l50", iso: "800", frameCount: 36,
  status: "Archived", loadedAt: "2026-04-01", shots: [], createdAt: "2026-04-01", updatedAt: "", pushPull: "+1",
  developer: "HC-110", dilution: "B", devTime: "7:30", devTemp: "20°C", locationLabel: "Alfama", notes: "roll note",
  ...o,
} as Roll);
const gear = {
  filmStocks: [{ id: "hp5", name: "Ilford HP5 Plus", iso: 400 }, { id: "gold", name: "Kodak Gold 200", iso: 200 }],
  cameras: [{ id: "fm2", name: "Nikon FM2" }],
  lenses: [{ id: "l50", name: "Nikkor 50mm f/1.4" }],
} as never;

const rolls = [
  roll({
    id: "a", shots: [
      shot({ frame: 1, rating: 5, lighting: "Overcast", weather: "Cloudy", shutter: "1/125", aperture: "f/5.6", tags: ["street"],
        subject: "Maria", locationLabel: "Rua Augusta", location: { latitude: 38.71, longitude: -9.14 }, notes: "frame note" }),
      shot({ frame: 2, rating: 3, lighting: "Overcast" }),
    ],
  }),
  roll({ id: "b", filmStockId: "gold", iso: "200", pushPull: undefined, developer: undefined, labAt: "2026-05-02", loadedAt: "2026-05-01", shots: [shot({ frame: 1, rating: 2 })] }),
];

it("covers film, gear, exposure, development and ratings", () => {
  const s = advisorSummary(rolls, gear, { includeNotes: false });
  expect(s).toContain("Rolls: 2. Frames logged: 3, rated: 3 (average 3.3★ of 5)");
  expect(s).toContain("Ilford HP5 Plus (box ISO 400): 1 roll, shot at ISO 800 ×1; 2 rated frames, average 4.0★");
  expect(s).toContain("Roll 1: Ilford HP5 Plus at ISO 800 (push/pull +1); Nikon FM2 + Nikkor 50mm f/1.4");
  expect(s).toContain("developed in HC-110 B 7:30 20°C");
  expect(s).toContain("Roll 2: Kodak Gold 200 at ISO 200");
  expect(s).toContain("lab developed");
  expect(s).toContain("Lighting on frames: Overcast ×2");
  expect(s).toContain("Tags: street ×1");
});

it("never includes places, GPS, roll names or subjects", () => {
  const s = advisorSummary(rolls, gear, { includeNotes: true });
  for (const secret of ["Lisbon", "Grandma", "Alfama", "Rua Augusta", "38.71", "-9.14", "Maria"]) expect(s).not.toContain(secret);
});

it("includes notes only when allowed", () => {
  expect(advisorSummary(rolls, gear, { includeNotes: false })).not.toContain("note");
  const withNotes = advisorSummary(rolls, gear, { includeNotes: true });
  expect(withNotes).toContain("roll note");
  expect(withNotes).toContain("frame 1: frame note");
});

it("keeps the newest rolls when it's too long", () => {
  const many = Array.from({ length: 200 }, (_, i) => roll({ id: `r${i}`, loadedAt: `2026-01-${String((i % 28) + 1).padStart(2, "0")}`, createdAt: String(i).padStart(4, "0") }));
  const s = advisorSummary(many, gear, { includeNotes: false, maxLength: 3000 });
  expect(s.length).toBeLessThanOrEqual(3000);
  expect(s).toMatch(/Rolls \(newest \d+; \d+ older left out for length\):/);
  expect(s).toContain("Roll 200:");
  expect(s).not.toContain("Roll 1:");
});
