import { frameLensId, frameLensOverride, lensName } from "./lens";

const lenses = [{ id: "50", name: "Nikkor 50mm f/1.4" }, { id: "28", name: "Nikkor 28mm f/2.8" }];

describe("frameLensId", () => {
  it("uses the frame's lens, else the roll's", () => {
    expect(frameLensId({ lensId: "28" }, { lensId: "50" })).toBe("28");
    expect(frameLensId({}, { lensId: "50" })).toBe("50");
    expect(frameLensId({}, {})).toBeUndefined();
  });
});

describe("lensName", () => {
  it("names a known lens and ignores missing or deleted ones", () => {
    expect(lensName(lenses, "28")).toBe("Nikkor 28mm f/2.8");
    expect(lensName(lenses, "gone")).toBeUndefined();
    expect(lensName(lenses, undefined)).toBeUndefined();
  });
});

describe("frameLensOverride", () => {
  it("stores nothing when the pick matches the roll's lens", () => {
    expect(frameLensOverride("50", { lensId: "50" })).toBeUndefined();
    expect(frameLensOverride(undefined, { lensId: "50" })).toBeUndefined();
  });
  it("stores the lens when it differs", () => {
    expect(frameLensOverride("28", { lensId: "50" })).toBe("28");
    expect(frameLensOverride("28", {})).toBe("28");
  });
});
