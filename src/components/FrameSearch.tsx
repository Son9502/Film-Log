import { useMemo, useState } from "react";
import { FlatList, Text, TextInput, TouchableOpacity, View } from "react-native";
import { COLORS, FONTS, MAX_STARS, RADIUS } from "@/constants";
import { useFilmLogStore } from "@/store";
import { colorScheme, themedStyles } from "@/theme/themedStyles";
import { ScanThumb } from "@/components/ScanThumb";
import { KEEPER_RATING, searchFrames, type FrameHit, type FrameSort } from "@/utils/frameSearch";
import { frameLensId, lensName } from "@/utils/lens";

/**
 * One search across every frame on every roll: exposure, lens, film, camera, lighting,
 * weather, place, subject, notes and tags. Keepers (4★+) and best-first give ratings a job.
 */
export function FrameSearch({ onOpen, openFrameId }: {
  onOpen: (hit: FrameHit) => void;
  /** Highlighted when it's open beside the list (wide windows). */
  openFrameId?: string | null;
}) {
  const { rolls, filmStocks, cameras, lenses } = useFilmLogStore();
  const [text, setText] = useState("");
  const [keepers, setKeepers] = useState(false);
  const [scannedOnly, setScannedOnly] = useState(false);
  const [sort, setSort] = useState<FrameSort>("newest");

  const names = useMemo(() => ({
    film: (id: string) => filmStocks.find((f) => f.id === id)?.name ?? id,
    camera: (id: string) => cameras.find((c) => c.id === id)?.name ?? id,
    lens: (id: string) => lensName(lenses, id),
  }), [filmStocks, cameras, lenses]);

  const hits = useMemo(
    () => searchFrames(rolls, { text, minRating: keepers ? KEEPER_RATING : undefined, scannedOnly, sort }, names),
    [rolls, text, keepers, scannedOnly, sort, names],
  );
  const total = useMemo(() => rolls.reduce((n, r) => n + r.shots.length, 0), [rolls]);

  const chip = (label: string, on: boolean, onPress: () => void) => (
    <TouchableOpacity
      key={label}
      style={[st.chip, on && st.chipOn]}
      onPress={onPress}
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
    >
      <Text style={[st.chipText, on && st.chipTextOn]}>{label}</Text>
    </TouchableOpacity>
  );

  const renderHit = ({ item }: { item: FrameHit }) => {
    const { roll, shot } = item;
    const lens = lensName(lenses, frameLensId(shot, roll));
    const exposure = [shot.shutter, shot.aperture].filter(Boolean).join(" · ");
    const place = shot.locationLabel ?? roll.locationLabel;
    const detail = [shot.subject, place, shot.lighting].filter(Boolean).join(" · ");
    return (
      <TouchableOpacity
        style={[st.row, item.shot.id === openFrameId && st.rowOpen]}
        onPress={() => onOpen(item)}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={`Frame ${shot.frame} of ${roll.name || names.film(roll.filmStockId)}`}
      >
        {shot.scanUri ? (
          <ScanThumb path={shot.scanUri} style={st.thumb} resizeMode="cover" />
        ) : (
          <View style={[st.thumb, st.thumbEmpty]}>
            <Text style={st.thumbNum}>{String(shot.frame).padStart(2, "0")}</Text>
          </View>
        )}
        <View style={st.body}>
          <Text style={st.title} numberOfLines={1}>
            {roll.name?.trim() || names.film(roll.filmStockId)}
            <Text style={st.frameNo}>  {String(shot.frame).padStart(2, "0")}</Text>
          </Text>
          {(exposure || lens) ? (
            <Text style={st.exposure} numberOfLines={1}>{[exposure, lens].filter(Boolean).join("  ·  ")}</Text>
          ) : null}
          {detail ? <Text style={st.detail} numberOfLines={1}>{detail}</Text> : null}
          {shot.tags && shot.tags.length > 0 ? (
            <Text style={st.tags} numberOfLines={1}>{shot.tags.map((t) => `#${t}`).join("  ")}</Text>
          ) : null}
        </View>
        {!!shot.rating && <Text style={st.stars}>{"★".repeat(shot.rating)}{"☆".repeat(MAX_STARS - shot.rating)}</Text>}
      </TouchableOpacity>
    );
  };

  return (
    <View style={st.container}>
      <View style={st.top}>
        <TextInput
          style={st.input}
          value={text}
          onChangeText={setText}
          placeholder="Search frames: f/2.8, golden hour, #street, 50mm…"
          placeholderTextColor={COLORS.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          clearButtonMode="while-editing"
          accessibilityLabel="Search frames"
        />
        <View style={st.chips}>
          {chip(`Keepers ${KEEPER_RATING}★+`, keepers, () => setKeepers((v) => !v))}
          {chip("Has scan", scannedOnly, () => setScannedOnly((v) => !v))}
          <View style={st.spacer} />
          {chip("Newest", sort === "newest", () => setSort("newest"))}
          {chip("Best first", sort === "best", () => setSort("best"))}
        </View>
        <Text style={st.count}>
          {hits.length === total ? `${total} frames` : `${hits.length} of ${total} frames`}
        </Text>
      </View>
      <View style={st.divider} />
      <FlatList
        data={hits}
        keyExtractor={(h) => h.shot.id}
        renderItem={renderHit}
        extraData={openFrameId}
        contentContainerStyle={st.list}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <Text style={st.empty}>
            {total === 0
              ? "No frames logged yet."
              : keepers
                ? `No frames rated ${KEEPER_RATING}★ or more match. Rate your best frames in the frame editor.`
                : "No frames match. Try fewer words."}
          </Text>
        }
      />
    </View>
  );
}

const st = themedStyles(() => ({
  container: { flex: 1, backgroundColor: COLORS.bg },
  top: { padding: 12, paddingBottom: 10, gap: 10 },
  input: {
    borderRadius: RADIUS.md, backgroundColor: COLORS.bgCard, borderWidth: 1, borderColor: COLORS.border,
    color: COLORS.textPrimary, fontFamily: FONTS.sans, fontSize: 15, paddingHorizontal: 12, minHeight: 44,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  spacer: { flexGrow: 1 },
  chip: { borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.md, paddingHorizontal: 10, paddingVertical: 6 },
  chipOn: { borderColor: COLORS.amberLight, backgroundColor: COLORS.bgCard },
  chipText: { fontFamily: FONTS.sans, fontSize: 13, color: COLORS.textSecondary },
  chipTextOn: { color: COLORS.amberLight },
  count: { fontFamily: FONTS.mono, fontSize: 12, color: COLORS.textMuted },
  divider: { height: 1, backgroundColor: COLORS.border },
  list: { padding: 12, paddingBottom: 40, gap: 8 },
  row: {
    flexDirection: "row", gap: 12, alignItems: "center", padding: 10,
    backgroundColor: COLORS.bgCard, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: "transparent",
  },
  rowOpen: { borderColor: COLORS.amber },
  thumb: { width: 72, height: 48, borderRadius: RADIUS.sm },
  thumbEmpty: { backgroundColor: COLORS.bgElevated, alignItems: "center", justifyContent: "center" },
  thumbNum: { fontFamily: FONTS.mono, fontSize: 13, color: colorScheme() === "light" ? COLORS.border : COLORS.amberDim },
  body: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontFamily: FONTS.sansBold, fontSize: 14, color: COLORS.textPrimary },
  frameNo: { fontFamily: FONTS.mono, fontSize: 13, color: COLORS.amberLight },
  exposure: { fontFamily: FONTS.mono, fontSize: 12, color: COLORS.textSecondary },
  detail: { fontFamily: FONTS.sans, fontSize: 12, color: COLORS.textMuted },
  tags: { fontFamily: FONTS.sans, fontSize: 12, color: COLORS.amberLight },
  stars: { fontSize: 12, color: COLORS.amberLight, letterSpacing: 1 },
  empty: { fontFamily: FONTS.sans, fontSize: 14, color: COLORS.textMuted, textAlign: "center", marginTop: 24, lineHeight: 20 },
}));
