import { useState, useEffect } from "react";
import { View, Text, FlatList, TouchableOpacity, Modal, ActivityIndicator, Platform } from "react-native";
import { useRouter } from "expo-router";
import * as Location from "expo-location";
import { useFilmLogStore } from "@/store";
import { COLORS, MAX_STARS, SOCIAL_ENABLED, statusActionLabel, FONTS, RADIUS } from "@/constants";
import { nextStatusOptions } from "@/utils/rollStatus";
import { HelpButton, HelpText } from "@/components/HelpHint";
import { HELP } from "@/utils/help";
import { uid, todayISO, formatDate, rollProgress, statusColors } from "@/utils";
import { Shot, RollStatus } from "@/types";
import LabDropoffModal, { DropoffInput } from "@/components/LabDropoffModal";
import DevelopedModal, { DevelopedDetails } from "@/components/DevelopedModal";
import { batchForRoll } from "@/utils/chemistry";
import { verifyScans } from "@/services/supabase";
import { displayStoredTemperature } from "@/utils/units";
import { backOrReplace } from "@/utils/navigation";
import { formatExpiry, ratingSummary } from "@/utils/expiredFilm";
import { deleteConfirmText, pruneSelection, toggleSelected } from "@/utils/frameSelection";
import { ScanThumb } from "@/components/ScanThumb";
import { ScanViewer } from "@/components/ScanViewer";
import { ShareSheet } from "@/components/ShareSheet";
import { afterModalCloses } from "@/utils/afterModalCloses";
import type { FrameHit } from "@/utils/frameSearch";
import { frameLensId, frameLensOverride, lensName } from "@/utils/lens";
import { orderFrames } from "@/utils/frameSearch";
import { contactSheetColumns } from "@/utils/layout";
import { colorScheme, themedStyles } from "@/theme/themedStyles";
import { FilmStripModal } from "@/components/roll/FilmStripModal";
import { RollMapModal } from "@/components/roll/RollMapModal";
import { LogFrameModal } from "@/components/roll/LogFrameModal";
import { EditRollModal } from "@/components/roll/EditRollModal";
import { EditShotModal } from "@/components/roll/EditShotModal";

export interface RollDetailProps {
  rollId: string;
  /** Shown beside the roll list on a wide window, not as its own screen. */
  embedded?: boolean;
  /** Called after the roll is deleted; defaults to going back to the Rolls tab. */
  onDeleted?: () => void;
  /** Open this frame's editor straight away (from frame search). */
  initialFrameId?: string;
}

/** A roll's page: details, status, development, scans and frames. */
export function RollDetail({ rollId: id, embedded = false, onDeleted, initialFrameId }: RollDetailProps) {
  const router = useRouter();
  const { rolls, cameras, lenses, filmStocks, dropoffs, batches, chemSets, updateRoll, deleteRoll, addShot, deleteShots, addDropoff, updateDropoff, temperatureUnit, removeSampleRolls } = useFilmLogStore();

  const [dropoffOpen, setDropoffOpen] = useState(false);
  const [developedOpen, setDevelopedOpen] = useState(false);
  const [backupCheck, setBackupCheck] = useState<
    { running: boolean; done: number; total: number; failed: number | null; error?: string }
  >({ running: false, done: 0, total: 0, failed: null });
  const [logOpen, setLogOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [filmStripOpen, setFilmStripOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [editingShotId, setEditingShotId] = useState<string | null>(initialFrameId ?? null);
  const [quickLogging, setQuickLogging] = useState(false);
  const [statusHelpOpen, setStatusHelpOpen] = useState(false);
  const [lightboxShotId, setLightboxShotId] = useState<string | null>(null);
  // Frames being shared (Share scans, or the share button in the photo viewer).
  const [sharing, setSharing] = useState<FrameHit[] | null>(null);
  // Selecting frames to delete several at once
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [confirmingBulkDelete, setConfirmingBulkDelete] = useState(false);
  // Display order only; numbering, the editor's next/previous and lens carry-over follow frame number.
  const [frameOrder, setFrameOrder] = useState<"number" | "best">("number");
  // Beside the roll list, frames show as a contact sheet sized to the pane.
  const [paneWidth, setPaneWidth] = useState(0);
  const sheetGap = 12;
  const sheetCols = embedded && paneWidth > 0 ? contactSheetColumns(paneWidth - 32) : 1;
  const tileWidth = sheetCols > 1 ? (paneWidth - 32 - sheetGap * (sheetCols - 1)) / sheetCols : 0;

  const roll = rolls.find((r) => r.id === id);

  // Frames can disappear underneath a selection (sync from another device); drop them.
  useEffect(() => {
    if (!roll || selected.size === 0) return;
    const pruned = pruneSelection(selected, roll);
    if (pruned.size !== selected.size) setSelected(pruned);
  }, [roll, selected]);

  // Supabase returns nested shots in no fixed order, so always show frames by number.
  const shotsForNav = [...(roll?.shots ?? [])].sort((a, b) => a.frame - b.frame);
  const scannedShots = shotsForNav.filter((s) => s.scanUri);

  useEffect(() => {
    if (Platform.OS !== "web" || !lightboxShotId) return;
    const d = (globalThis as unknown as { document?: Document }).document;
    if (!d) return;
    const handler = (e: KeyboardEvent) => {
      const idx = scannedShots.findIndex((s) => s.id === lightboxShotId);
      if (e.key === "ArrowRight" && idx < scannedShots.length - 1) setLightboxShotId(scannedShots[idx + 1].id);
      if (e.key === "ArrowLeft" && idx > 0) setLightboxShotId(scannedShots[idx - 1].id);
      if (e.key === "Escape") setLightboxShotId(null);
    };
    d.addEventListener("keydown", handler);
    return () => d.removeEventListener("keydown", handler);
  }, [lightboxShotId, scannedShots]);

  // Arrow key navigation between frames when EditShotModal is open (web only)
  useEffect(() => {
    if (Platform.OS !== "web" || !editingShotId || !!lightboxShotId) return;
    const d = (globalThis as unknown as { document?: Document }).document;
    if (!d) return;
    const handler = (e: KeyboardEvent) => {
      const tag = ((d as Document).activeElement as HTMLElement)?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      const sorted = [...shotsForNav].sort((a, b) => a.frame - b.frame);
      const idx = sorted.findIndex((s) => s.id === editingShotId);
      if (e.key === "ArrowRight" && idx < sorted.length - 1) setEditingShotId(sorted[idx + 1].id);
      else if (e.key === "ArrowLeft" && idx > 0) setEditingShotId(sorted[idx - 1].id);
    };
    d.addEventListener("keydown", handler);
    return () => d.removeEventListener("keydown", handler);
  }, [editingShotId, lightboxShotId, shotsForNav]);

  if (!roll) {
    return (
      <View style={s.center}>
        <Text style={s.notFound}>Roll not found.</Text>
      </View>
    );
  }

  const camera = cameras.find((c) => c.id === roll.cameraId);
  const film = filmStocks.find((f) => f.id === roll.filmStockId);
  const { bg, fg } = statusColors(roll.status);
  const progress = rollProgress(roll.shots.length, roll.frameCount);

  const lbIdx = lightboxShotId ? scannedShots.findIndex((s) => s.id === lightboxShotId) : -1;

  const dropoff = roll.labDropoffId ? dropoffs.find((d) => d.id === roll.labDropoffId) : undefined;
  const rollBatch = batchForRoll(batches, roll.id);
  const rollBatchSet = rollBatch ? chemSets.find((c) => c.id === rollBatch.chemicalSetId) : undefined;
  const devRows = ([
    ["Developed", roll.developedAt ? formatDate(roll.developedAt) : null],
    ["Developer", roll.developer],
    ["Dilution", roll.dilution],
    ["Time", roll.devTime],
    ["Temperature", roll.devTemp ? displayStoredTemperature(roll.devTemp, temperatureUnit) ?? roll.devTemp : null],
    ["Push / pull", roll.pushPull ? `${roll.pushPull} stop${Math.abs(parseFloat(roll.pushPull)) === 1 ? "" : "s"}` : null],
    ["Fixer", roll.fixer],
    ["Wetting agent", roll.photoFlo == null ? null : roll.photoFlo ? "Yes" : "No"],
  ] as [string, string | null | undefined][]).filter((r): r is [string, string] => !!r[1]);
  // Once we know what the lab is doing, only the step that follows is offered.
  const nextStatuses = nextStatusOptions(roll.status, dropoff);
  const previousLabs = Array.from(new Set(dropoffs.map((d) => d.labName)));

  async function handleQuickLog() {
    setQuickLogging(true);
    let location: Shot["location"] | undefined;
    try {
      const { status } = useFilmLogStore.getState().autoLocation ? await Location.getForegroundPermissionsAsync() : { status: "off" };
      if (status === "granted") {
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        location = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
      }
    } catch {}
    // A mid-roll lens swap carries on from the last frame logged.
    const last = shotsForNav[shotsForNav.length - 1];
    const lensId = last ? frameLensOverride(frameLensId(last, roll!), roll!) : undefined;
    addShot(roll!.id, { id: uid(), frame: roll!.shots.length + 1, location, lensId });
    setQuickLogging(false);
  }

  async function runBackupCheck() {
    const paths = scannedShots.map((s) => s.scanUri!);
    if (paths.length === 0) return;
    setBackupCheck({ running: true, done: 0, total: paths.length, failed: null });
    try {
      const failed = await verifyScans(paths, (done, total) =>
        setBackupCheck((c) => ({ ...c, done, total }))
      );
      setBackupCheck({ running: false, done: paths.length, total: paths.length, failed: failed.length });
      if (failed.length === 0) {
        const now = new Date().toISOString();
        updateRoll({ ...roll!, backedUpAt: now, backedUpCount: paths.length, updatedAt: now });
      }
    } catch (e) {
      setBackupCheck({ running: false, done: 0, total: paths.length, failed: null, error: "Couldn't reach cloud storage. Check your connection and try again." });
    }
  }

  const backedUp =
    !!roll.backedUpAt && roll.backedUpCount === scannedShots.length && scannedShots.length > 0;

  function advanceStatus(next: RollStatus) {
    if (next === "In Lab") {
      setDropoffOpen(true);
      return;
    }
    // Developed at home outside a batch: ask how, so the roll keeps its development record.
    if (roll!.status === "In Development" && next === "In Scanning" && !rollBatch) {
      setDevelopedOpen(true);
      return;
    }
    if (roll!.status === "In Lab" && dropoff && !dropoff.pickedUpAt) {
      // A shared drop-off is only "picked up" once its last roll leaves the lab.
      const othersAtLab = rolls.some(
        (r) => r.id !== roll!.id && r.labDropoffId === dropoff.id && r.status === "In Lab"
      );
      if (!othersAtLab) updateDropoff({ ...dropoff, pickedUpAt: todayISO(), updatedAt: new Date().toISOString() });
    }
    updateRoll({ ...roll!, status: next, updatedAt: new Date().toISOString() });
  }

  function handleDeveloped(details: DevelopedDetails) {
    updateRoll({ ...roll!, ...details, status: "In Scanning", updatedAt: new Date().toISOString() });
    setDevelopedOpen(false);
  }

  function handleReuseDropoff(dropoffId: string) {
    const existing = dropoffs.find((d) => d.id === dropoffId);
    if (!existing) return;
    updateRoll({
      ...roll!, status: "In Lab", labDropoffId: existing.id,
      labAt: existing.droppedOffAt, updatedAt: new Date().toISOString(),
    });
    setDropoffOpen(false);
  }

  function handleDropoff(input: DropoffInput) {
    const now = new Date().toISOString();
    const dropoffId = uid();
    addDropoff({ id: dropoffId, ...input, createdAt: now, updatedAt: now });
    updateRoll({ ...roll!, status: "In Lab", labDropoffId: dropoffId, labAt: input.droppedOffAt, updatedAt: now });
    setDropoffOpen(false);
  }

  function stopSelecting() {
    setSelecting(false);
    setSelected(new Set());
    setConfirmingBulkDelete(false);
  }

  function toggleFrame(shotId: string) {
    setConfirmingBulkDelete(false);
    setSelected((cur) => toggleSelected(cur, shotId));
  }

  function deleteSelectedFrames() {
    deleteShots(roll!.id, [...selected]);
    stopSelecting();
  }

  function confirmDelete() {
    const rollId = roll!.id;
    deleteRoll(rollId);
    if (onDeleted) onDeleted();
    else backOrReplace(router, "/(tabs)");
  }

  const renderTile = ({ item }: { item: Shot }) => {
    const isSelected = selected.has(item.id);
    const exposure = [item.shutter, item.aperture].filter(Boolean).join(" · ");
    const place = lensName(lenses, item.lensId) || item.locationLabel || item.subject || item.lighting;
    return (
      <TouchableOpacity
        style={[s.tile, { width: tileWidth }]}
        onPress={() => (selecting ? toggleFrame(item.id) : setEditingShotId(item.id))}
        activeOpacity={0.7}
        accessibilityRole={selecting ? "checkbox" : "button"}
        accessibilityState={selecting ? { checked: isSelected } : undefined}
        accessibilityLabel={`Frame ${item.frame}`}
      >
        <View style={[s.tileImage, isSelected && s.tileImageSelected]}>
          {item.scanUri
            ? <ScanThumb path={item.scanUri} style={s.tileImageFill} resizeMode="cover" />
            : <Text style={s.shotThumbNum}>{String(item.frame).padStart(2, "0")}</Text>}
          <Text style={s.tileNum}>{String(item.frame).padStart(2, "0")}</Text>
          {selecting && (
            <View style={[s.checkbox, s.tileCheck, isSelected && s.checkboxOn]}>
              {isSelected && <Text style={s.checkboxMark}>✓</Text>}
            </View>
          )}
        </View>
        <Text style={[s.tileExposure, !exposure && s.tileMissing]} numberOfLines={1}>{exposure || "no exposure"}</Text>
        {!!place && <Text style={s.tilePlace} numberOfLines={1}>{place}</Text>}
        {!!item.rating && <Text style={s.tileStars}>{"★".repeat(item.rating)}{"☆".repeat(MAX_STARS - item.rating)}</Text>}
      </TouchableOpacity>
    );
  };

  const renderShot = ({ item }: { item: Shot }) => {
    const isSelected = selected.has(item.id);
    return (
    <TouchableOpacity
      style={[s.shotRow, isSelected && s.shotRowSelected]}
      onPress={() => (selecting ? toggleFrame(item.id) : setEditingShotId(item.id))}
      activeOpacity={0.6}
      accessibilityRole={selecting ? "checkbox" : "button"}
      accessibilityState={selecting ? { checked: isSelected } : undefined}
      accessibilityLabel={selecting ? `Frame ${item.frame}` : undefined}
    >
      {selecting && (
        <View style={[s.checkbox, isSelected && s.checkboxOn]}>
          {isSelected && <Text style={s.checkboxMark}>✓</Text>}
        </View>
      )}
      {/* Left: scan thumbnail (taps open lightbox) or frame-number placeholder */}
      {item.scanUri ? (
        <TouchableOpacity
          onPress={(e) => { e.stopPropagation?.(); if (selecting) toggleFrame(item.id); else setLightboxShotId(item.id); }}
          activeOpacity={0.8}
        >
          <ScanThumb path={item.scanUri} style={s.shotThumb} />
          <View style={s.shotThumbZoomHint}>
            <Text style={s.shotThumbZoomIcon}>⊕</Text>
          </View>
        </TouchableOpacity>
      ) : (
        <View style={s.shotThumbEmpty}>
          <Text style={s.shotThumbNum}>{String(item.frame).padStart(2, "0")}</Text>
        </View>
      )}

      {/* Right: metadata fields */}
      <View style={s.shotFields}>
        <View style={s.shotFieldsTop}>
          {item.scanUri && (
            <Text style={s.shotFrameTag}>{String(item.frame).padStart(2, "0")}</Text>
          )}
          {(item.shutter || item.aperture) && (
            <Text style={s.shotExposure}>
              {[item.shutter, item.aperture].filter(Boolean).join("   ·   ")}
            </Text>
          )}
        </View>
        {item.lighting && <Text style={s.shotLighting}>{item.lighting}</Text>}
        {item.subject && <Text style={s.shotSubject}>{item.subject}</Text>}
        {item.notes && <Text style={s.shotNotes}>{item.notes}</Text>}
        {(item.locationLabel || item.location) && (
          <Text style={s.shotPin}>
            📍 {item.locationLabel || `${item.location!.latitude.toFixed(4)}, ${item.location!.longitude.toFixed(4)}`}
          </Text>
        )}
        {(item.flash !== undefined || item.filter || item.weather || item.timestamp || !!lensName(lenses, item.lensId)) && (
          <Text style={s.shotMeta}>
            {[
              // Only a lens swap is shown here; the roll's own lens is in the header.
              lensName(lenses, item.lensId),
              item.flash === true ? "Flash On" : item.flash === false ? "Flash Off" : null,
              item.filter,
              item.weather,
              item.timestamp,
            ].filter(Boolean).join("  ·  ")}
          </Text>
        )}
        {!!item.rating && (
          <Text style={s.shotStars}>
            {"★".repeat(item.rating)}{"☆".repeat(MAX_STARS - item.rating)}
          </Text>
        )}
        {item.tags && item.tags.length > 0 && (
          <Text style={s.shotTags}>{item.tags.map((t) => `#${t}`).join("  ")}</Text>
        )}
      </View>

      {!selecting && <Text style={s.shotEditHint}>›</Text>}
    </TouchableOpacity>
    );
  };

  return (
    <View style={s.container} onLayout={(e) => setPaneWidth(e.nativeEvent.layout.width)}>
      <FlatList
        // FlatList can't change its column count in place, so a new count remounts it.
        key={sheetCols > 1 ? `sheet-${sheetCols}` : "list"}
        data={orderFrames(shotsForNav, frameOrder)}
        keyExtractor={(sh) => sh.id}
        renderItem={sheetCols > 1 ? renderTile : renderShot}
        numColumns={sheetCols}
        columnWrapperStyle={sheetCols > 1 ? s.sheetRow : undefined}
        extraData={[selecting, selected, sheetCols, tileWidth]}
        contentContainerStyle={[s.list, selecting && s.listSelecting]}
        ListHeaderComponent={
          <>
            {roll.sample && (
              <View style={s.sampleBanner}>
                <Text style={s.sampleText}>
                  This is a sample roll to try things on. Changes stay on this device and it's never synced.
                </Text>
                <TouchableOpacity
                  onPress={() => { onDeleted?.(); removeSampleRolls(); if (!embedded) backOrReplace(router, "/(tabs)"); }}
                  style={s.sampleRemove}
                  accessibilityRole="button"
                >
                  <Text style={s.sampleRemoveText}>Remove sample</Text>
                </TouchableOpacity>
              </View>
            )}
            {/* Roll card */}
            <View style={s.card}>
              <View style={s.cardTop}>
                <View style={s.cardLeft}>
                  <Text style={s.rollName}>{roll.name?.trim() || film?.name || roll.filmStockId}</Text>
                  {!!roll.name?.trim() && <Text style={s.filmName}>{film?.name ?? roll.filmStockId}</Text>}
                  <Text style={s.meta}>
                    {camera?.name ?? roll.cameraId}{lensName(lenses, roll.lensId) ? ` · ${lensName(lenses, roll.lensId)}` : ""} · ISO {roll.iso}
                    {ratingSummary(roll, film?.iso)}
                  </Text>
                  {roll.expiresAt && (
                    <Text style={s.meta}>Film {roll.expiresAt < roll.loadedAt ? "expired" : "expires"} {formatExpiry(roll.expiresAt)}</Text>
                  )}
                  <Text style={s.meta}>Loaded {formatDate(roll.loadedAt)}</Text>
                  {roll.locationLabel && <Text style={s.rollLocation}>📍 {roll.locationLabel}</Text>}
                </View>
                <View style={s.cardRight}>
                  <Text style={s.shotCount}>{roll.shots.length}</Text>
                  <Text style={s.shotCountLabel}>/ {roll.frameCount}</Text>
                </View>
              </View>

              {/* Progress bar */}
              <View style={s.progressBg}>
                <View style={[s.progressFill, { width: `${progress * 100}%` as any }]} />
              </View>

              {/* Status badge + advance + visibility */}
              <View style={s.statusRow}>
                <View style={[s.badge, { backgroundColor: bg, borderColor: fg }]}>
                  <Text style={[s.badgeText, { color: fg }]}>{roll.status}</Text>
                </View>
                {SOCIAL_ENABLED ? (
                  <View style={[s.badge, { backgroundColor: COLORS.bgCard, borderColor: COLORS.border }]}>
                    <Text style={[s.badgeText, { color: roll.isPublic ? COLORS.amber : COLORS.textDim }]}>
                      {roll.isPublic ? "🔓 Public" : "🔒 Private"}
                    </Text>
                  </View>
                ) : (
                  <HelpButton open={statusHelpOpen} onPress={() => setStatusHelpOpen((o) => !o)} label="roll statuses" />
                )}
              </View>
              {statusHelpOpen && <HelpText>{HELP.statuses}</HelpText>}
              {nextStatuses.length > 0 && (
                <View style={s.statusActions}>
                  {nextStatuses.map((next) => (
                    <TouchableOpacity key={next} style={s.advanceBtn} onPress={() => advanceStatus(next)}>
                      <Text style={s.advanceText}>→ {statusActionLabel(roll.status, next)}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {devRows.length > 0 && (
                <View style={s.devPanel}>
                  <Text style={s.devTitle}>Development</Text>
                  {devRows.map(([label, value]) => (
                    <View key={label} style={s.devRow}>
                      <Text style={s.devLabel}>{label}</Text>
                      <Text style={s.devValue}>{value}</Text>
                    </View>
                  ))}
                </View>
              )}

              {rollBatch && (
                <TouchableOpacity style={s.dropoffCard} onPress={() => router.push("/develop")}>
                  <Text style={s.dropoffTitle}>Developed in a batch ›</Text>
                  <Text style={s.dropoffLine}>
                    {formatDate(rollBatch.developedAt)} · {rollBatchSet?.name ?? "Deleted chemical set"} · {rollBatch.rollIds.length} roll{rollBatch.rollIds.length === 1 ? "" : "s"}
                  </Text>
                </TouchableOpacity>
              )}

              {dropoff && (
                <View style={s.dropoffCard}>
                  <Text style={s.dropoffTitle}>{dropoff.labName}</Text>
                  <Text style={s.dropoffLine}>
                    Dropped off {formatDate(dropoff.droppedOffAt)}
                    {dropoff.expectedPickupAt && !dropoff.pickedUpAt ? ` · pickup ${formatDate(dropoff.expectedPickupAt)}` : ""}
                    {dropoff.pickedUpAt ? ` · picked up ${formatDate(dropoff.pickedUpAt)}` : ""}
                  </Text>
                  <Text style={s.dropoffLine}>
                    {[dropoff.labDevelops && "develops", dropoff.labScans && "scans"].filter(Boolean).join(" + ")}
                    {dropoff.cost != null ? ` · $${dropoff.cost.toFixed(2)}` : ""}
                  </Text>
                </View>
              )}

              {/* Edit / Delete */}
              <View style={s.actionRow}>
                {confirmingDelete ? (
                  <>
                    <Text style={s.confirmText}>Delete this roll?</Text>
                    <TouchableOpacity style={s.actionBtn} onPress={confirmDelete}>
                      <Text style={s.actionDelete}>Yes</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={s.actionBtn} onPress={() => setConfirmingDelete(false)}>
                      <Text style={s.actionEdit}>No</Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <>
                    <TouchableOpacity style={s.actionBtn} onPress={() => setEditOpen(true)}>
                      <Text style={s.actionEdit}>Edit Roll</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={s.actionBtn} onPress={() => setConfirmingDelete(true)}>
                      <Text style={s.actionDelete}>Delete</Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>
            </View>

            {/* Import Scans for developed and archived rolls */}
            {(roll.status === "In Scanning" || roll.status === "Archived") && !roll.sample && (
              <TouchableOpacity
                style={s.importBtn}
                onPress={() => router.push(`/roll/import?id=${roll.id}`)}
              >
                <Text style={s.importBtnText}>Import Scans</Text>
              </TouchableOpacity>
            )}

            {scannedShots.length > 0 && (
              <TouchableOpacity
                style={s.importBtn}
                onPress={() => setSharing(scannedShots.map((shot) => ({ roll, shot })))}
                accessibilityRole="button"
              >
                <Text style={s.importBtnText}>Share Scans</Text>
              </TouchableOpacity>
            )}

            {/* Scan backup check */}
            {scannedShots.length > 0 && (
              <View style={s.backupCard}>
                {backedUp && backupCheck.failed === null && !backupCheck.running ? (
                  <>
                    <Text style={s.backupOk}>✓ Backed up</Text>
                    <Text style={s.backupLine}>
                      Cloud storage responded for {scannedShots.length} attached scans
                      {roll.backedUpAt ? ` (checked ${formatDate(roll.backedUpAt)})` : ""}. Before deleting originals, export the scans and open the downloaded files to verify them.
                    </Text>
                  </>
                ) : backupCheck.failed !== null && backupCheck.failed > 0 ? (
                  <Text style={s.backupBad}>
                    {backupCheck.failed} of {backupCheck.total} scans couldn't be fetched back. Keep your local copies, re-import those frames, and check again.
                  </Text>
                ) : backupCheck.error ? (
                  <Text style={s.backupBad}>{backupCheck.error}</Text>
                ) : (
                  <Text style={s.backupLine}>
                    {backupCheck.running
                      ? `Checking ${backupCheck.done} / ${backupCheck.total}…`
                      : `${scannedShots.length} of ${roll.shots.length} frames have scans. Check they're backed up before deleting local copies.`}
                  </Text>
                )}
                <TouchableOpacity onPress={runBackupCheck} disabled={backupCheck.running}>
                  <Text style={s.backupBtn}>{backupCheck.running ? "Checking…" : backedUp ? "Check again" : "Check backup"}</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Film Strip / Map — available whenever there are logged shots */}
            {roll.shots.length > 0 && (
              <View style={s.rollActions}>
                <TouchableOpacity style={s.rollActionBtn} onPress={() => setFilmStripOpen(true)}>
                  <Text style={s.rollActionText}>Film Strip</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.rollActionBtn} onPress={() => setMapOpen(true)}>
                  <Text style={s.rollActionText}>Shot Map</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Shots header */}
            <View style={s.framesHeader}>
              <Text style={s.framesTitle}>Frames</Text>
              {roll.shots.length > 0 && (
                <View style={s.framesActions}>
                  {roll.shots.some((sh) => sh.rating) && (
                    <TouchableOpacity
                      onPress={() => setFrameOrder((o) => (o === "number" ? "best" : "number"))}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={frameOrder === "best" ? "Show frames in number order" : "Show best-rated frames first"}
                    >
                      <Text style={s.selectToggle}>{frameOrder === "best" ? "★ Best first" : "# In order"}</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity onPress={() => (selecting ? stopSelecting() : setSelecting(true))} hitSlop={8}>
                    <Text style={s.selectToggle}>{selecting ? "Done" : "Select"}</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
            {selecting && (
              <Text style={s.selectHint}>Tap frames to select them, then delete them below.</Text>
            )}
            {roll.shots.length === 0 && (
              <Text style={s.emptyShots}>
                {roll.status === "Shooting"
                  ? "No frames logged yet. Tap + to log your first shot."
                  : "No frames logged."}
              </Text>
            )}
            {roll.status === "Shooting" && roll.shots.length >= roll.frameCount && (
              <>
                <Text style={s.rollFull}>Roll full — {roll.frameCount} frames logged.</Text>
                <TouchableOpacity
                  style={s.advanceBtn}
                  onPress={() => updateRoll({ ...roll, frameCount: roll.frameCount + 1, updatedAt: new Date().toISOString() })}
                >
                  <Text style={s.advanceText}>+ 1 more frame</Text>
                </TouchableOpacity>
              </>
            )}
          </>
        }
      />

      {/* Bottom bar while selecting frames */}
      {selecting && (
        <View style={s.selectBar}>
          {confirmingBulkDelete ? (
            <>
              <Text style={s.selectConfirmText}>{deleteConfirmText(roll, selected)}</Text>
              <View style={s.selectBarRow}>
                <TouchableOpacity style={s.selectBtnGhost} onPress={() => setConfirmingBulkDelete(false)}>
                  <Text style={s.selectBtnGhostText}>Keep</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.selectBtnDanger} onPress={deleteSelectedFrames}>
                  <Text style={s.selectBtnDangerText}>Delete {selected.size}</Text>
                </TouchableOpacity>
              </View>
            </>
          ) : (
            <View style={s.selectBarRow}>
              <TouchableOpacity
                onPress={() => setSelected(selected.size === roll.shots.length ? new Set() : new Set(roll.shots.map((sh) => sh.id)))}
                hitSlop={8}
              >
                <Text style={s.selectToggle}>{selected.size === roll.shots.length ? "Clear" : "Select all"}</Text>
              </TouchableOpacity>
              <Text style={s.selectCount}>{selected.size} selected</Text>
              <TouchableOpacity
                style={[s.selectBtnDanger, selected.size === 0 && s.selectBtnDisabled]}
                onPress={() => setConfirmingBulkDelete(true)}
                disabled={selected.size === 0}
              >
                <Text style={s.selectBtnDangerText}>Delete</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}

      {/* FABs — quick log (⚡) and full log (+), only while shooting */}
      {!selecting && roll.status === "Shooting" && roll.shots.length < roll.frameCount && (
        <View style={s.fabRow}>
          <TouchableOpacity
            style={s.fabQuick}
            onPress={handleQuickLog}
            disabled={quickLogging}
          >
            {quickLogging
              ? <ActivityIndicator color={COLORS.amber} size="small" />
              : <Text style={s.fabQuickText}>⚡</Text>
            }
          </TouchableOpacity>
          <TouchableOpacity style={s.fab} onPress={() => setLogOpen(true)}>
            <Text style={s.fabText}>+</Text>
          </TouchableOpacity>
        </View>
      )}

      <DevelopedModal
        visible={developedOpen}
        roll={roll}
        boxIso={film?.iso}
        temperatureUnit={temperatureUnit}
        onClose={() => setDevelopedOpen(false)}
        onSave={handleDeveloped}
        onAddToBatch={() => {
          setDevelopedOpen(false);
          router.push({ pathname: "/batch/new", params: { rollId: roll.id } });
        }}
      />

      <LabDropoffModal
        visible={dropoffOpen}
        onClose={() => setDropoffOpen(false)}
        onSubmit={handleDropoff}
        onReuse={handleReuseDropoff}
        previousLabs={previousLabs}
        openDropoffs={dropoffs.filter(
          (d) => !d.pickedUpAt && (roll.status !== "In Development" || d.labScans)
        )}
        lockScans={roll.status === "In Development"}
      />

      {filmStripOpen && (
        <FilmStripModal
          visible={filmStripOpen}
          roll={roll}
          filmStockName={filmStocks.find((f) => f.id === roll.filmStockId)?.name ?? roll.filmStockId}
          onClose={() => setFilmStripOpen(false)}
          onFramePress={(shotId) => { setFilmStripOpen(false); setEditingShotId(shotId); }}
          onShareFrame={(shotId) => {
            const shot = roll.shots.find((x) => x.id === shotId);
            setFilmStripOpen(false);
            if (shot) afterModalCloses(() => setSharing([{ roll, shot }]));
          }}
        />
      )}
      <RollMapModal
        visible={mapOpen}
        shots={roll.shots}
        onClose={() => setMapOpen(false)}
        onMarkerPress={(shotId) => { setMapOpen(false); setEditingShotId(shotId); }}
      />
      <LogFrameModal
        visible={logOpen}
        frameNumber={roll.shots.length + 1}
        rollLensId={roll.lensId}
        cameraId={roll.cameraId}
        lastLensId={shotsForNav.length > 0 ? frameLensId(shotsForNav[shotsForNav.length - 1], roll) : undefined}
        onSave={(shot) => addShot(roll.id, shot)}
        onClose={() => setLogOpen(false)}
      />
      <EditRollModal
        visible={editOpen}
        rollId={roll.id}
        onClose={() => setEditOpen(false)}
      />
      <EditShotModal
        key="edit-shot-modal"
        visible={!!editingShotId}
        shot={roll.shots.find((s) => s.id === editingShotId) ?? null}
        rollId={roll.id}
        rollStatus={roll.status}
        onClose={() => setEditingShotId(null)}
      />

      {/* ── Photo viewer: swipe between scans, tap outside to close ─────────── */}
      <Modal
        visible={!!lightboxShotId}
        transparent
        animationType="fade"
        onRequestClose={() => setLightboxShotId(null)}
      >
        {lbIdx >= 0 && (
          <ScanViewer
            frames={scannedShots.map((sh) => ({
              id: sh.id,
              frame: sh.frame,
              scanUri: sh.scanUri!,
              caption: [sh.subject, [sh.shutter, sh.aperture].filter(Boolean).join(" · "), sh.rating ? "★".repeat(sh.rating) : ""]
                .filter(Boolean).join("  ·  "),
            }))}
            index={lbIdx}
            onIndexChange={(i) => setLightboxShotId(scannedShots[i]?.id ?? null)}
            onClose={() => setLightboxShotId(null)}
            onShare={(i) => {
              const shot = scannedShots[i];
              setLightboxShotId(null);
              if (shot) afterModalCloses(() => setSharing([{ roll, shot }]));
            }}
          />
        )}
      </Modal>

      <ShareSheet
        frames={sharing}
        title={roll.name?.trim() || film?.name || "Roll"}
        onClose={() => setSharing(null)}
      />
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const s = themedStyles(() => ({
  container: { flex: 1, backgroundColor: COLORS.bg },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: COLORS.bg },
  notFound: { color: COLORS.textMuted, fontFamily: FONTS.sans },
  list: { padding: 16, paddingBottom: 100 },
  listSelecting: { paddingBottom: 190 }, // room for the delete bar

  card: { borderRadius: RADIUS.lg,
    backgroundColor: COLORS.bgCard, padding: 16, marginBottom: 12,
  },
  cardTop: { flexDirection: "row", justifyContent: "space-between", marginBottom: 12 },
  cardLeft: { flex: 1, paddingRight: 8 },
  cardRight: { alignItems: "flex-end" },
  sampleBanner: { borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.amberDim, backgroundColor: COLORS.bgCard, padding: 12, marginBottom: 12, gap: 8 },
  sampleText: { fontFamily: FONTS.sans, fontSize: 13, lineHeight: 19, color: COLORS.textSecondary },
  sampleRemove: { alignSelf: "flex-start", minHeight: 36, justifyContent: "center" },
  sampleRemoveText: { fontFamily: FONTS.sansBold, fontSize: 13, color: COLORS.amberLight },
  rollName: { fontSize: 18, color: COLORS.textPrimary, fontFamily: FONTS.sansBold, marginBottom: 4 },
  filmName: { fontSize: 14, color: COLORS.textSecondary, fontFamily: FONTS.sans },
  meta: { fontSize: 14, color: COLORS.textMuted, fontFamily: FONTS.sans, marginTop: 2 },
  rollLocation: { fontSize: 14, color: COLORS.textDim, fontFamily: FONTS.sans, marginTop: 4 },
  shotCount: { fontSize: 28, color: COLORS.amber, fontFamily: FONTS.monoBold },
  shotCountLabel: { fontSize: 13, color: COLORS.textDim, fontFamily: FONTS.sans },

  progressBg: { height: 2, backgroundColor: COLORS.bgElevated, marginBottom: 14 },
  progressFill: { height: "100%", backgroundColor: COLORS.amber },

  statusRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, marginBottom: 12 },
  statusActions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  badge: { borderRadius: RADIUS.sm, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { fontSize: 12, letterSpacing: 0.5, textTransform: "uppercase", fontFamily: FONTS.mono },
  backupCard: { borderRadius: RADIUS.lg, marginTop: 12, marginBottom: 12, backgroundColor: COLORS.bgCard, padding: 12 },
  backupOk: { fontSize: 14, color: COLORS.successLight, fontFamily: FONTS.sans, marginBottom: 4 },
  backupBad: { fontSize: 14, color: COLORS.dangerLight, fontFamily: FONTS.sans, lineHeight: 21 },
  backupLine: { fontSize: 14, color: COLORS.textMuted, fontFamily: FONTS.sans, lineHeight: 21 },
  backupBtn: { marginTop: 10, fontSize: 14, color: COLORS.amberLight, fontFamily: FONTS.mono, letterSpacing: 0.5, textTransform: "uppercase" },
  devPanel: { marginTop: 12, borderTopWidth: 1, borderTopColor: COLORS.borderSubtle, paddingTop: 10 },
  devTitle: { fontSize: 10, color: COLORS.amber, fontFamily: FONTS.mono, letterSpacing: 2, textTransform: "uppercase", marginBottom: 6 },
  devRow: { flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 3 },
  devLabel: { fontSize: 11, color: COLORS.textMuted, fontFamily: FONTS.sans },
  devValue: { flexShrink: 1, textAlign: "right", fontSize: 12, color: COLORS.textPrimary, fontFamily: FONTS.mono },
  dropoffCard: { borderRadius: RADIUS.lg, marginTop: 10, backgroundColor: COLORS.bgCard, padding: 10 },
  dropoffTitle: { fontSize: 15, color: COLORS.textPrimary, fontFamily: FONTS.sans },
  dropoffLine: { fontSize: 14, color: COLORS.textMuted, fontFamily: FONTS.sans, marginTop: 3 },
  advanceBtn: { borderRadius: RADIUS.md, minHeight: 44, maxWidth: "100%", justifyContent: "center", paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1, borderColor: COLORS.amberDim },
  advanceText: { fontSize: 14, color: COLORS.amberLight, fontFamily: FONTS.sans, letterSpacing: 0.5, flexShrink: 1 },

  actionRow: { flexDirection: "row", flexWrap: "wrap", gap: 16, borderTopWidth: 1, borderTopColor: COLORS.borderSubtle, paddingTop: 12 },
  actionBtn: {},
  actionEdit: { fontSize: 14, color: COLORS.amberLight, fontFamily: FONTS.sans },
  actionDelete: { fontSize: 14, color: COLORS.dangerLight, fontFamily: FONTS.sans },
  confirmText: { fontSize: 14, color: COLORS.textMuted, fontFamily: FONTS.sans, marginRight: 8 },

  importBtn: { borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: COLORS.amberDim,
    paddingVertical: 10, alignItems: "center", marginBottom: 16,
  },
  importBtnText: { fontSize: 14, color: COLORS.amberLight, fontFamily: FONTS.sansBold },
  rollActions: { flexDirection: "row" as const, gap: 8, marginBottom: 16 },
  rollActionBtn: { borderRadius: RADIUS.md,
    flex: 1, borderWidth: 1, borderColor: COLORS.border,
    paddingVertical: 10, alignItems: "center" as const,
  },
  rollActionText: { fontSize: 14, color: COLORS.textSecondary, fontFamily: FONTS.sansBold },
  filmStripBtn: { borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: COLORS.border,
    paddingVertical: 10, alignItems: "center", marginBottom: 16,
  },
  filmStripBtnText: { fontSize: 14, color: COLORS.textMuted, fontFamily: FONTS.sansBold },

  sectionTitle: {
    fontSize: 15, color: COLORS.amberLight, letterSpacing: 1, textTransform: "uppercase",
    fontFamily: FONTS.mono, marginBottom: 12, paddingBottom: 8,
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  emptyShots: { fontSize: 14, color: COLORS.textDim, fontFamily: FONTS.sans, lineHeight: 21 },
  rollFull: { fontSize: 11, color: COLORS.amber, fontFamily: FONTS.sans, marginTop: 8 },
  shotEditHint: { fontSize: 16, color: COLORS.textDim, alignSelf: "center" },

  shotRow: {
    flexDirection: "row", paddingVertical: 10, alignItems: "flex-start",
    borderBottomWidth: 1, borderBottomColor: COLORS.borderSubtle, gap: 12,
  },
  shotRowSelected: { backgroundColor: COLORS.dangerBg },

  // Contact sheet (beside the roll list on wide windows)
  sheetRow: { gap: 12, marginBottom: 16 },
  tile: { gap: 4 },
  tileImage: {
    aspectRatio: 3 / 2, borderRadius: RADIUS.sm, overflow: "hidden",
    backgroundColor: COLORS.bgCard, alignItems: "center", justifyContent: "center",
  },
  tileImageSelected: { borderWidth: 2, borderColor: COLORS.dangerLight },
  tileImageFill: { width: "100%", height: "100%" },
  tileNum: {
    position: "absolute", top: 6, left: 6, paddingHorizontal: 5, borderRadius: 3,
    backgroundColor: COLORS.bg, color: COLORS.amberLight, opacity: 0.92, fontFamily: FONTS.mono, fontSize: 11,
  },
  tileCheck: { position: "absolute", top: 6, right: 6 },
  tileExposure: { fontFamily: FONTS.mono, fontSize: 12, color: COLORS.textPrimary },
  tileMissing: { color: COLORS.textDim },
  tilePlace: { fontFamily: FONTS.sans, fontSize: 12, color: COLORS.textMuted },
  tileStars: { fontSize: 11, color: COLORS.amberLight, letterSpacing: 1 },

  // Selecting frames
  framesHeader: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "baseline",
    marginBottom: 12, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  framesActions: { flexDirection: "row", gap: 18, alignItems: "baseline" },
  framesTitle: { fontSize: 15, color: COLORS.amberLight, letterSpacing: 1, textTransform: "uppercase", fontFamily: FONTS.mono },
  selectToggle: { fontSize: 13, color: COLORS.amberLight, fontFamily: FONTS.mono, letterSpacing: 1, textTransform: "uppercase" },
  selectHint: { fontSize: 12, color: COLORS.textDim, fontFamily: FONTS.sans, marginBottom: 8 },
  checkbox: {
    width: 22, height: 22, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bgCard,
    alignItems: "center", justifyContent: "center", alignSelf: "center",
  },
  checkboxOn: { borderColor: COLORS.dangerLight, backgroundColor: COLORS.danger },
  checkboxMark: { fontSize: 14, color: COLORS.textPrimary, fontWeight: "bold" },
  selectBar: {
    position: "absolute", left: 0, right: 0, bottom: 0,
    backgroundColor: COLORS.bgElevated, borderTopWidth: 1, borderTopColor: COLORS.border,
    paddingHorizontal: 16, paddingTop: 12, paddingBottom: 20, gap: 10,
  },
  selectBarRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  selectCount: { flex: 1, textAlign: "center", fontSize: 13, color: COLORS.textSecondary, fontFamily: FONTS.mono },
  selectConfirmText: { fontSize: 13, color: COLORS.dangerLight, fontFamily: FONTS.sans, lineHeight: 19 },
  selectBtnDanger: { borderRadius: RADIUS.md, backgroundColor: COLORS.danger, borderWidth: 1, borderColor: COLORS.dangerLight, paddingVertical: 10, paddingHorizontal: 18 },
  selectBtnDangerText: { fontSize: 14, color: COLORS.textPrimary, fontFamily: FONTS.sansBold },
  selectBtnDisabled: { opacity: 0.4 },
  selectBtnGhost: { borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, paddingVertical: 10, paddingHorizontal: 18 },
  selectBtnGhostText: { fontSize: 14, color: COLORS.textSecondary, fontFamily: FONTS.sansBold },
  shotThumb: { width: 72, height: 72 },
  shotThumbEmpty: { borderRadius: RADIUS.lg,
    width: 72, height: 72,
    backgroundColor: COLORS.bgCard, alignItems: "center", justifyContent: "center",
  },
  shotThumbNum: { fontSize: 16, color: colorScheme() === "light" ? COLORS.border : COLORS.amberDim, fontFamily: FONTS.monoBold },
  shotFields: { flex: 1, paddingTop: 2 },
  shotFieldsTop: { flexDirection: "row", alignItems: "baseline", gap: 8, marginBottom: 3 },
  shotFrameTag: { fontSize: 13, color: COLORS.amberLight, fontFamily: FONTS.mono, letterSpacing: 0.5 },
  shotExposure: { fontSize: 14, color: COLORS.textPrimary, fontFamily: FONTS.mono },
  shotLighting: { fontSize: 14, color: COLORS.textMuted, fontFamily: FONTS.sans, marginTop: 2 },
  shotSubject: { fontSize: 14, color: COLORS.textSecondary, fontFamily: FONTS.sans, marginTop: 3 },
  shotNotes: { fontSize: 14, color: COLORS.textDim, fontFamily: FONTS.sansItalic, marginTop: 4, lineHeight: 20 },
  shotPin: { fontSize: 13, color: COLORS.textDim, fontFamily: FONTS.sans, marginTop: 3 },
  shotMeta: { fontSize: 13, color: COLORS.textDim, fontFamily: FONTS.sansItalic, marginTop: 2 },
  shotStars: { fontSize: 14, color: COLORS.amberLight, fontFamily: FONTS.sans, marginTop: 3, letterSpacing: 1 },
  shotTags: { fontSize: 13, color: COLORS.amberLight, fontFamily: FONTS.sans, marginTop: 2 },

  // Zoom hint overlay on thumbnail
  shotThumbZoomHint: {
    position: "absolute", bottom: 0, right: 0,
    backgroundColor: "rgba(0,0,0,0.45)",
    paddingHorizontal: 4, paddingVertical: 2,
  },
  shotThumbZoomIcon: { fontSize: 9, color: "rgba(255,255,255,0.8)" },

  // Lightbox

  fabRow: {
    position: "absolute", bottom: 24, right: 24,
    flexDirection: "row", alignItems: "center", gap: 12,
  },
  fabQuick: {
    width: 48, height: 48, borderRadius: 24,
    backgroundColor: COLORS.bgElevated,
    borderWidth: 1, borderColor: COLORS.amber,
    alignItems: "center", justifyContent: "center",
  },
  fabQuickText: { fontSize: 20, lineHeight: 24 },
  fab: {
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: COLORS.amber, alignItems: "center", justifyContent: "center",
    shadowColor: COLORS.amber, shadowOpacity: 0.5, shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 }, elevation: 6,
  },
  fabText: { fontSize: 28, color: COLORS.bg, fontWeight: "bold", lineHeight: 32 },
}));
