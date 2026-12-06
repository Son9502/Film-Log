import { ACCENTS, DEFAULT_APPEARANCE, PALETTES, accentColors, adaptTextStyle, fontStacks, parseAppearance, resolveScheme, textScale } from "./appearance";

describe("parseAppearance", () => {
  it("keeps known values and defaults the rest", () => {
    expect(parseAppearance({ mode: "light", textSize: "large", font: "typewriter", accent: "safelight" }))
      .toEqual({ mode: "light", textSize: "large", font: "typewriter", accent: "safelight" });
    // Saved before modes existed: stays dark.
    expect(parseAppearance({ textSize: "large" }).mode).toBe("dark");
    expect(parseAppearance({ mode: "sepia" }).mode).toBe("dark");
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

describe("colour modes", () => {
  it("resolves Auto from the device, dark when unknown", () => {
    expect(resolveScheme("auto", "light")).toBe("light");
    expect(resolveScheme("auto", "dark")).toBe("dark");
    expect(resolveScheme("auto", null)).toBe("dark");
    expect(resolveScheme("light", "dark")).toBe("light");
    expect(resolveScheme("dark", "light")).toBe("dark");
  });
  it("gives each scheme the same colour names", () => {
    expect(Object.keys(PALETTES.light).sort()).toEqual(Object.keys(PALETTES.dark).sort());
  });
  it("keeps text and accents readable on the page in both schemes", () => {
    const lum = (hex: string) => {
      const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    for (const scheme of ["dark", "light"] as const) {
      const p = PALETTES[scheme];
      for (const bg of [p.bg, p.bgCard]) {
        expect(contrast(p.textPrimary, bg)).toBeGreaterThanOrEqual(7);
        expect(contrast(p.textMuted, bg)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(p.dangerLight, bg)).toBeGreaterThanOrEqual(4.5);
        for (const a of ACCENTS) expect(contrast(accentColors(a.id, scheme).amberLight, bg)).toBeGreaterThanOrEqual(4.5);
      }
      // Button text (the page colour) on an accent button.
      for (const a of ACCENTS) expect(contrast(p.bg, accentColors(a.id, scheme).amber)).toBeGreaterThanOrEqual(scheme === "light" ? 4.5 : 3);
      expect(contrast(p.textPrimary, p.danger)).toBeGreaterThanOrEqual(scheme === "light" ? 4.5 : 3);
    }
  });
});
