import { createSignedUrlCache } from "./signedUrlCache";

function setup() {
  let clock = 0;
  let n = 0;
  const sign = jest.fn(async (path: string) => `${path}?token=${++n}`);
  const cache = createSignedUrlCache(sign, { expiresInSeconds: 3600, renewBeforeSeconds: 300, now: () => clock });
  return { cache, sign, advance: (s: number) => { clock += s * 1000; } };
}

it("reuses a link while it's valid, so the image cache can work", async () => {
  const { cache, sign } = setup();
  expect(await cache.get("u/a.jpg")).toBe("u/a.jpg?token=1");
  expect(await cache.get("u/a.jpg")).toBe("u/a.jpg?token=1");
  expect(sign).toHaveBeenCalledTimes(1);
});

it("shares one request between images asking at the same time", async () => {
  const { cache, sign } = setup();
  const [a, b] = await Promise.all([cache.get("u/a.jpg"), cache.get("u/a.jpg")]);
  expect(a).toBe(b);
  expect(sign).toHaveBeenCalledTimes(1);
});

it("gets a new link five minutes before the old one expires", async () => {
  const { cache, advance } = setup();
  await cache.get("u/a.jpg");
  advance(3299);
  expect(await cache.get("u/a.jpg")).toBe("u/a.jpg?token=1");
  advance(1);
  expect(await cache.get("u/a.jpg")).toBe("u/a.jpg?token=2");
});

it("gets a new link when asked to, or after forgetting", async () => {
  const { cache } = setup();
  await cache.get("u/a.jpg");
  expect(await cache.get("u/a.jpg", true)).toBe("u/a.jpg?token=2");
  cache.forget("u/a.jpg");
  expect(await cache.get("u/a.jpg")).toBe("u/a.jpg?token=3");
});

it("doesn't remember a failure", async () => {
  let fail = true;
  const sign = jest.fn(async (p: string) => { if (fail) throw new Error("Object not found"); return `${p}?ok`; });
  const cache = createSignedUrlCache(sign);
  await expect(cache.get("u/a.jpg")).rejects.toThrow("Object not found");
  fail = false;
  expect(await cache.get("u/a.jpg")).toBe("u/a.jpg?ok");
});
