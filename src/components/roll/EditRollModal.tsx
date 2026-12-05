import { useState } from "react";
import { View, Text, TouchableOpacity, TextInput, Modal, ScrollView, ActivityIndicator, Switch } from "react-native";
import * as Location from "expo-location";
import { useFilmLogStore } from "@/store";
import { COLORS, FRAME_COUNT_OPTIONS, SOCIAL_ENABLED } from "@/constants";
import { validateFrameCountChange, hasDuplicateRollName, pickableCameras } from "@/utils";
import { displayStoredTemperature, storedTemperature } from "@/utils/units";
import ShotIsoField from "@/components/ShotIsoField";
import ExpiredFilmField from "@/components/ExpiredFilmField";
import { isValidExpiry } from "@/utils/expiredFilm";
import { stockProcess } from "@/utils/filmMatch";
import Dropdown from "@/components/Dropdown";
import { lensChoices } from "@/utils/lens";
import { geocodeLocationText } from "@/utils/geocode";
import { m } from "@/components/roll/modalStyles";

// ── Edit Roll Modal ───────────────────────────────────────────────────────────

export function EditRollModal({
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
