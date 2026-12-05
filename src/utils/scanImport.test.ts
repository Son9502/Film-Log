import { assignScanFrames, frameFromFileName, framesFromFileNames, identifyScanFiles, planMissingScanFrames, scanMatchMethod } from "./scanImport";

describe("identifyScanFiles", () => {
  it("keeps duplicate filenames distinct for assignment and frame creation", () => {
    const files = identifyScanFiles([{ name: "scan.jpg" }, { name: "scan.jpg" }]);
    expect(files.map((file) => file.id)).toEqual(["0", "1"]);
    const assigned = assignScanFrames(files, [1]);
    expect(assigned).toEqual({ "0": 1, "1": null });
    const plan = planMissingScanFrames(files.map((file) => file.id), [1], assigned);
    expect(plan).toEqual({ frames: [2], assignments: { "0": 1, "1": 2 } });
  });
});

describe("planMissingScanFrames", () => {
  it("creates and assigns 37 frames for 38 photos and one logged frame", () => {
    const files = Array.from({ length: 38 }, (_, index) => `photo-${index + 1}`);
    const assignments = Object.fromEntries(files.map((file, index) => [file, index === 0 ? 1 : null]));
    const plan = planMissingScanFrames(files, [1], assignments);
    expect(plan.frames).toEqual(Array.from({ length: 37 }, (_, index) => index + 2));
    expect(Object.values(plan.assignments)).toEqual(Array.from({ length: 38 }, (_, index) => index + 1));
  });

  it("handles no logged frames and preserves existing custom assignments", () => {
    expect(planMissingScanFrames(["a", "b"], [], { a: null, b: null })).toEqual({
      frames: [1, 2], assignments: { a: 1, b: 2 },
    });
    expect(planMissingScanFrames(["a", "b", "c"], [1, 4], { a: 4, b: null, c: 1 })).toEqual({
      frames: [5], assignments: { a: 4, b: 5, c: 1 },
    });
  });

  it("does not create frames when enough are already logged", () => {
    expect(planMissingScanFrames(["a"], [1, 2], { a: 2 })).toEqual({
      frames: [], assignments: { a: 2 },
    });
  });
});


describe("frameFromFileName", () => {
  it.each([
    ["R1-07.jpg", 7, true],
    ["R01_F12.tif", 12, true],
    ["Roll2-12A.JPG", 12, true],
    ["Night_walk-roll-2/frame-007.jpg", 7, true],
    ["fr 3.jpg", 3, true],
    ["000123450007.jpg", 7, true],
    ["scan_07.jpg", 7, false],
    ["07A.jpg", 7, false],
    ["IMG_4821.HEIC", 4821, false],
  ])("%s → frame %i", (name, frame, strong) => {
    expect(frameFromFileName(name)).toEqual({ frame, strong });
  });
  it("finds nothing in a name without a number", () => {
    expect(frameFromFileName("portrait.jpg")).toBeNull();
  });
});

const files = (...names: string[]) => names.map((name, i) => ({ id: String(i), name }));

describe("framesFromFileNames", () => {
  it("reads lab numbering, including gaps", () => {
    expect(framesFromFileNames(files("R1-02.jpg", "R1-03.jpg", "R1-07.jpg"))).toEqual({ 0: 2, 1: 3, 2: 7 });
  });
  it("trusts plain numbers as a set", () => {
    expect(framesFromFileNames(files("scan_01.jpg", "scan_02.jpg", "scan_04.jpg"))).toEqual({ 0: 1, 1: 2, 2: 4 });
  });
  it("falls back to order for phone photo numbers, duplicates, or a name without a number", () => {
    expect(framesFromFileNames(files("IMG_4821.jpg", "IMG_4822.jpg"))).toBeNull();
    expect(framesFromFileNames(files("R1-07.jpg", "R1-07A.jpg"))).toBeNull();
    expect(framesFromFileNames(files("R1-07.jpg", "cover.jpg"))).toBeNull();
    expect(framesFromFileNames(files("scan_7.jpg"))).toBeNull();
  });
  it("trusts one strong name on its own", () => {
    expect(framesFromFileNames(files("frame-012.jpg"))).toEqual({ 0: 12 });
  });
});

describe("assignScanFrames by file name", () => {
  it("puts each scan on its numbered frame and leaves unlogged ones for later", () => {
    const f = files("R1-01.jpg", "R1-03.jpg", "R1-05.jpg", "R1-00.jpg");
    expect(assignScanFrames(f, [1, 2, 3])).toEqual({ 0: 1, 1: 3, 2: null, 3: null });
    expect(scanMatchMethod(f)).toBe("file names");
  });
  it("matches in order when the names don't carry frames", () => {
    const f = files("IMG_4821.jpg", "IMG_4822.jpg");
    expect(assignScanFrames(f, [1, 2])).toEqual({ 0: 1, 1: 2 });
    expect(scanMatchMethod(f)).toBe("order");
  });
});

describe("planMissingScanFrames with names", () => {
  it("creates exactly the named frames that aren't logged, but never frame 0", () => {
    const f = files("R1-01.jpg", "R1-05.jpg", "R1-09.jpg", "R1-00.jpg");
    const wanted = framesFromFileNames(f)!;
    const plan = planMissingScanFrames(f.map((x) => x.id), [1, 2], assignScanFrames(f, [1, 2]), wanted);
    expect(plan.frames).toEqual([5, 9]);
    expect(plan.assignments).toEqual({ 0: 1, 1: 5, 2: 9, 3: null });
  });
});
