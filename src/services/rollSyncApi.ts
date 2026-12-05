// Network side of roll/frame sync. The decisions live in src/utils/rollMerge.ts.
import { supabase } from "./supabase";
import { dbToRoll, dbToShot, rollSyncFields, shotSyncFields } from "@/utils/rollRows";
import type { RemoteSnapshot, SyncOp } from "@/utils/rollMerge";
import type { SyncFields } from "@/utils/rollRows";
import { ROLL_OPTIONAL, SHOT_OPTIONAL, missingFromRows, usedGroups, withoutGroups, type OptionalFields } from "@/utils/syncCompat";

/** The database doesn't have the sync scripts (supabase/13–15) yet. */
export class SyncSetupError extends Error {
  constructor(detail: string, scripts = "supabase/13, 14 and 15") {
    super(`Cloud sync isn't set up yet: run ${scripts} in the Supabase SQL Editor. (${detail})`);
    this.name = "SyncSetupError";
  }
}

const SETUP_CODES = new Set(["PGRST202", "PGRST204", "42883", "42703"]);

function check(error: { code?: string; message: string } | null, what: string): void {
  if (!error) return;
  if ((error.code && SETUP_CODES.has(error.code)) || /sync_revision|guarded_|roll_sync_tombstones/.test(error.message)) {
    throw new SyncSetupError(error.message);
  }
  throw new Error(`${what}: ${error.message}`);
}

const PAGE = 1000; // PostgREST's default row cap per request

async function fetchAll(table: "rolls" | "shots", userId: string): Promise<any[]> {
  const rows: any[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from(table)
      .select("*")
      .eq("user_id", userId)
      .order("id")
      .range(from, from + PAGE - 1);
    check(error, `Could not read cloud ${table}`);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

export async function fetchRollSnapshot(userId: string): Promise<RemoteSnapshot> {
  const [rolls, shots, tomb] = await Promise.all([
    fetchAll("rolls", userId),
    fetchAll("shots", userId),
    supabase.rpc("roll_sync_tombstones"),
  ]);
  check(tomb.error, "Could not read deletions");
  // Which optional columns (later supabase/ scripts) this database has, read off the rows.
  rollMissing = missingFromRows(rolls, ROLL_OPTIONAL) ?? rollMissing;
  shotMissing = missingFromRows(shots, SHOT_OPTIONAL) ?? shotMissing;
  if (rolls.some((r) => typeof r.sync_revision !== "number")) throw new SyncSetupError("rolls.sync_revision is missing");
  return {
    rolls: rolls.map((row) => ({ id: row.id, revision: row.sync_revision, fields: rollSyncFields(dbToRoll(row)) })),
    shots: shots.map((row) => ({ id: row.id, rollId: row.roll_id, revision: row.sync_revision, fields: shotSyncFields(dbToShot(row)) })),
    tombstones: new Set(((tomb.data ?? []) as { kind: string; id: string }[]).map((t) => `${t.kind}:${t.id}`)),
  };
}

export type OpResult =
  | { status: "saved"; revision: number }
  | { status: "deleted" }
  | { status: "conflict" };

// Optional columns the database lacks: known from rows read back, or guessed from a
// rejected write when there are no rows yet. Undefined means "not known yet".
let rollMissing: OptionalFields[] | undefined;
let shotMissing: OptionalFields[] | undefined;

type RpcResult = { data: unknown; error: { code?: string; message: string } | null };

/**
 * Writes a roll or frame, leaving out optional fields the database doesn't have yet.
 * A write that needs one of them (e.g. a roll with a lens before supabase/22) stops with a
 * "run this script" message; everything else keeps syncing.
 */
async function writeCompat(
  kind: "roll" | "frame",
  groups: OptionalFields[],
  known: OptionalFields[] | undefined,
  remember: (missing: OptionalFields[]) => void,
  fields: SyncFields,
  call: (fields: SyncFields) => PromiseLike<RpcResult>,
): Promise<RpcResult> {
  const used = usedGroups(fields, groups);
  if (known) {
    const blocked = used.find((g) => known.includes(g));
    if (blocked) throw new SyncSetupError(blocked.reason, blocked.script);
    return call(withoutGroups(fields, known));
  }
  const invalid = (r: RpcResult) =>
    r.error?.code === "22023" && new RegExp(`Invalid ${kind} write arguments`).test(r.error.message);
  const res = await call(fields);
  if (!invalid(res)) return res;
  // Not known yet: retry without the optional fields this write leaves empty.
  const unused = groups.filter((g) => !used.includes(g));
  const retry = await call(withoutGroups(fields, unused));
  if (invalid(retry) && used.length > 0) throw new SyncSetupError(used[0].reason, used[0].script);
  if (!retry.error) remember(unused);
  return retry;
}

export async function runSyncOp(op: SyncOp): Promise<OpResult> {
  let res;
  switch (op.type) {
    case "write-roll":
      res = await writeCompat("roll", ROLL_OPTIONAL, rollMissing, (m) => { rollMissing = m; }, op.fields, (fields) =>
        supabase.rpc("guarded_roll_write", { p_id: op.id, p_expected_revision: op.expected, p_fields: fields }));
      break;
    case "write-shot":
      res = await writeCompat("frame", SHOT_OPTIONAL, shotMissing, (m) => { shotMissing = m; }, op.fields, (fields) =>
        supabase.rpc("guarded_shot_write", { p_id: op.id, p_roll_id: op.rollId, p_expected_revision: op.expected, p_fields: fields }));
      break;
    case "delete-shot":
      res = await supabase.rpc("guarded_shot_delete", { p_id: op.id, p_roll_id: op.rollId, p_expected_revision: op.expected });
      break;
    case "delete-roll":
      res = await supabase.rpc("guarded_roll_delete", { p_id: op.id, p_expected_revision: op.expected });
      break;
  }
  check(res.error, `Could not save ${op.type.replace("-", " ")}`);
  const data = res.data as { status: string; revision?: number };
  if (data?.status === "saved" && typeof data.revision === "number") return { status: "saved", revision: data.revision };
  if (data?.status === "deleted") return { status: "deleted" };
  // "conflict", and "has_frames" (a frame was added elsewhere): pull again and re-merge.
  return { status: "conflict" };
}
