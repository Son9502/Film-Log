export type ScanAssignments = Record<string, number | null>;

export function identifyScanFiles<T extends object>(files: T[]): (T & { id: string })[] {
  return files.map((file, index) => ({ ...file, id: String(index) }));
}

/** Highest frame number a name can claim (36 exposures plus a few extra, or half-frame 72+). */
const MAX_FRAME = 99;

/**
 * The frame number a scanner or lab put in a file name, if there clearly is one.
 * "Strong" names say it's a frame (R1-07, frame-007, 12-digit lab numbering);
 * a plain trailing number (scan_07) is "weak" and only trusted when every file has one.
 * An "A" after the number (07A, the half-step edge marking) means the same frame.
 */
export function frameFromFileName(name: string): { frame: number; strong: boolean } | null {
  const base = (name.split("/").pop() ?? name).replace(/\.[a-z0-9]+$/i, "").trim();
  const num = (s: string) => parseInt(s, 10);
  // Film Log's own export, and "frame 7", "fr_07", "f07"
  let m = base.match(/(?:^|[^a-z])(?:frame|fr|f)[\s_-]*0*(\d{1,3})a?(?![\d.])/i);
  if (m) return { frame: num(m[1]), strong: true };
  // Roll and frame: R1-07, R01_F07, Roll2-12A
  m = base.match(/(?:^|[^a-z0-9])r(?:oll)?[\s_-]*\d{1,4}[\s_-]+(?:f(?:rame)?[\s_-]*)?0*(\d{1,3})a?(?!\d)/i);
  if (m) return { frame: num(m[1]), strong: true };
  // 12-digit lab numbering (e.g. Fuji Frontier): order number, then a 4-digit frame
  m = base.match(/^\d{8}(\d{4})$/);
  if (m) return { frame: num(m[1]), strong: true };
  // A plain trailing number: scan_07, 07A
  m = base.match(/(\d{1,4})a?$/i);
  if (m) return { frame: num(m[1]), strong: false };
  return null;
}

export type MatchMethod = "file names" | "order";

/**
 * Reads frame numbers from the files' names when they clearly carry them: every file has
 * a number, no two share one, they fit a roll (0–99), and either a name says "frame" or
 * "roll" outright, or they're all plain small numbers. Otherwise null: match in order.
 * Frame 0 / 00 (the blank before frame 1) is kept so it can be left unassigned.
 */
export function framesFromFileNames(files: { id: string; name: string }[]): Record<string, number> | null {
  if (files.length === 0) return null;
  const parsed = files.map((f) => ({ id: f.id, hit: frameFromFileName(f.name) }));
  if (parsed.some((p) => !p.hit)) return null;
  const frames = parsed.map((p) => p.hit!.frame);
  if (new Set(frames).size !== frames.length) return null;
  if (frames.some((n) => n > MAX_FRAME)) return null;
  // Plain numbers alone are only trusted as a set: e.g. scan_01…scan_36, not IMG_4821.
  if (files.length === 1 && !parsed[0].hit!.strong) return null;
  return Object.fromEntries(parsed.map((p) => [p.id, p.hit!.frame]));
}

/**
 * Which logged frame each file goes to. By the frame numbers in the file names when they
 * have them (a file whose frame isn't logged yet waits for "Create missing frames"),
 * otherwise in file-name order onto the logged frames.
 */
export function assignScanFrames(
  files: { id: string; name?: string }[],
  frameNumbers: number[],
): ScanAssignments {
  const named = files.every((f) => typeof f.name === "string")
    ? framesFromFileNames(files as { id: string; name: string }[])
    : null;
  if (named) {
    const logged = new Set(frameNumbers);
    return Object.fromEntries(files.map((f) => [f.id, logged.has(named[f.id]) ? named[f.id] : null]));
  }
  return Object.fromEntries(files.map((file, index) => [file.id, frameNumbers[index] ?? null]));
}

export function scanMatchMethod(files: { id: string; name: string }[]): MatchMethod {
  return framesFromFileNames(files) ? "file names" : "order";
}

export function planMissingScanFrames(
  fileIds: string[],
  frameNumbers: number[],
  assignments: ScanAssignments,
  /** Frame numbers read from file names: create exactly those frames. */
  wanted?: Record<string, number>,
): { frames: number[]; assignments: ScanAssignments } {
  const updated = { ...assignments };
  const logged = new Set(frameNumbers);
  if (wanted) {
    // Frame 0 is the blank before frame 1; it isn't created.
    const frames = [...new Set(fileIds
      .filter((id) => updated[id] == null && wanted[id] != null && wanted[id] > 0 && !logged.has(wanted[id]))
      .map((id) => wanted[id]))].sort((a, b) => a - b);
    for (const id of fileIds) {
      if (updated[id] == null && frames.includes(wanted[id])) updated[id] = wanted[id];
    }
    return { frames, assignments: updated };
  }
  const missing = Math.max(0, fileIds.length - frameNumbers.length);
  const first = Math.max(0, ...frameNumbers) + 1;
  const frames = Array.from({ length: missing }, (_, index) => first + index);
  let next = 0;
  for (const fileId of fileIds) {
    if (updated[fileId] == null && next < frames.length) updated[fileId] = frames[next++];
  }
  return { frames, assignments: updated };
}
