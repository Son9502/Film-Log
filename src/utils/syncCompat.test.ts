import { ROLL_OPTIONAL, SHOT_OPTIONAL, missingFromRows, usedGroups, withoutGroups } from "./syncCompat";

const lens = ROLL_OPTIONAL.find((g) => g.fields.includes("lens_id"))!;
const expiry = ROLL_OPTIONAL.find((g) => g.fields.includes("expires_at"))!;

describe("usedGroups", () => {
  it("finds groups with any field set", () => {
    expect(usedGroups({ lens_id: "50", expires_at: null }, ROLL_OPTIONAL)).toEqual([lens]);
    expect(usedGroups({ lens_id: null, expires_at: null, expiry_comp_stops: null }, ROLL_OPTIONAL)).toEqual([]);
  });
});

describe("withoutGroups", () => {
  it("drops every field of the given groups and keeps the rest", () => {
    expect(withoutGroups({ name: "a", lens_id: null, expires_at: "2027-01" }, [lens])).toEqual({ name: "a", expires_at: "2027-01" });
  });
});

describe("missingFromRows", () => {
  it("reads which columns exist from a returned row", () => {
    expect(missingFromRows([{ id: "r", expires_at: null, expiry_comp_stops: null }], ROLL_OPTIONAL)).toEqual([lens]);
    expect(missingFromRows([{ id: "r", expires_at: null, expiry_comp_stops: null, lens_id: null }], ROLL_OPTIONAL)).toEqual([]);
    expect(missingFromRows([{ id: "s" }], SHOT_OPTIONAL)).toEqual(SHOT_OPTIONAL);
  });
  it("can't tell without a row", () => {
    expect(missingFromRows([], ROLL_OPTIONAL)).toBeUndefined();
  });
  it("treats a partly-present group as missing", () => {
    expect(missingFromRows([{ expires_at: null, lens_id: null }], ROLL_OPTIONAL)).toEqual([expiry]);
  });
});
