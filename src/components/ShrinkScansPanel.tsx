import { useState } from "react";
import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native";
import { COLORS, FONTS, RADIUS } from "@/constants";
import { useFilmLogStore } from "@/store";
import { listScanFiles } from "@/services/supabase";
import { themedStyles } from "@/theme/themedStyles";
import { formatBytes, planShrink, shrinkSummary, type ShrinkItem } from "@/utils/shrinkScans";

type Phase =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "planned"; items: ShrinkItem[]; storedCount: number }
  | { kind: "running"; done: number; total: number }
  | { kind: "finished"; message: string; problems: string[] };

/**
 * Settings → Cloud storage. Scans uploaded before previews were full size; this replaces
 * them with previews (the originals you scanned stay wherever you keep them).
 */
export function ShrinkScansPanel() {
  const { user, rolls, shrinkScans } = useFilmLogStore();
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  if (!user) return null;

  const check = async () => {
    setPhase({ kind: "checking" });
    try {
      const files = await listScanFiles(user.id);
      setPhase({ kind: "planned", items: planShrink(files, rolls), storedCount: files.length });
    } catch (e) {
      setPhase({ kind: "finished", message: `Couldn't check your scans: ${e instanceof Error ? e.message : String(e)}`, problems: [] });
    }
  };

  const run = async (items: ShrinkItem[]) => {
    setPhase({ kind: "running", done: 0, total: items.length });
    try {
      const result = await shrinkScans(items, (done, total) => setPhase({ kind: "running", done, total }));
      const message = result.shrunk === 0
        ? "No scans were shrunk."
        : `Shrunk ${result.shrunk} ${result.shrunk === 1 ? "scan" : "scans"} (${formatBytes(result.originalBytes)} of full-size files).`;
      setPhase({
        kind: "finished",
        message,
        problems: result.failed.map((f) => (f.path ? `${f.path.split("/").pop()}: ${f.reason}` : f.reason)),
      });
    } catch (e) {
      setPhase({ kind: "finished", message: e instanceof Error ? e.message : String(e), problems: [] });
    }
  };

  return (
    <View>
      {phase.kind === "idle" && (
        <TouchableOpacity style={st.row} onPress={check} accessibilityRole="button">
          <View style={st.rowMain}>
            <Text style={st.rowLabel}>Shrink old scans</Text>
            <Text style={st.rowSub}>Scans uploaded before previews are full size. Check how much space they use.</Text>
          </View>
          <Text style={st.arrow}>›</Text>
        </TouchableOpacity>
      )}

      {phase.kind === "checking" && (
        <View style={[st.row, st.busy]}>
          <ActivityIndicator color={COLORS.amberLight} />
          <Text style={st.rowSub}>Checking your scans…</Text>
        </View>
      )}

      {phase.kind === "planned" && (
        <View style={st.panel}>
          <Text style={st.panelText}>{shrinkSummary(phase.items, phase.storedCount)}</Text>
          {phase.items.length > 0 && (
            <>
              <Text style={st.note}>
                Each is downloaded once ({formatBytes(phase.items.reduce((n, i) => n + i.size, 0))} in all), turned into a
                preview and uploaded again, then the full-size file is removed from the cloud. Your own originals aren't touched.
                Keep the app open until it finishes.
              </Text>
              <View style={st.actions}>
                <TouchableOpacity style={st.secondary} onPress={() => setPhase({ kind: "idle" })} accessibilityRole="button">
                  <Text style={st.secondaryText}>Not now</Text>
                </TouchableOpacity>
                <TouchableOpacity style={st.primary} onPress={() => run(phase.items)} accessibilityRole="button">
                  <Text style={st.primaryText}>Shrink {phase.items.length}</Text>
                </TouchableOpacity>
              </View>
            </>
          )}
          {phase.items.length === 0 && (
            <TouchableOpacity style={st.secondary} onPress={() => setPhase({ kind: "idle" })} accessibilityRole="button">
              <Text style={st.secondaryText}>OK</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {phase.kind === "running" && (
        <View style={[st.panel, st.busy]}>
          <ActivityIndicator color={COLORS.amberLight} />
          <Text style={st.panelText} accessibilityLiveRegion="polite">
            {phase.done < phase.total ? `Shrinking ${phase.done + 1} of ${phase.total}…` : "Syncing frames and removing full-size files…"}
          </Text>
        </View>
      )}

      {phase.kind === "finished" && (
        <View style={st.panel}>
          <Text style={st.panelText}>{phase.message}</Text>
          {phase.problems.map((p) => <Text key={p} style={st.problem}>• {p}</Text>)}
          <TouchableOpacity style={st.secondary} onPress={() => setPhase({ kind: "idle" })} accessibilityRole="button">
            <Text style={st.secondaryText}>Done</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const st = themedStyles(() => ({
  row: { borderRadius: RADIUS.lg, flexDirection: "row", alignItems: "center", backgroundColor: COLORS.bgCard, padding: 14, minHeight: 56 },
  rowMain: { flex: 1 },
  rowLabel: { color: COLORS.textPrimary, fontSize: 15, fontFamily: FONTS.sans },
  rowSub: { color: COLORS.textMuted, fontSize: 12, marginTop: 3, fontFamily: FONTS.sans, lineHeight: 17 },
  arrow: { color: COLORS.textMuted, fontSize: 20, marginLeft: 8 },
  busy: { gap: 10 },
  panel: { borderRadius: RADIUS.lg, backgroundColor: COLORS.bgCard, padding: 14, gap: 10, flexDirection: "column" },
  panelText: { color: COLORS.textPrimary, fontSize: 15, fontFamily: FONTS.sans, lineHeight: 21 },
  note: { color: COLORS.textMuted, fontSize: 13, fontFamily: FONTS.sans, lineHeight: 19 },
  problem: { color: COLORS.dangerLight, fontSize: 13, fontFamily: FONTS.sans, lineHeight: 19 },
  actions: { flexDirection: "row", gap: 10 },
  secondary: { flex: 1, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, minHeight: 44, alignItems: "center", justifyContent: "center" },
  secondaryText: { fontSize: 14, color: COLORS.textSecondary, fontFamily: FONTS.sansBold },
  primary: { flex: 1, borderRadius: RADIUS.md, backgroundColor: COLORS.amber, minHeight: 44, alignItems: "center", justifyContent: "center" },
  primaryText: { fontSize: 14, color: COLORS.bg, fontFamily: FONTS.sansBold },
}));
