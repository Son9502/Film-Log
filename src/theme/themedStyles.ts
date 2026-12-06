import { Platform, StyleSheet } from "react-native";
import { COLORS } from "@/constants";
import {
  DEFAULT_APPEARANCE, PALETTES, accentColors, adaptTextStyle, fontStacks, resolveScheme, textScale,
  type Appearance, type Scheme,
} from "./appearance";

// The appearance every screen's styles are built for. Changed only by applyAppearance().
let current: Appearance = DEFAULT_APPEARANCE;
let scheme: Scheme = "dark";
let version = 0;

/** Light or dark, as shown right now (Auto already resolved). */
export function colorScheme(): Scheme {
  return scheme;
}

export function getAppearance(): Appearance {
  return current;
}

/** Bumps whenever the appearance changes; the root layout keys the app on it to redraw. */
export function appearanceVersion(): number {
  return version;
}

/**
 * Switches the app to a new appearance: the palette and accent shades go into COLORS (read
 * at render time everywhere), and every themedStyles() sheet rebuilds on its next use.
 * `system` is the device's own light/dark setting, used when the mode is Auto.
 */
export function applyAppearance(next: Appearance, system?: string | null): boolean {
  const nextScheme = resolveScheme(next.mode ?? "dark", system);
  if (
    nextScheme === scheme && next.textSize === current.textSize && next.font === current.font && next.accent === current.accent
  ) {
    current = next;
    return false;
  }
  current = next;
  scheme = nextScheme;
  Object.assign(COLORS, PALETTES[scheme], accentColors(next.accent, scheme));
  version++;
  return true;
}

/** One inline text style adapted to the current text size and font (for styles outside a sheet). */
export function themedText<S extends object>(style: S): S {
  return adaptTextStyle(style as Record<string, unknown>, textScale(current.textSize), fontStacks(current.font, Platform.OS)) as S;
}

/**
 * Drop-in for StyleSheet.create that follows Settings → Appearance. The factory runs again
 * after each appearance change, so colours come from the current COLORS, font sizes are
 * scaled and Plex families are swapped for the chosen font.
 */
// The constraint is StyleSheet.create's own, so style values keep their literal types ("row", "center").
type StyleSheetInput = Parameters<typeof StyleSheet.create>[0];
export function themedStyles<T extends StyleSheetInput>(factory: () => T & StyleSheetInput): Readonly<T> {
  let builtFor = -1;
  let sheet = {} as Readonly<T>;
  const build = () => {
    const raw = factory();
    const scale = textScale(current.textSize);
    const stacks = fontStacks(current.font, Platform.OS);
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(raw)) out[key] = adaptTextStyle(raw[key] as Record<string, unknown>, scale, stacks);
    sheet = out as Readonly<T>;
    builtFor = version;
  };
  return new Proxy({} as Readonly<T>, {
    get(_target, prop) {
      if (builtFor !== version) build();
      return (sheet as Record<string | symbol, unknown>)[prop];
    },
    has(_target, prop) {
      if (builtFor !== version) build();
      return prop in sheet;
    },
    ownKeys() {
      if (builtFor !== version) build();
      return Reflect.ownKeys(sheet);
    },
    getOwnPropertyDescriptor(_target, prop) {
      if (builtFor !== version) build();
      const d = Object.getOwnPropertyDescriptor(sheet, prop);
      return d ? { ...d, configurable: true } : undefined;
    },
  });
}
