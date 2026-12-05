import { ADVISOR_MAX_TURNS, DEFAULT_ADVISOR, advisorErrorMessage, advisorRequestTurns, parseAdvisorPrefs, type AdvisorTurn } from "./advisor";

it("sends the conversation plus the new question", () => {
  const history: AdvisorTurn[] = [{ role: "user", content: "a" }, { role: "assistant", content: "b" }];
  expect(advisorRequestTurns(history, "  c  ")).toEqual([...history, { role: "user", content: "c" }]);
});

it("keeps only the latest turns the server accepts, starting with a question", () => {
  const history: AdvisorTurn[] = Array.from({ length: 30 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: `t${i}` }));
  const turns = advisorRequestTurns(history, "new");
  expect(turns.length).toBeLessThanOrEqual(ADVISOR_MAX_TURNS);
  expect(turns[0].role).toBe("user");
  expect(turns[turns.length - 1]).toEqual({ role: "user", content: "new" });
});

it("explains failures in plain words", () => {
  expect(advisorErrorMessage(404)).toMatch(/isn't set up/);
  expect(advisorErrorMessage(401)).toMatch(/sign-in has expired/);
  expect(advisorErrorMessage(undefined)).toMatch(/Couldn't reach/);
  expect(advisorErrorMessage(429, "That's today's 20 questions.")).toBe("That's today's 20 questions.");
  expect(advisorErrorMessage(500)).toMatch(/Something went wrong/);
});

it("reads saved preferences safely, defaulting to off and quick", () => {
  expect(parseAdvisorPrefs(undefined)).toEqual(DEFAULT_ADVISOR);
  expect(parseAdvisorPrefs({ enabled: "yes", choice: "claude-fable-5-2" })).toEqual(DEFAULT_ADVISOR);
  expect(parseAdvisorPrefs({ enabled: true, shareNotes: true, choice: "thorough" })).toEqual({ enabled: true, shareNotes: true, choice: "thorough" });
});
