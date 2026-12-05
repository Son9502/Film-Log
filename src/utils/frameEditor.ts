/** The frame details that fold under "More details" on phones. */
export interface MoreDetails {
  notes: string;
  locationLabel: string;
  hasCoordinates: boolean;
  timestamp: string;
  flash: boolean | undefined;
  filter: string;
  weather: string;
  tags: string[];
  /** The frame was shot on a different lens from the roll's. */
  hasOwnLens?: boolean;
}

/** How many of the folded details are filled in, shown on the "More details" row. */
export function moreDetailsCount(d: MoreDetails): number {
  return [
    d.notes.trim() !== "",
    d.locationLabel.trim() !== "" || d.hasCoordinates,
    d.timestamp.trim() !== "",
    d.flash !== undefined,
    d.filter !== "",
    d.weather !== "",
    d.tags.length > 0,
    !!d.hasOwnLens,
  ].filter(Boolean).length;
}
