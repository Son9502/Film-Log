import type { Roll, Shot } from "@/types";
import { formatBytes, planShrink, previewPathFor, shrinkSummary } from "./shrinkScans";

const MB = 1024 * 1024;
const roll = (id: string, shots: Partial<Shot>[]): Roll =>
  ({ id, shots: shots.map((s, i) => ({ id: `${id}-s${i}`, frame: i + 1, ...s })) } as unknown as Roll);

const rolls = [
  roll("r1", [{ scanUri: "u/r1/a.tif" }, { scanUri: "u/r1/b.jpg" }, { scanUri: "u/r1/c.jpg" }, {}]),
  roll("r2", [{ scanUri: "u/r2/d.png" }]),
];

it("picks scans a frame shows that are bigger than a preview, largest first", () => {
  const items = planShrink([
    { path: "u/r1/a.tif", size: 24 * MB, mimetype: "image/tiff" },
    { path: "u/r1/b.jpg", size: 1 * MB, mimetype: "image/jpeg" },   // already small
    { path: "u/r1/c.jpg", size: 9 * MB, mimetype: "image/jpeg" },   // big JPEG
    { path: "u/r2/d.png", size: 0.5 * MB },                          // PNGs always become JPEG previews
    { path: "u/r9/orphan.tif", size: 50 * MB },                      // no frame shows it
  ], rolls);
  expect(items.map((i) => [i.path, i.rollId, i.shotId])).toEqual([
    ["u/r1/a.tif", "r1", "r1-s0"],
    ["u/r1/c.jpg", "r1", "r1-s2"],
    ["u/r2/d.png", "r2", "r2-s0"],
  ]);
});

it("leaves JPEGs only a little over the limit alone", () => {
  expect(planShrink([{ path: "u/r1/b.jpg", size: 2 * MB, mimetype: "image/jpeg" }], rolls)).toEqual([]);
});

it("puts the preview at the frame's .jpg path", () => {
  const [item] = planShrink([{ path: "u/r1/a.tif", size: 24 * MB }], rolls);
  expect(previewPathFor(item, "u")).toBe("u/r1/r1-s0.jpg");
});

it("summarises sizes", () => {
  expect(formatBytes(512)).toBe("1 KB");
  expect(formatBytes(5 * MB)).toBe("5 MB");
  expect(formatBytes(1.5 * 1024 * MB)).toBe("1.5 GB");
  const items = planShrink([{ path: "u/r1/a.tif", size: 24 * MB }, { path: "u/r1/c.jpg", size: 9 * MB }], rolls);
  expect(shrinkSummary(items, 5)).toBe("2 scans use 33 MB; as previews they'd be about 800 KB.");
  expect(shrinkSummary([], 5)).toMatch(/already previews/);
  expect(shrinkSummary([], 0)).toMatch(/no scans in the cloud/);
});
