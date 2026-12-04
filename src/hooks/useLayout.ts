import { useWindowDimensions } from "react-native";
import { layoutFor, type LayoutKind } from "@/utils/layout";

/** "wide" on desktop-sized windows, "phone" otherwise. Updates as the window resizes. */
export function useLayout(): LayoutKind {
  const { width } = useWindowDimensions();
  return layoutFor(width);
}
