import type { Project, Roll, Shot } from "@/types";
import {
  PROJECT_FRAMES_MAX, addFrames, moveFrame, projectCover, projectFrames, projectSummary,
  mergeProjects, smartDescription, suggestedKeepers, validateProject,
} from "./projects";

const shot = (id: string, o: Partial<Shot> = {}): Shot => ({ id, frame: 1, ...o } as Shot);
const roll = (id: string, filmStockId: string, shots: Shot[]): Roll => ({
  id, filmStockId, cameraId: "fm2", iso: "400", frameCount: 36, status: "Archived",
  loadedAt: "2026-04-01", shots, createdAt: "", updatedAt: "",
} as Roll);
const names = { film: (id: string) => ({ hp5: "HP5+", portra: "Portra 400", gold: "Gold 200" } as Record<string, string>)[id] ?? id, camera: (id: string) => id, lens: () => undefined };
const project = (o: Partial<Project>): Project => ({ id: "p", title: "Lisbon", shotIds: [], createdAt: "", updatedAt: "", ...o });

const rolls = [
  roll("r1", "hp5", [shot("a", { frame: 1, rating: 5, tags: ["night"], scanUri: "u/a.jpg" }), shot("b", { frame: 2, rating: 2 }), shot("c", { frame: 3, rating: 4 })]),
  roll("r2", "portra", [shot("d", { frame: 1, scanUri: "u/d.jpg" }), shot("e", { frame: 2, rating: 4, tags: ["night"] })]),
  roll("r3", "gold", [shot("f", { frame: 1 })]),
];

describe("projectFrames", () => {
  it("keeps the owner's order and skips frames that were deleted", () => {
    const hits = projectFrames(project({ shotIds: ["d", "gone", "a"] }), rolls, names);
    expect(hits.map((h) => h.shot.id)).toEqual(["d", "a"]);
    expect(hits[0].roll.id).toBe("r2");
  });

  it("fills a smart project from its search, best first", () => {
    const hits = projectFrames(project({ smart: { text: "#night", minRating: 4 } }), rolls, names);
    expect(hits.map((h) => h.shot.id)).toEqual(["a", "e"]);
  });
});

describe("projectCover", () => {
  const frames = projectFrames(project({ shotIds: ["b", "d", "a"] }), rolls, names);
  it("uses the chosen cover", () => {
    expect(projectCover(project({ coverShotId: "a" }), frames)?.shot.id).toBe("a");
  });
  it("falls back to the first scanned frame when the cover is missing or unscanned", () => {
    expect(projectCover(project({ coverShotId: "zzz" }), frames)?.shot.id).toBe("d");
    expect(projectCover(project({ coverShotId: "b" }), frames)?.shot.id).toBe("d");
  });
});

it("summarises frames, rolls and films", () => {
  const all = projectFrames(project({ shotIds: ["a", "b", "d", "f"] }), rolls, names);
  expect(projectSummary(all, names.film)).toBe("4 frames · 3 rolls · HP5+, Portra 400 +1");
  expect(projectSummary(all.slice(0, 1), names.film)).toBe("1 frame · 1 roll · HP5+");
  expect(projectSummary([], names.film)).toBe("No frames yet");
});

it("describes a smart search", () => {
  expect(smartDescription({ text: " #night ", minRating: 4, scannedOnly: true })).toBe("“#night” · 4★ or more · with scans");
  expect(smartDescription({})).toBe("Every frame");
});

describe("editing the frame list", () => {
  it("adds without duplicates and stops at the limit", () => {
    expect(addFrames(["a"], ["b", "a", "c", "b"])).toEqual(["a", "b", "c"]);
    const full = Array.from({ length: PROJECT_FRAMES_MAX - 1 }, (_, i) => `x${i}`);
    expect(addFrames(full, ["y", "z"])).toHaveLength(PROJECT_FRAMES_MAX);
  });

  it("moves a frame one place, and not past either end", () => {
    expect(moveFrame(["a", "b", "c"], "b", -1)).toEqual(["b", "a", "c"]);
    expect(moveFrame(["a", "b", "c"], "b", 1)).toEqual(["a", "c", "b"]);
    expect(moveFrame(["a", "b", "c"], "a", -1)).toEqual(["a", "b", "c"]);
    expect(moveFrame(["a", "b", "c"], "c", 1)).toEqual(["a", "b", "c"]);
    expect(moveFrame(["a"], "missing", 1)).toEqual(["a"]);
  });
});

it("suggests keepers from rolls already in the project", () => {
  expect(suggestedKeepers(project({ shotIds: ["a"] }), rolls)).toEqual(["c"]);
  expect(suggestedKeepers(project({ shotIds: ["a", "d"] }), rolls)).toEqual(["c", "e"]);
  expect(suggestedKeepers(project({ smart: {} }), rolls)).toEqual([]);
});

it("validates the title and description", () => {
  expect(validateProject({ title: "  " })).toMatch(/title/);
  expect(validateProject({ title: "x".repeat(121) })).toMatch(/120/);
  expect(validateProject({ title: "Lisbon", blurb: "x".repeat(2001) })).toMatch(/2000/);
  expect(validateProject({ title: "Lisbon" })).toBeNull();
});

describe("mergeProjects", () => {
  const now = "2026-12-05T00:00:00Z";
  it("keeps the newer copy, uploads newer local edits and marks cloud copies synced", () => {
    const local = [project({ id: "a", title: "mine", updatedAt: "2026-12-02" }), project({ id: "b", title: "old", updatedAt: "2026-12-01" })];
    const remote = [project({ id: "a", title: "cloud", updatedAt: "2026-12-01" }), project({ id: "b", title: "cloud b", updatedAt: "2026-12-03" })];
    const { projects, upload } = mergeProjects(local, remote, now);
    expect(projects.map((p) => [p.id, p.title, p.syncedAt])).toEqual([["a", "mine", now], ["b", "cloud b", now]]);
    expect(upload.map((p) => p.id)).toEqual(["a"]);
  });

  it("uploads projects made on this device, and drops ones deleted on another device", () => {
    const local = [project({ id: "new" }), project({ id: "gone", syncedAt: "2026-12-01" })];
    const { projects, upload } = mergeProjects(local, [], now);
    expect(projects.map((p) => p.id)).toEqual(["new"]);
    expect(upload.map((p) => p.id)).toEqual(["new"]);
  });
});
