import { DEFAULT_APPEARANCE, accentColors, adaptTextStyle, fontStacks, parseAppearance, textScale } from "./appearance";

describe("parseAppearance", () => {
  it("keeps known values and defaults the rest", () => {
    expect(parseAppearance({ textSize: "large", font: "typewriter", accent: "safelight" }))
      .toEqual({ textSize: "large", font: "typewriter", accent: "safelight" });
    expect(parseAppearance({ textSize: "huge", accent: 3 })).toEqual(DEFAULT_APPEARANCE);
    expect(parseAppearance(null)).toEqual(DEFAULT_APPEARANCE);
  });
});

describe("adaptTextStyle", () => {
  const style = { fontSize: 14, lineHeight: 20, fontFamily: "IBMPlexSans_600SemiBold", color: "#fff" };

  it("leaves styles alone at default size with Plex", () => {
    expect(adaptTextStyle(style, 1, null)).toBe(style);
  });
  it("scales font size and line height", () => {
    expect(adaptTextStyle(style, textScale("large"), null)).toMatchObject({ fontSize: 16.1, lineHeight: 23 });
  });
  it("swaps Plex for the chosen font and keeps the weight", () => {
    expect(adaptTextStyle(style, 1, fontStacks("typewriter", "web"))).toMatchObject({ fontFamily: "Courier New", fontWeight: "600" });
    const mono = adaptTextStyle({ fontFamily: "IBMPlexMono_400Regular" }, 1, fontStacks("system", "ios"));
    expect(mono).toMatchObject({ fontFamily: "Menlo", fontWeight: "400" });
  });
  it("uses the platform default sans on native when System is chosen", () => {
    const out = adaptTextStyle({ fontFamily: "IBMPlexSans_400Regular_Italic" }, 1, fontStacks("system", "android"));
    expect(out.fontFamily).toBeUndefined();
    expect(out).toMatchObject({ fontStyle: "italic", fontWeight: "400" });
  });
  it("raises text below the minimum size, even at default size", () => {
    expect(adaptTextStyle({ fontSize: 9 }, 1, null)).toEqual({ fontSize: 11 });
    expect(adaptTextStyle({ fontSize: 9, lineHeight: 10 }, 1, null)).toEqual({ fontSize: 11, lineHeight: 13.2 });
    expect(adaptTextStyle({ fontSize: 9 }, 1.3, null)).toEqual({ fontSize: 14.3 });
  });
  it("ignores styles without a Plex family", () => {
    expect(adaptTextStyle({ color: "red" }, 1, fontStacks("system", "web"))).toEqual({ color: "red" });
  });
});

describe("accentColors", () => {
  it("returns the three shades for an accent", () => {
    expect(accentColors("amber")).toEqual({ amber: "#b8860b", amberLight: "#d4a017", amberDim: "#7a5a08" });
  });
});
