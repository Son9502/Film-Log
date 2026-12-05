import { Platform } from "react-native";
import * as Location from "expo-location";

// ── Geocoding helper ─────────────────────────────────────────────────────────
// Converts a text location (e.g. "Seattle, WA") to lat/lng.
// Native: expo-location's built-in geocoder (Apple/Google Maps underneath).
// Web: Nominatim (OpenStreetMap) — free, no API key, CORS-friendly.
export async function geocodeLocationText(text: string): Promise<{ latitude: number; longitude: number } | null> {
  if (!text.trim()) return null;
  try {
    if (Platform.OS !== "web") {
      const results = await Location.geocodeAsync(text.trim());
      if (results.length > 0) return { latitude: results[0].latitude, longitude: results[0].longitude };
      return null;
    }
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(text.trim())}&format=json&limit=1`,
      { headers: { "Accept-Language": "en" } },
    );
    const data = await res.json();
    if (data.length > 0) return { latitude: parseFloat(data[0].lat), longitude: parseFloat(data[0].lon) };
    return null;
  } catch {
    return null;
  }
}
