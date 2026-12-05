import type { Lens, Roll, Shot } from "@/types";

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
