/** Typing this word is the last step before deleting the account. */
export const DELETE_WORD = "DELETE";

export function deleteConfirmed(typed: string): boolean {
  return typed.trim().toUpperCase() === DELETE_WORD;
}

/**
 * A plain message for a failed account deletion. `status` is the HTTP status from the
 * delete-account function (0 or undefined when it couldn't be reached at all).
 */
export function accountDeletionMessage(status: number | undefined, serverMessage?: string): string {
  if (status === 404) return "Account deletion isn't set up on the server yet (the delete-account function isn't deployed). Nothing was deleted.";
  if (status === 401) return "Your sign-in has expired. Sign out, sign in again, and try once more. Nothing was deleted.";
  // In a browser, a function that isn't deployed fails like a network error (no CORS headers).
  if (!status) return "Couldn't reach the account deletion service. Check your connection; if you're online, it may not be set up on the server yet. Nothing was deleted.";
  return serverMessage ? `${serverMessage} Try again, or report it from Help & Feedback.` : "Something went wrong on the server. Try again, or report it from Help & Feedback.";
}
