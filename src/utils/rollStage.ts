import { ROLL_STATUS_LIST } from "@/constants";

export type RollStage = (typeof ROLL_STATUS_LIST)[number];

/** The stages offered when adding a roll, in process order, with what each means. */
export const STAGE_CHOICES: { status: RollStage; label: string; sub: string }[] = [
  { status: "Shooting", label: "Shooting", sub: "In a camera now" },
  { status: "To Develop", label: "To develop", sub: "Finished, waiting to be developed" },
  { status: "In Development", label: "Developing", sub: "I'm developing it myself" },
  { status: "In Lab", label: "At a lab", sub: "Dropped off or posted to a lab" },
  { status: "In Scanning", label: "Scanning", sub: "Developed, and I'm scanning it" },
  { status: "Archived", label: "Done", sub: "Developed and scanned" },
];

/** A YYYY-MM-DD date that exists and isn't after today. */
export function isValidLoadDate(v: string, today: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v && v <= today;
}

/**
 * The status and dates a new roll starts with. A roll added part-way through (for example
 * one you shot last month and just sent to a lab) gets the date it was loaded, and a lab
 * roll is marked as dropped off today, as the roll page does when you send one.
 */
export function newRollStage(stage: RollStage, loadedAt: string, today: string): { status: RollStage; loadedAt: string; labAt?: string } {
  const loaded = stage !== "Shooting" && isValidLoadDate(loadedAt, today) ? loadedAt : today;
  return stage === "In Lab" ? { status: stage, loadedAt: loaded, labAt: today } : { status: stage, loadedAt: loaded };
}
