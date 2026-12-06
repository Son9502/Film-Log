// Jest runs from the project root; the app has no Node types, hence the plain require.
const { readFileSync } = require("fs") as { readFileSync: (path: string, encoding: "utf8") => string };
import { PRIVACY_SECTIONS, PRIVACY_UPDATED, privacyContactLine } from "./privacy";

const markdown = readFileSync("docs/documents/PRIVACY.md", "utf8");

describe("privacy policy", () => {
  it("matches PRIVACY.md, heading by heading and line by line", () => {
    expect(markdown).toContain(`Last updated ${PRIVACY_UPDATED}`);
    for (const section of PRIVACY_SECTIONS) {
      expect(markdown).toContain(`## ${section.heading}`);
      for (const p of section.paragraphs ?? []) expect(markdown).toContain(p);
      for (const b of section.bullets ?? []) expect(markdown).toContain(`- ${b}`);
    }
  });

  it("gives the contact email when there is one", () => {
    expect(privacyContactLine("  hello@example.org ")).toBe("Email hello@example.org with questions about this policy or your data.");
    expect(privacyContactLine("")).toMatch(/being set up/);
  });
});
