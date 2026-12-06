// Add frames to a hand-picked project (?id=). Uses frame search, so keepers, scans and
// best-first do the picking; frames already in the project are hidden by default.
import { useMemo, useState } from "react";
import { FlatList, Text, TextInput, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { COLORS, FONTS, RADIUS } from "@/constants";
import { useFilmLogStore } from "@/store";
import { colorScheme, themedStyles } from "@/theme/themedStyles";
import { ScanThumb } from "@/components/ScanThumb";
import { lensName } from "@/utils/lens";
import { KEEPER_RATING, searchFrames, type FrameHit, type FrameSort } from "@/utils/frameSearch";
import { addFrames, suggestedKeepers } from "@/utils/projects";

const CELL_MIN = 110;

export default function AddFramesScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { projects, rolls, filmStocks, cameras, lenses, updateProject } = useFilmLogStore();
  const project = projects.find((p) => p.id === id);
  const { width } = useWindowDimensions();

  const [text, setText] = useState("");
  const [keepers, setKeepers] = useState(false);
  const [scannedOnly, setScannedOnly] = useState(false);
  const [hideAdded, setHideAdded] = useState(true);
  const [sort, setSort] = useState<FrameSort>("newest");
  const [picked, setPicked] = useState<string[]>([]);

  const names = useMemo(() => ({
    film: (fid: string) => filmStocks.find((f) => f.id === fid)?.name ?? fid,
    camera: (cid: string) => cameras.find((c) => c.id === cid)?.name ?? cid,
    lens: (lid: string) => lensName(lenses, lid),
  }), [filmStocks, cameras, lenses]);

  const inProject = useMemo(() => new Set(project?.shotIds ?? []), [project]);
  const hits = useMemo(() => {
    const all = searchFrames(rolls, { text, minRating: keepers ? KEEPER_RATING : undefined, scannedOnly, sort }, names);
    return hideAdded ? all.filter((h) => !inProject.has(h.shot.id)) : all;
  }, [rolls, text, keepers, scannedOnly, sort, names, hideAdded, inProject]);
  const suggestions = useMemo(() => (project ? suggestedKeepers(project, rolls).filter((s) => !picked.includes(s)) : []), [project, rolls, picked]);

  if (!project) {
    return <View style={st.screen}><Text style={st.missing}>This project was deleted.</Text></View>;
  }

  const columns = Math.max(3, Math.floor(Math.min(width, 900) / CELL_MIN));
  const pickedSet = new Set(picked);
  const toggle = (shotId: string) =>
    setPicked((cur) => (cur.includes(shotId) ? cur.filter((x) => x !== shotId) : [...cur, shotId]));
  const add = () => {
    updateProject({ ...project, shotIds: addFrames(project.shotIds, picked), updatedAt: new Date().toISOString() });
    router.back();
  };

  const chip = (label: string, on: boolean, onPress: () => void) => (
    <TouchableOpacity key={label} style={[st.chip, on && st.chipOn]} onPress={onPress} accessibilityRole="switch" accessibilityState={{ checked: on }}>
      <Text style={[st.chipText, on && st.chipTextOn]}>{label}</Text>
    </TouchableOpacity>
  );

  const renderCell = ({ item }: { item: FrameHit }) => {
    const { roll, shot } = item;
    const on = pickedSet.has(shot.id);
    const already = inProject.has(shot.id);
    return (
      <TouchableOpacity
        style={[st.cell, { width: `${100 / columns}%` }]}
        onPress={() => !already && toggle(shot.id)}
        disabled={already}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: on || already, disabled: already }}
        accessibilityLabel={`Frame ${shot.frame} of ${roll.name || names.film(roll.filmStockId)}${already ? ", already in the project" : ""}`}
      >
        <View style={[st.thumbWrap, on && st.thumbOn, already && st.thumbAlready]}>
          {shot.scanUri ? (
            <ScanThumb path={shot.scanUri} style={st.thumb} resizeMode="cover" />
          ) : (
            <View style={[st.thumb, st.thumbEmpty]}><Text style={st.thumbNum}>{String(shot.frame).padStart(2, "0")}</Text></View>
          )}
          {(on || already) && (
            <View style={[st.tick, already && st.tickAlready]}>
              <MaterialCommunityIcons name="check" size={14} color={COLORS.bg} />
            </View>
          )}
        </View>
        <Text style={st.cellLabel} numberOfLines={1}>
          {roll.name?.trim() || names.film(roll.filmStockId)} · {shot.frame}{shot.rating ? `  ${shot.rating}★` : ""}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <>
      <Stack.Screen options={{ title: `Add to ${project.title}` }} />
      <View style={st.screen}>
        <View style={st.top}>
          <TextInput
            style={st.input}
            value={text}
            onChangeText={setText}
            placeholder="Search frames: roll name, #tag, f/2.8, place…"
            placeholderTextColor={COLORS.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel="Search frames"
          />
          <View style={st.chips}>
            {chip(`Keepers ${KEEPER_RATING}★+`, keepers, () => setKeepers((v) => !v))}
            {chip("Has scan", scannedOnly, () => setScannedOnly((v) => !v))}
            {chip("Not in project", hideAdded, () => setHideAdded((v) => !v))}
            {chip("Best first", sort === "best", () => setSort((v) => (v === "best" ? "newest" : "best")))}
          </View>
          <Text style={st.count}>{hits.length} frames · {picked.length} picked</Text>
        </View>
        <View style={st.divider} />
        <FlatList
          key={columns}
          data={hits}
          numColumns={columns}
          keyExtractor={(h) => h.shot.id}
          renderItem={renderCell}
          contentContainerStyle={st.grid}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<Text style={st.empty}>No frames match. Try fewer words.</Text>}
        />
        <View style={st.bottom}>
          {suggestions.length > 0 && (
            <TouchableOpacity onPress={() => setPicked((cur) => [...cur, ...suggestions])} accessibilityRole="button" style={st.suggest}>
              <Text style={st.suggestText}>
                {suggestions.length === 1 ? "1 more keeper" : `${suggestions.length} more keepers`} from these rolls aren't in the project.{" "}
                <Text style={st.suggestLink}>Pick {suggestions.length === 1 ? "it" : "them"}</Text>
              </Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={[st.addBtn, picked.length === 0 && st.addBtnOff]}
            onPress={add}
            disabled={picked.length === 0}
            accessibilityRole="button"
          >
            <Text style={st.addText}>{picked.length === 0 ? "Pick frames to add" : picked.length === 1 ? "Add 1 frame" : `Add ${picked.length} frames`}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </>
  );
}

const st = themedStyles(() => ({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  missing: { fontFamily: FONTS.sans, fontSize: 15, color: COLORS.textMuted, textAlign: "center", marginTop: 40 },
  top: { padding: 12, gap: 10 },
  input: {
    borderRadius: RADIUS.md, backgroundColor: COLORS.bgCard, borderWidth: 1, borderColor: COLORS.border,
    color: COLORS.textPrimary, fontFamily: FONTS.sans, fontSize: 15, paddingHorizontal: 12, minHeight: 44,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.md, paddingHorizontal: 10, paddingVertical: 6 },
  chipOn: { borderColor: COLORS.amberLight, backgroundColor: COLORS.bgCard },
  chipText: { fontFamily: FONTS.sans, fontSize: 13, color: COLORS.textSecondary },
  chipTextOn: { color: COLORS.amberLight },
  count: { fontFamily: FONTS.mono, fontSize: 12, color: COLORS.textMuted },
  divider: { height: 1, backgroundColor: COLORS.border },
  grid: { padding: 8, paddingBottom: 24 },
  cell: { padding: 4, gap: 4 },
  thumbWrap: { borderRadius: RADIUS.sm, borderWidth: 2, borderColor: "transparent", overflow: "hidden" },
  thumbOn: { borderColor: COLORS.amberLight },
  thumbAlready: { opacity: 0.45 },
  thumb: { width: "100%", aspectRatio: 3 / 2, backgroundColor: COLORS.bgElevated },
  thumbEmpty: { alignItems: "center", justifyContent: "center" },
  thumbNum: { fontFamily: FONTS.mono, fontSize: 13, color: colorScheme() === "light" ? COLORS.border : COLORS.amberDim },
  tick: {
    position: "absolute", top: 4, right: 4, width: 22, height: 22, borderRadius: 11,
    backgroundColor: COLORS.amberLight, alignItems: "center", justifyContent: "center",
  },
  tickAlready: { backgroundColor: COLORS.textMuted },
  cellLabel: { fontFamily: FONTS.mono, fontSize: 11, color: COLORS.textMuted },
  empty: { fontFamily: FONTS.sans, fontSize: 14, color: COLORS.textMuted, textAlign: "center", marginTop: 24 },
  bottom: { borderTopWidth: 1, borderTopColor: COLORS.border, padding: 12, paddingBottom: 20, gap: 10 },
  suggest: { minHeight: 32, justifyContent: "center" },
  suggestText: { fontFamily: FONTS.sans, fontSize: 13, color: COLORS.textSecondary },
  suggestLink: { fontFamily: FONTS.sansBold, color: COLORS.amberLight },
  addBtn: { minHeight: 48, borderRadius: RADIUS.md, backgroundColor: COLORS.amber, alignItems: "center", justifyContent: "center" },
  addBtnOff: { opacity: 0.5 },
  addText: { fontFamily: FONTS.sansBold, fontSize: 15, color: COLORS.bg },
}));
