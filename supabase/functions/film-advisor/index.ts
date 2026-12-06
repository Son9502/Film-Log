// The film advisor: answers questions about film, exposure and development using a summary
// of the user's own log. Advice only: it has no tools and can't change anything.
// The Anthropic API key lives only here (a Supabase secret), never in the app.
//
// Deploy: npx supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
//         npx supabase functions deploy film-advisor          (see docs/documents/SETUP.md)
// Optional secrets: ADVISOR_DAILY_LIMIT (questions per user per day, default 20).
import { createClient } from "jsr:@supabase/supabase-js@2";
import Anthropic from "npm:@anthropic-ai/sdk@1";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// The choices users get. The app sends the key; only these models can ever be used.
const MODELS = {
  quick: { id: "claude-haiku-5-5", effort: "low" },
  thorough: { id: "claude-opus-5-5", effort: "medium" },
} as const;
type Choice = keyof typeof MODELS;

const MAX_TURNS = 20;
const MAX_MESSAGE = 4000;
const MAX_SUMMARY = 15000;

const SYSTEM = `You are the film advisor in Film Log, an app for film photographers. You help with choosing film for a situation, exposure (metering, push and pull, expired film), development (developers, dilutions, times, temperatures), scanning, and what to try next.

You're given a summary of this photographer's own log below. Base advice on it where it's relevant, and say which rolls you mean ("Roll 12"). Ratings are their own 1-5 star judgement of each frame; "keepers" are 4 stars or more. If the log doesn't cover something, say so and give general advice instead. Never invent rolls, ratings or results that aren't in the summary.

You give advice only: you can't change their log, and you shouldn't say you can. Keep answers short and practical (a few sentences or a short list), and use plain words. If a question isn't about photography, briefly steer back to it.`;

type Turn = { role: "user" | "assistant"; content: string };

function validTurns(v: unknown): Turn[] | null {
  if (!Array.isArray(v) || v.length === 0 || v.length > MAX_TURNS) return null;
  const turns: Turn[] = [];
  for (const t of v) {
    if (!t || (t.role !== "user" && t.role !== "assistant") || typeof t.content !== "string") return null;
    const content = t.content.trim();
    if (!content || content.length > MAX_MESSAGE) return null;
    turns.push({ role: t.role, content });
  }
  // Must start and end with the user's question.
  if (turns[0].role !== "user" || turns[turns.length - 1].role !== "user") return null;
  return turns;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json(405, { error: "Use POST." });

  const url = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  const limit = Math.max(1, Number(Deno.env.get("ADVISOR_DAILY_LIMIT") ?? 20) || 20);
  if (!apiKey) return json(503, { error: "The film advisor isn't set up on the server yet (no API key)." });

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json(401, { error: "Sign in first." });
  const asUser = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } } });
  const { data: { user } } = await asUser.auth.getUser();
  if (!user) return json(401, { error: "Sign in first." });
  // With two-factor on, a password-only session can't use the advisor (supabase/27).
  const { data: mfaOk, error: mfaError } = await asUser.rpc("mfa_ok");
  if (!mfaError && mfaOk === false) return json(401, { error: "Enter your two-factor code first: sign out and sign in again." });

  const body = await req.json().catch(() => null);
  const choice = body?.model as Choice;
  if (!Object.hasOwn(MODELS, choice)) return json(400, { error: "Unknown advisor choice." });
  const turns = validTurns(body?.messages);
  if (!turns) return json(400, { error: `Questions must be under ${MAX_MESSAGE} characters, and a conversation under ${MAX_TURNS} messages. Start a new one.` });
  const summary = typeof body?.summary === "string" ? body.summary.slice(0, MAX_SUMMARY) : "";

  // Take one question from today's allowance before spending anything.
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: left, error: countError } = await admin.rpc("advisor_take_question", { p_user: user.id, p_limit: limit });
  if (countError) return json(503, { error: "The film advisor isn't set up on the server yet (run supabase/26_advisor.sql)." });
  if (left === -1) return json(429, { error: `That's today's ${limit} questions. The advisor resets at midnight UTC.`, remaining: 0 });
  const refund = () => admin.rpc("advisor_refund_question", { p_user: user.id });

  const model = MODELS[choice];
  const anthropic = new Anthropic({ apiKey });
  const request = {
    model: model.id,
    max_tokens: 4000,
    output_config: { effort: model.effort },
    // The summary stays the same through a conversation, so it's cached after the first question.
    system: [
      { type: "text" as const, text: SYSTEM },
      { type: "text" as const, text: `Their log:\n${summary || "(empty: no rolls logged yet)"}`, cache_control: { type: "ephemeral" as const } },
    ],
    messages: turns,
  };

  try {
    // Thorough: if Opus declines, the API retries on a suitable model within the same call.
    const response = choice === "thorough"
      ? await anthropic.beta.messages.create({ ...request, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" })
      : await anthropic.messages.create(request);
    const message = response as Anthropic.Message;
    if (message.stop_reason === "refusal") {
      await refund();
      return json(200, { reply: "I can't help with that one. Try asking about film, exposure or development.", remaining: left + 1, refused: true });
    }
    const reply = message.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n")
      .trim();
    return json(200, { reply: reply || "I don't have an answer for that.", remaining: left });
  } catch (e) {
    await refund();
    if (e instanceof Anthropic.RateLimitError) return json(503, { error: "The advisor is busy right now. Try again in a minute." });
    if (e instanceof Anthropic.AuthenticationError) return json(503, { error: "The advisor's API key on the server isn't valid." });
    if (e instanceof Anthropic.BadRequestError) return json(502, { error: `The advisor couldn't answer: ${e.message}` });
    if (e instanceof Anthropic.APIError) return json(502, { error: "The advisor had a problem answering. Try again." });
    return json(502, { error: "Couldn't reach the advisor. Try again." });
  }
});
