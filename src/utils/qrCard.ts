// Phones: the QR card can't be drawn to a file without a native module (V4, with the
// standalone app). The share sheet offers "Share link" there instead.
export const canSaveQrCard = false;
export async function saveQrCard(_input: { title: string; subtitle?: string; url: string; matrix: boolean[][] }): Promise<void> {
  throw new Error("Saving the QR image works on the website for now.");
}
