/** Where people learn to run their own copy (shown when a site isn't taking new accounts). */
export const SELF_HOSTING_URL = "https://github.com/Son9502/Film-Log/blob/main/docs/documents/SELF_HOSTING.md";

/**
 * Whether this site offers sign-up. Set EXPO_PUBLIC_SIGNUPS=closed for a personal site; the
 * real lock is Supabase → Authentication → "Allow new users to sign up" off.
 */
export function signupsOpen(value: string | undefined): boolean {
  return value?.trim().toLowerCase() !== "closed";
}

/** A plain message for a failed sign-up, including the "sign-ups are off" case. */
export function signupErrorMessage(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e ?? "");
  if (/signups? (are )?not allowed|signup.*disabled|sign-?ups? (are )?(disabled|closed)/i.test(msg)) {
    return "This Film Log site isn't taking new accounts. You can run your own copy for free: see “Run your own Film Log”.";
  }
  return msg || "Sign up failed. Try again.";
}
