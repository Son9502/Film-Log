/**
 * Appearance settings (Settings → Appearance): text size, font and accent colour.
 * Pure rules only; src/theme/themedStyles.ts applies them to every screen's styles.
 */

export type TextSize = "small" | "default" | "large" | "xlarge";
export type FontChoice = "plex" | "system" | "typewriter";
export type Accent = "amber" | "safelight" | "cyanotype" | "green";

export interface Appearance {
  textSize: TextSize;
  font: FontChoice;
  accent: Accent;
}

export const DEFAULT_APPEARANCE: Appearance = { textSize: "default", font: "plex", accent: "amber" };

export const TEXT_SIZES: { id: TextSize; label: string; scale: number }[] = [
  { id: "small", label: "Small", scale: 0.9 },
  { id: "default", label: "Default", scale: 1 },
  { id: "large", label: "Large", scale: 1.15 },
  { id: "xlarge", label: "Extra large", scale: 1.3 },
];

export const FONT_CHOICES: { id: FontChoice; label: string; note: string }[] = [
  { id: "plex", label: "IBM Plex", note: "Sans for text, Mono for numbers" },
  { id: "system", label: "System", note: "Your device's own font" },
  { id: "typewriter", label: "Typewriter", note: "The original Courier look" },
];

/** The three accent shades: main (buttons, bars), light (text, active tabs), dim (fills). */
export const ACCENTS: { id: Accent; label: string; amber: string; amberLight: string; amberDim: string }[] = [
  { id: "amber", label: "Amber", amber: "#b8860b", amberLight: "#d4a017", amberDim: "#7a5a08" },
  { id: "safelight", label: "Safelight red", amber: "#b5452f", amberLight: "#e0705f", amberDim: "#6e2a1f" },
  { id: "cyanotype", label: "Cyanotype blue", amber: "#2f7f9a", amberLight: "#5fb3cf", amberDim: "#1d4d5e" },
  { id: "green", label: "Darkroom green", amber: "#4c8a4a", amberLight: "#7fbf7f", amberDim: "#2f5a2e" },
];

/** Reads a stored value, falling back to the default for anything unknown or missing. */
export function parseAppearance(raw: unknown): Appearance {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof Appearance, unknown>>;
  return {
    textSize: TEXT_SIZES.some((t) => t.id === r.textSize) ? (r.textSize as TextSize) : DEFAULT_APPEARANCE.textSize,
    font: FONT_CHOICES.some((f) => f.id === r.font) ? (r.font as FontChoice) : DEFAULT_APPEARANCE.font,
    accent: ACCENTS.some((a) => a.id === r.accent) ? (r.accent as Accent) : DEFAULT_APPEARANCE.accent,
  };
}

export function textScale(size: TextSize): number {
  return TEXT_SIZES.find((t) => t.id === size)?.scale ?? 1;
}

export function accentColors(accent: Accent) {
  const a = ACCENTS.find((x) => x.id === accent) ?? ACCENTS[0];
  return { amber: a.amber, amberLight: a.amberLight, amberDim: a.amberDim };
}

/** What each IBM Plex family name in FONTS means, so another font can stand in for it. */
const PLEX_ROLES: Record<string, { mono: boolean; weight: "400" | "500" | "600"; italic: boolean }> = {
  IBMPlexMono_400Regular: { mono: true, weight: "400", italic: false },
  IBMPlexMono_600SemiBold: { mono: true, weight: "600", italic: false },
  IBMPlexSans_400Regular: { mono: false, weight: "400", italic: false },
  IBMPlexSans_500Medium: { mono: false, weight: "500", italic: false },
  IBMPlexSans_600SemiBold: { mono: false, weight: "600", italic: false },
  IBMPlexSans_400Regular_Italic: { mono: false, weight: "400", italic: true },
};

export interface FontStacks {
  /** Family for sans text on this platform; undefined means the platform default. */
  sans: string | undefined;
  mono: string;
}

export function fontStacks(font: FontChoice, platform: "ios" | "android" | "web" | string): FontStacks | null {
  if (font === "plex") return null; // keep the Plex families as written
  if (font === "typewriter") return { sans: "Courier New", mono: "Courier New" };
  if (platform === "web") return { sans: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif", mono: "ui-monospace, SFMono-Regular, Menlo, monospace" };
  return { sans: undefined, mono: platform === "ios" ? "Menlo" : "monospace" };
}

type Style = Record<string, unknown>;

/** No text is drawn smaller than this (before scaling): some labels were 9–10px and hard to read. */
export const MIN_FONT_SIZE = 11;

/**
 * Applies text size and font to one flat style: scales fontSize and lineHeight, and swaps a
 * Plex family for the chosen font (with fontWeight/fontStyle, since system fonts need them).
 */
export function adaptTextStyle(style: Style, scale: number, stacks: FontStacks | null): Style {
  let out = style;
  const size = typeof out.fontSize === "number" ? out.fontSize : null;
  if (scale !== 1 || (size !== null && size < MIN_FONT_SIZE)) {
    out = { ...out };
    if (size !== null) {
      const base = Math.max(size, MIN_FONT_SIZE);
      out.fontSize = Math.round(base * scale * 10) / 10;
      // keep the line box at least as tall as the text it now holds
      if (typeof out.lineHeight === "number") {
        const lh = Math.max(out.lineHeight, base * 1.2);
        out.lineHeight = Math.round(lh * scale * 10) / 10;
      }
    } else if (typeof out.lineHeight === "number") {
      out.lineHeight = Math.round(out.lineHeight * scale * 10) / 10;
    }
  }
  const role = typeof out.fontFamily === "string" ? PLEX_ROLES[out.fontFamily] : undefined;
  if (stacks && role) {
    out = { ...out, fontWeight: role.weight, ...(role.italic ? { fontStyle: "italic" } : {}) };
    const family = role.mono ? stacks.mono : stacks.sans;
    if (family) out.fontFamily = family;
    else delete out.fontFamily;
  }
  return out;
}
