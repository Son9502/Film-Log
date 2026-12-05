import { useMemo } from "react";
import { FlatList, Text, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { COLORS, FONTS, RADIUS } from "@/constants";
import { useFilmLogStore } from "@/store";
import { themedStyles } from "@/theme/themedStyles";
import { ScanThumb } from "@/components/ScanThumb";
import { lensName } from "@/utils/lens";
import { projectCover, projectFrames, projectSummary, smartDescription } from "@/utils/projects";
import type { Project } from "@/types";
import type { FrameHit } from "@/utils/frameSearch";

/** Rolls tab → Projects: private collections of frames from any rolls. */
export function ProjectList() {
  const router = useRouter();
  const { projects, rolls, filmStocks, cameras, lenses } = useFilmLogStore();

  const names = useMemo(() => ({
    film: (id: string) => filmStocks.find((f) => f.id === id)?.name ?? id,
    camera: (id: string) => cameras.find((c) => c.id === id)?.name ?? id,
    lens: (id: string) => lensName(lenses, id),
  }), [filmStocks, cameras, lenses]);

  const cards = useMemo(() => projects.map((project) => {
    const frames = projectFrames(project, rolls, names);
    return { project, frames, cover: projectCover(project, frames) };
  }), [projects, rolls, names]);

  const renderCard = ({ item }: { item: { project: Project; frames: FrameHit[]; cover?: FrameHit } }) => {
    const { project, frames, cover } = item;
    return (
      <TouchableOpacity
        style={st.card}
        onPress={() => router.push({ pathname: "/project/[id]", params: { id: project.id } })}
        accessibilityRole="button"
        accessibilityLabel={`${project.title}, ${projectSummary(frames, names.film)}`}
      >
        {cover?.shot.scanUri ? (
          <ScanThumb path={cover.shot.scanUri} style={st.cover} resizeMode="cover" />
        ) : (
          <View style={[st.cover, st.coverEmpty]}>
            <Text style={st.coverEmptyText}>{frames.length === 0 ? "Empty" : "No scans yet"}</Text>
          </View>
        )}
        <View style={st.body}>
          <View style={st.titleRow}>
            <Text style={st.title} numberOfLines={1}>{project.title}</Text>
            {project.smart && <Text style={st.badge}>SMART</Text>}
          </View>
          <Text style={st.meta} numberOfLines={1}>{projectSummary(frames, names.film)}</Text>
          <Text style={st.blurb} numberOfLines={2}>
            {project.smart ? smartDescription(project.smart) : project.blurb || " "}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={st.container}>
      <View style={st.top}>
        <Text style={st.count}>{projects.length === 1 ? "1 project" : `${projects.length} projects`} · private</Text>
        <TouchableOpacity style={st.newBtn} onPress={() => router.push("/project/edit")} accessibilityRole="button">
          <Text style={st.newBtnText}>+ New project</Text>
        </TouchableOpacity>
      </View>
      <View style={st.divider} />
      <FlatList
        data={cards}
        keyExtractor={(c) => c.project.id}
        renderItem={renderCard}
        contentContainerStyle={st.list}
        ListEmptyComponent={
          <Text style={st.empty}>
            Projects gather frames from any rolls, like an album: a trip, a series, your best of the year.
            {"\n\n"}Make one with + New project, then add frames by searching or picking keepers.
          </Text>
        }
      />
    </View>
  );
}

const st = themedStyles(() => ({
  container: { flex: 1, backgroundColor: COLORS.bg },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 12, paddingTop: 12, paddingBottom: 12 },
  count: { fontFamily: FONTS.mono, fontSize: 12, color: COLORS.textMuted },
  newBtn: { backgroundColor: COLORS.amber, borderRadius: RADIUS.md, paddingHorizontal: 14, minHeight: 40, justifyContent: "center" },
  newBtnText: { fontFamily: FONTS.sansBold, fontSize: 14, color: COLORS.bg },
  divider: { height: 1, backgroundColor: COLORS.border },
  list: { padding: 12, paddingBottom: 40, gap: 12 },
  card: { backgroundColor: COLORS.bgCard, borderRadius: RADIUS.lg, overflow: "hidden" },
  cover: { width: "100%", aspectRatio: 2.2 },
  coverEmpty: { backgroundColor: COLORS.bgElevated, alignItems: "center", justifyContent: "center" },
  coverEmptyText: { fontFamily: FONTS.mono, fontSize: 12, color: COLORS.textMuted },
  body: { padding: 12, gap: 4 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { flexShrink: 1, fontFamily: FONTS.sansBold, fontSize: 16, color: COLORS.textPrimary },
  badge: {
    fontFamily: FONTS.mono, fontSize: 11, color: COLORS.amberLight, borderWidth: 1, borderColor: COLORS.amberDim,
    borderRadius: RADIUS.sm, paddingHorizontal: 6, paddingVertical: 1,
  },
  meta: { fontFamily: FONTS.mono, fontSize: 12, color: COLORS.textSecondary },
  blurb: { fontFamily: FONTS.sans, fontSize: 13, color: COLORS.textMuted, lineHeight: 19 },
  empty: { fontFamily: FONTS.sans, fontSize: 14, color: COLORS.textMuted, textAlign: "center", marginTop: 24, lineHeight: 21, paddingHorizontal: 16 },
}));
