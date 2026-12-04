import { WIDE_MIN_WIDTH, contactSheetColumns, layoutFor, pickOpenRoll } from "./layout";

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
