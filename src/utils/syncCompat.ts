import type { SyncFields } from "@/utils/rollRows";

/**
 * Fields added to rolls or frames by a later supabase/ script. Until that script runs,
 * the database rejects any write that includes them, so sync leaves them out while they're
 * empty, and keeps a roll or frame that uses them on the device with a "run this script" note.
 */
export interface OptionalFields {
  fields: readonly string[];
  script: string;
  /** Why sync is waiting, e.g. "a roll has a lens". */
  reason: string;
}

export const ROLL_OPTIONAL: OptionalFields[] = [
  { fields: ["expires_at", "expiry_comp_stops"], script: "supabase/20_roll_expiry.sql", reason: "a roll has film expiry details" },
  { fields: ["lens_id"], script: "supabase/22_lenses.sql", reason: "a roll has a lens" },
];

export const SHOT_OPTIONAL: OptionalFields[] = [
  { fields: ["lens_id"], script: "supabase/22_lenses.sql", reason: "a frame has its own lens" },
];

/** The groups this write actually uses (any of their fields set). */
export function usedGroups(fields: SyncFields, groups: OptionalFields[]): OptionalFields[] {
  return groups.filter((g) => g.fields.some((k) => fields[k] != null));
}

export function withoutGroups(fields: SyncFields, groups: OptionalFields[]): SyncFields {
  if (groups.length === 0) return fields;
  const out = { ...fields };
  for (const g of groups) for (const k of g.fields) delete out[k];
  return out;
}

/**
 * Which groups a table is missing, judged from rows read back from it: a row from a table
 * without the columns simply doesn't have those keys. Undefined when there's no row to look at.
 */
export function missingFromRows(rows: Record<string, unknown>[], groups: OptionalFields[]): OptionalFields[] | undefined {
  const row = rows[0];
  if (!row) return undefined;
  return groups.filter((g) => g.fields.some((k) => !(k in row)));
}
