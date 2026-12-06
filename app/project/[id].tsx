// One project: cover, title, description and its frames. Hand-picked projects can be
// reordered (move earlier/later), given a cover and trimmed; smart ones follow their search.
import { useMemo, useState } from "react";
import { Modal, ScrollView, Text, TouchableOpacity, View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { COLORS, FONTS, RADIUS } from "@/constants";
import { useFilmLogStore } from "@/store";
import { colorScheme, themedStyles } from "@/theme/themedStyles";
import { ScanThumb } from "@/components/ScanThumb";
import { ScanViewer } from "@/components/ScanViewer";
import { ShareSheet } from "@/components/ShareSheet";
import { afterModalCloses } from "@/utils/afterModalCloses";
import { lensName } from "@/utils/lens";
import type { FrameHit } from "@/utils/frameSearch";
import { moveFrame, projectCover, projectFrames, projectSummary, smartDescription } from "@/utils/projects";

const caption = ({ roll, shot }: FrameHit, film: string) =>
  [film, [shot.shutter, shot.aperture].filter(Boolean).join(" · "), shot.subject].filter(Boolean).join("  ·  ");

export default function ProjectScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { projects, rolls, filmStocks, cameras, lenses, updateProject, deleteProject } = useFilmLogStore();
  const project = projects.find((p) => p.id === id);
  const [arranging, setArranging] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // A frame waiting for a second tap before it's taken out of the project.
  const [removing, setRemoving] = useState<string | null>(null);
  const [sharing, setSharing] = useState<FrameHit[] | null>(null);
  // True when the project's Share button opened the sheet (it then offers the public page too).
  const [sharingProject, setSharingProject] = useState(false);

  const names = useMemo(() => ({
    film: (fid: string) => filmStocks.find((f) => f.id === fid)?.name ?? fid,
    camera: (cid: string) => cameras.find((c) => c.id === cid)?.name ?? cid,
    lens: (lid: string) => lensName(lenses, lid),
  }), [filmStocks, cameras, lenses]);
  const frames = useMemo(() => (project ? projectFrames(project, rolls, names) : []), [project, rolls, names]);

  if (!project) {
    return (
      <View style={st.screen}>
        <Stack.Screen options={{ title: "Project" }} />
        <Text style={st.missing}>This project was deleted.</Text>
      </View>
    );
  }

  const cover = projectCover(project, frames);
  const scanned = frames.filter((f) => f.shot.scanUri);
  const viewerIndex = viewing ? scanned.findIndex((f) => f.shot.id === viewing) : -1;
  // Arranging works on the frames shown, which also drops ids of frames deleted since.
  const shownIds = frames.map((f) => f.shot.id);
  const save = (patch: Partial<typeof project>) => updateProject({ ...project, ...patch, updatedAt: new Date().toISOString() });

  const openFrame = (hit: FrameHit) => {
    if (hit.shot.scanUri) setViewing(hit.shot.id);
    else router.push({ pathname: "/roll/[id]", params: { id: hit.roll.id, frame: hit.shot.id } });
  };

  const iconBtn = (icon: React.ComponentProps<typeof MaterialCommunityIcons>["name"], label: string, onPress: () => void, disabled = false) => (
    <TouchableOpacity
      style={[st.arrBtn, disabled && st.arrBtnOff]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
    >
      <MaterialCommunityIcons name={icon} size={18} color={disabled ? COLORS.textMuted : COLORS.textPrimary} />
    </TouchableOpacity>
  );

  return (
    <>
      <Stack.Screen
        options={{
          title: "Project",
          headerRight: () => (
            <TouchableOpacity
              onPress={() => router.push({ pathname: "/project/edit", params: { id: project.id } })}
              style={st.headerBtn}
              accessibilityRole="button"
            >
              <Text style={st.headerBtnText}>Edit</Text>
            </TouchableOpacity>
          ),
        }}
      />
      <ScrollView style={st.screen} contentContainerStyle={st.container}>
        {cover?.shot.scanUri ? (
          <TouchableOpacity onPress={() => openFrame(cover)} accessibilityRole="imagebutton" accessibilityLabel="Open the cover photo">
            <ScanThumb path={cover.shot.scanUri} style={st.cover} resizeMode="cover" />
          </TouchableOpacity>
        ) : null}

        <View style={st.head}>
          <View style={st.titleRow}>
            <Text style={st.title} accessibilityRole="header">{project.title}</Text>
            {project.smart && <Text style={st.badge}>SMART</Text>}
          </View>
          {project.blurb ? <Text style={st.blurb}>{project.blurb}</Text> : null}
          <Text style={st.meta}>{projectSummary(frames, names.film)} · Private</Text>
          {project.smart && <Text style={st.meta}>Fills itself from: {smartDescription(project.smart)}</Text>}
        </View>

        <View style={st.actions}>
          {!project.smart && (
            <TouchableOpacity
              style={[st.btn, st.btnPrimary]}
              onPress={() => router.push({ pathname: "/project/add", params: { id: project.id } })}
              accessibilityRole="button"
            >
              <Text style={st.btnPrimaryText}>+ Add frames</Text>
            </TouchableOpacity>
          )}
          {!project.smart && frames.length > 1 && (
            <TouchableOpacity style={[st.btn, arranging && st.btnOn]} onPress={() => setArranging((v) => !v)} accessibilityRole="button">
              <Text style={[st.btnText, arranging && st.btnTextOn]}>{arranging ? "Done" : "Arrange"}</Text>
            </TouchableOpacity>
          )}
          {scanned.length > 0 && !arranging && (
            <TouchableOpacity style={st.btn} onPress={() => setViewing(scanned[0].shot.id)} accessibilityRole="button">
              <Text style={st.btnText}>Slideshow</Text>
            </TouchableOpacity>
          )}
          {scanned.length > 0 && !arranging && (
            <TouchableOpacity style={st.btn} onPress={() => { setSharingProject(true); setSharing(scanned); }} accessibilityRole="button">
              <Text style={st.btnText}>Share</Text>
            </TouchableOpacity>
          )}
        </View>

        {arranging && (
          <View style={st.legend}>
            <Text style={st.hint}>Under each frame:</Text>
            <Text style={st.hint}>‹ ›  move it earlier or later</Text>
            <Text style={st.hint}>★  make it the cover, the photo on the project's card (filled star = the cover now)</Text>
            <Text style={st.hint}>✕  take it out of the project. It stays on its roll; you'll be asked to confirm.</Text>
          </View>
        )}

        {frames.length === 0 ? (
          <Text style={st.empty}>
            {project.smart ? "No frames match this search yet." : "No frames yet. Add some from any roll."}
          </Text>
        ) : (
          <View style={st.grid}>
            {frames.map((hit, i) => {
              const { roll, shot } = hit;
              const isCover = cover?.shot.id === shot.id;
              return (
                <View key={shot.id} style={st.cell}>
                  <TouchableOpacity
                    onPress={() => (arranging ? undefined : openFrame(hit))}
                    disabled={arranging}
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
                    <Text style={st.cellLabel} numberOfLines={1}>
                      {roll.name?.trim() || names.film(roll.filmStockId)} · {shot.frame}{isCover ? "  · cover" : ""}
                    </Text>
                  </TouchableOpacity>
                  {arranging && removing === shot.id ? (
                    <View style={st.arrRow}>
                      <TouchableOpacity style={[st.arrBtn, st.confirmKeep]} onPress={() => setRemoving(null)} accessibilityRole="button">
                        <Text style={st.confirmKeepText}>Keep</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[st.arrBtn, st.confirmRemove]}
                        onPress={() => {
                          setRemoving(null);
                          save({
                            shotIds: shownIds.filter((x) => x !== shot.id),
                            coverShotId: project.coverShotId === shot.id ? undefined : project.coverShotId,
                          });
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={`Take frame ${shot.frame} out of the project`}
                      >
                        <Text style={st.confirmRemoveText}>Take out</Text>
                      </TouchableOpacity>
                    </View>
                  ) : arranging && (
                    <View style={st.arrRow}>
                      {iconBtn("chevron-left", "Move earlier", () => save({ shotIds: moveFrame(shownIds, shot.id, -1) }), i === 0)}
                      {iconBtn("chevron-right", "Move later", () => save({ shotIds: moveFrame(shownIds, shot.id, 1) }), i === frames.length - 1)}
                      {iconBtn(isCover ? "star" : "star-outline", "Make this the cover", () => save({ coverShotId: shot.id }), !shot.scanUri)}
                      {iconBtn("close", "Take out of the project", () => setRemoving(shot.id))}
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}

        <View style={st.dangerZone}>
          {confirmDelete ? (
            <View style={st.confirmRow}>
              <Text style={st.confirmText}>Delete “{project.title}”? The frames stay on their rolls.</Text>
              <View style={st.confirmBtns}>
                <TouchableOpacity style={st.btn} onPress={() => setConfirmDelete(false)} accessibilityRole="button">
                  <Text style={st.btnText}>Keep</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[st.btn, st.btnDanger]}
                  onPress={() => { deleteProject(project.id); router.back(); }}
                  accessibilityRole="button"
                >
                  <Text style={st.btnDangerText}>Delete project</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <TouchableOpacity onPress={() => setConfirmDelete(true)} accessibilityRole="button" style={st.deleteLink}>
              <Text style={st.deleteLinkText}>Delete project</Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>

      <Modal visible={viewerIndex >= 0} transparent animationType="fade" onRequestClose={() => setViewing(null)}>
        {viewerIndex >= 0 && (
          <ScanViewer
            frames={scanned.map((hit) => ({
              id: hit.shot.id,
              frame: hit.shot.frame,
              scanUri: hit.shot.scanUri!,
              caption: caption(hit, names.film(hit.roll.filmStockId)),
            }))}
            index={viewerIndex}
            onIndexChange={(i) => setViewing(scanned[i]?.shot.id ?? null)}
            onClose={() => setViewing(null)}
            onShare={(i) => {
              const hit = scanned[i];
              setViewing(null);
              if (hit) afterModalCloses(() => { setSharingProject(false); setSharing([hit]); });
            }}
          />
        )}
      </Modal>

      <ShareSheet frames={sharing} title={project.title} onClose={() => setSharing(null)} project={sharingProject ? project : undefined} />
    </>
  );
}

const st = themedStyles(() => ({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  container: { paddingBottom: 48, width: "100%", maxWidth: 900, alignSelf: "center" },
  missing: { fontFamily: FONTS.sans, fontSize: 15, color: COLORS.textMuted, textAlign: "center", marginTop: 40 },
  headerBtn: { paddingHorizontal: 12, minHeight: 44, justifyContent: "center" },
  headerBtnText: { fontFamily: FONTS.sans, fontSize: 15, color: COLORS.amberLight },
  cover: { width: "100%", aspectRatio: 16 / 9, backgroundColor: COLORS.bgElevated },
  head: { paddingHorizontal: 16, paddingTop: 14, gap: 6 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  title: { fontFamily: FONTS.sansBold, fontSize: 22, color: COLORS.textPrimary },
  badge: {
    fontFamily: FONTS.mono, fontSize: 11, color: COLORS.amberLight, borderWidth: 1, borderColor: COLORS.amberDim,
    borderRadius: RADIUS.sm, paddingHorizontal: 6, paddingVertical: 1,
  },
  blurb: { fontFamily: FONTS.sans, fontSize: 15, lineHeight: 22, color: COLORS.textSecondary },
  meta: { fontFamily: FONTS.mono, fontSize: 12, color: COLORS.textMuted },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12 },
  btn: {
    minHeight: 44, paddingHorizontal: 16, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border,
    backgroundColor: COLORS.bgCard, alignItems: "center", justifyContent: "center",
  },
  btnOn: { borderColor: COLORS.amberLight },
  btnText: { fontFamily: FONTS.sans, fontSize: 14, color: COLORS.textPrimary },
  btnTextOn: { color: COLORS.amberLight },
  btnPrimary: { backgroundColor: COLORS.amber, borderColor: COLORS.amber },
  btnPrimaryText: { fontFamily: FONTS.sansBold, fontSize: 14, color: COLORS.bg },
  btnDanger: { borderColor: COLORS.danger, backgroundColor: COLORS.dangerBg },
  btnDangerText: { fontFamily: FONTS.sansBold, fontSize: 14, color: COLORS.dangerLight },
  legend: { paddingBottom: 6 },
  confirmKeep: { flex: 1 },
  confirmKeepText: { fontFamily: FONTS.sans, fontSize: 12, color: COLORS.textSecondary },
  confirmRemove: { flex: 1, borderColor: COLORS.danger, backgroundColor: COLORS.dangerBg },
  confirmRemoveText: { fontFamily: FONTS.sansBold, fontSize: 12, color: COLORS.dangerLight },
  hint: { fontFamily: FONTS.sans, fontSize: 13, lineHeight: 19, color: COLORS.textMuted, paddingHorizontal: 16, paddingBottom: 3 },
  empty: { fontFamily: FONTS.sans, fontSize: 14, color: COLORS.textMuted, textAlign: "center", marginTop: 24, paddingHorizontal: 16 },
  grid: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 12, gap: 8, borderTopWidth: 1, borderTopColor: COLORS.borderSubtle, paddingTop: 12 },
  cell: { width: 160, flexGrow: 1, maxWidth: 220, gap: 4 },
  thumb: { width: "100%", aspectRatio: 3 / 2, borderRadius: RADIUS.sm, backgroundColor: COLORS.bgElevated },
  thumbEmpty: { alignItems: "center", justifyContent: "center" },
  thumbNum: { fontFamily: FONTS.mono, fontSize: 14, color: colorScheme() === "light" ? COLORS.border : COLORS.amberDim },
  cellLabel: { fontFamily: FONTS.mono, fontSize: 11, color: COLORS.textMuted },
  arrRow: { flexDirection: "row", gap: 4 },
  arrBtn: {
    flex: 1, minHeight: 36, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.border,
    alignItems: "center", justifyContent: "center", backgroundColor: COLORS.bgCard,
  },
  arrBtnOff: { opacity: 0.4 },
  dangerZone: { marginTop: 32, paddingHorizontal: 16 },
  deleteLink: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  deleteLinkText: { fontFamily: FONTS.sans, fontSize: 14, color: COLORS.dangerLight },
  confirmRow: { gap: 10 },
  confirmText: { fontFamily: FONTS.sans, fontSize: 14, color: COLORS.textSecondary },
  confirmBtns: { flexDirection: "row", gap: 8 },
}));
