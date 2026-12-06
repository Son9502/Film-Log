// Serves public project pages to anyone with the link (no sign-in), and takes reports.
// Reads only published rows of public_pages, and signs short-lived links only for scans in
// the page owner's own folder, so a page can never show someone else's photos.
//
// Deploy (visitors aren't signed in, so it must accept requests without a user token):
//   npx supabase functions deploy public-page --no-verify-jwt
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (status: number, body: unknown, cache = "no-store") =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": cache } });

const LINK_SECONDS = 3600;
const REPORTS_PER_HOUR = 20;
const validId = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9]{10,32}$/.test(v);

type StoredFrame = {
  frame: number; film?: string; camera?: string; lens?: string; iso?: string;
  shutter?: string; aperture?: string; scanPath?: string;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // ── Report a page ─────────────────────────────────────────────────────────
  if (req.method === "POST") {
    const body = await req.json().catch(() => null);
    const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 1000) : "";
    if (body?.action !== "report" || !validId(body?.id) || !reason) return json(400, { error: "Say what's wrong with the page." });
    const since = new Date(Date.now() - 3600_000).toISOString();
    const { count } = await admin.from("page_reports").select("id", { count: "exact", head: true }).eq("page_id", body.id).gte("created_at", since);
    if ((count ?? 0) >= REPORTS_PER_HOUR) return json(429, { error: "This page has had a lot of reports just now. Try again later." });
    const { error } = await admin.from("page_reports").insert({ page_id: body.id, reason });
    if (error) return json(503, { error: "Couldn't send the report. Try again later." });
    return json(200, { reported: true });
  }

  if (req.method !== "GET") return json(405, { error: "Use GET or POST." });

  // ── Show a page ───────────────────────────────────────────────────────────
  const id = new URL(req.url).searchParams.get("id");
  // Unknown, removed and unpublished pages all look the same, so links can't be probed.
  if (!validId(id)) return json(200, { status: "unshared" });
  const { data: page, error } = await admin
    .from("public_pages")
    .select("id, user_id, title, blurb, frames, allow_downloads, published, updated_at")
    .eq("id", id)
    .maybeSingle();
  if (error) return json(503, { error: "The page couldn't be loaded. Try again later." });
  if (!page || !page.published) return json(200, { status: "unshared" }, "public, max-age=60");

  const frames = (Array.isArray(page.frames) ? page.frames : []) as StoredFrame[];
  const ownFolder = `${page.user_id}/`;
  const paths = frames.map((f) => f.scanPath).filter((p): p is string => typeof p === "string" && p.startsWith(ownFolder) && !p.includes(".."));
  const bucket = admin.storage.from("scans");
  const links = new Map<string, string>();
  const downloads = new Map<string, string>();
  if (paths.length > 0) {
    const { data } = await bucket.createSignedUrls(paths, LINK_SECONDS);
    for (const s of data ?? []) if (s.signedUrl && s.path) links.set(s.path, s.signedUrl);
    if (page.allow_downloads) {
      for (const f of frames) {
        if (!f.scanPath || !links.has(f.scanPath)) continue;
        const name = `${page.title}-${String(f.frame).padStart(2, "0")}.jpg`.replace(/[\\/:*?"<>|]+/g, "-");
        const { data: d } = await bucket.createSignedUrl(f.scanPath, LINK_SECONDS, { download: name });
        if (d?.signedUrl) downloads.set(f.scanPath, d.signedUrl);
      }
    }
  }

  return json(200, {
    status: "published",
    title: page.title,
    blurb: page.blurb ?? undefined,
    updatedAt: page.updated_at,
    allowDownloads: page.allow_downloads,
    frames: frames.map((f) => ({
      frame: f.frame, film: f.film, camera: f.camera, lens: f.lens, iso: f.iso, shutter: f.shutter, aperture: f.aperture,
      image: f.scanPath ? links.get(f.scanPath) : undefined,
      download: f.scanPath ? downloads.get(f.scanPath) : undefined,
    })),
  }, "public, max-age=60");
});
