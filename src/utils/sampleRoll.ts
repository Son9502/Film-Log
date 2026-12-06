import type { Roll, Shot } from "@/types";

/**
 * A sample roll to explore the app with (Help & Feedback → Try a sample roll). It stays on
 * this device: never synced, never in badges or the film advisor's summary. Built from the
 * app's own film and camera list, so nothing new is created in Gear.
 */
export function buildSampleRoll(id: string, now: Date): Roll {
  const day = (offset: number) => new Date(now.getTime() - offset * 86_400_000).toISOString().slice(0, 10);
  const frames: [string, string, string, string, number | undefined, string[], string, number, number][] = [
    // shutter, aperture, lighting, weather, rating, tags, subject, lat, lng
    ["1/250", "f/8", "Bright Sun", "Sunny", 3, ["street"], "Tram on the hill", 38.7139, -9.1334],
    ["1/125", "f/5.6", "Overcast", "Overcast", 4, ["street"], "Laundry lines", 38.7118, -9.1299],
    ["1/60", "f/2.8", "Open Shade", "Overcast", 2, [], "Doorway", 38.7110, -9.1290],
    ["1/500", "f/11", "Bright Sun", "Sunny", 5, ["architecture"], "Tiled facade", 38.7104, -9.1361],
    ["1/125", "f/4", "Golden Hour", "Partly Cloudy", 4, ["portrait"], "Friend by the river", 38.7071, -9.1365],
    ["1/30", "f/2", "Indoor Artificial", "Indoor", undefined, ["night"], "Café window", 38.7097, -9.1421],
  ];
  const shots: Shot[] = frames.map(([shutter, aperture, lighting, weather, rating, tags, subject, latitude, longitude], i) => ({
    id: `${id}-f${i + 1}`,
    frame: i + 1,
    shutter, aperture, lighting, weather, rating, tags, subject,
    location: { latitude, longitude },
    locationLabel: "Lisbon",
    timestamp: `${day(9)} ${String(10 + i).padStart(2, "0")}:15`,
    notes: i === 2 ? "Underexposed by a stop; the meter read the bright street." : undefined,
  }));
  return {
    id,
    sample: true,
    name: "Sample: a city walk",
    filmStockId: "hp5-plus",
    cameraId: "nikon-fe",
    iso: "800",
    pushPull: "+1",
    frameCount: 36,
    status: "In Scanning",
    loadedAt: day(10),
    developedAt: day(3),
    developer: "Ilfotec HC",
    dilution: "1+31",
    devTime: "9:00",
    devTemp: "20°C",
    notes: "A sample roll to try things with. Open a frame, search frames, add it to a project, or ask the advisor about pushing HP5. Delete it any time: it never leaves this device.",
    locationLabel: "Lisbon",
    shots,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
}

export const hasSampleRoll = (rolls: Roll[]) => rolls.some((r) => r.sample);
