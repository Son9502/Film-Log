// Deletes the signed-in user's account and everything in it: scan files, every row,
// then the auth user. Called from Settings → Delete my account. Needs the service role
// key, which only exists here on the server (Supabase provides it to Edge Functions).
//
// Deploy: npx supabase functions deploy delete-account   (see docs/documents/SETUP.md)
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// Tables with a user_id column, children before parents (frames before rolls,
// batches before the chemical sets they used). Walk tables cascade from walks.
const TABLES = [
  "shots", "rolls", "dev_batches", "chemical_sets", "lab_dropoffs", "film_purchases",
  "location_journals", "lenses", "cameras", "film_stocks", "walk_reviews", "walk_completions",
];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json(405, { error: "Use POST." });

  const url = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json(401, { error: "Sign in first." });

  // Who is asking: only ever the signed-in user's own account.
  const asUser = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } } });
  const { data: { user }, error: userError } = await asUser.auth.getUser();
  if (userError || !user) return json(401, { error: "Sign in first." });
  // With two-factor on, a password-only session can't delete the account (supabase/27).
  // Before that script runs there's no mfa_ok function; carry on as before then.
  const { data: mfaOk, error: mfaError } = await asUser.rpc("mfa_ok");
  if (!mfaError && mfaOk === false) return json(401, { error: "Enter your two-factor code first: sign out and sign in again." });

  const body = await req.json().catch(() => ({}));
  if (body?.confirm !== "DELETE") return json(400, { error: "Confirmation missing." });

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  // 1. Scan files in the user's own folder (one subfolder per roll).
  let scans = 0;
  const bucket = admin.storage.from("scans");
  const list = async (prefix: string) => {
    const out: { name: string; id: string | null }[] = [];
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await bucket.list(prefix, { limit: 1000, offset });
      if (error) throw error;
      out.push(...(data ?? []));
      if (!data || data.length < 1000) return out;
    }
  };
  try {
    const paths: string[] = [];
    for (const entry of await list(user.id)) {
      if (entry.id) paths.push(`${user.id}/${entry.name}`);
      else for (const f of await list(`${user.id}/${entry.name}`)) if (f.id) paths.push(`${user.id}/${entry.name}/${f.name}`);
    }
    for (let i = 0; i < paths.length; i += 100) {
      const { error } = await bucket.remove(paths.slice(i, i + 100));
      if (error) throw error;
    }
    scans = paths.length;
  } catch (e) {
    return json(500, { error: `Couldn't delete your scans: ${e instanceof Error ? e.message : String(e)}` });
  }

  // Profile photo (public avatars bucket, avatars/<user id>/avatar.<ext>).
  const avatars = admin.storage.from("avatars");
  const { data: avatarFiles } = await avatars.list(user.id, { limit: 100 });
  const avatarPaths = (avatarFiles ?? []).filter((f) => f.id).map((f) => `${user.id}/${f.name}`);
  if (avatarPaths.length > 0) {
    const { error } = await avatars.remove(avatarPaths);
    if (error) return json(500, { error: `Couldn't delete your profile photo: ${error.message}` });
  }

  // 2. Rows. Explicit, so it works even before supabase/24 adds ON DELETE CASCADE.
  for (const table of TABLES) {
    const { error } = await admin.from(table).delete().eq("user_id", user.id);
    // A table this project doesn't have (optional scripts not run) is fine.
    if (error && !/does not exist|schema cache/i.test(error.message)) {
      return json(500, { error: `Couldn't delete your ${table.replace("_", " ")}: ${error.message}` });
    }
  }
  await admin.from("walks").delete().eq("created_by_user_id", user.id);

  // 3. The account itself (the profile cascades).
  const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
  if (deleteError) return json(500, { error: `Your data was deleted, but the account wasn't: ${deleteError.message}` });

  return json(200, { deleted: true, scans });
});
