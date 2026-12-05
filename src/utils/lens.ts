import type { Camera, Lens, Roll, Shot } from "@/types";

/** The lens a frame was taken with: its own, or else the roll's. */
export function frameLensId(shot: Pick<Shot, "lensId">, roll: Pick<Roll, "lensId">): string | undefined {
  return shot.lensId || roll.lensId || undefined;
}

/** A lens's name, or undefined when it isn't set or has since been deleted from Gear. */
export function lensName(lenses: Lens[], id: string | undefined): string | undefined {
  if (!id) return undefined;
  return lenses.find((l) => l.id === id)?.name;
}

/**
 * What to store on a frame for a lens picked in the frame editor: nothing when it's the
 * roll's lens (so changing the roll's lens later still applies), the id otherwise.
 */
export function frameLensOverride(pickedId: string | undefined, roll: Pick<Roll, "lensId">): string | undefined {
  if (!pickedId || pickedId === roll.lensId) return undefined;
  return pickedId;
}

export interface LensChoice {
  id: string;
  label: string;
  sub?: string;
}

/**
 * Lenses to offer for a camera: those used with it first, then lenses for any camera,
 * then the rest (adapters and borrowed bodies happen), each group in Gear order.
 */
export function lensChoices(
  lenses: Lens[],
  cameraId: string | undefined,
  opts: { rollLensId?: string; cameraName?: (id: string) => string | undefined } = {},
): LensChoice[] {
  const fits = (l: Lens) => !!cameraId && !!l.cameraIds?.includes(cameraId);
  const any = (l: Lens) => !l.cameraIds || l.cameraIds.length === 0;
  const ordered = [...lenses.filter(fits), ...lenses.filter((l) => !fits(l) && any(l)), ...lenses.filter((l) => !fits(l) && !any(l))];
  return ordered.map((l) => {
    const other = !fits(l) && !any(l);
    const sub = l.id === opts.rollLensId
      ? "This roll's lens"
      : other
        ? `Used with ${l.cameraIds!.map((id) => opts.cameraName?.(id) ?? "another camera").join(", ")}`
        : undefined;
    return { id: l.id, label: l.name, sub };
  });
}

/** The lens a new roll on this camera starts with: the camera's usual lens, if it still exists. */
export function defaultLensFor(camera: Pick<Camera, "lensId"> | undefined, lenses: Lens[]): string | undefined {
  return camera?.lensId && lenses.some((l) => l.id === camera.lensId) ? camera.lensId : undefined;
}
