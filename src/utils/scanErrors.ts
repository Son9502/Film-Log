/**
 * Whether a storage error means the scan file isn't there any more (deleted from Storage,
 * or never finished uploading), as opposed to a network or permission problem.
 */
export function isMissingScanError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const e = error as { message?: unknown; statusCode?: unknown; status?: unknown };
  const status = String(e.statusCode ?? e.status ?? "");
  return /not.?found/i.test(String(e.message ?? "")) || status === "404";
}
