import { defaultLensFor, frameLensId, frameLensOverride, lensChoices, lensName } from "./lens";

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

describe("lensChoices", () => {
  const gear = [
    { id: "xa", name: "Zuiko 35mm (XA)", cameraIds: ["olympus"] },
    { id: "n50", name: "Nikkor 50mm", cameraIds: ["fm2"] },
    { id: "any", name: "Generic 28mm" },
    { id: "n105", name: "Nikkor 105mm", cameraIds: ["fm2", "f3"] },
  ];
  const cameraName = (id: string) => ({ fm2: "Nikon FM2", f3: "Nikon F3", olympus: "Olympus XA" } as Record<string, string>)[id];
  it("puts the camera's lenses first, then any-camera, then the rest", () => {
    expect(lensChoices(gear, "fm2").map((c) => c.id)).toEqual(["n50", "n105", "any", "xa"]);
    expect(lensChoices(gear, "olympus").map((c) => c.id)).toEqual(["xa", "any", "n50", "n105"]);
  });
  it("labels other cameras' lenses and the roll's lens", () => {
    const choices = lensChoices(gear, "olympus", { cameraName, rollLensId: "xa" });
    expect(choices[0].sub).toBe("This roll's lens");
    expect(choices.find((c) => c.id === "n105")?.sub).toBe("Used with Nikon FM2, Nikon F3");
    expect(choices.find((c) => c.id === "any")?.sub).toBeUndefined();
  });
  it("keeps Gear order when no camera is chosen", () => {
    expect(lensChoices(gear, undefined).map((c) => c.id)).toEqual(["any", "xa", "n50", "n105"]);
  });
});

describe("defaultLensFor", () => {
  it("uses the camera's usual lens only if it still exists", () => {
    expect(defaultLensFor({ lensId: "50" }, lenses)).toBe("50");
    expect(defaultLensFor({ lensId: "gone" }, lenses)).toBeUndefined();
    expect(defaultLensFor(undefined, lenses)).toBeUndefined();
  });
});
