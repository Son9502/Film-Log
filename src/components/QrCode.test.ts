import { qrMatrix } from "./QrCode";

it("makes a real QR code with the three finder squares", () => {
  const m = qrMatrix("https://filmlog-theta.vercel.app/p/abc123def456");
  const n = m.length;
  expect(n).toBeGreaterThanOrEqual(25);
  expect(m.every((row) => row.length === n)).toBe(true);
  // Finder patterns: dark 7×7 rings in three corners.
  for (const [r, c] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
    expect(m[r][c]).toBe(true);
    expect(m[r + 6][c + 6]).toBe(true);
    expect(m[r + 1][c + 1]).toBe(false);
    expect(m[r + 3][c + 3]).toBe(true);
  }
});
