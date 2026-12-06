import { useState, useEffect } from "react";
import { View, Text, TouchableOpacity, TextInput, Modal, ScrollView, Image, ActivityIndicator, Platform, useWindowDimensions, Alert } from "react-native";
import { pickScansFromFiles, pickScansFromPhotos } from "@/utils/pickScans";
import { friendlyUploadError, logUploadError } from "@/utils/scanUploadSafety";
import * as Location from "expo-location";
import { useFilmLogStore } from "@/store";
import { COLORS, LIGHTING_CONDITIONS, FILTER_OPTIONS, WEATHER_CONDITIONS, MAX_STARS } from "@/constants";
import { Shot, RollStatus } from "@/types";
import { uploadScan } from "@/services/supabase";
import { fitScanPreview } from "@/utils/scanLayout";
import { readScanImageSize } from "@/utils/scanImageSize";
import { deleteConfirmText } from "@/utils/frameSelection";
import { ScanThumb } from "@/components/ScanThumb";
import Dropdown from "@/components/Dropdown";
import { useLayout } from "@/hooks/useLayout";
import { moreDetailsCount } from "@/utils/frameEditor";
import { frameLensId, frameLensOverride, lensChoices } from "@/utils/lens";
import { geocodeLocationText } from "@/utils/geocode";
import { m } from "@/components/roll/modalStyles";

// ── Edit Shot Modal ───────────────────────────────────────────────────────────

export function EditShotModal({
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

          {scanError && <Text style={{ color: COLORS.dangerLight, fontSize: 14, marginBottom: 8 }}>{scanError}</Text>}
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
