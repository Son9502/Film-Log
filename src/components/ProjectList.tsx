import { useEffect, useMemo, useState } from "react";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { FlatList, Text, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { COLORS, FONTS, RADIUS } from "@/constants";
import { useFilmLogStore } from "@/store";
import { listMyPublicPages } from "@/services/supabase";
import { themedStyles } from "@/theme/themedStyles";
import { ScanThumb } from "@/components/ScanThumb";
import { lensName } from "@/utils/lens";
import { projectCover, projectFrames, projectSummary, smartDescription } from "@/utils/projects";
import type { Project } from "@/types";
import type { FrameHit } from "@/utils/frameSearch";

/** Rolls tab → Projects: private collections of frames from any rolls. */
export function ProjectList() {
  const router = useRouter();
  const { user, projects, rolls, filmStocks, cameras, lenses, deleteProject } = useFilmLogStore();
  // Selecting projects to delete several at once.
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [confirming, setConfirming] = useState(false);
  // Project ids that currently have a published public page.
  const [liveProjectIds, setLiveProjectIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    listMyPublicPages()
      .then((ids) => { if (!cancelled) setLiveProjectIds(ids); })
      .catch(() => { /* leave badges off; the share section reports page errors */ });
    return () => { cancelled = true; };
  }, [user?.id]);
  const stopSelecting = () => { setSelecting(false); setSelected(new Set()); setConfirming(false); };
  const toggle = (id: string) => setSelected((cur) => {
    const next = new Set(cur);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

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
        style={[st.card, selecting && selected.has(project.id) && st.cardSelected]}
        onPress={() => (selecting ? toggle(project.id) : router.push({ pathname: "/project/[id]", params: { id: project.id } }))}
        accessibilityRole={selecting ? "checkbox" : "button"}
        accessibilityState={selecting ? { checked: selected.has(project.id) } : undefined}
        accessibilityLabel={`${project.title}, ${projectSummary(frames, names.film)}`}
      >
        {selecting && (
          <View style={[st.tick, selected.has(project.id) && st.tickOn]}>
            {selected.has(project.id) && <MaterialCommunityIcons name="check" size={16} color={COLORS.bg} />}
          </View>
        )}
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
            {liveProjectIds.has(project.id) && <Text style={st.badge}>LIVE</Text>}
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
        <View style={st.topActions}>
          {projects.length > 0 && (
            <TouchableOpacity style={st.selectBtn} onPress={() => (selecting ? stopSelecting() : setSelecting(true))} accessibilityRole="button">
              <Text style={st.selectBtnText}>{selecting ? "Cancel" : "Select"}</Text>
            </TouchableOpacity>
          )}
          {!selecting && (
            <TouchableOpacity style={st.newBtn} onPress={() => router.push("/project/edit")} accessibilityRole="button">
              <Text style={st.newBtnText}>+ New project</Text>
            </TouchableOpacity>
          )}
        </View>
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
      {selecting && (
        <View style={st.bottomBar}>
          {confirming ? (
            <>
              <Text style={st.confirmText}>
                Delete {selected.size === 1 ? "this project" : `${selected.size} projects`}? Their frames stay on their rolls.
              </Text>
              <View style={st.bottomBtns}>
                <TouchableOpacity style={st.keepBtn} onPress={() => setConfirming(false)} accessibilityRole="button">
                  <Text style={st.keepText}>Keep</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={st.deleteBtn}
                  onPress={() => { selected.forEach((id) => deleteProject(id)); stopSelecting(); }}
                  accessibilityRole="button"
                >
                  <Text style={st.deleteText}>Delete</Text>
                </TouchableOpacity>
              </View>
            </>
          ) : (
            <View style={st.bottomBtns}>
              <Text style={st.countText}>{selected.size} selected</Text>
              <TouchableOpacity
                style={[st.deleteBtn, selected.size === 0 && st.off]}
                onPress={() => setConfirming(true)}
                disabled={selected.size === 0}
                accessibilityRole="button"
              >
                <Text style={st.deleteText}>Delete</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}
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
  card: { backgroundColor: COLORS.bgCard, borderRadius: RADIUS.lg, overflow: "hidden", borderWidth: 2, borderColor: "transparent" },
  cardSelected: { borderColor: COLORS.amberLight },
  tick: {
    position: "absolute", top: 10, right: 10, zIndex: 2, width: 26, height: 26, borderRadius: 13,
    borderWidth: 2, borderColor: COLORS.textPrimary, backgroundColor: COLORS.bg, opacity: 0.9, alignItems: "center", justifyContent: "center",
  },
  tickOn: { backgroundColor: COLORS.amberLight, borderColor: COLORS.amberLight },
  topActions: { flexDirection: "row", gap: 8, alignItems: "center" },
  selectBtn: { borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.md, paddingHorizontal: 14, minHeight: 40, justifyContent: "center" },
  selectBtnText: { fontFamily: FONTS.sans, fontSize: 14, color: COLORS.textSecondary },
  bottomBar: { borderTopWidth: 1, borderTopColor: COLORS.border, backgroundColor: COLORS.bgCard, padding: 12, gap: 10 },
  bottomBtns: { flexDirection: "row", alignItems: "center", gap: 10 },
  countText: { flex: 1, fontFamily: FONTS.sans, fontSize: 14, color: COLORS.textSecondary },
  confirmText: { fontFamily: FONTS.sans, fontSize: 14, lineHeight: 20, color: COLORS.textPrimary },
  keepBtn: { flex: 1, minHeight: 44, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, alignItems: "center", justifyContent: "center" },
  keepText: { fontFamily: FONTS.sansBold, fontSize: 14, color: COLORS.textSecondary },
  deleteBtn: { flex: 1, minHeight: 44, borderRadius: RADIUS.md, backgroundColor: COLORS.danger, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  deleteText: { fontFamily: FONTS.sansBold, fontSize: 14, color: COLORS.textPrimary },
  off: { opacity: 0.4 },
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
