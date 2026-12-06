// Web: draws a printable card (title, QR code, link) on a canvas and downloads it as PNG.
export const canSaveQrCard = true;

export async function saveQrCard({ title, subtitle, url, matrix }: { title: string; subtitle?: string; url: string; matrix: boolean[][] }): Promise<void> {
  const W = 1200, H = 1700, M = 100;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#f6f1e6"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#7a5a08"; ctx.font = "600 40px 'IBM Plex Mono', monospace"; ctx.fillText("FILM LOG", M, M + 30);

  const n = matrix.length, quiet = 4, qrSize = W - 2 * M - 80;
  const cell = Math.floor(qrSize / (n + quiet * 2));
  const qrPx = cell * (n + quiet * 2);
  const qx = (W - qrPx) / 2, qy = 200;
  ctx.fillStyle = "#ffffff"; ctx.fillRect(qx, qy, qrPx, qrPx);
  ctx.fillStyle = "#101820";
  matrix.forEach((row, r) => row.forEach((dark, c) => { if (dark) ctx.fillRect(qx + (c + quiet) * cell, qy + (r + quiet) * cell, cell, cell); }));

  ctx.textAlign = "center";
  ctx.fillStyle = "#101820"; ctx.font = "600 72px 'IBM Plex Sans', sans-serif";
  ctx.fillText(title.length > 28 ? `${title.slice(0, 27)}…` : title, W / 2, qy + qrPx + 140, W - 2 * M);
  if (subtitle) { ctx.fillStyle = "#364651"; ctx.font = "40px 'IBM Plex Sans', sans-serif"; ctx.fillText(subtitle, W / 2, qy + qrPx + 210, W - 2 * M); }
  ctx.fillStyle = "#52616b"; ctx.font = "34px 'IBM Plex Mono', monospace";
  ctx.fillText("Scan to see the photos", W / 2, H - 150);
  ctx.fillText(url.replace(/^https?:\/\//, ""), W / 2, H - 100, W - 2 * M);

  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/png"));
  if (!blob) throw new Error("Couldn't draw the QR image.");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${title.replace(/[\\/:*?"<>|]+/g, "-")} QR.png`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
