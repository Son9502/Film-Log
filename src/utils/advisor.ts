/** The advisor choices users get. The server maps each to a model; the app never names one. */
export type AdvisorChoice = "quick" | "thorough";

export const ADVISOR_CHOICES: { id: AdvisorChoice; label: string; sub: string }[] = [
  { id: "quick", label: "Quick", sub: "Fast, short answers (Claude Haiku)" },
  { id: "thorough", label: "Thorough", sub: "More considered answers, a little slower (Claude Opus)" },
];

export interface AdvisorPrefs {
  enabled: boolean;
  shareNotes: boolean;
  choice: AdvisorChoice;
}

export const DEFAULT_ADVISOR: AdvisorPrefs = { enabled: false, shareNotes: false, choice: "quick" };

/** Saved preferences, with anything missing or unexpected falling back to off / quick. */
export function parseAdvisorPrefs(v: unknown): AdvisorPrefs {
  const o = (v && typeof v === "object" ? v : {}) as Partial<AdvisorPrefs>;
  return {
    enabled: o.enabled === true,
    shareNotes: o.shareNotes === true,
    choice: o.choice === "thorough" ? "thorough" : "quick",
  };
}

/** Limits shared with the film-advisor function. */
export const ADVISOR_MAX_MESSAGE = 4000;
export const ADVISOR_MAX_TURNS = 20;

export interface AdvisorTurn {
  role: "user" | "assistant";
  content: string;
}

/**
 * What to send: the conversation so far plus the new question, trimmed to the most recent
 * turns the server accepts (always starting with a question).
 */
export function advisorRequestTurns(history: AdvisorTurn[], question: string): AdvisorTurn[] {
  let turns = [...history, { role: "user" as const, content: question.trim() }];
  if (turns.length > ADVISOR_MAX_TURNS) turns = turns.slice(turns.length - ADVISOR_MAX_TURNS);
  while (turns.length > 1 && turns[0].role !== "user") turns = turns.slice(1);
  return turns;
}

/**
 * A plain message for a failed question. `status` is the HTTP status from the film-advisor
 * function (0 or undefined when it couldn't be reached at all).
 */
export function advisorErrorMessage(status: number | undefined, serverMessage?: string): string {
  if (status === 404) return "The film advisor isn't set up on the server yet (the film-advisor function isn't deployed).";
  if (status === 401) return "Your sign-in has expired. Sign out and in again, then ask once more.";
  if (!status) return "Couldn't reach the film advisor. Check your connection; if you're online, it may not be set up on the server yet.";
  return serverMessage ?? "Something went wrong on the server. Try again, or report it from Help & Feedback.";
}
