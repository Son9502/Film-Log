import { scanArchivePath, scanExtension } from "./scanPaths";

describe("scanPaths", () => {
  it("builds a zero-padded archive path for a roll name and frame", () => {
    expect(
      scanArchivePath(
        { id: "r1", name: "My roll" },
        { frame: 7, scanUri: "u/r/s7.jpg" },
      ),
    ).toBe("My_roll-r1/frame-007.jpg");
  });

  it("falls back to roll id when roll name is empty", () => {
    expect(
      scanArchivePath(
        { id: "r42", name: "" },
        { frame: 12, scanUri: "scans/frame.png" },
      ),
    ).toBe("r42-r42/frame-012.png");
  });

  it("sanitizes disallowed filename characters and whitespace", () => {
    expect(
      scanArchivePath(
        { id: "a/b:1", name: 'Trips: 2026 <A*B> "C" | ?' },
        { frame: 1, scanUri: "scans/1.jpg" },
      ),
    ).toBe("Trips-_2026_-A-B-_-C-_-_--a-b-1/frame-001.jpg");
  });

  it("returns undefined when the shot has no scanUri", () => {
    expect(scanArchivePath({ id: "r1", name: "Test" }, { frame: 3, scanUri: undefined })).toBeUndefined();
    expect(scanArchivePath({ id: "r1", name: "Test" }, { frame: 3, scanUri: "" })).toBeUndefined();
  });

  it("normalizes uppercase extensions and strips query strings", () => {
    expect(scanExtension("scans/FRAME_01.TIF")).toBe("tif");
    expect(scanExtension("https://cdn.example.com/u/r/s7.JPG?token=abc123")).toBe("jpg");
    expect(
      scanArchivePath(
        { id: "r1", name: "Roll" },
        { frame: 2, scanUri: "u/r/s2.TIF?download=1" },
      ),
    ).toBe("Roll-r1/frame-002.tif");
  });

  it("documents current scanExtension behavior when path ends with a dot or lacks an extension", () => {
    // Trailing dot gives empty extension -> scanArchivePath falls back to "jpg"
    expect(scanExtension("u/r/s7.")).toBe("");
    expect(
      scanArchivePath({ id: "r1", name: "Roll" }, { frame: 4, scanUri: "u/r/s7." }),
    ).toBe("Roll-r1/frame-004.jpg");

    // Current behavior: filename without a dot returns the whole segment instead of ""
    expect(scanExtension("scan")).toBe("scan");
  });
});
