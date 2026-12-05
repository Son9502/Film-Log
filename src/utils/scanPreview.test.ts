import { PREVIEW_MAX_EDGE, SMALL_JPEG_BYTES, needsPreview, previewSize } from "./scanPreview";

describe("needsPreview", () => {
  it("shrinks TIFF, PNG, HEIC and large JPEGs, but not small JPEGs", () => {
    expect(needsPreview("tiff", 1000)).toBe(true);
    expect(needsPreview("png", 1000)).toBe(true);
    expect(needsPreview("heic", 1000)).toBe(true);
    expect(needsPreview("jpeg", SMALL_JPEG_BYTES + 1)).toBe(true);
    expect(needsPreview("jpeg", SMALL_JPEG_BYTES)).toBe(false);
    expect(needsPreview(null, 1000)).toBe(true);
  });
});

describe("previewSize", () => {
  it("caps the long edge and keeps the aspect ratio", () => {
    expect(previewSize(6000, 4000)).toEqual({ width: PREVIEW_MAX_EDGE, height: 1365 });
    expect(previewSize(4000, 6000)).toEqual({ width: 1365, height: PREVIEW_MAX_EDGE });
  });
  it("never enlarges a small image", () => {
    expect(previewSize(1200, 800)).toEqual({ width: 1200, height: 800 });
  });
});
