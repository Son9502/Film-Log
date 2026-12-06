/**
 * Appearance settings (Settings → Appearance): light or dark, text size, font and accent colour.
 * Pure rules only; src/theme/themedStyles.ts applies them to every screen's styles.
 */

export type TextSize = "small" | "default" | "large" | "xlarge";
export type FontChoice = "plex" | "system" | "typewriter";
export type Accent = "amber" | "safelight" | "cyanotype" | "green";
/** What the user picks; Auto follows the phone or computer. */
export type ColorMode = "dark" | "light" | "auto";
/** What is actually shown. */
export type Scheme = "dark" | "light";

export interface Appearance {
  mode: ColorMode;
  textSize: TextSize;
  font: FontChoice;
  accent: Accent;
}

export const DEFAULT_APPEARANCE: Appearance = { mode: "dark", textSize: "default", font: "plex", accent: "amber" };

export const COLOR_MODES: { id: ColorMode; label: string }[] = [
  { id: "dark", label: "Dark" },
  { id: "light", label: "Light" },
  { id: "auto", label: "Auto" },
];

/** The scheme to show: Auto follows the system, and falls back to dark when it's unknown. */
export function resolveScheme(mode: ColorMode, system: string | null | undefined): Scheme {
  if (mode === "auto") return system === "light" ? "light" : "dark";
  return mode;
}

/** Every colour in COLORS except the accent shades, for each scheme. */
export const PALETTES: Record<Scheme, {
  bg: string; bgCard: string; bgElevated: string; bgSidebar: string; border: string; borderSubtle: string;
  textPrimary: string; textSecondary: string; textMuted: string; textDim: string;
  danger: string; dangerLight: string; dangerBg: string; success: string; successLight: string; info: string;
}> = {
  dark: {
    bg: "#101820", bgCard: "#19242d", bgElevated: "#24333e", bgSidebar: "#0d141a",
    border: "#52616b", borderSubtle: "#364651",
    textPrimary: "#f0e6d0", textSecondary: "#e8dcc8", textMuted: "#c0cbd0", textDim: "#adbac1",
    danger: "#8b3030", dangerLight: "#ff9588", dangerBg: "#2a1a1c", success: "#4a8a4a", successLight: "#87c987", info: "#4a4a8a",
  },
  // Warm paper, like a contact sheet. Text and borders are dark enough to read in daylight.
  light: {
    bg: "#f4efe4", bgCard: "#fffbf3", bgElevated: "#e9e2d4", bgSidebar: "#ebe4d6",
    border: "#9a917f", borderSubtle: "#d5ccbb",
    textPrimary: "#1b2329", textSecondary: "#2a333a", textMuted: "#4c565e", textDim: "#5b666e",
    // Danger buttons carry textPrimary, so the fill is a soft red the dark text reads on.
    danger: "#e0928a", dangerLight: "#a3261b", dangerBg: "#f6dcd8", success: "#3d7a3d", successLight: "#2f6a2e", info: "#4a4a8a",
  },
};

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

interface AccentShades { amber: string; amberLight: string; amberDim: string }

/**
 * The three accent shades: main (buttons, bars), light (text, active tabs), dim (fills).
 * In light mode "light" means the readable one: it's darker, so it stands out on paper.
 */
export const ACCENTS: { id: Accent; label: string; dark: AccentShades; light: AccentShades }[] = [
  {
    id: "amber", label: "Amber",
    dark: { amber: "#b8860b", amberLight: "#d4a017", amberDim: "#7a5a08" },
    light: { amber: "#7f5c06", amberLight: "#7a5806", amberDim: "#d9bf72" },
  },
  {
    id: "safelight", label: "Safelight red",
    dark: { amber: "#b5452f", amberLight: "#e0705f", amberDim: "#6e2a1f" },
    light: { amber: "#a0392a", amberLight: "#9a3322", amberDim: "#e6a797" },
  },
  {
    id: "cyanotype", label: "Cyanotype blue",
    dark: { amber: "#2f7f9a", amberLight: "#5fb3cf", amberDim: "#1d4d5e" },
    light: { amber: "#1f6680", amberLight: "#1b5f77", amberDim: "#99c6d8" },
  },
  {
    id: "green", label: "Darkroom green",
    dark: { amber: "#4c8a4a", amberLight: "#7fbf7f", amberDim: "#2f5a2e" },
    light: { amber: "#356e33", amberLight: "#2f6a2e", amberDim: "#a6cfa5" },
  },
];

/** Reads a stored value, falling back to the default for anything unknown or missing. */
export function parseAppearance(raw: unknown): Appearance {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof Appearance, unknown>>;
  return {
    mode: COLOR_MODES.some((m) => m.id === r.mode) ? (r.mode as ColorMode) : DEFAULT_APPEARANCE.mode,
    textSize: TEXT_SIZES.some((t) => t.id === r.textSize) ? (r.textSize as TextSize) : DEFAULT_APPEARANCE.textSize,
    font: FONT_CHOICES.some((f) => f.id === r.font) ? (r.font as FontChoice) : DEFAULT_APPEARANCE.font,
    accent: ACCENTS.some((a) => a.id === r.accent) ? (r.accent as Accent) : DEFAULT_APPEARANCE.accent,
  };
}

export function textScale(size: TextSize): number {
  return TEXT_SIZES.find((t) => t.id === size)?.scale ?? 1;
}

export function accentColors(accent: Accent, scheme: Scheme = "dark"): AccentShades {
  const a = ACCENTS.find((x) => x.id === accent) ?? ACCENTS[0];
  return { ...a[scheme] };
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
