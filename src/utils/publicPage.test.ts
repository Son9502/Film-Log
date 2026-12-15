import type { Roll, Shot } from "@/types";
import {
  PAGE_ID_LENGTH, createInFlightGuard, newPageId, pageUrl, publicCaption, publicFrames, reportFailureMessage,
} from "./publicPage";

const shot = (frame: number, o: Partial<Shot> = {}): Shot => ({ id: `s${frame}`, frame, ...o } as Shot);
const roll = { id: "r", filmStockId: "hp5", cameraId: "fm2", lensId: "l50", iso: "800", notes: "roll note", locationLabel: "Lisbon" } as unknown as Roll;
const names = { film: () => "HP5+", camera: () => "Nikon FM2", lens: (id: string) => (id === "l50" ? "50mm" : undefined) };

it("makes unguessable, link-safe ids", () => {
  let n = 0;
  const bytes = (len: number) => Uint8Array.from({ length: len }, () => (n++ * 97) % 256);
  const id = newPageId(bytes);
  expect(id).toMatch(new RegExp(`^[a-z0-9]{${PAGE_ID_LENGTH}}$`));
  expect(newPageId(bytes)).not.toBe(id);
  // Bytes 252-255 are skipped so every character is equally likely.
  expect(newPageId((len) => Uint8Array.from({ length: len }, (_, i) => (i % 2 ? 255 : 0)))).toBe("a".repeat(PAGE_ID_LENGTH));
});

it("publishes only scanned frames, and only the public fields", () => {
  const hits = [
    { roll, shot: shot(1, { scanUri: "u/r/s1.jpg", shutter: "1/125", aperture: "f/5.6", location: { latitude: 38.7, longitude: -9.1 }, locationLabel: "Alfama", notes: "secret", subject: "Maria", rating: 5, tags: ["x"] }) },
    { roll, shot: shot(2) },
  ];
  const frames = publicFrames(hits, names);
  expect(frames).toEqual([{ frame: 1, film: "HP5+", camera: "Nikon FM2", lens: "50mm", iso: "800", shutter: "1/125", aperture: "f/5.6", scanPath: "u/r/s1.jpg" }]);
  expect(JSON.stringify(frames)).not.toMatch(/Alfama|Lisbon|secret|Maria|38\.7|note/);
});

it("writes captions and links", () => {
  expect(publicCaption({ film: "HP5+", iso: "800", camera: "Nikon FM2", shutter: "1/125" })).toBe("HP5+ · ISO 800 · Nikon FM2 · 1/125");
  expect(pageUrl("abc123def456", "https://filmlog-theta.vercel.app/")).toBe("https://filmlog-theta.vercel.app/p/abc123def456");
});

describe("reportFailureMessage", () => {
  it("keeps the server's own message, such as a rate limit", () => {
    expect(reportFailureMessage({ name: "FunctionsHttpError" }, "Too many reports. Try again later.")).toBe("Too many reports. Try again later.");
  });
  it("says to check the connection when the request never reached the server", () => {
    expect(reportFailureMessage({ name: "FunctionsFetchError", message: "Failed to send a request to the Edge Function" }))
      .toBe("Couldn't reach Film Log. Check your connection and try again.");
  });
  it("falls back to a retry message for anything else", () => {
    const generic = "Couldn't send the report. Try again in a moment.";
    expect(reportFailureMessage({ name: "FunctionsHttpError" })).toBe(generic);
    expect(reportFailureMessage({ name: "FunctionsRelayError" })).toBe(generic);
    expect(reportFailureMessage(null)).toBe(generic);
    expect(reportFailureMessage("boom")).toBe(generic);
  });
});

describe("createInFlightGuard", () => {
  it("ignores a second send while the first is still running", async () => {
    const guard = createInFlightGuard();
    let calls = 0;
    let finish!: () => void;
    const task = () => { calls++; return new Promise<void>((resolve) => { finish = resolve; }); };
    const first = guard.run(task);
    expect(guard.busy).toBe(true);
    expect(await guard.run(task)).toBe(false);
    expect(calls).toBe(1);
    finish();
    expect(await first).toBe(true);
    expect(guard.busy).toBe(false);
  });
  it("lets the visitor try again after a failed send", async () => {
    const guard = createInFlightGuard();
    await expect(guard.run(() => Promise.reject(new Error("offline")))).rejects.toThrow("offline");
    expect(guard.busy).toBe(false);
    let sent = false;
    expect(await guard.run(async () => { sent = true; })).toBe(true);
    expect(sent).toBe(true);
  });
  it("allows another send after a successful one", async () => {
    const guard = createInFlightGuard();
    expect(await guard.run(async () => {})).toBe(true);
    expect(await guard.run(async () => {})).toBe(true);
  });
});
