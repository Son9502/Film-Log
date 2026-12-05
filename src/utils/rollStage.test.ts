import { ROLL_STATUS_LIST } from "@/constants";
import { STAGE_CHOICES, isValidLoadDate, newRollStage } from "./rollStage";

it("offers every stage, in process order", () => {
  expect(STAGE_CHOICES.map((c) => c.status)).toEqual([...ROLL_STATUS_LIST]);
});

it("accepts real dates up to today", () => {
  expect(isValidLoadDate("2026-11-03", "2026-12-05")).toBe(true);
  expect(isValidLoadDate("2026-12-05", "2026-12-05")).toBe(true);
  expect(isValidLoadDate("2026-12-06", "2026-12-05")).toBe(false); // future
  expect(isValidLoadDate("2026-02-30", "2026-12-05")).toBe(false); // no such day
  expect(isValidLoadDate("11/03/2026", "2026-12-05")).toBe(false);
});

describe("newRollStage", () => {
  const today = "2026-12-05";
  it("loads a shooting roll today, whatever date was typed", () => {
    expect(newRollStage("Shooting", "2026-10-01", today)).toEqual({ status: "Shooting", loadedAt: today });
  });
  it("keeps the load date of a roll added part-way through", () => {
    expect(newRollStage("In Scanning", "2026-10-01", today)).toEqual({ status: "In Scanning", loadedAt: "2026-10-01" });
  });
  it("falls back to today for a missing or bad date", () => {
    expect(newRollStage("Archived", "", today)).toEqual({ status: "Archived", loadedAt: today });
    expect(newRollStage("Archived", "2027-01-01", today)).toEqual({ status: "Archived", loadedAt: today });
  });
  it("marks a lab roll as dropped off today", () => {
    expect(newRollStage("In Lab", "2026-11-20", today)).toEqual({ status: "In Lab", loadedAt: "2026-11-20", labAt: today });
  });
});
