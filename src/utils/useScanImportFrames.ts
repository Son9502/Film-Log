import { useRef, useState } from "react";
import { useFilmLogStore } from "@/store";
import { planMissingScanFrames, ScanAssignments } from "./scanImport";

export function useScanImportFrames() {
  const createScanImportFrames = useFilmLogStore((state) => state.createScanImportFrames);
  const [creating, setCreating] = useState(false);
  const creatingRef = useRef(false);

  async function create(
    rollId: string,
    fileIds: string[],
    frames: number[],
    assignments: ScanAssignments,
    /** Frame numbers read from file names: create exactly those frames. */
    wanted?: Record<string, number>,
  ): Promise<ScanAssignments | null> {
    if (creatingRef.current) return null;
    const plan = planMissingScanFrames(fileIds, frames, assignments, wanted);
    if (plan.frames.length === 0) return null;
    creatingRef.current = true;
    setCreating(true);
    try {
      await createScanImportFrames(rollId, plan.frames);
      return plan.assignments;
    } finally {
      creatingRef.current = false;
      setCreating(false);
    }
  }
  return { create, creating };
}
