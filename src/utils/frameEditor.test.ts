import { moreDetailsCount, type MoreDetails } from "./frameEditor";

const empty: MoreDetails = {
  notes: "", locationLabel: "", hasCoordinates: false, timestamp: "", flash: undefined, filter: "", weather: "", tags: [],
};

describe("moreDetailsCount", () => {
  it("is 0 when nothing is filled in", () => {
    expect(moreDetailsCount(empty)).toBe(0);
    expect(moreDetailsCount({ ...empty, notes: "   " })).toBe(0);
  });
  it("counts each filled detail once", () => {
    expect(moreDetailsCount({ ...empty, notes: "pushed", weather: "Rainy", tags: ["street"] })).toBe(3);
  });
  it("counts location from a label or GPS, and flash when set either way", () => {
    expect(moreDetailsCount({ ...empty, hasCoordinates: true })).toBe(1);
    expect(moreDetailsCount({ ...empty, locationLabel: "Atlanta", hasCoordinates: true })).toBe(1);
    expect(moreDetailsCount({ ...empty, flash: false })).toBe(1);
    expect(moreDetailsCount({ ...empty, hasOwnLens: true })).toBe(1);
  });
});
