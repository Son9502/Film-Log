import type { Camera, FilmStock, Lens, Roll } from "@/types";

/**
 * What the film advisor is told about the user's log: film, gear, exposure and development
 * habits, and how frames turned out (ratings). Built on the device, so it's exactly what the
 * user's own log says. Never included: GPS, place names, roll names (they often name
 * places or people), subjects, scans, prices, email. Notes only when the user allows it.
 */
export interface AdvisorSummaryOptions {
  includeNotes: boolean;
  /** Characters; the newest rolls are kept when it's too long. */
  maxLength?: number;
}

export const ADVISOR_SUMMARY_MAX = 12_000;
const NOTE_MAX = 200;

const count = <T,>(items: T[], key: (t: T) => string | undefined) => {
  const m = new Map<string, number>();
  for (const it of items) { const k = key(it)?.trim(); if (k) m.set(k, (m.get(k) ?? 0) + 1); }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
};
const top = (pairs: [string, number][], n = 4) => pairs.slice(0, n).map(([k, v]) => `${k} ×${v}`).join(", ");
const avg = (nums: number[]) => (nums.length ? (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(1) : undefined);
const clip = (s: string) => (s.length > NOTE_MAX ? `${s.slice(0, NOTE_MAX)}…` : s);

export function advisorSummary(
  rolls: Roll[],
  gear: { filmStocks: FilmStock[]; cameras: Camera[]; lenses: Lens[] },
  opts: AdvisorSummaryOptions,
): string {
  const film = (id: string) => gear.filmStocks.find((f) => f.id === id);
  const camera = (id: string) => gear.cameras.find((c) => c.id === id)?.name ?? "unknown camera";
  const lens = (id?: string) => (id ? gear.lenses.find((l) => l.id === id)?.name : undefined);
  // Oldest first, numbered, so the advisor can refer to "Roll 12" without its name.
  const ordered = rolls.filter((r) => !r.sample).sort((a, b) => (a.loadedAt ?? "").localeCompare(b.loadedAt ?? "") || a.createdAt.localeCompare(b.createdAt));
  const frames = ordered.flatMap((r) => r.shots);
  const rated = frames.filter((s) => s.rating);

  const head: string[] = [
    `Rolls: ${ordered.length}. Frames logged: ${frames.length}, rated: ${rated.length}${rated.length ? ` (average ${avg(rated.map((s) => s.rating!))}★ of 5)` : ""}.`,
  ];

  // Per film stock: how much, how it was rated, how it was exposed.
  const byFilm = new Map<string, Roll[]>();
  for (const r of ordered) byFilm.set(r.filmStockId, [...(byFilm.get(r.filmStockId) ?? []), r]);
  if (byFilm.size) head.push("", "Film stocks used:");
  for (const [id, rs] of byFilm) {
    const f = film(id);
    const fr = rs.flatMap((r) => r.shots).filter((s) => s.rating);
    const isos = top(count(rs, (r) => r.iso), 3);
    head.push(`- ${f?.name ?? id}${f?.iso ? ` (box ISO ${f.iso})` : ""}: ${rs.length} roll${rs.length === 1 ? "" : "s"}, shot at ISO ${isos || "?"}${fr.length ? `; ${fr.length} rated frames, average ${avg(fr.map((s) => s.rating!))}★` : ""}`);
  }

  const cams = count(ordered, (r) => camera(r.cameraId));
  const lensCounts = count(ordered, (r) => lens(r.lensId));
  head.push("", `Cameras: ${top(cams, 6) || "none recorded"}.`, `Lenses: ${top(lensCounts, 6) || "none recorded"}.`);
  const lighting = count(frames, (s) => s.lighting);
  const weather = count(frames, (s) => s.weather);
  if (lighting.length) head.push(`Lighting on frames: ${top(lighting, 6)}.`);
  if (weather.length) head.push(`Weather on frames: ${top(weather, 6)}.`);
  const tags = count(frames.flatMap((s) => (s.tags ?? []).map((t) => ({ t }))), (x) => x.t);
  if (tags.length) head.push(`Tags: ${top(tags, 8)}.`);

  // One line per roll, newest kept when trimming.
  const rollLines = ordered.map((r, i) => {
    const f = film(r.filmStockId);
    const shots = r.shots;
    const rs = shots.filter((s) => s.rating).map((s) => s.rating!);
    const dev = r.developer
      ? `developed in ${[r.developer, r.dilution, r.devTime, r.devTemp].filter(Boolean).join(" ")}`
      : r.labDropoffId || r.labAt ? "lab developed" : undefined;
    const exposure = top(count(shots, (s) => [s.shutter, s.aperture].filter(Boolean).join(" ") || undefined), 2);
    const parts = [
      `Roll ${i + 1}: ${f?.name ?? r.filmStockId} at ISO ${r.iso}${r.pushPull && r.pushPull !== "0" ? ` (push/pull ${r.pushPull})` : ""}`,
      camera(r.cameraId) + (lens(r.lensId) ? ` + ${lens(r.lensId)}` : ""),
      `${r.status}, ${shots.length}/${r.frameCount} frames`,
      rs.length ? `ratings avg ${avg(rs)}★ (${rs.filter((n) => n >= 4).length} keepers)` : undefined,
      exposure ? `common exposures ${exposure}` : undefined,
      r.expiresAt ? `film expiry ${r.expiresAt}${r.expiryCompStops ? `, +${r.expiryCompStops} stops for age` : ""}` : undefined,
      dev,
    ].filter(Boolean);
    let line = `- ${parts.join("; ")}.`;
    if (opts.includeNotes) {
      const notes = [r.notes, ...shots.map((s) => (s.notes ? `frame ${s.frame}: ${s.notes}` : undefined))]
        .filter((n): n is string => !!n?.trim())
        .map((n) => clip(n.replace(/\s+/g, " ").trim()));
      if (notes.length) line += ` Notes: ${notes.slice(0, 5).join(" | ")}`;
    }
    return line;
  });

  const max = opts.maxLength ?? ADVISOR_SUMMARY_MAX;
  const header = head.join("\n");
  const kept: string[] = [];
  let length = header.length + 20;
  for (let i = rollLines.length - 1; i >= 0; i--) {
    if (length + rollLines[i].length + 1 > max) break;
    kept.unshift(rollLines[i]);
    length += rollLines[i].length + 1;
  }
  const omitted = rollLines.length - kept.length;
  return [header, "", omitted > 0 ? `Rolls (newest ${kept.length}; ${omitted} older left out for length):` : "Rolls:", ...kept].join("\n");
}
