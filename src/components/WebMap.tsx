// Phones use react-native-maps; the website's Leaflet map is in WebMap.web.tsx.
import type { MapPoint } from "./WebMap.types";

export type { MapPoint } from "./WebMap.types";

export function WebMap(_props: { points: MapPoint[]; onPress?: (id: string) => void; height?: number }) {
  return null;
}
