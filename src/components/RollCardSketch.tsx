import { Text, View } from "react-native";
import { COLORS, FONTS, RADIUS } from "@/constants";
import { themedStyles } from "@/theme/themedStyles";
import type { RollCardStyle } from "@/utils/rollCover";

// Stand-in "photos": muted film-like tones, so the layout reads without real scans.
const TONES = ["#5a4a3a", "#3a4a52", "#6b5a44", "#33424d"];

/**
 * A roll card drawn in a given style (Settings → Appearance → Roll cards). `mini` is the
 * small diagram inside each option; the full size is the preview of a real-looking card.
 */
export function RollCardSketch({ variant, mini = false }: { variant: RollCardStyle; mini?: boolean }) {
  if (mini) {
    return (
      <View style={st.miniCard} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {variant === "strip" && (
          <View style={st.miniStrip}>
            <View style={[st.miniCoverWide, { backgroundColor: TONES[0] }]} />
            <View style={st.miniSide}>
              {TONES.slice(1).map((t) => <View key={t} style={[st.miniSideFrame, { backgroundColor: t }]} />)}
            </View>
          </View>
        )}
        <View style={st.miniRow}>
          {variant === "compact" && <View style={[st.miniThumb, { backgroundColor: TONES[0] }]} />}
          <View style={st.miniLines}>
            <View style={[st.miniLine, st.miniLineStrong]} />
            <View style={[st.miniLine, { width: "70%" }]} />
            <View style={[st.miniLine, { width: "45%" }]} />
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={st.card} accessibilityLabel={`Sample roll card, ${variant === "strip" ? "cover strip" : variant === "compact" ? "thumbnail" : "no photos"} style`}>
      {variant === "strip" && (
        <View style={st.strip}>
          <View style={[st.coverWide, { backgroundColor: TONES[0] }]} />
          <View style={st.side}>
            {TONES.slice(1).map((t) => <View key={t} style={[st.sideFrame, { backgroundColor: t }]} />)}
          </View>
        </View>
      )}
      <View style={st.row}>
        {variant === "compact" && <View style={[st.thumb, { backgroundColor: TONES[0] }]} />}
        <View style={st.body}>
          <Text style={st.title} numberOfLines={1}>Walking in Monochrome</Text>
          <Text style={st.meta} numberOfLines={1}>Ilford HP5 Plus · Nikon FM2</Text>
          <View style={st.footer}>
            <Text style={st.badge}>SHOOTING</Text>
            <Text style={st.count}>10 / 36</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const st = themedStyles(() => ({
  // Mini diagram
  miniCard: { width: 64, borderRadius: 3, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, padding: 4, gap: 3 },
  miniStrip: { flexDirection: "row", gap: 1, height: 20 },
  miniCoverWide: { flex: 2, borderRadius: 1 },
  miniSide: { flex: 1, gap: 1 },
  miniSideFrame: { flex: 1, borderRadius: 1 },
  miniRow: { flexDirection: "row", gap: 3, alignItems: "center" },
  miniThumb: { width: 16, height: 11, borderRadius: 1 },
  miniLines: { flex: 1, gap: 2 },
  miniLine: { height: 2, borderRadius: 1, backgroundColor: COLORS.textMuted, opacity: 0.6 },
  miniLineStrong: { width: "90%", opacity: 1, backgroundColor: COLORS.textPrimary },
  // Full-size sample card
  card: { borderRadius: RADIUS.lg, backgroundColor: COLORS.bg, borderWidth: 1, borderColor: COLORS.borderSubtle, padding: 12, gap: 10 },
  strip: { flexDirection: "row", gap: 2, height: 96, borderRadius: RADIUS.sm, overflow: "hidden" },
  coverWide: { flex: 2 },
  side: { flex: 1, gap: 2 },
  sideFrame: { flex: 1 },
  row: { flexDirection: "row", gap: 12, alignItems: "center" },
  thumb: { width: 72, height: 48, borderRadius: RADIUS.sm },
  body: { flex: 1, gap: 3 },
  title: { fontFamily: FONTS.sansBold, fontSize: 15, color: COLORS.textPrimary },
  meta: { fontFamily: FONTS.sans, fontSize: 12, color: COLORS.textSecondary },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 2 },
  badge: { fontFamily: FONTS.mono, fontSize: 11, color: COLORS.amberLight, borderWidth: 1, borderColor: COLORS.amberDim, borderRadius: RADIUS.sm, paddingHorizontal: 5, paddingVertical: 1 },
  count: { fontFamily: FONTS.mono, fontSize: 13, color: COLORS.amberLight },
}));
