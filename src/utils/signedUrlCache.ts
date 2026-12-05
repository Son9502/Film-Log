/**
 * Remembers signed links to private files while they're valid. A new signed link is a new
 * URL, so asking for one every time an image appears made browsers and phones download the
 * whole file again on every scroll and screen change. Reusing the link lets their image
 * cache work. Requests for the same file at the same time share one call.
 */
export interface SignedUrlCache {
  /** A link for `path`; `fresh` skips the remembered one (e.g. after it failed to load). */
  get(path: string, fresh?: boolean): Promise<string>;
  /** Drops the remembered link (the file was deleted or replaced). */
  forget(path: string): void;
}

export function createSignedUrlCache(
  sign: (path: string, expiresInSeconds: number) => Promise<string>,
  { expiresInSeconds = 3600, renewBeforeSeconds = 300, now = () => Date.now() } = {},
): SignedUrlCache {
  const links = new Map<string, { url: string; usableUntil: number }>();
  const pending = new Map<string, Promise<string>>();

  return {
    get(path, fresh = false) {
      if (fresh) links.delete(path);
      const known = links.get(path);
      if (known && now() < known.usableUntil) return Promise.resolve(known.url);
      const inFlight = pending.get(path);
      if (inFlight && !fresh) return inFlight;
      const signedAt = now();
      const request = sign(path, expiresInSeconds)
        .then((url) => {
          links.set(path, { url, usableUntil: signedAt + (expiresInSeconds - renewBeforeSeconds) * 1000 });
          return url;
        })
        .finally(() => { if (pending.get(path) === request) pending.delete(path); });
      pending.set(path, request);
      return request;
    },
    forget(path) {
      links.delete(path);
      pending.delete(path);
    },
  };
}
