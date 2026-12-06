import { Platform } from "react-native";

/**
 * Runs `fn` once a closing modal is out of the way. iOS can't present a modal while
 * another is still animating away (the new one silently never appears), so it waits for
 * the dismiss animation there; elsewhere it runs on the next tick.
 */
export function afterModalCloses(fn: () => void): void {
  setTimeout(fn, Platform.OS === "ios" ? 450 : 0);
}
