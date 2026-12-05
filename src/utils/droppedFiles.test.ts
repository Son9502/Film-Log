import { rejectedNotice, sortDroppedFiles } from "./droppedFiles";

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0]);
const TEXT = new TextEncoder().encode("hello, not image");
const MB = 1024 * 1024;
const f = (name: string, head: Uint8Array | null = JPEG, size = 2 * MB) => ({ name, size, head });

it("keeps scan images in frame-number order", () => {
  const { images, rejected } = sortDroppedFiles([f("roll/frame-10.jpg"), f("roll/frame-2.JPG"), f("roll/frame-1.png", PNG)]);
  expect(images.map((i) => i.name)).toEqual(["roll/frame-1.png", "roll/frame-2.JPG", "roll/frame-10.jpg"]);
  expect(rejected).toEqual([]);
});

it("passes ZIPs on to be unpacked, and refuses huge ones", () => {
  const { zips, rejected } = sortDroppedFiles([f("scans.zip", null, 10 * MB), f("huge.zip", null, 600 * MB)]);
  expect(zips.map((z) => z.name)).toEqual(["scans.zip"]);
  expect(rejected[0]).toMatch(/^huge\.zip: /);
});

it("says why each other file was left out", () => {
  const { images, rejected } = sortDroppedFiles([
    f("notes.txt", TEXT),
    f("fake.jpg", TEXT),
    f("empty.jpg", JPEG, 0),
    f("big.tif", JPEG, 80 * MB),
  ]);
  expect(images).toEqual([]);
  expect(rejected).toHaveLength(4);
  expect(rejected[0]).toBe("notes.txt: not a scan image (JPEG, PNG, TIFF or HEIC)");
  expect(rejected[1]).toMatch(/^fake\.jpg: /);
  expect(rejected[2]).toMatch(/^empty\.jpg: .*empty/);
  expect(rejected[3]).toMatch(/^big\.tif: .*50 MB/);
});

it("quietly skips files the system adds", () => {
  const { images, rejected } = sortDroppedFiles([f("roll/.DS_Store", TEXT), f("roll/._frame-1.jpg", TEXT), f("Thumbs.db", TEXT), f("roll/1.jpg")]);
  expect(images.map((i) => i.name)).toEqual(["roll/1.jpg"]);
  expect(rejected).toEqual([]);
});

it("summarises what was left out", () => {
  expect(rejectedNotice([])).toBeNull();
  expect(rejectedNotice(["a: x"])).toBe("1 file left out:\na: x");
  const many = Array.from({ length: 7 }, (_, i) => `f${i}: x`);
  expect(rejectedNotice(many)).toMatch(/^7 files left out:\n(.*\n){5}…and 2 more$/);
});
