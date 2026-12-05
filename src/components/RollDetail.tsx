import { useState, useEffect, useRef } from "react";
import {
  View, Text, FlatList, TouchableOpacity, TextInput,
  Modal, ScrollView, StyleSheet, Image, ActivityIndicator, Platform, Switch, useWindowDimensions, Alert,
} from "react-native";
import { useRouter } from "expo-router";
import { pickScansFromFiles, pickScansFromPhotos } from "@/utils/pickScans";
import { friendlyUploadError, logUploadError } from "@/utils/scanUploadSafety";
import * as Location from "expo-location";
import MapView, { Marker } from "react-native-maps";
import { useFilmLogStore } from "@/store";
import { COLORS, LIGHTING_CONDITIONS, FRAME_COUNT_OPTIONS, FILTER_OPTIONS, WEATHER_CONDITIONS, MAX_STARS, SOCIAL_ENABLED, statusActionLabel, FONTS, RADIUS } from "@/constants";
import { nextStatusOptions } from "@/utils/rollStatus";
import { HelpButton, HelpText } from "@/components/HelpHint";
import { HELP } from "@/utils/help";
import { uid, todayISO, formatDate, rollProgress, statusColors, validateFrameCountChange, hasDuplicateRollName, pickableCameras } from "@/utils";
import { Shot, RollStatus } from "@/types";
import LabDropoffModal, { DropoffInput } from "@/components/LabDropoffModal";
import DevelopedModal, { DevelopedDetails } from "@/components/DevelopedModal";
import { batchForRoll } from "@/utils/chemistry";
import { uploadScan, deleteScan, verifyScans } from "@/services/supabase";
import { displayStoredTemperature, storedTemperature } from "@/utils/units";
import { backOrReplace } from "@/utils/navigation";
import ShotIsoField from "@/components/ShotIsoField";
import ExpiredFilmField from "@/components/ExpiredFilmField";
import { formatExpiry, isValidExpiry, ratingSummary } from "@/utils/expiredFilm";
import { stockProcess } from "@/utils/filmMatch";
import { filmStripScanLayout, fitScanPreview } from "@/utils/scanLayout";
import { readScanImageSize } from "@/utils/scanImageSize";
import { deleteConfirmText, pruneSelection, toggleSelected } from "@/utils/frameSelection";
import { ScanThumb } from "@/components/ScanThumb";
import Dropdown from "@/components/Dropdown";
import { ScanViewer } from "@/components/ScanViewer";
import { useLayout } from "@/hooks/useLayout";
import { moreDetailsCount } from "@/utils/frameEditor";
import { frameLensId, frameLensOverride, lensChoices, lensName } from "@/utils/lens";
import { orderFrames } from "@/utils/frameSearch";
import { contactSheetColumns } from "@/utils/layout";
import { themedStyles } from "@/theme/themedStyles";

// ── Geocoding helper ─────────────────────────────────────────────────────────
// Converts a text location (e.g. "Seattle, WA") to lat/lng.
// Native: expo-location's built-in geocoder (Apple/Google Maps underneath).
// Web: Nominatim (OpenStreetMap) — free, no API key, CORS-friendly.
async function geocodeLocationText(text: string): Promise<{ latitude: number; longitude: number } | null> {
  if (!text.trim()) return null;
  try {
    if (Platform.OS !== "web") {
      const results = await Location.geocodeAsync(text.trim());
      if (results.length > 0) return { latitude: results[0].latitude, longitude: results[0].longitude };
      return null;
    }
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(text.trim())}&format=json&limit=1`,
      { headers: { "Accept-Language": "en" } },
    );
    const data = await res.json();
    if (data.length > 0) return { latitude: parseFloat(data[0].lat), longitude: parseFloat(data[0].lon) };
    return null;
  } catch {
    return null;
  }
}

// ── Log Frame Modal ───────────────────────────────────────────────────────────

function LogFrameModal({
  visible,
  frameNumber,
  rollLensId,
  lastLensId,
  cameraId,
  onSave,
  onClose,
}: {
  visible: boolean;
  frameNumber: number;
  /** The roll's default lens. */
  rollLensId?: string;
  /** The lens of the last frame logged, so a mid-roll swap carries on to the next frame. */
  lastLensId?: string;
  /** The roll's camera, so its lenses are offered first. */
  cameraId?: string;
  onSave: (shot: Shot) => void;
  onClose: () => void;
}) {
  const { lenses, cameras } = useFilmLogStore();
  const [lensPick, setLensPick] = useState<string | undefined>(lastLensId ?? rollLensId);
  const [shutter, setShutter] = useState("");
  const [aperture, setAperture] = useState("");
  const [lighting, setLighting] = useState("");
  const [subject, setSubject] = useState("");
  const [notes, setNotes] = useState("");
  const [locationLabel, setLocationLabel] = useState("");
  const [resolvedLocation, setResolvedLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [lightingOpen, setLightingOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [timestamp, setTimestamp] = useState("");
  const [flash, setFlash] = useState<boolean | undefined>(undefined);
  const [filter, setFilter] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [weather, setWeather] = useState("");
  const [weatherOpen, setWeatherOpen] = useState(false);
  const [rating, setRating] = useState<number | undefined>(undefined);
  const [tagInput, setTagInput] = useState("");
  const [tags, setTags] = useState<string[]>([]);

  useEffect(() => {
    if (visible) {
      setLensPick(lastLensId ?? rollLensId);
      Location.requestForegroundPermissionsAsync().catch(() => {});
      setTimestamp(new Date().toISOString().slice(0, 16).replace("T", " "));
    } else {
      setResolvedLocation(null);
    }
  }, [visible]);

  async function handleResolve() {
    setResolving(true);
    setResolvedLocation(null);
    const result = await geocodeLocationText(locationLabel);
    setResolvedLocation(result);
    setResolving(false);
  }

  async function handleSave() {
    // If the user resolved a location text, use those coords.
    // Otherwise fall back to device GPS (only when no manual label was given).
    let location: Shot["location"] | undefined = resolvedLocation ?? undefined;
    if (!location && !locationLabel.trim()) {
      try {
        setLocating(true);
        const { status } = await Location.getForegroundPermissionsAsync();
        if (status === "granted") {
          const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          location = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
        }
      } catch {
      } finally {
        setLocating(false);
      }
    }

    onSave({
      id: uid(),
      frame: frameNumber,
      shutter: shutter.trim() || undefined,
      aperture: aperture.trim() || undefined,
      lighting: lighting || undefined,
      subject: subject.trim() || undefined,
      notes: notes.trim() || undefined,
      locationLabel: locationLabel.trim() || undefined,
      location,
      timestamp: timestamp.trim() || undefined,
      flash,
      filter: filter || undefined,
      weather: weather || undefined,
      rating,
      tags: tags.length > 0 ? tags : undefined,
      lensId: frameLensOverride(lensPick, { lensId: rollLensId }),
    });
    setShutter(""); setAperture(""); setLighting("");
    setSubject(""); setNotes(""); setLocationLabel("");
    setTimestamp(""); setFlash(undefined); setFilter(""); setWeather("");
    setRating(undefined); setTagInput(""); setTags([]);
    onClose();
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={m.overlay}>
        <ScrollView style={m.sheet} keyboardShouldPersistTaps="handled">
          <Text style={m.title}>Frame {frameNumber}</Text>

          <View style={m.row2}>
            <View style={{ flex: 1 }}>
              <Text style={m.label}>Shutter</Text>
              <TextInput style={m.input} value={shutter} onChangeText={setShutter}
                placeholder="1/250" placeholderTextColor={COLORS.textDim} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={m.label}>Aperture</Text>
              <TextInput style={m.input} value={aperture} onChangeText={setAperture}
                placeholder="f/2.8" placeholderTextColor={COLORS.textDim} />
            </View>
          </View>

          {(lenses.length > 0 || !!lensPick) && (
            <>
              <Text style={m.label}>Lens</Text>
              <Dropdown
                items={[
                  { id: "none", label: "No lens" },
                  ...lensChoices(lenses, cameraId, { rollLensId, cameraName: (id) => cameras.find((c) => c.id === id)?.name }),
                ]}
                selectedId={lensPick ?? "none"}
                onSelect={(i) => setLensPick(i.id === "none" ? undefined : i.id)}
              />
            </>
          )}

          <Text style={m.label}>Lighting</Text>
          <TouchableOpacity style={m.picker} onPress={() => setLightingOpen(true)}>
            <Text style={lighting ? m.pickerText : m.pickerPlaceholder}>
              {lighting || "Select lighting condition"}
            </Text>
            <Text style={m.pickerArrow}>›</Text>
          </TouchableOpacity>

          <Text style={m.label}>Subject</Text>
          <TextInput style={m.input} value={subject} onChangeText={setSubject}
            placeholder="What are you shooting?" placeholderTextColor={COLORS.textDim} />

          <Text style={m.label}>Notes</Text>
          <TextInput style={[m.input, m.inputMulti]} value={notes} onChangeText={setNotes}
            placeholder="Any extra notes..." placeholderTextColor={COLORS.textDim}
            multiline numberOfLines={2} />

          <Text style={m.label}>Location</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TextInput style={[m.input, { flex: 1 }]} value={locationLabel}
              onChangeText={(t) => { setLocationLabel(t); setResolvedLocation(null); }}
              placeholder="e.g. Tokyo, Japan" placeholderTextColor={COLORS.textDim} />
            <TouchableOpacity
              style={[m.resolveBtn, (!locationLabel.trim() || resolving) && m.btnDisabled]}
              onPress={handleResolve}
              disabled={!locationLabel.trim() || resolving}
            >
              {resolving
                ? <ActivityIndicator color={COLORS.amber} size="small" />
                : <Text style={m.resolveBtnText}>📍</Text>
              }
            </TouchableOpacity>
          </View>
          {resolvedLocation && (
            <Text style={m.resolvedCoords}>
              ✓ {resolvedLocation.latitude.toFixed(4)}°, {resolvedLocation.longitude.toFixed(4)}°
            </Text>
          )}
          {resolvedLocation === null && locationLabel.trim().length > 0 && !resolving && (
            null
          )}

          <Text style={m.label}>Shot At</Text>
          <TextInput style={m.input} value={timestamp} onChangeText={setTimestamp}
            placeholder="YYYY-MM-DD HH:mm" placeholderTextColor={COLORS.textDim} />

          <Text style={m.label}>Flash</Text>
          <View style={m.segmented}>
            <TouchableOpacity style={[m.segment, flash === false && m.segmentActive]}
              onPress={() => setFlash(flash === false ? undefined : false)}>
              <Text style={[m.segmentText, flash === false && m.segmentTextActive]}>Off</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[m.segment, flash === true && m.segmentActive]}
              onPress={() => setFlash(flash === true ? undefined : true)}>
              <Text style={[m.segmentText, flash === true && m.segmentTextActive]}>On</Text>
            </TouchableOpacity>
          </View>

          <Text style={m.label}>Filter</Text>
          <TouchableOpacity style={m.picker} onPress={() => setFilterOpen(true)}>
            <Text style={filter ? m.pickerText : m.pickerPlaceholder}>
              {filter || "Select filter"}
            </Text>
            <Text style={m.pickerArrow}>›</Text>
          </TouchableOpacity>

          <Text style={m.label}>Weather</Text>
          <TouchableOpacity style={m.picker} onPress={() => setWeatherOpen(true)}>
            <Text style={weather ? m.pickerText : m.pickerPlaceholder}>
              {weather || "Select weather"}
            </Text>
            <Text style={m.pickerArrow}>›</Text>
          </TouchableOpacity>

          <Text style={m.label}>Rating</Text>
          <View style={m.starRow}>
            {Array.from({ length: MAX_STARS }, (_, i) => i + 1).map((star) => (
              <TouchableOpacity key={star} onPress={() => setRating(rating === star ? undefined : star)}>
                <Text style={[m.star, star <= (rating ?? 0) && m.starFilled]}>★</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={m.label}>Tags</Text>
          <View style={m.tagInputRow}>
            <TextInput
              style={[m.input, { flex: 1 }]}
              value={tagInput}
              onChangeText={setTagInput}
              placeholder="Add tag, press +"
              placeholderTextColor={COLORS.textDim}
              onSubmitEditing={() => {
                const t = tagInput.trim().toLowerCase().replace(/\s+/g, "-");
                if (t && !tags.includes(t)) setTags([...tags, t]);
                setTagInput("");
              }}
              returnKeyType="done"
            />
            <TouchableOpacity
              style={m.tagAddBtn}
              onPress={() => {
                const t = tagInput.trim().toLowerCase().replace(/\s+/g, "-");
                if (t && !tags.includes(t)) setTags([...tags, t]);
                setTagInput("");
              }}
              disabled={!tagInput.trim()}
            >
              <Text style={m.tagAddText}>+</Text>
            </TouchableOpacity>
          </View>
          {tags.length > 0 && (
            <View style={m.tagChips}>
              {tags.map((t) => (
                <TouchableOpacity key={t} style={m.tagChip} onPress={() => setTags(tags.filter((x) => x !== t))}>
                  <Text style={m.tagChipText}>{t}  ×</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          <View style={m.actions}>
            <TouchableOpacity style={m.btnSecondary} onPress={onClose}>
              <Text style={m.btnSecondaryText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[m.btnPrimary, locating && m.btnDisabled]}
              onPress={handleSave} disabled={locating}>
              {locating
                ? <ActivityIndicator color={COLORS.bg} size="small" />
                : <Text style={m.btnPrimaryText}>Log Frame</Text>
              }
            </TouchableOpacity>
          </View>

          <Modal visible={lightingOpen} transparent animationType="slide"
            onRequestClose={() => setLightingOpen(false)}>
            <View style={m.overlay}>
              <View style={m.innerSheet}>
                <Text style={m.title}>Lighting</Text>
                {LIGHTING_CONDITIONS.map((l) => (
                  <TouchableOpacity key={l} style={[m.option, lighting === l && m.optionActive]}
                    onPress={() => { setLighting(l); setLightingOpen(false); }}>
                    <Text style={[m.optionText, lighting === l && m.optionTextActive]}>{l}</Text>
                  </TouchableOpacity>
                ))}
                <TouchableOpacity style={m.cancelBtn} onPress={() => setLightingOpen(false)}>
                  <Text style={m.cancelText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          </Modal>

          <Modal visible={filterOpen} transparent animationType="slide" onRequestClose={() => setFilterOpen(false)}>
            <View style={m.overlay}>
              <View style={m.innerSheet}>
                <Text style={m.title}>Filter</Text>
                {FILTER_OPTIONS.map((f) => (
                  <TouchableOpacity key={f} style={[m.option, filter === f && m.optionActive]}
                    onPress={() => { setFilter(f); setFilterOpen(false); }}>
                    <Text style={[m.optionText, filter === f && m.optionTextActive]}>{f}</Text>
                  </TouchableOpacity>
                ))}
                {filter ? (
                  <TouchableOpacity style={m.option} onPress={() => { setFilter(""); setFilterOpen(false); }}>
                    <Text style={[m.optionText, { color: COLORS.textDim }]}>Clear</Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity style={m.cancelBtn} onPress={() => setFilterOpen(false)}>
                  <Text style={m.cancelText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          </Modal>

          <Modal visible={weatherOpen} transparent animationType="slide" onRequestClose={() => setWeatherOpen(false)}>
            <View style={m.overlay}>
              <View style={m.innerSheet}>
                <Text style={m.title}>Weather</Text>
                {WEATHER_CONDITIONS.map((w) => (
                  <TouchableOpacity key={w} style={[m.option, weather === w && m.optionActive]}
                    onPress={() => { setWeather(w); setWeatherOpen(false); }}>
                    <Text style={[m.optionText, weather === w && m.optionTextActive]}>{w}</Text>
                  </TouchableOpacity>
                ))}
                {weather ? (
                  <TouchableOpacity style={m.option} onPress={() => { setWeather(""); setWeatherOpen(false); }}>
                    <Text style={[m.optionText, { color: COLORS.textDim }]}>Clear</Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity style={m.cancelBtn} onPress={() => setWeatherOpen(false)}>
                  <Text style={m.cancelText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          </Modal>
        </ScrollView>
      </View>
    </Modal>
  );
}

// ── Edit Shot Modal ───────────────────────────────────────────────────────────

function EditShotModal({
  visible,
  shot,
  rollId,
  rollStatus,
  onClose,
}: {
  visible: boolean;
  shot: Shot | null;
  rollId: string;
  rollStatus: RollStatus;
  onClose: () => void;
}) {
  const { updateShot, deleteShot, user, rolls, lenses, cameras } = useFilmLogStore();
  const roll = rolls.find((r) => r.id === rollId);
  // Shows the lens actually used (the frame's own, else the roll's); saves only a swap.
  const [lensPick, setLensPick] = useState<string | undefined>(shot ? frameLensId(shot, roll ?? {}) : undefined);
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  // Phones and narrow windows stack the scan above the fields; wide windows keep them side by side.
  const stacked = useLayout() !== "wide";
  const [showMore, setShowMore] = useState(false);

  const [shutter, setShutter] = useState(shot?.shutter ?? "");
  const [aperture, setAperture] = useState(shot?.aperture ?? "");
  const [lighting, setLighting] = useState(shot?.lighting ?? "");
  const [subject, setSubject] = useState(shot?.subject ?? "");
  const [notes, setNotes] = useState(shot?.notes ?? "");
  const [locationLabel, setLocationLabel] = useState(shot?.locationLabel ?? "");
  const [lightingOpen, setLightingOpen] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [pendingLocalUri, setPendingLocalUri] = useState<string | null>(null);
  const [scanRemoved, setScanRemoved] = useState(false);
  const [scanUploading, setScanUploading] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanRotation, setScanRotation] = useState<0 | 90 | 180 | 270>(0);
  const [scanSize, setScanSize] = useState({ width: 3, height: 2 });
  const [zoomSize, setZoomSize] = useState({ width: 0, height: 0 });
  const [timestamp, setTimestamp] = useState(shot?.timestamp ?? "");
  const [flash, setFlash] = useState<boolean | undefined>(shot?.flash);
  const [filter, setFilter] = useState(shot?.filter ?? "");
  const [filterOpen, setFilterOpen] = useState(false);
  const [weather, setWeather] = useState(shot?.weather ?? "");
  const [weatherOpen, setWeatherOpen] = useState(false);
  const [rating, setRating] = useState<number | undefined>(shot?.rating);
  const [tagInput, setTagInput] = useState("");
  const [tags, setTags] = useState<string[]>(shot?.tags ?? []);
  const [scanZoomOpen, setScanZoomOpen] = useState(false);
  const [resolvedLocation, setResolvedLocation] = useState<{ latitude: number; longitude: number } | null>(shot?.location ?? null);
  const [resolving, setResolving] = useState(false);
  const [locating, setLocating] = useState(false);

  // Escape closes internal scan lightbox before the outer modal
  useEffect(() => {
    if (Platform.OS !== "web" || !scanZoomOpen) return;
    const d = (globalThis as unknown as { document?: Document }).document;
    if (!d) return;
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") setScanZoomOpen(false); };
    d.addEventListener("keydown", handler);
    return () => d.removeEventListener("keydown", handler);
  }, [scanZoomOpen]);

  // Reset all form fields when the shot changes (arrow-key navigation reuses this component instance)
  useEffect(() => {
    if (!shot) return;
    setShutter(shot.shutter ?? "");
    setAperture(shot.aperture ?? "");
    setLighting(shot.lighting ?? "");
    setSubject(shot.subject ?? "");
    setNotes(shot.notes ?? "");
    setLocationLabel(shot.locationLabel ?? "");
    setPendingLocalUri(null);
    setScanRemoved(false);
    setScanError(null);
    setScanRotation(0);
    setScanSize({ width: 3, height: 2 });
    setTimestamp(shot.timestamp ?? "");
    setFlash(shot.flash);
    setFilter(shot.filter ?? "");
    setWeather(shot.weather ?? "");
    setRating(shot.rating);
    setTagInput("");
    setTags(shot.tags ?? []);
    setScanZoomOpen(false);
    setResolvedLocation(shot?.location ?? null);
    setResolving(false);
    setLocating(false);
    setLightingOpen(false);
    setFilterOpen(false);
    setWeatherOpen(false);
    setConfirmingDelete(false);
  }, [shot?.id]);

  useEffect(() => {
    if (!pendingLocalUri) return;
    return readScanImageSize(pendingLocalUri, setScanSize);
  }, [pendingLocalUri, shot?.id]);

  if (!shot) return null;

  const hasScan = pendingLocalUri !== null || (!scanRemoved && !!shot.scanUri);

  async function attachScan(source: "photos" | "files") {
    const picked = source === "photos" ? await pickScansFromPhotos(false) : await pickScansFromFiles(false);
    if (picked?.[0]) {
      setScanSize({ width: 3, height: 2 });
      setPendingLocalUri(picked[0].uri);
      setScanRemoved(false);
    }
  }

  function pickScan() {
    // The browser shows one file dialog either way.
    if (Platform.OS === "web") return attachScan("photos");
    Alert.alert("Attach scan", undefined, [
      { text: "Photos", onPress: () => attachScan("photos") },
      { text: "Files", onPress: () => attachScan("files") },
      { text: "Cancel", style: "cancel" },
    ]);
  }

  async function handleResolveLocation() {
    setResolving(true);
    setResolvedLocation(null);
    const result = await geocodeLocationText(locationLabel);
    setResolvedLocation(result);
    setResolving(false);
  }

  async function handleLocate() {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === "granted") {
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        setResolvedLocation({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
      }
    } catch {}
    setLocating(false);
  }

  async function handleSave() {
    let scanUri: string | undefined = shot!.scanUri;
    setScanError(null);

    if (pendingLocalUri && !user) {
      setScanError("Sign in to upload this scan.");
      return;
    }

    // The cloud file is deleted by sync once the cloud has accepted this change,
    // so another device that still shows the scan can't lose it to a stale edit.
    if (scanRemoved && shot!.scanUri) scanUri = undefined;

    if (pendingLocalUri && user) {
      setScanUploading(true);
      try {
        scanUri = await uploadScan(user.id, rollId, shot!.id, pendingLocalUri);
      } catch (e) {
        logUploadError("Scan upload failed:", e);
        setScanError(`Scan upload failed: ${friendlyUploadError(e)}`);
        return;
      } finally {
        setScanUploading(false);
      }
    }

    updateShot(rollId, {
      ...shot!,
      shutter: shutter.trim() || undefined,
      aperture: aperture.trim() || undefined,
      lighting: lighting || undefined,
      subject: subject.trim() || undefined,
      notes: notes.trim() || undefined,
      locationLabel: locationLabel.trim() || undefined,
      location: resolvedLocation ?? (locationLabel.trim() ? shot?.location : undefined),
      scanUri,
      timestamp: timestamp.trim() || undefined,
      flash,
      filter: filter || undefined,
      weather: weather || undefined,
      rating,
      tags: tags.length > 0 ? tags : undefined,
      lensId: frameLensOverride(lensPick, roll ?? {}),
    });
    onClose();
  }

  const scanAllowed = rollStatus !== "Shooting" && rollStatus !== "To Develop";
  const zoomFit = zoomSize.width > 0 && zoomSize.height > 0
    ? fitScanPreview(scanSize.width, scanSize.height, scanRotation, zoomSize.width, zoomSize.height)
    : null;

  const moreCount = moreDetailsCount({
    notes, locationLabel, hasCoordinates: !!resolvedLocation, timestamp, flash, filter, weather, tags,
    hasOwnLens: !!frameLensOverride(lensPick, roll ?? {}),
  });
  const CardScroll = stacked ? View : ScrollView;
  const cardScrollProps = stacked ? { style: m.cardScroll } : { horizontal: true, showsHorizontalScrollIndicator: false, style: m.cardScroll };
  // Cancel / Save: pinned below the form on phones, at the end of the form on wide windows.
  const actionButtons = (
    <View style={[m.actions, stacked && m.actionsSticky]}>
      <TouchableOpacity style={m.btnSecondary} onPress={onClose} disabled={scanUploading}>
        <Text style={m.btnSecondaryText}>Cancel</Text>
      </TouchableOpacity>
      <TouchableOpacity style={[m.btnPrimary, scanUploading && m.btnDisabled]}
        onPress={handleSave} disabled={scanUploading}>
        {scanUploading
          ? <ActivityIndicator color={COLORS.bg} size="small" />
          : <Text style={m.btnPrimaryText}>Save</Text>
        }
      </TouchableOpacity>
    </View>
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={() => { if (!scanUploading) onClose(); }}>
      <View style={m.overlay}>
        <View style={m.sheetFrame}>
        <ScrollView style={m.sheetScroll} contentContainerStyle={m.sheetContent} keyboardShouldPersistTaps="handled">
          <Text style={m.title}>Frame {shot.frame}</Text>

          {/* Phones: scan on top, fields below. Wide windows: side by side (sideways scroll for large scans). */}
          <CardScroll {...cardScrollProps}>
            <View style={[m.cardRow, stacked && m.cardStacked]}>
              {scanAllowed && (() => {
                const fit = stacked
                  ? fitScanPreview(scanSize.width, scanSize.height, scanRotation, Math.max(100, windowWidth - 48), 220)
                  : fitScanPreview(scanSize.width, scanSize.height, scanRotation, Math.max(100, Math.min(500, windowWidth - 72)), Math.max(120, Math.min(400, windowHeight * 0.5)));
                const containerStyle = { width: fit.frameWidth, height: fit.frameHeight, overflow: "hidden" as const, backgroundColor: COLORS.bg };
                const imgStyle = {
                  position: "absolute" as const,
                  width: fit.imageWidth, height: fit.imageHeight,
                  top: fit.top,
                  left: fit.left,
                  transform: [{ rotate: `${scanRotation}deg` }],
                };
                return (
                  <View>
                    {hasScan ? (
                      <>
                        <TouchableOpacity
                          activeOpacity={0.85}
                          onPress={() => setScanZoomOpen(true)}
                          style={{ position: "relative" }}
                        >
                          <View style={containerStyle}>
                            {pendingLocalUri ? (
                              <Image source={{ uri: pendingLocalUri }} style={imgStyle} resizeMode="contain" />
                            ) : (
                              <ScanThumb key={`${shot.id}:${shot.scanUri}`} path={shot.scanUri!} style={imgStyle} onSize={setScanSize} />
                            )}
                          </View>
                          <View style={m.scanZoomHint}>
                            <Text style={m.scanZoomHintText}>⊕</Text>
                          </View>
                        </TouchableOpacity>
                        <TouchableOpacity style={m.scanRemoveBtn} onPress={() => {
                          setPendingLocalUri(null);
                          setScanRemoved(true);
                        }}>
                          <Text style={m.scanRemoveText}>Remove</Text>
                        </TouchableOpacity>
                      </>
                    ) : (
                      <TouchableOpacity style={[containerStyle, m.scanAttachBtn]} onPress={pickScan}>
                        <Text style={m.scanAttachIcon}>+</Text>
                        <Text style={m.scanAttachLabel}>Scan</Text>
                      </TouchableOpacity>
                    )}

                    <View style={m.orientRow}>
                      <TouchableOpacity style={m.orientBtn}
                        onPress={() => setScanRotation(p => (((p - 90) % 360 + 360) % 360) as 0 | 90 | 180 | 270)}>
                        <Text style={m.orientBtnText}>↺  Left</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={m.orientBtn}
                        onPress={() => setScanRotation(p => ((p + 90) % 360) as 0 | 90 | 180 | 270)}>
                        <Text style={m.orientBtnText}>↻  Right</Text>
                      </TouchableOpacity>
                    </View>
                    {hasScan && <Text style={m.rotationHint}>Rotation is preview only; it is not saved.</Text>}
                  </View>
                );
              })()}

              {/* Fields: 2 rows beside the scan */}
              <View style={[m.fieldsCol, stacked && m.cellFull]}>
                <View style={m.fieldsRow}>
                  <View style={[m.fieldCell, stacked && m.cellFlex]}>
                    <Text style={m.label}>Shutter</Text>
                    <TextInput style={m.input} value={shutter} onChangeText={setShutter}
                      placeholder="1/250" placeholderTextColor={COLORS.textDim} />
                  </View>
                  <View style={[m.fieldCell, stacked && m.cellFlex]}>
                    <Text style={m.label}>Aperture</Text>
                    <TextInput style={m.input} value={aperture} onChangeText={setAperture}
                      placeholder="f/2.8" placeholderTextColor={COLORS.textDim} />
                  </View>
                </View>
                <View style={m.fieldsRow}>
                  <View style={[m.fieldCell, stacked && m.cellFlex]}>
                    <Text style={m.label}>Lighting</Text>
                    <TouchableOpacity style={m.picker} onPress={() => setLightingOpen(true)}>
                      <Text style={lighting ? m.pickerText : m.pickerPlaceholder} numberOfLines={1}>
                        {lighting || "—"}
                      </Text>
                      <Text style={m.pickerArrow}>›</Text>
                    </TouchableOpacity>
                  </View>
                  <View style={[m.fieldCell, stacked && m.cellFlex]}>
                    <Text style={m.label}>Subject</Text>
                    <TextInput style={m.input} value={subject} onChangeText={setSubject}
                      placeholder="Subject…" placeholderTextColor={COLORS.textDim} />
                  </View>
                </View>
                {/* Rating sits with the everyday fields on phones */}
                {stacked && (
                  <View style={m.fieldsRow}>
                    <View style={[m.notesCell, stacked && m.cellFull]}>
                      <Text style={m.label}>Rating</Text>
                      <View style={m.starRow}>
                        {Array.from({ length: MAX_STARS }, (_, i) => i + 1).map((star) => (
                          <TouchableOpacity key={star} onPress={() => setRating(rating === star ? undefined : star)}>
                            <Text style={[m.star, star <= (rating ?? 0) && m.starFilled]}>★</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>
                  </View>
                )}
                {stacked && (
                  <TouchableOpacity style={m.moreRow} onPress={() => setShowMore((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: showMore }}>
                    <Text style={m.moreText}>Lens, notes, location, flash, filter, weather, tags</Text>
                    <Text style={m.moreCount}>{moreCount > 0 ? `${moreCount} set ` : ""}{showMore ? "▴" : "▾"}</Text>
                  </TouchableOpacity>
                )}
                {(!stacked || showMore) && (
                  <>
                    {(lenses.length > 0 || !!lensPick) && (
                      <View style={m.fieldsRow}>
                        <View style={[m.notesCell, stacked && m.cellFull]}>
                          <Text style={m.label}>Lens</Text>
                          <Dropdown
                            items={[
                              { id: "none", label: "No lens" },
                              ...lensChoices(lenses, roll?.cameraId, {
                                rollLensId: roll?.lensId, cameraName: (id) => cameras.find((c) => c.id === id)?.name,
                              }),
                              ...(lensPick && !lenses.some((l) => l.id === lensPick) ? [{ id: lensPick, label: "Deleted lens" }] : []),
                            ]}
                            selectedId={lensPick ?? "none"}
                            onSelect={(i) => setLensPick(i.id === "none" ? undefined : i.id)}
                          />
                        </View>
                      </View>
                    )}
                    <View style={m.fieldsRow}>
                      <View style={[m.notesCell, stacked && m.cellFull]}>
                        <Text style={m.label}>Notes</Text>
                        <TextInput style={[m.input, m.inputMulti]} value={notes} onChangeText={setNotes}
                          placeholder="Any extra notes..." placeholderTextColor={COLORS.textDim}
                          multiline numberOfLines={3} />
                      </View>
                    </View>
                    <View style={m.fieldsRow}>
                      <View style={[m.notesCell, stacked && m.cellFull]}>
                        <Text style={m.label}>Location</Text>
                        <View style={{ flexDirection: "row", gap: 8 }}>
                          <TextInput
                            style={[m.input, { flex: 1 }]}
                            value={locationLabel}
                            onChangeText={(t) => { setLocationLabel(t); setResolvedLocation(null); }}
                            placeholder="e.g. Tokyo, Japan"
                            placeholderTextColor={COLORS.textDim}
                          />
                          <TouchableOpacity
                            style={[m.resolveBtn, (!locationLabel.trim() || resolving) && m.btnDisabled]}
                            onPress={handleResolveLocation}
                            disabled={!locationLabel.trim() || resolving}
                          >
                            {resolving
                              ? <ActivityIndicator color={COLORS.amber} size="small" />
                              : <Text style={m.resolveBtnText}>📍</Text>}
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[m.resolveBtn, locating && m.btnDisabled]}
                            onPress={handleLocate}
                            disabled={locating}
                          >
                            {locating
                              ? <ActivityIndicator color={COLORS.amber} size="small" />
                              : <Text style={m.resolveBtnText}>◎</Text>}
                          </TouchableOpacity>
                        </View>
                        {resolvedLocation && (
                          <Text style={m.resolvedCoords}>
                            ✓ {resolvedLocation.latitude.toFixed(4)}°, {resolvedLocation.longitude.toFixed(4)}°
                          </Text>
                        )}
                      </View>
                    </View>
                    <View style={m.fieldsRow}>
                      <View style={[m.notesCell, stacked && m.cellFull]}>
                        <Text style={m.label}>Shot At</Text>
                        <TextInput style={m.input} value={timestamp} onChangeText={setTimestamp}
                          placeholder="YYYY-MM-DD HH:mm" placeholderTextColor={COLORS.textDim} />
                      </View>
                    </View>
                    <View style={m.fieldsRow}>
                      <View style={[m.notesCell, stacked && m.cellFull]}>
                        <Text style={m.label}>Flash</Text>
                        <View style={m.segmented}>
                          <TouchableOpacity style={[m.segment, flash === false && m.segmentActive]}
                            onPress={() => setFlash(flash === false ? undefined : false)}>
                            <Text style={[m.segmentText, flash === false && m.segmentTextActive]}>Off</Text>
                          </TouchableOpacity>
                          <TouchableOpacity style={[m.segment, flash === true && m.segmentActive]}
                            onPress={() => setFlash(flash === true ? undefined : true)}>
                            <Text style={[m.segmentText, flash === true && m.segmentTextActive]}>On</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    </View>
                    <View style={m.fieldsRow}>
                      <View style={[m.fieldCell, stacked && m.cellFlex]}>
                        <Text style={m.label}>Filter</Text>
                        <TouchableOpacity style={m.picker} onPress={() => setFilterOpen(true)}>
                          <Text style={filter ? m.pickerText : m.pickerPlaceholder} numberOfLines={1}>
                            {filter || "—"}
                          </Text>
                          <Text style={m.pickerArrow}>›</Text>
                        </TouchableOpacity>
                      </View>
                      <View style={[m.fieldCell, stacked && m.cellFlex]}>
                        <Text style={m.label}>Weather</Text>
                        <TouchableOpacity style={m.picker} onPress={() => setWeatherOpen(true)}>
                          <Text style={weather ? m.pickerText : m.pickerPlaceholder} numberOfLines={1}>
                            {weather || "—"}
                          </Text>
                          <Text style={m.pickerArrow}>›</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                    {!stacked && (
                      <View style={m.fieldsRow}>
                        <View style={[m.notesCell, stacked && m.cellFull]}>
                          <Text style={m.label}>Rating</Text>
                          <View style={m.starRow}>
                            {Array.from({ length: MAX_STARS }, (_, i) => i + 1).map((star) => (
                              <TouchableOpacity key={star} onPress={() => setRating(rating === star ? undefined : star)}>
                                <Text style={[m.star, star <= (rating ?? 0) && m.starFilled]}>★</Text>
                              </TouchableOpacity>
                            ))}
                          </View>
                        </View>
                      </View>
                    )}
                    <View style={m.fieldsRow}>
                      <View style={[m.notesCell, stacked && m.cellFull]}>
                        <Text style={m.label}>Tags</Text>
                        <View style={m.tagInputRow}>
                          <TextInput
                            style={[m.input, { flex: 1 }]}
                            value={tagInput}
                            onChangeText={setTagInput}
                            placeholder="Add tag, press +"
                            placeholderTextColor={COLORS.textDim}
                            onSubmitEditing={() => {
                              const t = tagInput.trim().toLowerCase().replace(/\s+/g, "-");
                              if (t && !tags.includes(t)) setTags([...tags, t]);
                              setTagInput("");
                            }}
                            returnKeyType="done"
                          />
                          <TouchableOpacity
                            style={m.tagAddBtn}
                            onPress={() => {
                              const t = tagInput.trim().toLowerCase().replace(/\s+/g, "-");
                              if (t && !tags.includes(t)) setTags([...tags, t]);
                              setTagInput("");
                            }}
                            disabled={!tagInput.trim()}
                          >
                            <Text style={m.tagAddText}>+</Text>
                          </TouchableOpacity>
                        </View>
                        {tags.length > 0 && (
                          <View style={m.tagChips}>
                            {tags.map((t) => (
                              <TouchableOpacity key={t} style={m.tagChip} onPress={() => setTags(tags.filter((x) => x !== t))}>
                                <Text style={m.tagChipText}>{t}  ×</Text>
                              </TouchableOpacity>
                            ))}
                          </View>
                        )}
                      </View>
                    </View>
                  </>
                )}
              </View>
            </View>
          </CardScroll>

          {scanError && <Text style={{ color: "#ff9588", fontSize: 14, marginBottom: 8 }}>{scanError}</Text>}
          {scanUploading && <Text style={{ color: COLORS.textSecondary, fontSize: 14, marginBottom: 8 }}>Uploading scan…</Text>}
          {!stacked && actionButtons}

          {/* Delete — any frame; the others keep their numbers */}
          {(
            <View style={m.deleteRow}>
              {confirmingDelete ? (
                <>
                  <Text style={m.deleteConfirmText}>Delete this frame?</Text>
                  <TouchableOpacity onPress={() => { deleteShot(rollId, shot!.id); onClose(); }}>
                    <Text style={m.deleteBtnYes}>Yes</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => setConfirmingDelete(false)}>
                    <Text style={m.deleteBtnNo}>No</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <TouchableOpacity style={m.deleteBtnRect} onPress={() => setConfirmingDelete(true)}>
                  <Text style={m.deleteBtnRectText}>Delete Frame</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* Lighting picker */}
          <Modal visible={lightingOpen} transparent animationType="slide"
            onRequestClose={() => setLightingOpen(false)}>
            <View style={m.overlay}>
              <View style={m.innerSheet}>
                <Text style={m.title}>Lighting</Text>
                {LIGHTING_CONDITIONS.map((l) => (
                  <TouchableOpacity key={l} style={[m.option, lighting === l && m.optionActive]}
                    onPress={() => { setLighting(l); setLightingOpen(false); }}>
                    <Text style={[m.optionText, lighting === l && m.optionTextActive]}>{l}</Text>
                  </TouchableOpacity>
                ))}
                <TouchableOpacity style={m.cancelBtn} onPress={() => setLightingOpen(false)}>
                  <Text style={m.cancelText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          </Modal>

          <Modal visible={filterOpen} transparent animationType="slide" onRequestClose={() => setFilterOpen(false)}>
            <View style={m.overlay}>
              <View style={m.innerSheet}>
                <Text style={m.title}>Filter</Text>
                {FILTER_OPTIONS.map((f) => (
                  <TouchableOpacity key={f} style={[m.option, filter === f && m.optionActive]}
                    onPress={() => { setFilter(f); setFilterOpen(false); }}>
                    <Text style={[m.optionText, filter === f && m.optionTextActive]}>{f}</Text>
                  </TouchableOpacity>
                ))}
                {filter ? (
                  <TouchableOpacity style={m.option} onPress={() => { setFilter(""); setFilterOpen(false); }}>
                    <Text style={[m.optionText, { color: COLORS.textDim }]}>Clear</Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity style={m.cancelBtn} onPress={() => setFilterOpen(false)}>
                  <Text style={m.cancelText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          </Modal>

          <Modal visible={weatherOpen} transparent animationType="slide" onRequestClose={() => setWeatherOpen(false)}>
            <View style={m.overlay}>
              <View style={m.innerSheet}>
                <Text style={m.title}>Weather</Text>
                {WEATHER_CONDITIONS.map((w) => (
                  <TouchableOpacity key={w} style={[m.option, weather === w && m.optionActive]}
                    onPress={() => { setWeather(w); setWeatherOpen(false); }}>
                    <Text style={[m.optionText, weather === w && m.optionTextActive]}>{w}</Text>
                  </TouchableOpacity>
                ))}
                {weather ? (
                  <TouchableOpacity style={m.option} onPress={() => { setWeather(""); setWeatherOpen(false); }}>
                    <Text style={[m.optionText, { color: COLORS.textDim }]}>Clear</Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity style={m.cancelBtn} onPress={() => setWeatherOpen(false)}>
                  <Text style={m.cancelText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          </Modal>
        </ScrollView>
        {stacked && actionButtons}
        </View>

        {/* Internal scan lightbox — absolute overlay inside the modal */}
        {scanZoomOpen && (
          <TouchableOpacity
            style={m.scanLbOverlay}
            activeOpacity={1}
            onPress={() => setScanZoomOpen(false)}
          >
            <TouchableOpacity
              style={m.scanLbClose}
              onPress={() => setScanZoomOpen(false)}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            >
              <Text style={m.scanLbCloseText}>✕</Text>
            </TouchableOpacity>
            <View style={m.scanLbImageWrap} pointerEvents="none"
              onLayout={(event) => {
                const { width, height } = event.nativeEvent.layout;
                setZoomSize({ width, height });
              }}>
              {zoomFit && (
                <View style={{ width: zoomFit.frameWidth, height: zoomFit.frameHeight }}>
                  {pendingLocalUri ? (
                    <Image
                      source={{ uri: pendingLocalUri }}
                      style={{ position: "absolute", width: zoomFit.imageWidth, height: zoomFit.imageHeight, left: zoomFit.left, top: zoomFit.top, transform: [{ rotate: `${scanRotation}deg` }] }}
                      resizeMode="contain"
                    />
                  ) : shot.scanUri ? (
                    <ScanThumb
                      path={shot.scanUri}
                      style={{ position: "absolute", width: zoomFit.imageWidth, height: zoomFit.imageHeight, left: zoomFit.left, top: zoomFit.top, transform: [{ rotate: `${scanRotation}deg` }] }}
                    />
                  ) : null}
                </View>
              )}
            </View>
            {Platform.OS === "web" && (
              <Text style={m.scanLbHint}>tap or esc to close</Text>
            )}
          </TouchableOpacity>
        )}
      </View>
    </Modal>
  );
}

// ── Edit Roll Modal ───────────────────────────────────────────────────────────

function EditRollModal({
  visible,
  rollId,
  onClose,
}: {
  visible: boolean;
  rollId: string;
  onClose: () => void;
}) {
  const { rolls, cameras, lenses, filmStocks, updateRoll, temperatureUnit } = useFilmLogStore();
  const roll = rolls.find((r) => r.id === rollId);

  const [name, setName] = useState(roll?.name ?? "");
  const [notes, setNotes] = useState(roll?.notes ?? "");
  const [locationLabel, setLocationLabel] = useState(roll?.locationLabel ?? "");
  const [cameraId, setCameraId] = useState(roll?.cameraId ?? "");
  const [lensId, setLensId] = useState<string | undefined>(roll?.lensId);
  const [filmStockId, setFilmStockId] = useState(roll?.filmStockId ?? "");
  // Empty means box speed; only show a value when the roll was rated differently.
  const [shotIso, setShotIso] = useState(() => {
    const box = filmStocks.find((f) => f.id === roll?.filmStockId)?.iso;
    return roll?.iso && roll.iso !== String(box) ? roll.iso : "";
  });
  const [expiresAt, setExpiresAt] = useState(roll?.expiresAt ?? "");
  const [compStops, setCompStops] = useState(roll?.expiryCompStops ?? 0);
  const isPreset = FRAME_COUNT_OPTIONS.includes(roll?.frameCount ?? 36);
  const [frameCount, setFrameCount] = useState(isPreset ? (roll?.frameCount ?? 36) : 36);
  const [useCustomFrames, setUseCustomFrames] = useState(!isPreset);
  const [customFrameInput, setCustomFrameInput] = useState(!isPreset ? (roll?.frameCount?.toString() ?? "") : "");
  const [frameError, setFrameError] = useState<string | null>(null);
  const [rollIsPublic, setRollIsPublic] = useState(roll?.isPublic ?? false);

  const [cameraPickerOpen, setCameraPickerOpen] = useState(false);
  const [filmPickerOpen, setFilmPickerOpen] = useState(false);
  const [developer, setDeveloper] = useState(roll?.developer ?? "");
  const [dilution, setDilution] = useState(roll?.dilution ?? "");
  const [devTime, setDevTime] = useState(roll?.devTime ?? "");
  const [devTemp, setDevTemp] = useState(displayStoredTemperature(roll?.devTemp, temperatureUnit) ?? "");
  const [pushPull, setPushPull] = useState(roll?.pushPull ?? "");
  const [fixer, setFixer] = useState(roll?.fixer ?? "");
  const [photoFlo, setPhotoFlo] = useState<boolean | undefined>(roll?.photoFlo);
  const [resolvedLocation, setResolvedLocation] = useState<{ latitude: number; longitude: number } | null>(roll?.location ?? null);
  const [resolving, setResolving] = useState(false);
  const [locating, setLocating] = useState(false);

  if (!roll) return null;

  async function handleResolveLocation() {
    setResolving(true);
    setResolvedLocation(null);
    const result = await geocodeLocationText(locationLabel);
    setResolvedLocation(result);
    setResolving(false);
  }

  async function handleLocate() {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === "granted") {
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        setResolvedLocation({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
      }
    } catch {}
    setLocating(false);
  }

  const resolvedFrameCount = useCustomFrames ? (parseInt(customFrameInput) || 0) : frameCount;

  function handleFrameCount(n: number) {
    const err = validateFrameCountChange(roll!.shots.length, n);
    setFrameError(err);
    setFrameCount(n);
    setUseCustomFrames(false);
  }

  function handleCustomFrameInput(val: string) {
    setCustomFrameInput(val);
    const n = parseInt(val) || 0;
    const err = validateFrameCountChange(roll!.shots.length, n);
    setFrameError(n > 0 ? err : "Enter a valid frame count.");
  }

  function handleSave() {
    if (frameError) return;
    if (useCustomFrames && resolvedFrameCount <= 0) return;
    if (expiresAt.trim() && !isValidExpiry(expiresAt)) return;
    const selectedFilm = filmStocks.find((f) => f.id === filmStockId);
    const base = roll!;
    updateRoll({
      ...base,
      name: name.trim() || undefined,
      notes: notes.trim() || undefined,
      locationLabel: locationLabel.trim() || undefined,
      location: resolvedLocation ?? (locationLabel.trim() ? roll?.location : undefined),
      cameraId,
      lensId,
      filmStockId,
      iso: parseInt(shotIso, 10) > 0 ? shotIso : selectedFilm?.iso.toString() ?? base.iso,
      frameCount: resolvedFrameCount,
      expiresAt: expiresAt.trim() || undefined,
      expiryCompStops: compStops || undefined,
      developer: developer.trim() || undefined,
      dilution: dilution.trim() || undefined,
      devTime: devTime.trim() || undefined,
      devTemp: devTemp.trim() ? storedTemperature(devTemp, temperatureUnit) : undefined,
      pushPull: pushPull.trim() || undefined,
      fixer: fixer.trim() || undefined,
      photoFlo,
      isPublic: rollIsPublic,
      updatedAt: new Date().toISOString(),
    });
    onClose();
  }

  // Development details only make sense once the roll is being (or has been) developed.
  const showDevFields = roll.status !== "Shooting" && roll.status !== "To Develop";
  const selectedCamera = cameras.find((c) => c.id === cameraId);
  const selectedFilm = filmStocks.find((f) => f.id === filmStockId);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={m.overlay}>
        <ScrollView style={m.sheet} keyboardShouldPersistTaps="handled">
          <Text style={m.title}>Edit Roll</Text>

          <Text style={m.label}>Roll Name</Text>
          <TextInput style={m.input} value={name} onChangeText={setName}
            placeholder="e.g. Yosemite Trip" placeholderTextColor={COLORS.textDim} />
          {hasDuplicateRollName(name, rolls, rollId) && (
            <Text style={m.errorText}>Another roll has this name. Both rolls remain separate.</Text>
          )}

          <Text style={m.label}>Camera</Text>
          <TouchableOpacity style={m.picker} onPress={() => setCameraPickerOpen(true)}>
            <Text style={m.pickerText}>{selectedCamera?.name ?? "Select"}</Text>
            <Text style={m.pickerArrow}>›</Text>
          </TouchableOpacity>

          {/* Lens: offered once there are lenses in Gear, or when the roll already has one */}
          {(lenses.length > 0 || !!lensId) && (
            <>
              <Text style={m.label}>Lens</Text>
              <Dropdown
                items={[
                  { id: "none", label: "No lens" },
                  ...lensChoices(lenses, cameraId, { cameraName: (id) => cameras.find((c) => c.id === id)?.name }),
                  ...(lensId && !lenses.some((l) => l.id === lensId) ? [{ id: lensId, label: "Deleted lens" }] : []),
                ]}
                selectedId={lensId ?? "none"}
                onSelect={(i) => setLensId(i.id === "none" ? undefined : i.id)}
              />
            </>
          )}

          <Text style={m.label}>Film Stock</Text>
          <TouchableOpacity style={m.picker} onPress={() => setFilmPickerOpen(true)}>
            <Text style={m.pickerText}>{selectedFilm?.name ?? "Select"}</Text>
            <Text style={m.pickerArrow}>›</Text>
          </TouchableOpacity>
          <ExpiredFilmField
            boxIso={selectedFilm?.iso}
            process={stockProcess(selectedFilm)}
            expiresAt={expiresAt}
            onExpiresAtChange={setExpiresAt}
            compStops={compStops}
            onCompChange={setCompStops}
            shotIso={shotIso}
            onShotIsoChange={setShotIso}
            labelStyle={m.label}
          />
          <ShotIsoField boxIso={selectedFilm?.iso} value={shotIso} onChange={setShotIso} labelStyle={m.label} ageCompStops={compStops} />

          <Text style={m.label}>Frame Count</Text>
          <View style={m.segmented}>
            {FRAME_COUNT_OPTIONS.map((n) => (
              <TouchableOpacity key={n} style={[m.segment, !useCustomFrames && frameCount === n && m.segmentActive]}
                onPress={() => handleFrameCount(n)}>
                <Text style={[m.segmentText, !useCustomFrames && frameCount === n && m.segmentTextActive]}>{n}</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity style={[m.segment, useCustomFrames && m.segmentActive]}
              onPress={() => { setUseCustomFrames(true); setFrameError(null); }}>
              <Text style={[m.segmentText, useCustomFrames && m.segmentTextActive]}>Other</Text>
            </TouchableOpacity>
          </View>
          {useCustomFrames && (
            <TextInput
              style={[m.input, { marginTop: 8 }]}
              value={customFrameInput}
              onChangeText={handleCustomFrameInput}
              placeholder="e.g. 27"
              placeholderTextColor={COLORS.textDim}
              keyboardType="number-pad"
              autoFocus
            />
          )}
          {frameError && <Text style={m.errorText}>{frameError}</Text>}

          <Text style={m.label}>Notes</Text>
          <TextInput style={[m.input, m.inputMulti]} value={notes} onChangeText={setNotes}
            placeholder="Any notes..." placeholderTextColor={COLORS.textDim} multiline numberOfLines={3} />

          <Text style={m.label}>Location</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TextInput
              style={[m.input, { flex: 1 }]}
              value={locationLabel}
              onChangeText={(t) => { setLocationLabel(t); setResolvedLocation(null); }}
              placeholder="e.g. Yosemite, CA"
              placeholderTextColor={COLORS.textDim}
            />
            <TouchableOpacity
              style={[m.resolveBtn, (!locationLabel.trim() || resolving) && m.btnDisabled]}
              onPress={handleResolveLocation}
              disabled={!locationLabel.trim() || resolving}
            >
              {resolving
                ? <ActivityIndicator color={COLORS.amber} size="small" />
                : <Text style={m.resolveBtnText}>📍</Text>}
            </TouchableOpacity>
            <TouchableOpacity
              style={[m.resolveBtn, locating && m.btnDisabled]}
              onPress={handleLocate}
              disabled={locating}
            >
              {locating
                ? <ActivityIndicator color={COLORS.amber} size="small" />
                : <Text style={m.resolveBtnText}>◎</Text>}
            </TouchableOpacity>
          </View>
          {resolvedLocation && (
            <Text style={m.resolvedCoords}>
              ✓ {resolvedLocation.latitude.toFixed(4)}°, {resolvedLocation.longitude.toFixed(4)}°
            </Text>
          )}

          {/* Public rolls share frame locations, so this waits for the social features. */}
          {SOCIAL_ENABLED && (<>
          <Text style={m.label}>Visibility</Text>
          <View style={m.toggleRow}>
            <View>
              <Text style={m.toggleLabel}>Public roll</Text>
              <Text style={m.toggleSub}>Visible on your public profile</Text>
            </View>
            <Switch
              value={rollIsPublic}
              onValueChange={setRollIsPublic}
              trackColor={{ false: COLORS.border, true: COLORS.amberDim }}
              thumbColor={rollIsPublic ? COLORS.amber : COLORS.textDim}
            />
          </View>
          </>)}

          {showDevFields && (<>
          <Text style={m.sectionLabel}>Development</Text>
          <Text style={m.label}>Developer</Text>
          <TextInput style={m.input} value={developer} onChangeText={setDeveloper}
            placeholder="e.g. Kodak D-76" placeholderTextColor={COLORS.textDim} />

          <View style={m.row2}>
            <View style={{ flex: 1 }}>
              <Text style={m.label}>Dilution</Text>
              <TextInput style={m.input} value={dilution} onChangeText={setDilution}
                placeholder="e.g. 1+1" placeholderTextColor={COLORS.textDim} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={m.label}>Dev Temp (°{temperatureUnit})</Text>
              <TextInput style={m.input} value={devTemp} onChangeText={setDevTemp}
                placeholder={`e.g. ${temperatureUnit === "F" ? "68°F" : "20°C"}`} placeholderTextColor={COLORS.textDim} />
            </View>
          </View>

          <Text style={m.label}>Dev Time</Text>
          <TextInput style={m.input} value={devTime} onChangeText={setDevTime}
            placeholder="e.g. 8:30" placeholderTextColor={COLORS.textDim} />

          <View style={m.row2}>
            <View style={{ flex: 1 }}>
              <Text style={m.label}>Push / Pull</Text>
              <TextInput style={m.input} value={pushPull} onChangeText={setPushPull}
                placeholder="e.g. +2, -1" placeholderTextColor={COLORS.textDim} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={m.label}>Fixer</Text>
              <TextInput style={m.input} value={fixer} onChangeText={setFixer}
                placeholder="e.g. Rapid Fixer" placeholderTextColor={COLORS.textDim} />
            </View>
          </View>

          <Text style={m.label}>Photo-Flo / Wetting Agent</Text>
          <View style={m.segmented}>
            <TouchableOpacity style={[m.segment, photoFlo === false && m.segmentActive]}
              onPress={() => setPhotoFlo(photoFlo === false ? undefined : false)}>
              <Text style={[m.segmentText, photoFlo === false && m.segmentTextActive]}>Not Used</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[m.segment, photoFlo === true && m.segmentActive]}
              onPress={() => setPhotoFlo(photoFlo === true ? undefined : true)}>
              <Text style={[m.segmentText, photoFlo === true && m.segmentTextActive]}>Used</Text>
            </TouchableOpacity>
          </View>
          </>)}

          <View style={m.actions}>
            <TouchableOpacity style={m.btnSecondary} onPress={onClose}>
              <Text style={m.btnSecondaryText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[m.btnPrimary, !!frameError && m.btnDisabled]} onPress={handleSave}>
              <Text style={m.btnPrimaryText}>Save</Text>
            </TouchableOpacity>
          </View>

          <Modal visible={cameraPickerOpen} transparent animationType="slide"
            onRequestClose={() => setCameraPickerOpen(false)}>
            <View style={m.overlay}>
              <View style={m.innerSheet}>
                <Text style={m.title}>Camera</Text>
                {pickableCameras(cameras, rolls, roll.cameraId).map((c) => (
                  <TouchableOpacity key={c.id} style={[m.option, cameraId === c.id && m.optionActive]}
                    onPress={() => { setCameraId(c.id); setCameraPickerOpen(false); }}>
                    <Text style={[m.optionText, cameraId === c.id && m.optionTextActive]}>{c.name}</Text>
                  </TouchableOpacity>
                ))}
                <TouchableOpacity style={m.cancelBtn} onPress={() => setCameraPickerOpen(false)}>
                  <Text style={m.cancelText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          </Modal>

          <Modal visible={filmPickerOpen} transparent animationType="slide"
            onRequestClose={() => setFilmPickerOpen(false)}>
            <View style={m.overlay}>
              <View style={m.innerSheet}>
                <Text style={m.title}>Film Stock</Text>
                {filmStocks.map((f) => (
                  <TouchableOpacity key={f.id} style={[m.option, filmStockId === f.id && m.optionActive]}
                    onPress={() => { if (f.id !== filmStockId) setShotIso(""); setFilmStockId(f.id); setFilmPickerOpen(false); }}>
                    <Text style={[m.optionText, filmStockId === f.id && m.optionTextActive]}>{f.name}</Text>
                    <Text style={m.optionSub}>ISO {f.iso}</Text>
                  </TouchableOpacity>
                ))}
                <TouchableOpacity style={m.cancelBtn} onPress={() => setFilmPickerOpen(false)}>
                  <Text style={m.cancelText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          </Modal>
        </ScrollView>
      </View>
    </Modal>
  );
}

// ── Main Screen ───────────────────────────────────────────────────────────────


// ── Film strip helpers ────────────────────────────────────────────────────────

function FilmStripScan({ path }: { path: string }) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const layout = size && size.width > 0 && size.height > 0
    ? filmStripScanLayout(size.width, size.height, PHOTO_W, PHOTO_H)
    : null;

  return (
    <View style={fs.framePhoto}>
      <View style={layout ? { width: layout.frameWidth, height: layout.frameHeight } : fs.framePhoto}>
        <ScanThumb
          path={path}
          onSize={setSize}
          style={layout ? {
            position: "absolute",
            width: layout.imageWidth,
            height: layout.imageHeight,
            left: layout.left,
            top: layout.top,
            transform: [{ rotate: `${layout.rotation}deg` }],
          } : fs.framePhoto}
        />
      </View>
    </View>
  );
}

// ── Film Strip Modal ──────────────────────────────────────────────────────────

function FilmStripModal({
  visible,
  roll,
  filmStockName,
  onClose,
  onFramePress,
}: {
  visible: boolean;
  roll: { id: string; name?: string; filmStockId: string; frameCount: number; shots: import("@/types").Shot[] };
  filmStockName: string;
  onClose: () => void;
  onFramePress: (shotId: string) => void;
}) {
  const [focusedIdx, setFocusedIdx] = useState(-1);
  const [zoomedShotId, setZoomedShotId] = useState<string | null>(null);

  // Full frame array: logged shots + empty slots for unlogged frames
  const allFrames = Array.from({ length: roll.frameCount }, (_, i) => {
    const frameNum = i + 1;
    const shot = roll.shots.find((s) => s.frame === frameNum);
    return { frame: frameNum, id: shot?.id ?? null, scanUri: shot?.scanUri };
  });

  const scannedFrames = allFrames.filter((f) => f.scanUri && f.id) as { frame: number; id: string; scanUri: string }[];
  const zoomedLbIdx = zoomedShotId ? scannedFrames.findIndex((f) => f.id === zoomedShotId) : -1;

  // Reset state when modal closes
  useEffect(() => {
    if (!visible) { setFocusedIdx(-1); setZoomedShotId(null); }
  }, [visible]);

  // Keyboard navigation for web
  useEffect(() => {
    if (!visible || Platform.OS !== "web") return;
    const d = (globalThis as unknown as { document?: Document }).document;
    if (!d) return;
    const handler = (e: KeyboardEvent) => {
      if (zoomedShotId) {
        // Lightbox open: navigate scanned frames or close
        if (e.key === "ArrowRight" && zoomedLbIdx < scannedFrames.length - 1)
          setZoomedShotId(scannedFrames[zoomedLbIdx + 1].id);
        else if (e.key === "ArrowLeft" && zoomedLbIdx > 0)
          setZoomedShotId(scannedFrames[zoomedLbIdx - 1].id);
        else if (e.key === "Escape") setZoomedShotId(null);
      } else {
        // Strip cursor navigation
        if (e.key === "ArrowRight") setFocusedIdx((i) => Math.min(i < 0 ? 0 : i + 1, allFrames.length - 1));
        else if (e.key === "ArrowLeft") setFocusedIdx((i) => Math.max(i < 0 ? 0 : i - 1, 0));
        else if ((e.key === "Enter" || e.key === " ") && focusedIdx >= 0) {
          const f = allFrames[focusedIdx];
          if (f?.id) {
            if (f.scanUri) setZoomedShotId(f.id);
            else onFramePress(f.id);
          }
        } else if (e.key === "Escape") onClose();
      }
    };
    d.addEventListener("keydown", handler);
    return () => d.removeEventListener("keydown", handler);
  }, [visible, focusedIdx, zoomedShotId, zoomedLbIdx]);

  // Flat row of holes across the full strip — equal HOLE_GAP between every hole.
  // flip=true swaps inner/outer padding so the row facing the photo has the small gap.
  function SprocketRow({ flip = false }: { flip?: boolean }) {
    return (
      <View style={[
        fs.sprocketRow,
        {
          paddingTop:    flip ? SPROCKET_INNER : SPROCKET_OUTER,
          paddingBottom: flip ? SPROCKET_OUTER : SPROCKET_INNER,
          paddingHorizontal: HOLE_GAP / 2,
        },
      ]}>
        <View style={{ flexDirection: "row", gap: HOLE_GAP }}>
          {Array.from({ length: allFrames.length * 8 }).map((_, i) => (
            <View key={i} style={fs.sprocketHole} />
          ))}
        </View>
      </View>
    );
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={fs.overlay}>
        <View style={fs.sheet}>
          {/* Header */}
          <View style={fs.header}>
            <View>
              <Text style={fs.headerTitle}>{roll.name ?? filmStockName}</Text>
              <Text style={fs.headerSub}>{filmStockName} · {roll.frameCount} exp</Text>
            </View>
            <TouchableOpacity onPress={onClose}>
              <Text style={fs.closeBtn}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* The strip */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={fs.stripScroll}
            contentContainerStyle={fs.stripContent}>
            <View>
              {/* Film strip body */}
              <View style={fs.stripBody}>
                {/* Top sprockets */}
                <SprocketRow />
                {/* Frames */}
                <View style={fs.framesRow}>
                  {allFrames.map((f, idx) => (
                    <TouchableOpacity
                      key={f.frame}
                      style={[fs.frameCell, focusedIdx === idx && fs.frameCellFocused]}
                      activeOpacity={f.id ? 0.75 : 1}
                      onPress={() => {
                        if (!f.id) return;
                        if (f.scanUri) setZoomedShotId(f.id);
                        else onFramePress(f.id);
                      }}
                    >
                      {f.scanUri ? (
                        <FilmStripScan key={f.scanUri} path={f.scanUri} />
                      ) : (
                        <View style={fs.frameEmpty} />
                      )}
                    </TouchableOpacity>
                  ))}
                </View>
                {/* Bottom sprockets */}
                <SprocketRow flip />
              </View>

              {/* Frame numbers — scroll in sync below the strip */}
              <View style={fs.numbersRow}>
                {allFrames.map((f) => (
                  <View key={f.frame} style={fs.numberCell}>
                    <Text style={[fs.numberText, { color: "#d4c8b8" }]}>
                      {String(f.frame).padStart(2, "0")}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          </ScrollView>

          <TouchableOpacity style={fs.closeFullBtn} onPress={onClose}>
            <Text style={fs.closeFullBtnText}>Close</Text>
          </TouchableOpacity>
          {Platform.OS === "web" && (
            <Text style={fs.keyHint}>← →  browse  ·  enter / tap  open  ·  esc  close</Text>
          )}
        </View>

        {/* Photo viewer over the strip: swipe between scans, tap outside to close */}
        {zoomedShotId && zoomedLbIdx >= 0 && (
          <ScanViewer
            frames={scannedFrames.map((f) => {
              const sh = roll.shots.find((x) => x.id === f.id);
              return {
                ...f,
                caption: [sh?.subject, [sh?.shutter, sh?.aperture].filter(Boolean).join(" · ")].filter(Boolean).join("  ·  "),
              };
            })}
            index={zoomedLbIdx}
            onIndexChange={(i) => setZoomedShotId(scannedFrames[i]?.id ?? null)}
            onClose={() => setZoomedShotId(null)}
          />
        )}
      </View>
    </Modal>
  );
}

// ── Roll Map Modal ────────────────────────────────────────────────────────────

function RollMapModal({
  visible,
  shots,
  onClose,
  onMarkerPress,
}: {
  visible: boolean;
  shots: Shot[];
  onClose: () => void;
  onMarkerPress: (shotId: string) => void;
}) {
  const geoShots = shots.filter((s) => s.location);

  // Centre the map on the average of all tagged locations
  const region = (() => {
    if (!geoShots.length) return null;
    const lats = geoShots.map((s) => s.location!.latitude);
    const lngs = geoShots.map((s) => s.location!.longitude);
    const minLat = Math.min(...lats), maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
    const pad = 0.005;
    return {
      latitude:  (minLat + maxLat) / 2,
      longitude: (minLng + maxLng) / 2,
      latitudeDelta:  Math.max(maxLat - minLat, pad) * 1.4,
      longitudeDelta: Math.max(maxLng - minLng, pad) * 1.4,
    };
  })();

  return (
    <Modal visible={visible} transparent={false} animationType="slide" onRequestClose={onClose}>
      <View style={mp.container}>
        <View style={mp.header}>
          <Text style={mp.title}>Shot Locations</Text>
          <TouchableOpacity onPress={onClose}>
            <Text style={mp.closeBtn}>✕</Text>
          </TouchableOpacity>
        </View>

        {!geoShots.length ? (
          <View style={mp.empty}>
            <Text style={mp.emptyText}>No GPS data yet.{"\n"}Log frames while location is enabled to tag shots.</Text>
          </View>
        ) : Platform.OS === "web" ? (
          // Web: react-native-maps is stubbed — show a coordinate list instead
          <ScrollView style={mp.list}>
            {geoShots.map((s) => (
              <TouchableOpacity key={s.id} style={mp.listRow} onPress={() => { onClose(); onMarkerPress(s.id); }}>
                <Text style={mp.listFrame}>Frame {String(s.frame).padStart(2, "0")}</Text>
                <Text style={mp.listCoord}>{s.location!.latitude.toFixed(5)}, {s.location!.longitude.toFixed(5)}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        ) : (
          region && (
            <MapView style={mp.map} initialRegion={region}>
              {geoShots.map((s) => (
                <Marker
                  key={s.id}
                  coordinate={{ latitude: s.location!.latitude, longitude: s.location!.longitude }}
                  onPress={() => { onClose(); onMarkerPress(s.id); }}
                >
                  <View style={mp.markerBubble}>
                    <Text style={mp.markerText}>{String(s.frame).padStart(2, "0")}</Text>
                  </View>
                </Marker>
              ))}
            </MapView>
          )
        )}
      </View>
    </Modal>
  );
}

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
  const { rolls, cameras, lenses, filmStocks, dropoffs, batches, chemSets, updateRoll, deleteRoll, addShot, deleteShots, addDropoff, updateDropoff, temperatureUnit } = useFilmLogStore();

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
      const { status } = await Location.getForegroundPermissionsAsync();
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
            {(roll.status === "In Scanning" || roll.status === "Archived") && (
              <TouchableOpacity
                style={s.importBtn}
                onPress={() => router.push(`/roll/import?id=${roll.id}`)}
              >
                <Text style={s.importBtnText}>Import Scans</Text>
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
          />
        )}
      </Modal>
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
  backupOk: { fontSize: 14, color: "#87c987", fontFamily: FONTS.sans, marginBottom: 4 },
  backupBad: { fontSize: 14, color: "#ff9588", fontFamily: FONTS.sans, lineHeight: 21 },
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
  actionDelete: { fontSize: 14, color: "#ff9588", fontFamily: FONTS.sans },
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
    backgroundColor: "rgba(16,24,32,0.85)", color: COLORS.amberLight, fontFamily: FONTS.mono, fontSize: 11,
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
  shotThumbNum: { fontSize: 16, color: COLORS.amberDim, fontFamily: FONTS.monoBold },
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

const m = themedStyles(() => ({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.75)", justifyContent: "flex-end" },
  sheet: { backgroundColor: COLORS.bgElevated, borderTopWidth: 1, borderTopColor: COLORS.border, maxHeight: "90%", padding: 24 },
  innerSheet: { backgroundColor: COLORS.bgElevated, borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 20, paddingBottom: 32 },
  title: { fontSize: 16, color: COLORS.amberLight, letterSpacing: 1, textTransform: "uppercase", fontFamily: FONTS.mono, marginBottom: 16 },
  label: { fontSize: 14, color: COLORS.textMuted, letterSpacing: 0.5, textTransform: "uppercase", fontFamily: FONTS.mono, marginBottom: 6, marginTop: 14 },
  sectionLabel: { fontSize: 11, color: COLORS.amber, letterSpacing: 2, textTransform: "uppercase", fontFamily: FONTS.mono, marginTop: 24, paddingTop: 14, borderTopWidth: 1, borderTopColor: COLORS.border },
  input: { borderRadius: RADIUS.md,
    backgroundColor: COLORS.bg, borderWidth: 1, borderColor: COLORS.border,
    color: COLORS.textPrimary, fontFamily: FONTS.sans, fontSize: 16,
    paddingHorizontal: 12, paddingVertical: 10,
  },
  inputMulti: { height: 64, textAlignVertical: "top" },
  row2: { flexDirection: "row", gap: 10 },
  picker: {
    backgroundColor: COLORS.bg, borderWidth: 1, borderColor: COLORS.border,
    paddingHorizontal: 12, paddingVertical: 10,
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
  },
  pickerText: { fontSize: 13, color: COLORS.textPrimary, fontFamily: FONTS.sans },
  pickerPlaceholder: { fontSize: 13, color: COLORS.textDim, fontFamily: FONTS.sans },
  pickerArrow: { fontSize: 20, color: COLORS.textDim },
  segmented: { flexDirection: "row", gap: 8, marginBottom: 4 },
  segment: { borderRadius: RADIUS.sm, flex: 1, paddingVertical: 10, alignItems: "center", borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg },
  segmentActive: { borderRadius: RADIUS.sm, borderColor: COLORS.amber, backgroundColor: COLORS.amberDim },
  segmentText: { fontSize: 13, color: COLORS.textMuted, fontFamily: FONTS.sans },
  segmentTextActive: { color: COLORS.textPrimary },
  errorText: { fontSize: 10, color: COLORS.danger, fontFamily: FONTS.sans, lineHeight: 16, marginBottom: 8 },
  actions: { flexDirection: "row", gap: 12, marginTop: 20, marginBottom: 16 },
  btnPrimary: { borderRadius: RADIUS.md, flex: 1, backgroundColor: COLORS.amber, paddingVertical: 12, alignItems: "center" },
  btnPrimaryText: { color: COLORS.bg, fontFamily: FONTS.sansBold, fontSize: 14 },
  btnSecondary: { borderRadius: RADIUS.md, flex: 1, borderWidth: 1, borderColor: COLORS.border, paddingVertical: 12, alignItems: "center" },
  btnSecondaryText: { color: COLORS.textMuted, fontFamily: FONTS.sansBold, fontSize: 14 },
  btnDisabled: { opacity: 0.4 },
  option: { paddingHorizontal: 20, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.borderSubtle },
  optionActive: { backgroundColor: COLORS.bgCard },
  optionText: { fontSize: 13, color: COLORS.textSecondary, fontFamily: FONTS.sans },
  optionTextActive: { color: COLORS.amber },
  optionSub: { fontSize: 10, color: COLORS.textMuted, fontFamily: FONTS.sans, marginTop: 2 },
  cancelBtn: { marginTop: 8, paddingVertical: 14, alignItems: "center" },
  cancelText: { fontSize: 11, color: COLORS.textMuted, fontFamily: FONTS.sans, letterSpacing: 1 },
  deleteRow: {
    flexDirection: "row", alignItems: "center", gap: 16,
    borderTopWidth: 1, borderTopColor: COLORS.border,
    paddingTop: 16, marginTop: 4, marginBottom: 16,
  },
  deleteBtn: { fontSize: 11, color: COLORS.danger, fontFamily: FONTS.sans, letterSpacing: 1 },
  deleteBtnRect: { borderRadius: RADIUS.md,
    backgroundColor: COLORS.danger, paddingVertical: 12,
    alignItems: "center" as const, width: "100%" as any,
  },
  deleteBtnRectText: {
    color: "#f0e6d0", fontFamily: FONTS.mono,
    fontSize: 11, letterSpacing: 2, textTransform: "uppercase" as const,
  },
  deleteConfirmText: { fontSize: 11, color: COLORS.textMuted, fontFamily: FONTS.sans },
  deleteBtnYes: { fontSize: 11, color: COLORS.danger, fontFamily: FONTS.sans },
  deleteBtnNo: { fontSize: 11, color: COLORS.amber, fontFamily: FONTS.sans },
  scanContainer: { marginBottom: 4 },
  scanPreview: { width: "100%" as any, height: 180, backgroundColor: COLORS.bgCard },
  scanRemoveBtn: { marginTop: 6, alignSelf: "flex-end" as const },
  scanRemoveText: { fontSize: 10, color: COLORS.danger, fontFamily: FONTS.sans, letterSpacing: 0.5 },
  scanAttachBtn: { borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: COLORS.border, borderStyle: "dashed" as const,
    alignItems: "center" as const, justifyContent: "center" as const, backgroundColor: COLORS.bg,
  },
  scanAttachText: { fontSize: 11, color: COLORS.textMuted, fontFamily: FONTS.sans, letterSpacing: 1 },
  scanSection: { marginBottom: 12 },
  cardScroll: { marginBottom: 12 },
  cardRow: { flexDirection: "row" as const, gap: 16, alignItems: "flex-start" as const },
  cardStacked: { flexDirection: "column" as const, alignItems: "stretch" as const },
  cellFlex: { width: "auto" as const, flex: 1, minWidth: 0 },
  cellFull: { width: "100%" as const },
  moreRow: {
    flexDirection: "row" as const, justifyContent: "space-between" as const, alignItems: "center" as const, gap: 8,
    backgroundColor: COLORS.bgCard, borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 11, marginTop: 8, marginBottom: 4,
  },
  moreText: { flex: 1, fontSize: 13, color: COLORS.textSecondary, fontFamily: FONTS.sans },
  moreCount: { fontSize: 12, color: COLORS.textMuted, fontFamily: FONTS.mono },
  sheetFrame: { backgroundColor: COLORS.bgElevated, borderTopWidth: 1, borderTopColor: COLORS.border, maxHeight: "90%" as const },
  sheetScroll: { flexGrow: 0 },
  sheetContent: { padding: 24 },
  actionsSticky: {
    marginTop: 0, marginBottom: 0, paddingHorizontal: 24, paddingTop: 12, paddingBottom: 20,
    borderTopWidth: 1, borderTopColor: COLORS.border, backgroundColor: COLORS.bgElevated,
  },
  fieldsCol: { justifyContent: "flex-start" as const },
  fieldsRow: { flexDirection: "row" as const, gap: 8, marginBottom: 2 },
  fieldCell: { width: 250 },
  notesCell: { width: 508 },
  scanAttachIcon: { fontSize: 24, color: COLORS.textDim, lineHeight: 28 },
  scanAttachLabel: { fontSize: 9, color: COLORS.textDim, fontFamily: FONTS.sans, letterSpacing: 1, textTransform: "uppercase" as const, marginTop: 4 },
  orientRow: { flexDirection: "row" as const, gap: 8, marginTop: 8 },
  orientBtn: { borderRadius: RADIUS.md,
    paddingVertical: 6, paddingHorizontal: 14,
    borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg,
  },
  orientBtnActive: { borderRadius: RADIUS.md, borderColor: COLORS.amber, backgroundColor: COLORS.amberDim },
  rotationHint: { fontSize: 12, color: COLORS.textMuted, fontFamily: FONTS.sans, marginTop: 6 },
  orientBtnText: { fontSize: 10, color: COLORS.textMuted, fontFamily: FONTS.sans, letterSpacing: 1, textTransform: "uppercase" as const },
  orientBtnTextActive: { color: COLORS.textPrimary },
  resolveBtn: { borderRadius: RADIUS.md,
    width: 42, borderWidth: 1, borderColor: COLORS.amber,
    alignItems: "center", justifyContent: "center",
  },
  resolveBtnText: { fontSize: 16 },
  resolvedCoords: {
    fontSize: 9, color: COLORS.amber, fontFamily: FONTS.sans,
    letterSpacing: 0.5, marginTop: 4,
  },
  starRow: { flexDirection: "row", gap: 8, marginBottom: 2 },
  star: { fontSize: 24, color: COLORS.border },
  starFilled: { color: COLORS.amber },
  tagInputRow: { flexDirection: "row", gap: 8 },
  tagAddBtn: { borderRadius: RADIUS.md,
    width: 42, borderWidth: 1, borderColor: COLORS.amber,
    alignItems: "center", justifyContent: "center",
  },
  tagAddText: { fontSize: 20, color: COLORS.amber, lineHeight: 24 },
  tagChips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  tagChip: { borderRadius: RADIUS.sm,
    backgroundColor: COLORS.bgElevated, borderWidth: 1, borderColor: COLORS.amberDim,
    paddingHorizontal: 8, paddingVertical: 4,
  },
  tagChipText: { fontSize: 10, color: COLORS.amber, fontFamily: FONTS.mono, letterSpacing: 0.5 },
  scanZoomHint: {
    position: "absolute", bottom: 6, right: 6,
    backgroundColor: "rgba(0,0,0,0.55)",
    paddingHorizontal: 6, paddingVertical: 3,
  },
  scanZoomHintText: { fontSize: 14, color: "#fff" },
  // Internal scan lightbox
  scanLbOverlay: {
    position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: "rgba(0,0,0,0.93)",
    alignItems: "center", justifyContent: "center",
  },
  scanLbClose: { position: "absolute", top: 16, right: 16, padding: 8, zIndex: 2 },
  scanLbCloseText: { fontSize: 20, color: "rgba(255,255,255,0.85)" },
  scanLbImageWrap: { width: "90%", flex: 1, marginVertical: 48, alignItems: "center", justifyContent: "center" },
  scanLbHint: {
    fontSize: 9, color: "rgba(255,255,255,0.35)", fontFamily: FONTS.sans,
    letterSpacing: 0.8, paddingBottom: 20,
  },
  toggleRow: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    backgroundColor: COLORS.bg, borderWidth: 1, borderColor: COLORS.border,
    paddingHorizontal: 12, paddingVertical: 12,
  },
  toggleLabel: { fontSize: 13, color: COLORS.textPrimary, fontFamily: FONTS.sans },
  toggleSub: { fontSize: 9, color: COLORS.textMuted, fontFamily: FONTS.sans, marginTop: 2 },
}));

// ── Film strip stylesheet ─────────────────────────────────────────────────────

const PHOTO_W    = 120;
const PHOTO_H    = 80;   // 3:2 landscape — matches real 35mm frame proportion
const BRAND_H    = 7;
const HOLE_W     = 7;     // whole number avoids pixel-rounding size differences
const HOLE_H     = 9.5;
// FRAME_W = PHOTO_W + 5: the inter-frame gap is 5px (PHOTO_W+20 original → /4 = 5)
const FRAME_W    = PHOTO_W + 5;
// Slot width per hole so all 8 per frame align evenly across the strip
const HOLE_SLOT  = FRAME_W / 8;           // 15.625
const HOLE_GAP   = HOLE_SLOT - HOLE_W;    // 8.625 — equal gap between every hole
// Outer pad (hole → film edge) = 7; inner pad (hole → photo) = 7/4 = 1.75
const SPROCKET_OUTER = 7;
const SPROCKET_INNER = 1.75;
const SPROCKET_H = SPROCKET_OUTER + HOLE_H + SPROCKET_INNER; // 18.25

const fs = themedStyles(() => ({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.85)", justifyContent: "flex-end" },
  sheet: {
    backgroundColor: COLORS.bgElevated,
    borderTopWidth: 1, borderTopColor: COLORS.border,
    paddingTop: 20, paddingBottom: 32,
  },
  header: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start",
    paddingHorizontal: 20, marginBottom: 16,
  },
  headerTitle: {
    fontSize: 13, color: COLORS.textPrimary, fontFamily: FONTS.sans, letterSpacing: 1,
  },
  headerSub: {
    fontSize: 10, color: COLORS.textMuted, fontFamily: FONTS.sans,
    letterSpacing: 0.5, marginTop: 2,
  },
  closeBtn: { fontSize: 16, color: COLORS.textDim, paddingLeft: 16 },

  stripScroll: { flexGrow: 0 },
  stripContent: { paddingHorizontal: 20 },

  stripBody: {
    backgroundColor: "#6b2810",
    borderWidth: 1, borderColor: "#3d1608",
  },
  brandStripe: { height: BRAND_H },
  sprocketRow: {
    height: SPROCKET_H,
    backgroundColor: "transparent",
  },
  sprocketHole: {
    width: HOLE_W, height: HOLE_H,
    backgroundColor: "#f0ebe0",
    borderRadius: 1,
  },

  framesRow: { flexDirection: "row" },
  frameCell: {
    width: FRAME_W,
    paddingVertical: 0,
    paddingHorizontal: (FRAME_W - PHOTO_W) / 2,
    backgroundColor: "transparent",
  },
  framePhoto: { width: PHOTO_W, height: PHOTO_H, alignItems: "center", justifyContent: "center" },
  frameEmpty: {
    width: PHOTO_W, height: PHOTO_H,
    backgroundColor: "#080808",
    borderWidth: 0,
  },

  numbersRow: { flexDirection: "row", paddingTop: 6 },
  numberCell: { width: FRAME_W, alignItems: "center" },
  numberText: { fontSize: 9, fontFamily: FONTS.mono, letterSpacing: 1 },

  closeFullBtn: { borderRadius: RADIUS.md,
    marginTop: 20, marginHorizontal: 20,
    borderWidth: 1, borderColor: COLORS.border,
    paddingVertical: 12, alignItems: "center",
  },
  closeFullBtnText: {
    fontSize: 14, color: COLORS.textMuted, fontFamily: FONTS.sansBold,
  },
  frameCellFocused: {
    borderWidth: 2, borderColor: COLORS.amber,
  },
  keyHint: {
    fontSize: 9, color: COLORS.textDim, fontFamily: FONTS.sans,
    letterSpacing: 0.8, textAlign: "center", marginTop: 10,
  },
  // Internal lightbox
}));

// ── Roll map stylesheet ───────────────────────────────────────────────────────

const mp = themedStyles(() => ({
  container: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    paddingHorizontal: 20, paddingTop: 56, paddingBottom: 16,
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  title: { fontSize: 13, color: COLORS.amber, fontFamily: FONTS.mono, letterSpacing: 2, textTransform: "uppercase" },
  closeBtn: { fontSize: 20, color: COLORS.textDim, paddingLeft: 16 },
  map: { flex: 1 },
  markerBubble: {
    backgroundColor: COLORS.amber, paddingHorizontal: 6, paddingVertical: 3,
    borderRadius: 2,
  },
  markerText: { fontSize: 10, color: COLORS.bg, fontFamily: FONTS.sansBold },
  empty: { flex: 1, justifyContent: "center", alignItems: "center", padding: 40 },
  emptyText: { fontSize: 12, color: COLORS.textDim, fontFamily: FONTS.sans, textAlign: "center", lineHeight: 20 },
  list: { flex: 1 },
  listRow: {
    paddingHorizontal: 20, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: COLORS.borderSubtle,
  },
  listFrame: { fontSize: 11, color: COLORS.amber, fontFamily: FONTS.mono, letterSpacing: 1 },
  listCoord: { fontSize: 10, color: COLORS.textDim, fontFamily: FONTS.sans, marginTop: 2 },
}));
