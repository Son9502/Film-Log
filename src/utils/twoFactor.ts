/** Authenticator apps show 6-digit codes. */
export const CODE_LENGTH = 6;

/** Digits only, at most six: pasted codes often have spaces ("123 456"). */
export function cleanCode(input: string): string {
  return input.replace(/\D/g, "").slice(0, CODE_LENGTH);
}

export const codeComplete = (code: string) => cleanCode(code).length === CODE_LENGTH;

/** Whether this session still has to enter a code: two-factor is on, and it hasn't been passed yet. */
export function needsTwoFactorCode(aal: { currentLevel: string | null; nextLevel: string | null } | null | undefined): boolean {
  return !!aal && aal.nextLevel === "aal2" && aal.currentLevel !== "aal2";
}

/** The setup key in groups of four, easier to type into an authenticator app. */
export function groupKey(secret: string): string {
  return secret.replace(/\s/g, "").replace(/(.{4})/g, "$1 ").trim();
}

/** A plain message for a failed code or setup step. */
export function twoFactorErrorMessage(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e ?? "");
  if (/invalid.*(totp|code)|code.*invalid|expired/i.test(msg)) return "That code didn't work. Codes change every 30 seconds: enter the one showing now.";
  if (/mfa.*disabled|not enabled|totp.*disabled/i.test(msg)) return "Two-factor sign-in isn't switched on for this app yet (Supabase → Authentication → Multi-Factor). Ask the app's owner.";
  if (/aal2|assurance/i.test(msg)) return "Enter your current code first: sign out, sign in again with your code, then try this.";
  if (/network|fetch/i.test(msg)) return "Couldn't reach the server. Check your connection and try again.";
  return msg || "Something went wrong. Try again.";
}

/**
 * Supabase returns the setup QR code as "data:image/svg+xml;utf-8,<svg…>", raw. Image
 * elements need the SVG part URL-encoded, or they show nothing.
 */
export function qrImageUri(qrCode: string): string {
  const m = qrCode.match(/^data:image\/svg\+xml;(?:charset=)?utf-?8,(.*)$/is);
  if (!m) return qrCode;
  let svg = m[1];
  try { svg = decodeURIComponent(svg); } catch { /* already raw */ }
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
