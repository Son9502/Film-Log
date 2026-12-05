import { isMissingScanError } from "./scanErrors";

describe("isMissingScanError", () => {
  it("recognises a deleted or missing file", () => {
    expect(isMissingScanError({ name: "StorageApiError", message: "Object not found", statusCode: "400" })).toBe(true);
    expect(isMissingScanError({ message: "whatever", status: 404 })).toBe(true);
  });
  it("leaves other failures alone", () => {
    expect(isMissingScanError({ message: "Failed to fetch" })).toBe(false);
    expect(isMissingScanError({ message: "new row violates row-level security policy", statusCode: "403" })).toBe(false);
    expect(isMissingScanError(null)).toBe(false);
  });
});
