import type { Roll, Shot } from "@/types";
import { deleteRollsConfirmText, pruneRollSelection } from "./rollSelection";

const shot = (scan?: string) => ({ id: Math.random().toString(), frame: 1, scanUri: scan } as Shot);
const roll = (id: string, shots: Shot[]) => ({ id, shots } as Roll);
const rolls = [roll("a", [shot("x"), shot()]), roll("b", [shot("y")]), roll("c", [])];

describe("deleteRollsConfirmText", () => {
  it("counts the frames and scans that go with the rolls", () => {
    expect(deleteRollsConfirmText(rolls, new Set(["a", "b"]))).toBe("Delete these 2 rolls, their 3 frames and 2 scans? This can't be undone.");
  });
  it("speaks of one roll, and leaves out what isn't there", () => {
    expect(deleteRollsConfirmText(rolls, new Set(["b"]))).toBe("Delete this roll, its 1 frame and 1 scan? This can't be undone.");
    expect(deleteRollsConfirmText(rolls, new Set(["c"]))).toBe("Delete this roll? This can't be undone.");
  });
});

describe("pruneRollSelection", () => {
  it("drops rolls that no longer exist", () => {
    expect([...pruneRollSelection(new Set(["a", "gone"]), rolls)]).toEqual(["a"]);
  });
});
