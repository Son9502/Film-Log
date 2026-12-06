import { useMemo } from "react";
import { View } from "react-native";
import QRCode from "qrcode";

/**
 * A scannable QR code for `value`, drawn with plain views so it works on phones and the
 * web without an image library. Rows are split into runs of dark modules to keep the
 * number of views down.
 */
export function QrCode({ value, size = 180, label }: { value: string; size?: number; label?: string }) {
  const rows = useMemo(() => {
    const { modules } = QRCode.create(value, { errorCorrectionLevel: "M" });
    const n = modules.size;
    const out: { start: number; length: number }[][] = [];
    for (let r = 0; r < n; r++) {
      const runs: { start: number; length: number }[] = [];
      let c = 0;
      while (c < n) {
        if (modules.get(r, c)) {
          const start = c;
          while (c < n && modules.get(r, c)) c++;
          runs.push({ start, length: c - start });
        } else c++;
      }
      out.push(runs);
    }
    return { n, out };
  }, [value]);

  const quiet = 4; // the blank border scanners need, in modules
  const cell = size / (rows.n + quiet * 2);
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={label ?? `QR code for ${value}`}
      style={{ width: size, height: size, backgroundColor: "#ffffff", padding: cell * quiet }}
    >
      {rows.out.map((runs, r) => (
        <View key={r} style={{ height: cell, flexDirection: "row" }}>
          {runs.map((run) => (
            <View key={run.start} style={{ position: "absolute", left: run.start * cell, width: run.length * cell + 0.5, height: cell + 0.5, backgroundColor: "#101820" }} />
          ))}
        </View>
      ))}
    </View>
  );
}

/** The dark modules of a QR code as a grid (for drawing it elsewhere, e.g. a saved image). */
export function qrMatrix(value: string): boolean[][] {
  const { modules } = QRCode.create(value, { errorCorrectionLevel: "M" });
  return Array.from({ length: modules.size }, (_, r) => Array.from({ length: modules.size }, (_, c) => !!modules.get(r, c)));
}
