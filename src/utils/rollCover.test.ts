import type { Shot } from "@/types";
import { parseRollCardStyle, rollCover } from "./rollCover";

const shot = (frame: number, o: Partial<Shot> = {}): Shot => ({ id: `s${frame}`, frame, ...o } as Shot);

it("uses the best-rated scanned frame as the cover", () => {
  const roll = { shots: [shot(1, { scanUri: "a" }), shot(2, { scanUri: "b", rating: 4 }), shot(3, { rating: 5 }), shot(4, { scanUri: "d", rating: 4 })] };
  const { cover, strip } = rollCover(roll);
  expect(cover?.frame).toBe(2); // frame 3 is rated higher but has no scan; 2 beats 4 on a tie
  expect(strip.map((s) => s.frame)).toEqual([1, 4]);
});

it("falls back to the first scan, and caps the strip", () => {
  const roll = { shots: [5, 3, 9, 7, 1].map((f) => shot(f, { scanUri: `u${f}` })) };
  const { cover, strip } = rollCover(roll);
  expect(cover?.frame).toBe(1);
  expect(strip.map((s) => s.frame)).toEqual([3, 5, 7]);
});

it("has nothing for a roll without scans", () => {
  expect(rollCover({ shots: [shot(1)] })).toEqual({ strip: [] });
});

it("reads the saved style, defaulting to the thumbnail", () => {
  expect(parseRollCardStyle("strip")).toBe("strip");
  expect(parseRollCardStyle("plain")).toBe("plain");
  expect(parseRollCardStyle(undefined)).toBe("compact");
  expect(parseRollCardStyle("huge")).toBe("compact");
});
