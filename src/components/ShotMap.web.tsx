// Website version of the Journal map: every frame with a GPS position, on a Leaflet map.
// Pressing a marker opens its roll. (Phones use ShotMap.tsx with react-native-maps.)
import { useMemo } from "react";
import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import { COLORS, FONTS } from "@/constants";
import { useFilmLogStore } from "@/store";
import { themedStyles } from "@/theme/themedStyles";
import { WebMap } from "@/components/WebMap";

export function ShotMap() {
  const router = useRouter();
  const { rolls, filmStocks } = useFilmLogStore();
  const points = useMemo(() => rolls.flatMap((roll) => {
    const rollName = roll.name?.trim() || (filmStocks.find((f) => f.id === roll.filmStockId)?.name ?? roll.filmStockId);
    return roll.shots
      .filter((s) => s.location)
      .map((s) => ({
        id: `${roll.id}::${s.id}`,
        latitude: s.location!.latitude,
        longitude: s.location!.longitude,
        label: String(s.frame).padStart(2, "0"),
        title: `${rollName} · frame ${s.frame}`,
      }));
  }), [rolls, filmStocks]);

  if (points.length === 0) {
    return (
      <View style={s.empty}>
        <Text style={s.emptyTitle}>No tagged shots yet</Text>
        <Text style={s.emptySub}>
          GPS is saved when you log a frame on your phone with location on.{"\n"}
          Frames with only a typed place appear in the list view.
        </Text>
      </View>
    );
  }
  return (
    <View style={s.wrap}>
      <WebMap
        points={points}
        onPress={(id) => {
          const [rollId, shotId] = id.split("::");
          router.push({ pathname: "/roll/[id]", params: { id: rollId, frame: shotId } });
        }}
      />
    </View>
  );
}

const s = themedStyles(() => ({
  wrap: { flex: 1, padding: 12 },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 8 },
  emptyTitle: { fontFamily: FONTS.sansBold, fontSize: 16, color: COLORS.textPrimary },
  emptySub: { fontFamily: FONTS.sans, fontSize: 14, lineHeight: 20, color: COLORS.textMuted, textAlign: "center" },
}));
