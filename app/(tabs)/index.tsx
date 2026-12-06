import { useEffect, useMemo, useState } from "react";
import {
  View, Text, SectionList, TouchableOpacity, TextInput,
  StyleSheet, ActivityIndicator,
} from "react-native";
import { useRouter } from "expo-router";
import { useFilmLogStore } from "@/store";
import { COLORS, SOCIAL_ENABLED, FONTS, RADIUS } from "@/constants";
import { formatDate, rollProgress, statusColors, pickableCameras } from "@/utils";
import { Roll } from "@/types";
import { ROLL_STATUS_LIST } from "@/constants";
import { filterRolls, RollFilters } from "@/utils/rollFilter";
import Dropdown from "@/components/Dropdown";
import { RollDetail } from "@/components/RollDetail";
import { FrameSearch } from "@/components/FrameSearch";
import { ProjectList } from "@/components/ProjectList";
import { ScanThumb } from "@/components/ScanThumb";
import { rollCover } from "@/utils/rollCover";
import { toggleSelected } from "@/utils/frameSelection";
import { deleteRollsConfirmText, pruneRollSelection } from "@/utils/rollSelection";
import { useLayout } from "@/hooks/useLayout";
import { ROLL_LIST_WIDTH, pickOpenRoll } from "@/utils/layout";
import { themedStyles } from "@/theme/themedStyles";

export default function RollsScreen() {
  const router = useRouter();
  const { rolls, cameras, filmStocks, hydrated, user, rollSync, syncConflicts, syncNotices, dismissSyncNotices, deleteRolls, rollCardStyle, addSampleRoll } = useFilmLogStore();
  const [filters, setFilters] = useState<RollFilters>({});
  const [showFilters, setShowFilters] = useState(false);
  // Wide windows show the list and the open roll side by side.
  const wide = useLayout() === "wide";
  const [chosenRollId, setChosenRollId] = useState<string | null>(null);
  // Rolls, one search across every frame on every roll, or projects (collections of frames).
  const [mode, setMode] = useState<"rolls" | "frames" | "projects">("rolls");
  // A frame opened from frame search (wide windows open it beside the list).
  const [openFrameId, setOpenFrameId] = useState<string | null>(null);
  // Selecting rolls to delete several at once
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  useEffect(() => {
    if (selected.size === 0) return;
    const pruned = pruneRollSelection(selected, rolls);
    if (pruned.size !== selected.size) setSelected(pruned);
  }, [rolls, selected]);
  const stopSelecting = () => { setSelecting(false); setSelected(new Set()); setConfirmingDelete(false); };

  const visible = useMemo(
    () =>
      filterRolls(rolls, filters, {
        film: (id) => filmStocks.find((f) => f.id === id)?.name ?? id,
        camera: (id) => cameras.find((c) => c.id === id)?.name ?? id,
      }),
    [rolls, filters, filmStocks, cameras]
  );
  const setFilter = (patch: Partial<RollFilters>) => setFilters((f) => ({ ...f, ...patch }));
  const activeCount = Object.entries(filters).filter(([k, v]) => k !== "query" && !!v).length;
  const openRollId = wide ? pickOpenRoll(visible.map((r) => r.id), chosenRollId) : null;
  const sections = [
    { title: "In process", data: visible.filter((r) => r.status !== "Archived") },
    { title: "Archived", data: visible.filter((r) => r.status === "Archived") },
  ].filter((section) => section.data.length > 0);

  if (!hydrated) {
    return (
      <View style={s.center}>
        <ActivityIndicator color={COLORS.amber} />
      </View>
    );
  }

  const getCameraName = (id: string) =>
    cameras.find((c) => c.id === id)?.name ?? id;

  const getFilmName = (id: string) =>
    filmStocks.find((f) => f.id === id)?.name ?? id;

  // Stats
  const active = rolls.filter((r) => r.status === "Shooting").length;
  const atLab = rolls.filter((r) => r.status === "To Develop" || r.status === "In Development" || r.status === "In Lab").length;
  const totalShots = rolls.reduce((n, r) => n + r.shots.length, 0);

  const renderRoll = ({ item }: { item: Roll }) => {
    const { bg, fg } = statusColors(item.status);
    const progress = rollProgress(item.shots.length, item.frameCount);
    const filmName = getFilmName(item.filmStockId);
    const cameraName = getCameraName(item.cameraId);

    const isSelected = selected.has(item.id);
    const { cover, strip } = rollCardStyle === "plain" ? { cover: undefined, strip: [] } : rollCover(item);
    // Cover photo (or a frame-shaped placeholder naming the film), per Settings → Appearance.
    const thumb = (style: object) => cover?.scanUri
      ? <ScanThumb path={cover.scanUri} style={style} resizeMode="cover" />
      : <View style={[style, s.coverEmpty]}><Text style={s.coverEmptyText} numberOfLines={2}>{filmName}</Text></View>;
    return (
      <TouchableOpacity
        style={[s.card, selecting && s.cardSelecting, !selecting && item.id === openRollId && s.cardOpen, isSelected && s.cardSelected]}
        onPress={() => {
          if (selecting) { setConfirmingDelete(false); setSelected((cur) => toggleSelected(cur, item.id)); }
          else if (wide) { setChosenRollId(item.id); setOpenFrameId(null); }
          else router.push(`/roll/${item.id}`);
        }}
        accessibilityRole={selecting ? "checkbox" : "button"}
        accessibilityState={selecting ? { checked: isSelected } : wide ? { selected: item.id === openRollId } : undefined}
        activeOpacity={0.75}
      >
        {selecting && (
          <View style={[s.checkbox, isSelected && s.checkboxOn]}>
            {isSelected && <Text style={s.checkboxMark}>✓</Text>}
          </View>
        )}
        {rollCardStyle === "strip" && (
          <View style={[s.stripRow, !cover && s.stripRowEmpty]}>
            {thumb(cover ? s.stripCover : s.stripCoverEmpty)}
            {cover && strip.length > 0 && (
              <View style={s.stripSide}>
                {strip.map((sh) => <ScanThumb key={sh.id} path={sh.scanUri!} style={s.stripFrame} resizeMode="cover" />)}
              </View>
            )}
          </View>
        )}
        <View style={s.cardHeader}>
          {rollCardStyle === "compact" && thumb(s.thumb)}
          <View style={s.cardLeft}>
            <Text style={s.rollName}>{item.name?.trim() || filmName}</Text>
            {!!item.name?.trim() && <Text style={s.filmName}>{filmName}</Text>}
            <Text style={s.meta}>{cameraName} · ISO {item.iso}</Text>
          </View>
          <View style={s.cardRight}>
            <Text style={s.shotCount}>{item.shots.length}</Text>
            <Text style={s.shotLabel}>/ {item.frameCount} exp</Text>
          </View>
        </View>
        <View style={s.cardFooter}>
          <View style={[s.badge, { backgroundColor: bg, borderColor: fg }]}>
            <Text style={[s.badgeText, { color: fg }]}>{item.status}</Text>
          </View>
          {item.sample && <Text style={s.sampleBadge}>SAMPLE</Text>}
          <Text style={s.date}>Loaded {formatDate(item.loadedAt)}</Text>
          {item.backedUpAt && item.backedUpCount === item.shots.filter((x) => x.scanUri).length && item.backedUpCount > 0 && (
            <Text style={s.date}>☁ backed up</Text>
          )}
          {SOCIAL_ENABLED && item.isPublic && (
            <View style={s.publicBadge}>
              <Text style={s.publicBadgeText}>Public</Text>
            </View>
          )}
        </View>
        {/* Progress bar */}
        <View style={s.progressBg}>
          <View style={[s.progressFill, { width: `${progress * 100}%` }]} />
        </View>
      </TouchableOpacity>
    );
  };

  const listPane = (
    <View style={[s.container, wide && s.listPane]}>
      {user && (syncConflicts.length > 0 || rollSync.state === "setup-needed" || rollSync.state === "error") && (
        <TouchableOpacity style={s.realtimeWarning} accessibilityRole="alert" onPress={() => router.push("/(tabs)/settings")}>
          <Text style={s.realtimeWarningText}>
            {syncConflicts.length > 0
              ? `${syncConflicts.length} roll or frame change${syncConflicts.length === 1 ? "" : "s"} need your choice before they can sync.`
              : rollSync.state === "setup-needed"
                ? "Roll sync isn't set up in Supabase yet. Changes stay on this device until it is."
                : `Roll sync hit a problem: ${rollSync.error ?? "unknown error"}. Changes stay on this device and will retry.`}
            {" "}Settings ›
          </Text>
        </TouchableOpacity>
      )}
      {syncNotices.length > 0 && (
        <TouchableOpacity style={s.realtimeWarning} onPress={dismissSyncNotices}>
          {syncNotices.slice(-3).map((n, i) => <Text key={i} style={s.realtimeWarningText}>{n}</Text>)}
          <Text style={s.realtimeWarningText}>Tap to dismiss.</Text>
        </TouchableOpacity>
      )}
      {/* Stats strip */}
      <View style={s.statsRow}>
        {[
          [rolls.length, "Rolls"],
          [active, "Shooting"],
          [atLab, "Developing"],
          [totalShots, "Frames"],
        ].map(([n, label]) => (
          <View key={String(label)} style={s.stat}>
            <Text style={s.statNum}>{n}</Text>
            <Text style={s.statLabel}>{label}</Text>
          </View>
        ))}
      </View>

      {/* Rolls | Frames | Projects */}
      <View style={s.modeRow} accessibilityRole="tablist">
        {(["rolls", "frames", "projects"] as const).map((m) => (
          <TouchableOpacity
            key={m}
            style={[s.modeBtn, mode === m && s.modeBtnOn]}
            onPress={() => setMode(m)}
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === m }}
          >
            <Text style={[s.modeText, mode === m && s.modeTextOn]}>{m === "rolls" ? "Rolls" : m === "frames" ? "Frames" : "Projects"}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {mode === "projects" ? (
        <ProjectList />
      ) : mode === "frames" ? (
        <FrameSearch
          openFrameId={wide ? openFrameId : null}
          onOpen={({ roll, shot }) => {
            if (wide) { setChosenRollId(roll.id); setOpenFrameId(shot.id); }
            else router.push({ pathname: "/roll/[id]", params: { id: roll.id, frame: shot.id } });
          }}
        />
      ) : (
        <>
        <View style={s.searchRow}>
          <TextInput
            style={s.searchInput}
            value={filters.query ?? ""}
            onChangeText={(query) => setFilter({ query })}
            placeholder="Search rolls, film, camera, notes…"
            placeholderTextColor={COLORS.textMuted}
          />
          <TouchableOpacity
            style={[s.filterBtn, activeCount > 0 && s.filterBtnOn]}
            onPress={() => setShowFilters((v) => !v)}
          >
            <Text style={[s.filterBtnText, activeCount > 0 && { color: COLORS.amber }]}>
              Filters{activeCount > 0 ? ` (${activeCount})` : ""}
            </Text>
          </TouchableOpacity>
        </View>
        {showFilters && (
          <View style={s.filterPanel}>
            <Dropdown
              placeholder="Any status"
              selectedId={filters.status}
              items={ROLL_STATUS_LIST.map((x) => ({ id: x, label: x }))}
              onSelect={(i) => setFilter({ status: i.id })}
            />
            <View style={{ height: 8 }} />
            <Dropdown
              placeholder="Any film stock"
              selectedId={filters.filmStockId}
              items={filmStocks.map((f) => ({ id: f.id, label: f.name }))}
              onSelect={(i) => setFilter({ filmStockId: i.id })}
            />
            <View style={{ height: 8 }} />
            <Dropdown
              placeholder="Any camera"
              selectedId={filters.cameraId}
              items={pickableCameras(cameras, rolls).map((c) => ({ id: c.id, label: c.name }))}
              onSelect={(i) => setFilter({ cameraId: i.id })}
            />
            <TextInput
              style={[s.searchInput, { marginTop: 8 }]}
              value={filters.location ?? ""}
              onChangeText={(location) => setFilter({ location })}
              placeholder="Location contains…"
              placeholderTextColor={COLORS.textMuted}
            />
            <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
              <TextInput
                style={[s.searchInput, { flex: 1 }]}
                value={filters.from ?? ""}
                onChangeText={(from) => setFilter({ from })}
                placeholder="From YYYY-MM-DD"
                placeholderTextColor={COLORS.textMuted}
              />
              <TextInput
                style={[s.searchInput, { flex: 1 }]}
                value={filters.to ?? ""}
                onChangeText={(to) => setFilter({ to })}
                placeholder="To YYYY-MM-DD"
                placeholderTextColor={COLORS.textMuted}
              />
            </View>
            <TouchableOpacity onPress={() => setFilters({ query: filters.query })} style={{ marginTop: 10 }}>
              <Text style={s.clearText}>Clear filters</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Separates search and filters from the list, like the line under the stats */}
        <View style={s.listDivider} />
        {rolls.length > 0 && (
          <View style={s.selectRow}>
            <Text style={s.selectHint}>{selecting ? "Tap rolls to select them." : ""}</Text>
            <TouchableOpacity onPress={() => (selecting ? stopSelecting() : setSelecting(true))} hitSlop={8} accessibilityRole="button">
              <Text style={s.selectToggle}>{selecting ? "Done" : "Select"}</Text>
            </TouchableOpacity>
          </View>
        )}

        <SectionList
          sections={sections}
          keyExtractor={(r) => r.id}
          renderItem={renderRoll}
          renderSectionHeader={({ section }) => (
            <Text style={s.sectionHeading}>{section.title} ({section.data.length})</Text>
          )}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={[s.list, selecting && s.listSelecting]}
          extraData={[selecting, selected]}
          ListEmptyComponent={
            <View style={s.empty}>
              <Text style={s.emptyIcon}>🎞</Text>
              <Text style={s.emptyText}>
                {rolls.length > 0 ? "No rolls match your search." : "No rolls loaded yet.\nTap + to start."}
              </Text>
              {rolls.length === 0 && (
                <TouchableOpacity style={s.sampleBtn} onPress={() => router.push(`/roll/${addSampleRoll()}`)} accessibilityRole="button">
                  <Text style={s.sampleBtnText}>Or try a sample roll first</Text>
                </TouchableOpacity>
              )}
            </View>
          }
        />

        {selecting ? (
          <View style={s.selectBar}>
            {confirmingDelete ? (
              <>
                <Text style={s.selectConfirmText}>{deleteRollsConfirmText(rolls, selected)}</Text>
                <View style={s.selectBarRow}>
                  <TouchableOpacity style={s.selectBtnGhost} onPress={() => setConfirmingDelete(false)}>
                    <Text style={s.selectBtnGhostText}>Keep</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={s.selectBtnDanger} onPress={() => { deleteRolls([...selected]); stopSelecting(); }}>
                    <Text style={s.selectBtnDangerText}>Delete {selected.size}</Text>
                  </TouchableOpacity>
                </View>
              </>
            ) : (
              <View style={s.selectBarRow}>
                <TouchableOpacity
                  onPress={() => {
                    const ids = visible.map((r) => r.id);
                    setSelected(ids.every((id) => selected.has(id)) ? new Set() : new Set(ids));
                  }}
                  hitSlop={8}
                >
                  <Text style={s.selectToggle}>{visible.length > 0 && visible.every((r) => selected.has(r.id)) ? "Clear" : "Select all"}</Text>
                </TouchableOpacity>
                <Text style={s.selectCount}>{selected.size} selected</Text>
                <TouchableOpacity
                  style={[s.selectBtnDanger, selected.size === 0 && s.selectBtnDisabled]}
                  onPress={() => setConfirmingDelete(true)}
                  disabled={selected.size === 0}
                >
                  <Text style={s.selectBtnDangerText}>Delete</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        ) : (
          /* FAB */
          <TouchableOpacity style={s.fab} onPress={() => router.push("/roll/new")}>
            <Text style={s.fabText}>+</Text>
          </TouchableOpacity>
        )}
        </>
      )}
    </View>
  );

  if (!wide) return listPane;
  return (
    <View style={s.split}>
      {listPane}
      <View style={s.detailPane}>
        {mode === "projects" ? (
          <View style={s.center}>
            <Text style={s.emptyText}>Open a project to see its frames.</Text>
          </View>
        ) : openRollId ? (
          // key: a fresh roll page (scroll, selection, open editors) for each roll
          <RollDetail
            key={`${openRollId}:${openFrameId ?? ""}`}
            rollId={openRollId}
            initialFrameId={openFrameId ?? undefined}
            embedded
            onDeleted={() => { setChosenRollId(null); setOpenFrameId(null); }}
          />
        ) : (
          <View style={s.center}>
            <Text style={s.emptyText}>{rolls.length > 0 ? "No rolls match your search." : "Load your first roll with +."}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const s = themedStyles(() => ({
  container: { flex: 1, backgroundColor: COLORS.bg },
  listDivider: { height: 1, backgroundColor: COLORS.border, marginTop: 12 },
  modeRow: {
    flexDirection: "row", marginHorizontal: 12, marginTop: 12, borderWidth: 1, borderColor: COLORS.border,
    borderRadius: RADIUS.md, overflow: "hidden",
  },
  modeBtn: { flex: 1, paddingVertical: 8, alignItems: "center" },
  modeBtnOn: { backgroundColor: COLORS.amberDim },
  modeText: { fontFamily: FONTS.sans, fontSize: 14, color: COLORS.textSecondary },
  modeTextOn: { color: COLORS.textPrimary, fontFamily: FONTS.sansBold },
  split: { flex: 1, flexDirection: "row", backgroundColor: COLORS.bg },
  // Overrides container's flex: 1, which on the web also sets a 0 basis that would win over the width.
  listPane: { flexGrow: 0, flexShrink: 0, flexBasis: ROLL_LIST_WIDTH, width: ROLL_LIST_WIDTH, borderRightWidth: 1, borderRightColor: COLORS.borderSubtle },
  detailPane: { flex: 1, minWidth: 0 },
  cardOpen: { borderWidth: 1, borderColor: COLORS.amber },
  realtimeWarning: { paddingHorizontal: 16, paddingVertical: 10, backgroundColor: COLORS.bgElevated, borderBottomWidth: 1, borderColor: COLORS.amber },
  realtimeWarningText: { color: COLORS.amberLight, fontSize: 12, fontFamily: FONTS.sans, lineHeight: 18 },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: COLORS.bg },
  statsRow: {
    flexDirection: "row",
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 12,
    flexWrap: "wrap",
  },
  stat: {},
  statNum: { fontSize: 18, color: COLORS.amber, fontFamily: FONTS.monoBold },
  statLabel: { fontSize: 12, color: COLORS.textMuted, letterSpacing: 0.5, textTransform: "uppercase", fontFamily: FONTS.mono },
  searchRow: { flexDirection: "row", gap: 8, padding: 12, paddingBottom: 0 },
  searchInput: { borderRadius: RADIUS.md,
    flex: 1, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bgCard,
    color: COLORS.textPrimary, paddingHorizontal: 12, paddingVertical: 8,
    minWidth: 0, minHeight: 44, fontSize: 16, fontFamily: FONTS.sans,
  },
  filterBtn: { borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 12, justifyContent: "center" },
  filterBtnOn: { borderColor: COLORS.amber },
  filterBtnText: { fontSize: 14, color: COLORS.textSecondary, fontFamily: FONTS.sansBold },
  filterPanel: { padding: 12, paddingBottom: 0 },
  clearText: { fontSize: 14, color: COLORS.amberLight, fontFamily: FONTS.sans, letterSpacing: 1 },
  list: { padding: 16, paddingBottom: 100 },
  selectRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 16, paddingTop: 10 },
  selectHint: { fontFamily: FONTS.sans, fontSize: 13, color: COLORS.textMuted },
  selectToggle: { fontFamily: FONTS.mono, fontSize: 13, color: COLORS.amberLight, letterSpacing: 1, textTransform: "uppercase" },
  listSelecting: { paddingBottom: 190 },
  cardSelected: { backgroundColor: COLORS.dangerBg },
  cardSelecting: { paddingLeft: 48 },
  checkbox: {
    position: "absolute", left: 14, top: "50%", marginTop: -11, zIndex: 2, width: 22, height: 22, borderRadius: 4,
    borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, alignItems: "center", justifyContent: "center",
  },
  checkboxOn: { borderColor: COLORS.dangerLight, backgroundColor: COLORS.danger },
  checkboxMark: { fontSize: 14, color: COLORS.textPrimary },
  selectBar: {
    position: "absolute", left: 0, right: 0, bottom: 0, gap: 10,
    backgroundColor: COLORS.bgElevated, borderTopWidth: 1, borderTopColor: COLORS.border,
    paddingHorizontal: 16, paddingTop: 12, paddingBottom: 20,
  },
  selectBarRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  selectCount: { flex: 1, textAlign: "center", fontSize: 13, color: COLORS.textSecondary, fontFamily: FONTS.sans },
  selectConfirmText: { fontSize: 14, color: COLORS.dangerLight, fontFamily: FONTS.sans, lineHeight: 20 },
  selectBtnDanger: { borderRadius: RADIUS.md, backgroundColor: COLORS.danger, borderWidth: 1, borderColor: COLORS.dangerLight, paddingVertical: 10, paddingHorizontal: 18 },
  selectBtnDangerText: { fontSize: 14, color: COLORS.textPrimary, fontFamily: FONTS.sansBold },
  selectBtnDisabled: { opacity: 0.4 },
  selectBtnGhost: { borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, paddingVertical: 10, paddingHorizontal: 18 },
  selectBtnGhostText: { fontSize: 14, color: COLORS.textSecondary, fontFamily: FONTS.sansBold },
  sectionHeading: { fontSize: 16, color: COLORS.amberLight, fontFamily: FONTS.sans, marginBottom: 12, marginTop: 6 },
  card: { borderRadius: RADIUS.lg,
    backgroundColor: COLORS.bgCard,
    marginBottom: 12,
    padding: 14,
  },
  cardHeader: { flexDirection: "row", justifyContent: "space-between", marginBottom: 10, gap: 12 },
  thumb: { width: 84, height: 56, borderRadius: RADIUS.sm, backgroundColor: COLORS.bgElevated },
  coverEmpty: { alignItems: "center", justifyContent: "center", borderWidth: 1, borderStyle: "dashed", borderColor: COLORS.border, padding: 4 },
  coverEmptyText: { fontFamily: FONTS.mono, fontSize: 10, color: COLORS.textMuted, textAlign: "center" },
  stripRow: { flexDirection: "row", gap: 2, height: 128, marginBottom: 12, borderRadius: RADIUS.sm, overflow: "hidden" },
  stripCover: { flex: 2, height: 128, backgroundColor: COLORS.bgElevated },
  stripSide: { flex: 1, gap: 2 },
  stripRowEmpty: { height: 48 },
  stripCoverEmpty: { flex: 1, height: 48 },
  stripFrame: { flex: 1, width: "100%", backgroundColor: COLORS.bgElevated },
  cardLeft: { flex: 1, paddingRight: 8 },
  cardRight: { alignItems: "flex-end" },
  rollName: { fontSize: 18, color: COLORS.textPrimary, marginBottom: 2, fontFamily: FONTS.sansBold },
  filmName: { fontSize: 14, color: COLORS.textSecondary, fontFamily: FONTS.sans },
  meta: { fontSize: 14, color: COLORS.textMuted, marginTop: 2, fontFamily: FONTS.sans },
  shotCount: { fontSize: 22, color: COLORS.amber, fontFamily: FONTS.monoBold },
  shotLabel: { fontSize: 12, color: COLORS.textMuted, letterSpacing: 0.5, fontFamily: FONTS.sans },
  cardFooter: { flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  badge: { borderRadius: RADIUS.sm, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 2 },
  badgeText: { fontSize: 12, letterSpacing: 0.5, textTransform: "uppercase", fontFamily: FONTS.mono },
  date: { fontSize: 12, color: COLORS.textMuted, fontFamily: FONTS.mono },
  publicBadge: { borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.amber, paddingHorizontal: 6, paddingVertical: 2 },
  publicBadgeText: { fontSize: 12, color: COLORS.amberLight, fontFamily: FONTS.sans, letterSpacing: 0.5 },
  progressBg: { height: 2, backgroundColor: COLORS.bgElevated },
  progressFill: { height: "100%", backgroundColor: COLORS.amber },
  empty: { alignItems: "center", paddingTop: 80 },
  emptyIcon: { fontSize: 48, marginBottom: 16 },
  sampleBtn: { marginTop: 16, minHeight: 44, paddingHorizontal: 16, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, alignItems: "center", justifyContent: "center" },
  sampleBtnText: { fontFamily: FONTS.sans, fontSize: 14, color: COLORS.amberLight },
  sampleBadge: { fontFamily: FONTS.mono, fontSize: 10, letterSpacing: 1, color: COLORS.textMuted, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, paddingHorizontal: 5, paddingVertical: 1 },
  emptyText: { fontSize: 14, color: COLORS.textMuted, textAlign: "center", lineHeight: 20, fontFamily: FONTS.sans, letterSpacing: 1 },
  fab: {
    position: "absolute",
    bottom: 24,
    right: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.amber,
    alignItems: "center",
    justifyContent: "center",
    elevation: 6,
    shadowColor: COLORS.amber,
    shadowOpacity: 0.5,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  fabText: { fontSize: 28, color: COLORS.bg, fontWeight: "bold", lineHeight: 32 },
}));
