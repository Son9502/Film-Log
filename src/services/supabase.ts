import { createClient } from "@supabase/supabase-js";
import type { ShrinkItem, StoredScan } from "@/utils/shrinkScans";
import { createSignedUrlCache } from "@/utils/signedUrlCache";
import { getRandomBytes } from "expo-crypto";
import { newPageId, reportFailureMessage, type PublicFrame } from "@/utils/publicPage";
import { cleanCode, needsTwoFactorCode } from "@/utils/twoFactor";
import { advisorErrorMessage, type AdvisorChoice, type AdvisorTurn } from "@/utils/advisor";
import {
  ImageKind, ScanFileError, checkScanFile, scanContentType, uploadTimeoutMs, withRetry, withTimeout,
} from "@/utils/scanUploadSafety";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { makeScanPreview, previewFromUrl } from "@/services/scanPreview";
import { needsPreview } from "@/utils/scanPreview";
import { accountDeletionMessage } from "@/utils/accountDeletion";

// ── Supabase project values come from .env (see .env.example) ────────────────
// Found in: Supabase Dashboard → Project Settings → API
// Expo inlines EXPO_PUBLIC_* at build time, so these must be read as literal
// `process.env.EXPO_PUBLIC_…` expressions (no destructuring).
const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  throw new Error(
    "Missing Supabase config. Copy .env.example to .env and set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY, then restart Expo with `npx expo start -c`.",
  );
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: AsyncStorage,         // Persist session on device
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === "web",  // true on web (parses reset/magic-link tokens from URL), false on native
  },
});

// ── Auth helpers ──────────────────────────────────────────────────────────────
export async function signUp(email: string, password: string) {
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) throw error;
  return data;
}

export async function signIn(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

// ── Two-factor sign-in (TOTP authenticator apps) ─────────────────────────────

/** Whether two-factor is on for this account, and whether this session still needs a code. */
export async function twoFactorStatus(): Promise<{ enabled: boolean; factorId?: string; needsCode: boolean }> {
  const [{ data: factors, error: listError }, { data: aal, error: aalError }] = await Promise.all([
    supabase.auth.mfa.listFactors(),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);
  if (listError) throw listError;
  if (aalError) throw aalError;
  const verified = factors?.all.find((f) => f.factor_type === "totp" && f.status === "verified");
  return { enabled: !!verified, factorId: verified?.id, needsCode: needsTwoFactorCode(aal) };
}

/** Checks a code from the authenticator app; on success the session is upgraded. */
export async function verifyTwoFactorCode(factorId: string, code: string): Promise<void> {
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: cleanCode(code) });
  if (error) throw error;
}

/** Starts setup: a new authenticator entry (QR code, key and otpauth link). Unfinished attempts are cleared first. */
export async function startTwoFactorSetup(): Promise<{ factorId: string; qrCode: string; secret: string; uri: string }> {
  const { data: factors } = await supabase.auth.mfa.listFactors();
  for (const f of factors?.all ?? []) {
    if (f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `Film Log ${new Date().toISOString().slice(0, 10)}` });
  if (error) throw error;
  return { factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret, uri: data.totp.uri };
}

/** Turns two-factor off (needs a session that passed it). */
export async function turnOffTwoFactor(factorId: string): Promise<void> {
  const { error } = await supabase.auth.mfa.unenroll({ factorId });
  if (error) throw error;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function getSession() {
  const { data } = await supabase.auth.getSession();
  return data.session;
}

export async function resetPassword(email: string, redirectTo?: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(
    email,
    redirectTo ? { redirectTo } : undefined,
  );
  if (error) throw error;
}

export async function updatePassword(newPassword: string) {
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw error;
}

// ── Storage helpers ───────────────────────────────────────────────────────────

export async function uploadScan(
  userId: string,
  rollId: string,
  shotId: string,
  localUri: string,
): Promise<string> {
  const ext = scanExtFromUri(localUri);
  const response = await fetch(localUri);
  if (!response.ok) throw new ScanFileError(`Could not read the file (HTTP ${response.status}).`);
  const blob = await response.blob();
  // Checks (size, really an image) run on the original, before any preview is made.
  const kind = checkScanFile({ size: blob.size, head: await readHead(blob) });
  // The cloud keeps a preview, not the full-resolution original (which stays with you).
  if (needsPreview(kind, blob.size)) {
    const preview = await makeScanPreview({ uri: localUri, data: blob });
    if (preview && "uri" in preview) {
      const small = await (await fetch(preview.uri)).blob();
      return uploadScanData(userId, rollId, shotId, small, "jpg", "jpeg", small.size);
    }
    if (preview && "data" in preview) {
      return uploadScanData(userId, rollId, shotId, preview.data, "jpg", "jpeg", preview.data.length);
    }
  }
  return uploadScanData(userId, rollId, shotId, blob, ext, kind, blob.size);
}

/** Uploads checked scan data (a Blob, or bytes on web) with a timeout and one retry. */
export async function uploadScanData(
  userId: string, rollId: string, shotId: string,
  data: Blob | Uint8Array, ext: string, kind: ImageKind | null, size: number,
): Promise<string> {
  const path = `${userId}/${rollId}/${shotId}.${ext}`;
  const timeout = uploadTimeoutMs(size);
  await withRetry(async () => {
    const { error } = await withTimeout(
      supabase.storage.from("scans").upload(path, data, { contentType: scanContentType(ext, kind), upsert: true }),
      timeout,
    );
    if (error) throw error;
  });
  scanLinks.forget(path); // replaced a file at the same path: don't show the old one
  return path;
}

/** "file:///…/frame.TIF?x=1" → "tif"; "jpg" when there's no usable extension. */
export function scanExtFromUri(uri: string): string {
  const ext = uri.split("?")[0].split("#")[0].split("/").pop()?.split(".").slice(1).pop()?.toLowerCase();
  return ext && /^[a-z0-9]{2,5}$/.test(ext) ? ext : "jpg";
}

/** The first bytes of a Blob, or null if this platform can't read them (the content check is then skipped). */
async function readHead(blob: Blob): Promise<Uint8Array | null> {
  try {
    const part = blob.slice(0, 16);
    if (typeof part.arrayBuffer === "function") return new Uint8Array(await part.arrayBuffer());
    return await new Promise<Uint8Array>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(part);
    });
  } catch {
    return null;
  }
}

// Signed links are remembered while valid, so each scan keeps one URL and is downloaded
// once per hour at most, not on every render (that used up the bandwidth allowance).
const scanLinks = createSignedUrlCache(async (path, expiresIn) => {
  const { data, error } = await supabase.storage.from("scans").createSignedUrl(path, expiresIn);
  if (error) throw error;
  return data.signedUrl;
});

/** A link to a scan, valid for at least five more minutes. `fresh` gets a new one. */
export function getScanUrl(path: string, fresh = false): Promise<string> {
  return scanLinks.get(path, fresh);
}

export async function deleteScan(path: string): Promise<void> {
  scanLinks.forget(path);
  const { error } = await supabase.storage.from("scans").remove([path]);
  if (error) throw error;
}

/**
 * Removes every scan file in this user's own folder (factory reset), including files no
 * frame points at any more. Storage rules only let a user list and delete their own folder.
 * Returns how many files were removed.
 */
/**
 * Deletes the signed-in user's account and all their data, through the delete-account
 * Edge Function (it holds the service key the app never has). Throws with a plain message.
 */
export async function deleteMyAccount(): Promise<{ scans: number }> {
  const { data, error } = await supabase.functions.invoke("delete-account", { body: { confirm: "DELETE" } });
  if (!error) return data as { scans: number };
  // FunctionsHttpError carries the response; read the function's own explanation from it.
  const res = (error as { context?: Response }).context;
  let serverMessage: string | undefined;
  try { serverMessage = res ? (await res.json())?.error : undefined; } catch { /* not JSON */ }
  throw new Error(accountDeletionMessage(res?.status, serverMessage));
}

/** Asks the film advisor (the film-advisor Edge Function). Throws a readable message on failure. */
export async function askAdvisor(input: { model: AdvisorChoice; messages: AdvisorTurn[]; summary: string }): Promise<{ reply: string; remaining: number; refused?: boolean }> {
  const { data, error } = await supabase.functions.invoke("film-advisor", { body: input });
  if (!error) return data as { reply: string; remaining: number; refused?: boolean };
  const res = (error as { context?: Response }).context;
  let serverMessage: string | undefined;
  try { serverMessage = res ? (await res.json())?.error : undefined; } catch { /* not JSON */ }
  throw new Error(advisorErrorMessage(res?.status, serverMessage));
}

// ── Public pages (supabase/28, functions/public-page) ─────────────────────────

export interface MyPublicPage {
  id: string;
  projectId: string;
  published: boolean;
  allowDownloads: boolean;
  updatedAt: string;
}

const toMyPage = (r: any): MyPublicPage => ({
  id: r.id, projectId: r.project_id, published: r.published, allowDownloads: r.allow_downloads, updatedAt: r.updated_at,
});

/** This account's page for a project, if it has one. */
export async function getMyPublicPage(projectId: string): Promise<MyPublicPage | null> {
  const { data, error } = await supabase.from("public_pages").select("id, project_id, published, allow_downloads, updated_at").eq("project_id", projectId).maybeSingle();
  if (error) throw error;
  return data ? toMyPage(data) : null;
}

/** The project ids of this account's currently published pages, for Live badges on lists. */
export async function listMyPublicPages(): Promise<Set<string>> {
  const { data, error } = await supabase.from("public_pages").select("project_id").eq("published", true);
  if (error) throw error;
  return new Set((data ?? []).map((r: any) => r.project_id as string));
}

/**
 * Publishes (or refreshes) a project's page with a snapshot of its public frames. A page
 * that already exists keeps its link; `newLink` replaces the link (old ones stop working).
 */
export async function publishPublicPage(input: {
  userId: string; projectId: string; title: string; blurb?: string; frames: PublicFrame[];
  allowDownloads: boolean; existingId?: string; newLink?: boolean;
}): Promise<MyPublicPage> {
  const row = {
    user_id: input.userId, project_id: input.projectId, title: input.title, blurb: input.blurb ?? null,
    frames: input.frames, allow_downloads: input.allowDownloads, published: true, updated_at: new Date().toISOString(),
  };
  if (input.existingId && !input.newLink) {
    const { data, error } = await supabase.from("public_pages").update(row).eq("id", input.existingId).select().single();
    if (error) throw error;
    return toMyPage(data);
  }
  if (input.existingId) {
    const { error } = await supabase.from("public_pages").delete().eq("id", input.existingId);
    if (error) throw error;
  }
  const id = newPageId((n) => getRandomBytes(n));
  const { data, error } = await supabase.from("public_pages").insert({ id, ...row }).select().single();
  if (error) throw error;
  return toMyPage(data);
}

/** Turns a page off (its link then shows "no longer shared") or changes downloads. */
export async function updatePublicPage(id: string, patch: { published?: boolean; allowDownloads?: boolean }): Promise<MyPublicPage> {
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.published !== undefined) update.published = patch.published;
  if (patch.allowDownloads !== undefined) update.allow_downloads = patch.allowDownloads;
  const { data, error } = await supabase.from("public_pages").update(update).eq("id", id).select().single();
  if (error) throw error;
  return toMyPage(data);
}

export type VisitorPage =
  | { status: "unshared" }
  | { status: "published"; title: string; blurb?: string; updatedAt: string; allowDownloads: boolean;
      frames: (Omit<PublicFrame, "scanPath"> & { image?: string; download?: string })[] };

/** A page as visitors see it (works signed out). */
export async function fetchPublicPage(id: string): Promise<VisitorPage> {
  const { data, error } = await supabase.functions.invoke(`public-page?id=${encodeURIComponent(id)}`, { method: "GET" });
  if (error) {
    const res = (error as { context?: Response }).context;
    if (res?.status === 404) throw new Error("Public pages aren't set up on the server yet.");
    throw new Error("The page couldn't be loaded. Check your connection and try again.");
  }
  return data as VisitorPage;
}

/** "Report this page". */
export async function reportPublicPage(id: string, reason: string): Promise<void> {
  const { error } = await supabase.functions.invoke("public-page", { body: { action: "report", id, reason } });
  if (error) {
    const res = (error as { context?: Response }).context;
    let msg: string | undefined;
    try { msg = res ? (await res.json())?.error : undefined; } catch { /* not JSON */ }
    throw new Error(reportFailureMessage(error, msg));
  }
}

type FileObject = NonNullable<Awaited<ReturnType<ReturnType<typeof supabase.storage.from>["list"]>>["data"]>[number];

/** Every file in the user's scans folder (one level of roll folders), with its size. */
export async function listScanFiles(userId: string): Promise<StoredScan[]> {
  const bucket = supabase.storage.from("scans");
  const listAll = async (prefix: string) => {
    const entries: FileObject[] = [];
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await bucket.list(prefix, { limit: 1000, offset });
      if (error) throw error;
      entries.push(...(data ?? []));
      if (!data || data.length < 1000) return entries;
    }
  };
  const asScan = (path: string, f: FileObject): StoredScan => ({
    path,
    size: Number(f.metadata?.size ?? 0),
    mimetype: typeof f.metadata?.mimetype === "string" ? f.metadata.mimetype : undefined,
  });
  const files: StoredScan[] = [];
  for (const entry of await listAll(userId)) {
    // Folders (one per roll) have no id; files do.
    if (entry.id) files.push(asScan(`${userId}/${entry.name}`, entry));
    else for (const file of await listAll(`${userId}/${entry.name}`)) if (file.id) files.push(asScan(`${userId}/${entry.name}/${file.name}`, file));
  }
  return files;
}

/** Removes scan files, 100 per request. */
export async function removeScans(paths: string[]): Promise<void> {
  const bucket = supabase.storage.from("scans");
  for (let i = 0; i < paths.length; i += 100) {
    const batch = paths.slice(i, i + 100);
    batch.forEach((p) => scanLinks.forget(p));
    const { error } = await bucket.remove(batch);
    if (error) throw error;
  }
}

/** Deletes everything in the user's scans folder, including files no frame points at. */
export async function deleteAllScans(userId: string): Promise<number> {
  const paths = (await listScanFiles(userId)).map((f) => f.path);
  await removeScans(paths);
  return paths.length;
}

/**
 * Replaces a stored full-size scan with a preview: downloads it once, makes the JPEG preview
 * and uploads it to the frame's .jpg path. Returns the new path. The old file is left for
 * the caller to remove once the frame points at the new one.
 */
export async function shrinkStoredScan(userId: string, item: ShrinkItem): Promise<string> {
  const preview = await previewFromUrl(await getScanUrl(item.path));
  if (!preview) throw new Error("couldn't be turned into a preview here (try on another device or browser)");
  if ("data" in preview) {
    return uploadScanData(userId, item.rollId, item.shotId, preview.data, "jpg", "jpeg", preview.data.length);
  }
  const small = await (await fetch(preview.uri)).blob();
  return uploadScanData(userId, item.rollId, item.shotId, small, "jpg", "jpeg", small.size);
}

// Checks whether each stored scan responds to a HEAD request; this does not verify its contents.
export async function verifyScans(
  paths: string[],
  onProgress?: (done: number, total: number) => void,
): Promise<string[]> {
  const failed: string[] = [];
  let done = 0;
  let next = 0;
  async function worker() {
    while (next < paths.length) {
      const path = paths[next++];
      try {
        const url = await getScanUrl(path);
        const res = await fetch(url, { method: "HEAD" });
        if (!res.ok) failed.push(path);
      } catch {
        failed.push(path);
      }
      onProgress?.(++done, paths.length);
    }
  }
  await Promise.all(Array.from({ length: Math.min(5, paths.length) }, worker));
  return failed;
}

export async function uploadAvatar(userId: string, localUri: string): Promise<string> {
  const ext = localUri.split(".").pop()?.toLowerCase() ?? "jpg";
  const path = `${userId}/avatar.${ext}`;
  const response = await fetch(localUri);
  const blob = await response.blob();
  const { error } = await supabase.storage.from("avatars").upload(path, blob, {
    contentType: ext === "jpg" || ext === "jpeg" ? "image/jpeg" : `image/${ext}`,
    upsert: true,
  });
  if (error) throw error;
  const { data } = supabase.storage.from("avatars").getPublicUrl(path);
  return data.publicUrl;
}
