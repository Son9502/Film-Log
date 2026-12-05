import type { Project, Roll } from "@/types";
import { KEEPER_RATING, searchFrames, type FrameHit, type FrameNames } from "@/utils/frameSearch";

/** Limits shared with supabase/25_projects.sql. */
export const PROJECT_TITLE_MAX = 120;
export const PROJECT_BLURB_MAX = 2000;
export const PROJECT_FRAMES_MAX = 2000;

/** Where every frame lives, so hand-picked ids can be looked up quickly. */
function frameIndex(rolls: Roll[]): Map<string, FrameHit> {
  const index = new Map<string, FrameHit>();
  for (const roll of rolls) for (const shot of roll.shots) index.set(shot.id, { roll, shot });
  return index;
}

/**
 * A project's frames, in display order. Hand-picked frames that no longer exist (frame or
 * roll deleted) are skipped; a smart project runs its saved search, best-rated first.
 */
export function projectFrames(project: Project, rolls: Roll[], names: FrameNames): FrameHit[] {
  if (project.smart) {
    return searchFrames(rolls, { ...project.smart, sort: "best" }, names);
  }
  const index = frameIndex(rolls);
  const hits: FrameHit[] = [];
  for (const id of project.shotIds) {
    const hit = index.get(id);
    if (hit) hits.push(hit);
  }
  return hits;
}

/** The cover: the chosen frame if it's still in the project, else the first frame with a scan. */
export function projectCover(project: Project, frames: FrameHit[]): FrameHit | undefined {
  return frames.find((f) => f.shot.id === project.coverShotId && f.shot.scanUri)
    ?? frames.find((f) => f.shot.scanUri);
}

/** "18 frames · 4 rolls · HP5+, Portra 400" (at most two film names). */
export function projectSummary(frames: FrameHit[], filmName: (id: string) => string): string {
  const rollIds = new Set(frames.map((f) => f.roll.id));
  const films = [...new Set(frames.map((f) => filmName(f.roll.filmStockId)))];
  const parts = [
    `${frames.length} ${frames.length === 1 ? "frame" : "frames"}`,
    `${rollIds.size} ${rollIds.size === 1 ? "roll" : "rolls"}`,
  ];
  if (films.length > 0) parts.push(films.length > 2 ? `${films.slice(0, 2).join(", ")} +${films.length - 2}` : films.join(", "));
  return frames.length === 0 ? "No frames yet" : parts.join(" · ");
}

/** Describes a smart project's search, e.g. "#night · 4★ or more · with scans". */
export function smartDescription(q: NonNullable<Project["smart"]>): string {
  const parts = [q.text?.trim() ? `“${q.text.trim()}”` : "", q.minRating ? `${q.minRating}★ or more` : "", q.scannedOnly ? "with scans" : ""]
    .filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : "Every frame";
}

/** Adds frames to the end, skipping ones already there, up to the limit. */
export function addFrames(shotIds: string[], add: string[]): string[] {
  const have = new Set(shotIds);
  const next = [...shotIds];
  for (const id of add) {
    if (next.length >= PROJECT_FRAMES_MAX) break;
    if (!have.has(id)) { next.push(id); have.add(id); }
  }
  return next;
}

/** Moves a frame one place earlier (-1) or later (+1); unchanged at either end. */
export function moveFrame(shotIds: string[], id: string, by: -1 | 1): string[] {
  const i = shotIds.indexOf(id);
  const j = i + by;
  if (i < 0 || j < 0 || j >= shotIds.length) return shotIds;
  const next = [...shotIds];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/** Keepers not yet in the project from the rolls it already uses: the "you missed these" suggestion. */
export function suggestedKeepers(project: Project, rolls: Roll[]): string[] {
  if (project.smart) return [];
  const inProject = new Set(project.shotIds);
  const rollIds = new Set(rolls.filter((r) => r.shots.some((s) => inProject.has(s.id))).map((r) => r.id));
  return rolls
    .filter((r) => rollIds.has(r.id))
    .flatMap((r) => r.shots)
    .filter((s) => !inProject.has(s.id) && (s.rating ?? 0) >= KEEPER_RATING)
    .map((s) => s.id);
}

/** A trimmed project ready to save, or the reason it can't be. */
export function validateProject(p: Pick<Project, "title" | "blurb">): string | null {
  const title = p.title.trim();
  if (!title) return "Give the project a title.";
  if (title.length > PROJECT_TITLE_MAX) return `Keep the title under ${PROJECT_TITLE_MAX} characters.`;
  if ((p.blurb ?? "").length > PROJECT_BLURB_MAX) return `Keep the description under ${PROJECT_BLURB_MAX} characters.`;
  return null;
}

/**
 * Merges the cloud's projects with this device's. The newer copy of each wins. Projects
 * only on this device are kept and uploaded, unless they were in the cloud before
 * (syncedAt), which means another device deleted them.
 */
export function mergeProjects(local: Project[], remote: Project[], now: string): { projects: Project[]; upload: Project[] } {
  const remoteById = new Map(remote.map((r) => [r.id, r]));
  const localById = new Map(local.map((l) => [l.id, l]));
  const upload: Project[] = [];
  const kept: Project[] = [];
  for (const l of local) {
    const r = remoteById.get(l.id);
    if (!r) {
      if (l.syncedAt) continue; // deleted elsewhere
      kept.push(l);
      upload.push(l);
    } else if (l.updatedAt > r.updatedAt) {
      upload.push(l);
    }
  }
  const fromCloud = remote.map((r) => {
    const l = localById.get(r.id);
    return { ...(l && l.updatedAt > r.updatedAt ? l : r), syncedAt: now };
  });
  return { projects: [...kept, ...fromCloud], upload };
}
