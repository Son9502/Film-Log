import { useState, useEffect } from "react";
import { View, Text, TouchableOpacity, Modal, ScrollView, Platform } from "react-native";
import { COLORS, FONTS, RADIUS } from "@/constants";
import { Shot } from "@/types";
import { filmStripScanLayout } from "@/utils/scanLayout";
import { ScanThumb } from "@/components/ScanThumb";
import { ScanViewer } from "@/components/ScanViewer";
import { themedStyles } from "@/theme/themedStyles";

// ── Main Screen ───────────────────────────────────────────────────────────────


// ── Film strip helpers ────────────────────────────────────────────────────────

function FilmStripScan({ path }: { path: string }) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const layout = size && size.width > 0 && size.height > 0
    ? filmStripScanLayout(size.width, size.height, PHOTO_W, PHOTO_H)
    : null;

  return (
    <View style={fs.framePhoto}>
      <View style={layout ? { width: layout.frameWidth, height: layout.frameHeight } : fs.framePhoto}>
        <ScanThumb
          path={path}
          onSize={setSize}
          style={layout ? {
            position: "absolute",
            width: layout.imageWidth,
            height: layout.imageHeight,
            left: layout.left,
            top: layout.top,
            transform: [{ rotate: `${layout.rotation}deg` }],
          } : fs.framePhoto}
        />
      </View>
    </View>
  );
}

// ── Film Strip Modal ──────────────────────────────────────────────────────────

export function FilmStripModal({
  visible,
  roll,
  filmStockName,
  onClose,
  onFramePress,
  onShareFrame,
}: {
  visible: boolean;
  roll: { id: string; name?: string; filmStockId: string; frameCount: number; shots: import("@/types").Shot[] };
  filmStockName: string;
  onClose: () => void;
  onFramePress: (shotId: string) => void;
  /** Share button in the full-screen viewer. */
  onShareFrame?: (shotId: string) => void;
}) {
  const [focusedIdx, setFocusedIdx] = useState(-1);
  const [zoomedShotId, setZoomedShotId] = useState<string | null>(null);

  // Full frame array: logged shots + empty slots for unlogged frames
  const allFrames = Array.from({ length: roll.frameCount }, (_, i) => {
    const frameNum = i + 1;
    const shot = roll.shots.find((s) => s.frame === frameNum);
    return { frame: frameNum, id: shot?.id ?? null, scanUri: shot?.scanUri };
  });

  const scannedFrames = allFrames.filter((f) => f.scanUri && f.id) as { frame: number; id: string; scanUri: string }[];
  const zoomedLbIdx = zoomedShotId ? scannedFrames.findIndex((f) => f.id === zoomedShotId) : -1;

  // Reset state when modal closes
  useEffect(() => {
    if (!visible) { setFocusedIdx(-1); setZoomedShotId(null); }
  }, [visible]);

  // Keyboard navigation for web
  useEffect(() => {
    if (!visible || Platform.OS !== "web") return;
    const d = (globalThis as unknown as { document?: Document }).document;
    if (!d) return;
    const handler = (e: KeyboardEvent) => {
      if (zoomedShotId) {
        // Lightbox open: navigate scanned frames or close
        if (e.key === "ArrowRight" && zoomedLbIdx < scannedFrames.length - 1)
          setZoomedShotId(scannedFrames[zoomedLbIdx + 1].id);
        else if (e.key === "ArrowLeft" && zoomedLbIdx > 0)
          setZoomedShotId(scannedFrames[zoomedLbIdx - 1].id);
        else if (e.key === "Escape") setZoomedShotId(null);
      } else {
        // Strip cursor navigation
        if (e.key === "ArrowRight") setFocusedIdx((i) => Math.min(i < 0 ? 0 : i + 1, allFrames.length - 1));
        else if (e.key === "ArrowLeft") setFocusedIdx((i) => Math.max(i < 0 ? 0 : i - 1, 0));
        else if ((e.key === "Enter" || e.key === " ") && focusedIdx >= 0) {
          const f = allFrames[focusedIdx];
          if (f?.id) {
            if (f.scanUri) setZoomedShotId(f.id);
            else onFramePress(f.id);
          }
        } else if (e.key === "Escape") onClose();
      }
    };
    d.addEventListener("keydown", handler);
    return () => d.removeEventListener("keydown", handler);
  }, [visible, focusedIdx, zoomedShotId, zoomedLbIdx]);

  // Flat row of holes across the full strip — equal HOLE_GAP between every hole.
  // flip=true swaps inner/outer padding so the row facing the photo has the small gap.
  function SprocketRow({ flip = false }: { flip?: boolean }) {
    return (
      <View style={[
        fs.sprocketRow,
        {
          paddingTop:    flip ? SPROCKET_INNER : SPROCKET_OUTER,
          paddingBottom: flip ? SPROCKET_OUTER : SPROCKET_INNER,
          paddingHorizontal: HOLE_GAP / 2,
        },
      ]}>
        <View style={{ flexDirection: "row", gap: HOLE_GAP }}>
          {Array.from({ length: allFrames.length * 8 }).map((_, i) => (
            <View key={i} style={fs.sprocketHole} />
          ))}
        </View>
      </View>
    );
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={fs.overlay}>
        <View style={fs.sheet}>
          {/* Header */}
          <View style={fs.header}>
            <View>
              <Text style={fs.headerTitle}>{roll.name ?? filmStockName}</Text>
              <Text style={fs.headerSub}>{filmStockName} · {roll.frameCount} exp</Text>
            </View>
            <TouchableOpacity onPress={onClose}>
              <Text style={fs.closeBtn}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* The strip */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={fs.stripScroll}
            contentContainerStyle={fs.stripContent}>
            <View>
              {/* Film strip body */}
              <View style={fs.stripBody}>
                {/* Top sprockets */}
                <SprocketRow />
                {/* Frames */}
                <View style={fs.framesRow}>
                  {allFrames.map((f, idx) => (
                    <TouchableOpacity
                      key={f.frame}
                      style={[fs.frameCell, focusedIdx === idx && fs.frameCellFocused]}
                      activeOpacity={f.id ? 0.75 : 1}
                      onPress={() => {
                        if (!f.id) return;
                        if (f.scanUri) setZoomedShotId(f.id);
                        else onFramePress(f.id);
                      }}
                    >
                      {f.scanUri ? (
                        <FilmStripScan key={f.scanUri} path={f.scanUri} />
                      ) : (
                        <View style={fs.frameEmpty} />
                      )}
                    </TouchableOpacity>
                  ))}
                </View>
                {/* Bottom sprockets */}
                <SprocketRow flip />
              </View>

              {/* Frame numbers — scroll in sync below the strip */}
              <View style={fs.numbersRow}>
                {allFrames.map((f) => (
                  <View key={f.frame} style={fs.numberCell}>
                    <Text style={[fs.numberText, { color: "#d4c8b8" }]}>
                      {String(f.frame).padStart(2, "0")}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          </ScrollView>

          <TouchableOpacity style={fs.closeFullBtn} onPress={onClose}>
            <Text style={fs.closeFullBtnText}>Close</Text>
          </TouchableOpacity>
          {Platform.OS === "web" && (
            <Text style={fs.keyHint}>← →  browse  ·  enter / tap  open  ·  esc  close</Text>
          )}
        </View>

        {/* Photo viewer over the strip: swipe between scans, tap outside to close */}
        {zoomedShotId && zoomedLbIdx >= 0 && (
          <ScanViewer
            frames={scannedFrames.map((f) => {
              const sh = roll.shots.find((x) => x.id === f.id);
              return {
                ...f,
                caption: [sh?.subject, [sh?.shutter, sh?.aperture].filter(Boolean).join(" · ")].filter(Boolean).join("  ·  "),
              };
            })}
            index={zoomedLbIdx}
            onIndexChange={(i) => setZoomedShotId(scannedFrames[i]?.id ?? null)}
            onClose={() => setZoomedShotId(null)}
            onShare={onShareFrame ? (i) => { const id = scannedFrames[i]?.id; if (id) onShareFrame(id); } : undefined}
          />
        )}
      </View>
    </Modal>
  );
}

// ── Film strip stylesheet ─────────────────────────────────────────────────────

const PHOTO_W    = 120;
const PHOTO_H    = 80;   // 3:2 landscape — matches real 35mm frame proportion
const BRAND_H    = 7;
const HOLE_W     = 7;     // whole number avoids pixel-rounding size differences
const HOLE_H     = 9.5;
// FRAME_W = PHOTO_W + 5: the inter-frame gap is 5px (PHOTO_W+20 original → /4 = 5)
const FRAME_W    = PHOTO_W + 5;
// Slot width per hole so all 8 per frame align evenly across the strip
const HOLE_SLOT  = FRAME_W / 8;           // 15.625
const HOLE_GAP   = HOLE_SLOT - HOLE_W;    // 8.625 — equal gap between every hole
// Outer pad (hole → film edge) = 7; inner pad (hole → photo) = 7/4 = 1.75
const SPROCKET_OUTER = 7;
const SPROCKET_INNER = 1.75;
const SPROCKET_H = SPROCKET_OUTER + HOLE_H + SPROCKET_INNER; // 18.25

const fs = themedStyles(() => ({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.85)", justifyContent: "flex-end" },
  sheet: {
    backgroundColor: COLORS.bgElevated,
    borderTopWidth: 1, borderTopColor: COLORS.border,
    paddingTop: 20, paddingBottom: 32,
  },
  header: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start",
    paddingHorizontal: 20, marginBottom: 16,
  },
  headerTitle: {
    fontSize: 13, color: COLORS.textPrimary, fontFamily: FONTS.sans, letterSpacing: 1,
  },
  headerSub: {
    fontSize: 10, color: COLORS.textMuted, fontFamily: FONTS.sans,
    letterSpacing: 0.5, marginTop: 2,
  },
  closeBtn: { fontSize: 16, color: COLORS.textDim, paddingLeft: 16 },

  stripScroll: { flexGrow: 0 },
  stripContent: { paddingHorizontal: 20 },

  stripBody: {
    backgroundColor: "#6b2810",
    borderWidth: 1, borderColor: "#3d1608",
  },
  brandStripe: { height: BRAND_H },
  sprocketRow: {
    height: SPROCKET_H,
    backgroundColor: "transparent",
  },
  sprocketHole: {
    width: HOLE_W, height: HOLE_H,
    backgroundColor: "#f0ebe0",
    borderRadius: 1,
  },

  framesRow: { flexDirection: "row" },
  frameCell: {
    width: FRAME_W,
    paddingVertical: 0,
    paddingHorizontal: (FRAME_W - PHOTO_W) / 2,
    backgroundColor: "transparent",
  },
  framePhoto: { width: PHOTO_W, height: PHOTO_H, alignItems: "center", justifyContent: "center" },
  frameEmpty: {
    width: PHOTO_W, height: PHOTO_H,
    backgroundColor: "#080808",
    borderWidth: 0,
  },

  numbersRow: { flexDirection: "row", paddingTop: 6 },
  numberCell: { width: FRAME_W, alignItems: "center" },
  numberText: { fontSize: 9, fontFamily: FONTS.mono, letterSpacing: 1 },

  closeFullBtn: { borderRadius: RADIUS.md,
    marginTop: 20, marginHorizontal: 20,
    borderWidth: 1, borderColor: COLORS.border,
    paddingVertical: 12, alignItems: "center",
  },
  closeFullBtnText: {
    fontSize: 14, color: COLORS.textMuted, fontFamily: FONTS.sansBold,
  },
  frameCellFocused: {
    borderWidth: 2, borderColor: COLORS.amber,
  },
  keyHint: {
    fontSize: 9, color: COLORS.textDim, fontFamily: FONTS.sans,
    letterSpacing: 0.8, textAlign: "center", marginTop: 10,
  },
  // Internal lightbox
}));
