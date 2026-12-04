import type { Roll, Shot } from "@/types";
import { deleteConfirmText, pruneSelection, toggleSelected, withoutShots } from "./frameSelection";

const shot = (id: string, frame: number, scanUri?: string) => ({ id, frame, scanUri } as Shot);
const roll = (shots: Shot[]) => ({ id: "r1", shots, updatedAt: "2026-01-01T00:00:00.000Z" } as Roll);

describe("toggleSelected", () => {
  it("adds and removes without changing the original set", () => {
    const start = new Set(["a"]);
    expect([...toggleSelected(start, "b")]).toEqual(["a", "b"]);
    expect([...toggleSelected(start, "a")]).toEqual([]);
    expect([...start]).toEqual(["a"]);
  });
});

describe("pruneSelection", () => {
  it("drops ids whose frames are gone", () => {
    expect([...pruneSelection(new Set(["a", "gone"]), roll([shot("a", 1)]))]).toEqual(["a"]);
  });
});

describe("withoutShots", () => {
  const r = roll([shot("a", 1), shot("b", 2), shot("c", 3), shot("d", 4)]);
  const now = "2026-12-04T12:00:00.000Z";

  it("removes frames from the middle and keeps the other frame numbers", () => {
    const out = withoutShots(r, ["b", "c"], now);
    expect(out.shots.map((s) => s.frame)).toEqual([1, 4]);
    expect(out.updatedAt).toBe(now);
  });

  it("returns the same roll when nothing matches", () => {
    expect(withoutShots(r, ["zzz"], now)).toBe(r);
    expect(withoutShots(r, [], now)).toBe(r);
  });
});

describe("deleteConfirmText", () => {
  const r = roll([shot("a", 1, "u/a.jpg"), shot("b", 2, "u/b.jpg"), shot("c", 3)]);

  it("names one frame and its scan", () => {
    expect(deleteConfirmText(r, new Set(["a"]))).toBe("Delete this frame and its scan? Other frames keep their numbers. This can't be undone.");
  });
  it("says when every selected frame has a scan", () => {
    expect(deleteConfirmText(r, new Set(["a", "b"]))).toMatch(/^Delete these 2 frames and their scans\?/);
  });
  it("counts scans when only some frames have one", () => {
    expect(deleteConfirmText(r, new Set(["a", "c"]))).toMatch(/^Delete these 2 frames and 1 scan\?/);
  });
  it("leaves scans out when none are selected", () => {
    expect(deleteConfirmText(r, new Set(["c"]))).toMatch(/^Delete this frame\?/);
  });
});
