// New project, or edit one (?id=). A project is hand-picked, or "smart": filled by a
// saved frame search that keeps itself up to date.
import { useMemo, useState } from "react";
import { ScrollView, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { COLORS, FONTS, RADIUS } from "@/constants";
import { useFilmLogStore } from "@/store";
import { themedStyles } from "@/theme/themedStyles";
import { uid } from "@/utils";
import { lensName } from "@/utils/lens";
import { KEEPER_RATING } from "@/utils/frameSearch";
import { PROJECT_BLURB_MAX, PROJECT_TITLE_MAX, projectFrames, validateProject } from "@/utils/projects";
import type { Project } from "@/types";

export default function EditProjectScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { projects, rolls, filmStocks, cameras, lenses, addProject, updateProject } = useFilmLogStore();
  const existing = id ? projects.find((p) => p.id === id) : undefined;

  const [title, setTitle] = useState(existing?.title ?? "");
  const [blurb, setBlurb] = useState(existing?.blurb ?? "");
  const [smart, setSmart] = useState(!!existing?.smart);
  const [text, setText] = useState(existing?.smart?.text ?? "");
  const [keepers, setKeepers] = useState(!!existing?.smart?.minRating);
  const [scannedOnly, setScannedOnly] = useState(!!existing?.smart?.scannedOnly);
  const [error, setError] = useState<string | null>(null);

  const names = useMemo(() => ({
    film: (fid: string) => filmStocks.find((f) => f.id === fid)?.name ?? fid,
    camera: (cid: string) => cameras.find((c) => c.id === cid)?.name ?? cid,
    lens: (lid: string) => lensName(lenses, lid),
  }), [filmStocks, cameras, lenses]);

  const query = { text: text.trim() || undefined, minRating: keepers ? KEEPER_RATING : undefined, scannedOnly: scannedOnly || undefined };
  const matchCount = useMemo(
    () => (smart ? projectFrames({ id: "", title: "", shotIds: [], smart: query, createdAt: "", updatedAt: "" }, rolls, names).length : 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [smart, text, keepers, scannedOnly, rolls, names],
  );

  if (id && !existing) {
    return <View style={st.screen}><Text style={st.missing}>This project was deleted.</Text></View>;
  }

  const save = () => {
    const problem = validateProject({ title, blurb });
    if (problem) { setError(problem); return; }
    const now = new Date().toISOString();
    const fields = {
      title: title.trim(),
      blurb: blurb.trim() || undefined,
      smart: smart ? query : undefined,
      updatedAt: now,
    };
    if (existing) {
      updateProject({ ...existing, ...fields });
      router.back();
    } else {
      const project: Project = { id: uid(), shotIds: [], createdAt: now, ...fields };
      addProject(project);
      // Straight to the new project; a hand-picked one opens on adding frames.
      router.replace({ pathname: "/project/[id]", params: { id: project.id } });
      if (!smart) router.push({ pathname: "/project/add", params: { id: project.id } });
    }
  };

  const chip = (label: string, on: boolean, onPress: () => void) => (
    <TouchableOpacity style={[st.chip, on && st.chipOn]} onPress={onPress} accessibilityRole="switch" accessibilityState={{ checked: on }}>
      <Text style={[st.chipText, on && st.chipTextOn]}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <>
      <Stack.Screen options={{ title: existing ? "Edit Project" : "New Project" }} />
      <ScrollView style={st.screen} contentContainerStyle={st.container} keyboardShouldPersistTaps="handled">
        <Text style={st.label}>Title</Text>
        <TextInput
          style={st.input}
          value={title}
          onChangeText={(v) => { setTitle(v); setError(null); }}
          placeholder="Lisbon, spring"
          placeholderTextColor={COLORS.textMuted}
          maxLength={PROJECT_TITLE_MAX}
          accessibilityLabel="Title"
          autoFocus={!existing}
        />

        <Text style={st.label}>Description</Text>
        <TextInput
          style={[st.input, st.multiline]}
          value={blurb}
          onChangeText={(v) => { setBlurb(v); setError(null); }}
          placeholder="What it's about (optional)"
          placeholderTextColor={COLORS.textMuted}
          maxLength={PROJECT_BLURB_MAX}
          multiline
          accessibilityLabel="Description"
        />

        <Text style={st.label}>Frames</Text>
        <View style={st.kindRow} accessibilityRole="radiogroup">
          {([false, true] as const).map((isSmart) => (
            <TouchableOpacity
              key={String(isSmart)}
              style={[st.kind, smart === isSmart && st.kindOn]}
              onPress={() => setSmart(isSmart)}
              accessibilityRole="radio"
              accessibilityState={{ checked: smart === isSmart }}
            >
              <Text style={[st.kindTitle, smart === isSmart && st.kindTitleOn]}>{isSmart ? "Smart" : "Hand-picked"}</Text>
              <Text style={st.kindSub}>{isSmart ? "Fills itself from a search" : "You choose and order them"}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {smart && (
          <View style={st.smartBox}>
            <TextInput
              style={st.input}
              value={text}
              onChangeText={setText}
              placeholder="#night, golden hour, Portra, f/2…"
              placeholderTextColor={COLORS.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Search that fills the project"
            />
            <View style={st.chips}>
              {chip(`Keepers ${KEEPER_RATING}★+`, keepers, () => setKeepers((v) => !v))}
              {chip("Has scan", scannedOnly, () => setScannedOnly((v) => !v))}
            </View>
            <Text style={st.count}>{matchCount === 1 ? "1 frame matches now" : `${matchCount} frames match now`}</Text>
          </View>
        )}

        {error && <Text style={st.error} accessibilityRole="alert">{error}</Text>}

        <TouchableOpacity style={st.saveBtn} onPress={save} accessibilityRole="button">
          <Text style={st.saveText}>{existing ? "Save" : smart ? "Create project" : "Create and add frames"}</Text>
        </TouchableOpacity>
      </ScrollView>
    </>
  );
}

const st = themedStyles(() => ({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  container: { padding: 16, paddingBottom: 48, width: "100%", maxWidth: 640, alignSelf: "center" },
  missing: { fontFamily: FONTS.sans, fontSize: 15, color: COLORS.textMuted, textAlign: "center", marginTop: 40 },
  label: { fontFamily: FONTS.mono, fontSize: 12, letterSpacing: 1, textTransform: "uppercase", color: COLORS.textSecondary, marginTop: 18, marginBottom: 6 },
  input: {
    borderRadius: RADIUS.md, backgroundColor: COLORS.bgCard, borderWidth: 1, borderColor: COLORS.border,
    color: COLORS.textPrimary, fontFamily: FONTS.sans, fontSize: 16, paddingHorizontal: 12, paddingVertical: 10, minHeight: 48,
  },
  multiline: { minHeight: 96, textAlignVertical: "top" },
  kindRow: { flexDirection: "row", gap: 8 },
  kind: { flex: 1, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.md, padding: 12, gap: 2 },
  kindOn: { borderColor: COLORS.amberLight, backgroundColor: COLORS.bgCard },
  kindTitle: { fontFamily: FONTS.sansBold, fontSize: 15, color: COLORS.textSecondary },
  kindTitleOn: { color: COLORS.amberLight },
  kindSub: { fontFamily: FONTS.sans, fontSize: 12, color: COLORS.textMuted },
  smartBox: { marginTop: 12, gap: 10 },
  chips: { flexDirection: "row", gap: 8 },
  chip: { borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.md, paddingHorizontal: 10, paddingVertical: 6 },
  chipOn: { borderColor: COLORS.amberLight, backgroundColor: COLORS.bgCard },
  chipText: { fontFamily: FONTS.sans, fontSize: 13, color: COLORS.textSecondary },
  chipTextOn: { color: COLORS.amberLight },
  count: { fontFamily: FONTS.mono, fontSize: 12, color: COLORS.textMuted },
  error: { fontFamily: FONTS.sans, fontSize: 14, color: COLORS.dangerLight, marginTop: 16 },
  saveBtn: { marginTop: 24, minHeight: 48, borderRadius: RADIUS.md, backgroundColor: COLORS.amber, alignItems: "center", justifyContent: "center" },
  saveText: { fontFamily: FONTS.sansBold, fontSize: 15, color: COLORS.bg },
}));
