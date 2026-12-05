import { SIDEBAR_WIDTH, WIDE_MIN_WIDTH, centeringPadding, contactSheetColumns, fitContain, layoutFor, pickOpenRoll } from "./layout";

describe("layoutFor", () => {
  it("switches to the wide layout at the breakpoint", () => {
    expect(layoutFor(393)).toBe("phone");
    expect(layoutFor(WIDE_MIN_WIDTH - 1)).toBe("phone");
    expect(layoutFor(WIDE_MIN_WIDTH)).toBe("wide");
    expect(layoutFor(1920)).toBe("wide");
  });
});

describe("contactSheetColumns", () => {
  it("fits tiles to the width, between 2 and 6 columns", () => {
    expect(contactSheetColumns(200)).toBe(2);
    expect(contactSheetColumns(700)).toBe(4);
    expect(contactSheetColumns(5000)).toBe(6);
  });
});

describe("pickOpenRoll", () => {
  it("keeps the chosen roll while it exists, otherwise opens the first", () => {
    expect(pickOpenRoll(["a", "b"], "b")).toBe("b");
    expect(pickOpenRoll(["a", "b"], "gone")).toBe("a");
    expect(pickOpenRoll(["a", "b"], null)).toBe("a");
    expect(pickOpenRoll([], null)).toBeNull();
  });
});

describe("fitContain", () => {
  it("fits a landscape scan to the box width", () => {
    expect(fitContain({ width: 3000, height: 2000 }, 360, 600)).toEqual({ width: 360, height: 240 });
  });
  it("fits a portrait scan to the box height", () => {
    expect(fitContain({ width: 2000, height: 3000 }, 360, 300)).toEqual({ width: 200, height: 300 });
  });
  it("assumes a 3:2 frame until the size is known", () => {
    expect(fitContain(undefined, 300, 500)).toEqual({ width: 300, height: 200 });
  });
});

describe("centeringPadding", () => {
  it("splits the leftover width evenly on both sides", () => {
    expect(centeringPadding(1280, 808)).toBe(Math.floor((1280 - SIDEBAR_WIDTH - 808) / 2));
  });
  it("is 0 when the column already fills the space", () => {
    expect(centeringPadding(1024, 2000)).toBe(0);
  });
});
