export interface MapPoint {
  id: string;
  latitude: number;
  longitude: number;
  /** Short text on the marker, e.g. the frame number. */
  label: string;
  /** Shown on hover. */
  title?: string;
}
