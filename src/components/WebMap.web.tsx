// Website maps: Leaflet with OpenStreetMap's tiles, darkened to match the app. Phones use
// react-native-maps instead; this file is only bundled for the web.
import { useEffect, useMemo } from "react";
import { View } from "react-native";
import { MapContainer, Marker, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { COLORS } from "@/constants";
import { colorScheme } from "@/theme/themedStyles";
import type { MapPoint } from "./WebMap.types";

export type { MapPoint } from "./WebMap.types";

// OpenStreetMap's own tiles: free, no key, fine for light use with the attribution shown.
const TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

// The standard tiles are light; in dark mode invert them into a dark map (markers and controls untouched).
if (typeof document !== "undefined" && !document.getElementById("fl-dark-tiles")) {
  const style = document.createElement("style");
  style.id = "fl-dark-tiles";
  style.textContent = ".fl-dark-tiles { filter: invert(1) hue-rotate(180deg) brightness(0.85) contrast(0.9) saturate(0.6); }";
  document.head.appendChild(style);
}

/** Keeps every point in view, including after the list of points changes. */
function FitToPoints({ points }: { points: MapPoint[] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView([points[0].latitude, points[0].longitude], 15);
    } else {
      map.fitBounds(L.latLngBounds(points.map((p) => [p.latitude, p.longitude])), { padding: [40, 40], maxZoom: 16 });
    }
  }, [map, points]);
  return null;
}

/** A dark map of numbered markers; pressing one calls onPress with its id. */
export function WebMap({ points, onPress, height }: { points: MapPoint[]; onPress?: (id: string) => void; height?: number }) {
  // Frame-number bubbles like the phone's markers, drawn as HTML (no image files needed).
  const icons = useMemo(() => new Map(points.map((p) => [p.id, L.divIcon({
    className: "",
    html: `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:${COLORS.amber};color:${COLORS.bg};font:600 12px/1 'IBM Plex Sans',sans-serif;border-radius:3px;box-shadow:0 1px 3px rgba(0,0,0,.6)">${escapeHtml(p.label)}</div>`,
    iconSize: [Math.max(26, 8 * p.label.length + 10), 20],
  })])), [points]);

  return (
    <View style={{ flex: height ? undefined : 1, height, minHeight: 240, borderRadius: 6, overflow: "hidden" }}>
      <MapContainer
        center={points[0] ? [points[0].latitude, points[0].longitude] : [20, 0]}
        zoom={points.length ? 13 : 2}
        style={{ width: "100%", height: "100%", background: COLORS.bg }}
        scrollWheelZoom
      >
        <TileLayer url={TILES} attribution={ATTRIBUTION} maxZoom={19} className={colorScheme() === "dark" ? "fl-dark-tiles" : undefined} />
        <FitToPoints points={points} />
        {points.map((p) => (
          <Marker
            key={p.id}
            position={[p.latitude, p.longitude]}
            icon={icons.get(p.id)}
            title={p.title ?? p.label}
            eventHandlers={onPress ? { click: () => onPress(p.id) } : undefined}
          />
        ))}
      </MapContainer>
    </View>
  );
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}
