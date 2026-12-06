import { Platform } from "react-native";

/**
 * Web only: paints the page behind the app and tells the browser the app's colour, so
 * Safari's top and bottom bars (and the overscroll area) match the app instead of white.
 */
export function applyWebChrome(background: string): void {
  if (Platform.OS !== "web" || typeof document === "undefined") return;
  document.documentElement.style.backgroundColor = background;
  document.body.style.backgroundColor = background;
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "theme-color";
    document.head.appendChild(meta);
  }
  meta.content = background;
}
