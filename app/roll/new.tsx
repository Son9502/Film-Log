import { useEffect, useRef, useState } from "react";
import { STAGE_CHOICES, isValidLoadDate, newRollStage, type RollStage } from "@/utils/rollStage";
import LabDropoffModal, { type DropoffInput } from "@/components/LabDropoffModal";
import {
  View, Text, TextInput, TouchableOpacity,
  ScrollView, Modal, FlatList, StyleSheet, Switch,
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useFilmLogStore } from "@/store";
import { COLORS, FRAME_COUNT_OPTIONS, SOCIAL_ENABLED, UNKNOWN_CAMERA_ID, FONTS, RADIUS } from "@/constants";
import { uid, todayISO, rollsRemaining, hasDuplicateRollName, pickableCameras } from "@/utils";
import ShotIsoField from "@/components/ShotIsoField";
import ExpiredFilmField from "@/components/ExpiredFilmField";
import { stockProcess } from "@/utils/filmMatch";
import { formatExpiry, isValidExpiry } from "@/utils/expiredFilm";
import Dropdown from "@/components/Dropdown";
import { backOrReplace } from "@/utils/navigation";
import { themedStyles } from "@/theme/themedStyles";
import { defaultLensFor, lensChoices } from "@/utils/lens";

// ── Generic picker modal ──────────────────────────────────────────────────────

function PickerModal<T extends { id: string; name: string }>({
  visible,
  title,
  items,
  selectedId,
  onSelect,
  onClose,
  renderSub,
}: {
  visible: boolean;
  title: string;
  items: T[];
  selectedId: string;
  onSelect: (item: T) => void;
  onClose: () => void;
  renderSub?: (item: T) => string;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={m.overlay}>
        <View style={m.sheet}>
          <Text style={m.sheetTitle}>{title}</Text>
          <FlatList
            data={items}
            keyExtractor={(i) => i.id}
            style={{ maxHeight: 340 }}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[m.option, item.id === selectedId && m.optionSelected]}
                onPress={() => { onSelect(item); onClose(); }}
              >
                <Text style={[m.optionText, item.id === selectedId && m.optionTextSelected]}>
                  {item.name}
                </Text>
                {renderSub && (
                  <Text style={m.optionSub}>{renderSub(item)}</Text>
                )}
              </TouchableOpacity>
            )}
          />
          <TouchableOpacity style={m.cancelBtn} onPress={onClose}>
            <Text style={m.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

// ── New Roll Screen ───────────────────────────────────────────────────────────

export default function NewRollScreen() {
  const router = useRouter();
  const { purchaseId } = useLocalSearchParams<{ purchaseId?: string }>();
  const { rolls, cameras, lenses, filmStocks, purchases, dropoffs, addRoll, loadRollFromPurchase, addCamera, addDropoff } = useFilmLogStore();
  // Adding a roll that's at a lab: the lab's details are asked for before it's saved.
  const [labDetailsOpen, setLabDetailsOpen] = useState(false);
  const cameraChoices = pickableCameras(cameras, rolls);
  const available = purchases.filter((p) => rollsRemaining(p) > 0);
  const [selectedPurchaseId, setSelectedPurchaseId] = useState(
    available.find((p) => p.id === purchaseId)?.id ?? available[0]?.id ?? ""
  );
  const [skipInventory, setSkipInventory] = useState(false);
  const purchase = skipInventory ? undefined : available.find((p) => p.id === selectedPurchaseId);

  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [cameraId, setCameraId] = useState(cameraChoices[0]?.id ?? UNKNOWN_CAMERA_ID);
  // Starts with the camera's usual lens and follows camera changes, until you pick one yourself.
  const [lensId, setLensId] = useState<string | undefined>(() => defaultLensFor(cameras.find((c) => c.id === cameraId), lenses));
  const lensPicked = useRef(false);
  useEffect(() => {
    if (!lensPicked.current) setLensId(defaultLensFor(cameras.find((c) => c.id === cameraId), lenses));
  }, [cameraId]);
  const [newCameraOpen, setNewCameraOpen] = useState(cameraChoices.length === 0);
  const [newCameraName, setNewCameraName] = useState("");

  function handleAddCamera() {
    const name = newCameraName.trim();
    if (!name) return;
    const existing = cameras.find((c) => c.name.trim().toLowerCase() === name.toLowerCase());
    if (existing) {
      setCameraId(existing.id);
    } else {
      const camera = { id: uid(), name, isCustom: true };
      addCamera(camera);
      setCameraId(camera.id);
    }
    setNewCameraName("");
    setNewCameraOpen(false);
  }
  const [filmStockId, setFilmStockId] = useState(purchase?.filmStockId ?? filmStocks[0]?.id ?? "");
  const stockName = (id: string) => filmStocks.find((f) => f.id === id)?.name ?? "Unknown film";
  const [shotIso, setShotIso] = useState(""); // empty = box speed
  const [manualExpiry, setManualExpiry] = useState(""); // for film not from the inventory
  const [compStops, setCompStops] = useState(0); // extra exposure for the film's age
  const expiresAt = purchase ? purchase.expiresAt ?? "" : manualExpiry;
  /** A different film: start again at box speed with no age compensation. */
  const resetRating = () => { setShotIso(""); setCompStops(0); };
  const [frameCount, setFrameCount] = useState(36);
  const [customFrames, setCustomFrames] = useState("");
  const [useCustomFrames, setUseCustomFrames] = useState(false);

  const [isPublic, setIsPublic] = useState(false);
  // Where the roll is in the process: new rolls start Shooting, older ones can join part-way.
  const [stage, setStage] = useState<RollStage>("Shooting");
  const [loadDate, setLoadDate] = useState("");
  const today = todayISO();
  const loadDateBad = stage !== "Shooting" && loadDate.trim() !== "" && !isValidLoadDate(loadDate.trim(), today);
  const [cameraPickerOpen, setCameraPickerOpen] = useState(false);

  const selectedCamera = cameras.find((c) => c.id === cameraId);
  const selectedFilm = filmStocks.find((f) => f.id === filmStockId);

  const resolvedFrameCount = useCustomFrames ? (parseInt(customFrames) || 0) : frameCount;

  function handleSubmit() {
    if (resolvedFrameCount <= 0) return;
    if (loadDateBad) return;
    if (!purchase && manualExpiry.trim() && !isValidExpiry(manualExpiry)) return;
    if (stage === "In Lab") { setLabDetailsOpen(true); return; }
    saveRoll();
  }

  /** Saves the roll; `lab` links it to a lab drop-off (new or one already open). */
  function saveRoll(lab?: { dropoffId: string; droppedOffAt: string }) {
    const roll = {
      id: uid(),
      name: name.trim() || undefined,
      cameraId,
      lensId,
      filmStockId,
      iso: (parseInt(shotIso, 10) > 0 ? shotIso : selectedFilm?.iso.toString()) ?? "400",
      notes: notes.trim() || undefined,
      expiresAt: expiresAt.trim() || undefined,
      expiryCompStops: compStops || undefined,
      frameCount: resolvedFrameCount,
      ...newRollStage(stage, loadDate.trim(), today),
      ...(lab ? { labDropoffId: lab.dropoffId, labAt: lab.droppedOffAt } : {}),
      shots: [],
      isPublic: SOCIAL_ENABLED && isPublic,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    } as const;
    if (purchase) loadRollFromPurchase(purchase.id, { ...roll, shots: [] });
    else addRoll({ ...roll, shots: [] });
    backOrReplace(router, "/(tabs)");
  }

  if (available.length === 0 && !skipInventory) {
    return (
      <View style={[s.container, s.content, { justifyContent: "center" }]}>
        <Text style={s.emptyTitle}>No film in stock</Text>
        <Text style={s.emptySub}>Add what you've bought to your inventory, then load a roll from it.</Text>
        <TouchableOpacity style={s.submitBtn} onPress={() => router.replace("/(tabs)/inventory")}>
          <Text style={s.submitText}>Add film to inventory</Text>
        </TouchableOpacity>
        <TouchableOpacity style={{ alignItems: "center", marginTop: 20 }} onPress={() => setSkipInventory(true)}>
          <Text style={s.skipText}>Log a roll without inventory</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <ScrollView style={s.container} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">

      {/* Inventory source */}
      {purchase && (
        <>
          <Text style={s.label}>Load from inventory</Text>
          <Dropdown
            items={available.map((p) => ({
              id: p.id,
              label: stockName(p.filmStockId),
              sub: `${rollsRemaining(p)} left${p.expiresAt ? ` · exp ${formatExpiry(p.expiresAt)}` : ""}`,
            }))}
            selectedId={purchase.id}
            onSelect={(i) => {
              setSelectedPurchaseId(i.id);
              const p = available.find((x) => x.id === i.id);
              if (p) { setFilmStockId(p.filmStockId); resetRating(); }
            }}
          />
          <TouchableOpacity onPress={() => { setSkipInventory(true); resetRating(); }}>
            <Text style={[s.skipText, { marginTop: 8 }]}>Not from inventory</Text>
          </TouchableOpacity>
        </>
      )}

      {/* Roll Name */}
      <Text style={s.label}>Roll Name (optional)</Text>
      <TextInput
        style={s.input}
        value={name}
        onChangeText={setName}
        placeholder="e.g. Yosemite Trip"
        placeholderTextColor={COLORS.textDim}
      />
      {hasDuplicateRollName(name, rolls) && (
        <Text style={s.nameWarning}>Another roll has this name. You can still create a separate roll.</Text>
      )}

      {/* Camera */}
      <Text style={s.label}>Camera</Text>
      {cameraChoices.length > 0 && (
        <TouchableOpacity style={s.picker} onPress={() => setCameraPickerOpen(true)}>
          <Text style={s.pickerText}>{selectedCamera?.name ?? "Select camera"}</Text>
          <Text style={s.pickerArrow}>›</Text>
        </TouchableOpacity>
      )}
      {newCameraOpen ? (
        <View style={s.addCameraRow}>
          <TextInput
            style={[s.input, { flex: 1 }]}
            value={newCameraName}
            onChangeText={setNewCameraName}
            onSubmitEditing={handleAddCamera}
            placeholder="Your camera, e.g. Nikon FE"
            placeholderTextColor={COLORS.textDim}
          />
          <TouchableOpacity style={s.addCameraBtn} onPress={handleAddCamera}>
            <Text style={s.addCameraBtnText}>Add</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity onPress={() => setNewCameraOpen(true)}>
          <Text style={[s.skipText, { marginTop: 8 }]}>+ Add a camera</Text>
        </TouchableOpacity>
      )}
      {cameraChoices.length === 0 && (
        <Text style={s.pickerSub}>Optional: without one, the roll is saved with an unknown camera.</Text>
      )}

      {/* Lens (optional) */}
      <Text style={s.label}>Lens (optional)</Text>
      {lenses.length > 0 ? (
        <Dropdown
          items={[{ id: "none", label: "No lens" }, ...lensChoices(lenses, cameraId, { cameraName: (id) => cameras.find((c) => c.id === id)?.name })]}
          selectedId={lensId ?? "none"}
          onSelect={(i) => { lensPicked.current = true; setLensId(i.id === "none" ? undefined : i.id); }}
          placeholder="No lens"
        />
      ) : (
        <Text style={s.pickerSub}>Add your lenses in Settings → My Gear to record which one you used.</Text>
      )}

      {/* Film Stock */}
      <Text style={s.label}>Film Stock</Text>
      {purchase ? (
        <View style={s.picker}>
          <View>
            <Text style={s.pickerText}>{selectedFilm?.name ?? "Unknown film"}</Text>
            {selectedFilm && <Text style={s.pickerSub}>ISO {selectedFilm.iso}</Text>}
          </View>
        </View>
      ) : (
        <Dropdown
          items={filmStocks.map((f) => ({ id: f.id, label: f.name, sub: `ISO ${f.iso}` }))}
          selectedId={filmStockId}
          onSelect={(i) => { setFilmStockId(i.id); resetRating(); }}
          placeholder="Select film stock"
        />
      )}
      <ExpiredFilmField
        boxIso={selectedFilm?.iso}
        process={stockProcess(selectedFilm)}
        expiresAt={expiresAt}
        onExpiresAtChange={purchase ? undefined : setManualExpiry}
        compStops={compStops}
        onCompChange={setCompStops}
        shotIso={shotIso}
        onShotIsoChange={setShotIso}
        labelStyle={s.label}
      />
      <ShotIsoField boxIso={selectedFilm?.iso} value={shotIso} onChange={setShotIso} labelStyle={s.label} ageCompStops={compStops} />

      {/* Frame Count */}
      <Text style={s.label}>Frame Count</Text>
      <View style={s.segmented}>
        {FRAME_COUNT_OPTIONS.map((n) => (
          <TouchableOpacity
            key={n}
            style={[s.segment, !useCustomFrames && frameCount === n && s.segmentActive]}
            onPress={() => { setFrameCount(n); setUseCustomFrames(false); }}
          >
            <Text style={[s.segmentText, !useCustomFrames && frameCount === n && s.segmentTextActive]}>
              {n}
            </Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity
          style={[s.segment, useCustomFrames && s.segmentActive]}
          onPress={() => setUseCustomFrames(true)}
        >
          <Text style={[s.segmentText, useCustomFrames && s.segmentTextActive]}>Other</Text>
        </TouchableOpacity>
      </View>
      {useCustomFrames && (
        <TextInput
          style={[s.input, { marginTop: 8 }]}
          value={customFrames}
          onChangeText={setCustomFrames}
          placeholder="e.g. 27"
          placeholderTextColor={COLORS.textDim}
          keyboardType="number-pad"
        />
      )}

      {/* Stage */}
      <Text style={s.label}>Stage</Text>
      <View style={s.stageList} accessibilityRole="radiogroup">
        {STAGE_CHOICES.map((c) => {
          const on = stage === c.status;
          return (
            <TouchableOpacity
              key={c.status}
              style={[s.stage, on && s.stageOn]}
              onPress={() => setStage(c.status)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
            >
              <Text style={[s.stageLabel, on && s.stageLabelOn]}>{c.label}</Text>
              <Text style={s.stageSub}>{c.sub}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {stage !== "Shooting" && (
        <>
          <Text style={s.label}>Loaded on (optional)</Text>
          <TextInput
            style={s.input}
            value={loadDate}
            onChangeText={setLoadDate}
            placeholder={`YYYY-MM-DD, e.g. ${today}`}
            placeholderTextColor={COLORS.textDim}
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel="Date the roll was loaded"
          />
          {loadDateBad && <Text style={s.nameWarning}>Use a date like {today}, not in the future.</Text>}
          {stage === "In Lab" && <Text style={s.stageSub}>Next you'll add the lab's details: which lab, when you dropped it off, and what they're doing.</Text>}
        </>
      )}

      {/* Notes */}
      <Text style={s.label}>Notes (optional)</Text>
      <TextInput
        style={[s.input, s.inputMulti]}
        value={notes}
        onChangeText={setNotes}
        placeholder="Any notes about this roll..."
        placeholderTextColor={COLORS.textDim}
        multiline
        numberOfLines={3}
      />

      {/* Visibility: public rolls share frame locations, so it waits for the social features. */}
      {SOCIAL_ENABLED && (<>
      <Text style={s.label}>Visibility</Text>
      <View style={s.toggleRow}>
        <View>
          <Text style={s.toggleLabel}>Public roll</Text>
          <Text style={s.toggleSub}>Visible to others on your public profile</Text>
        </View>
        <Switch
          value={isPublic}
          onValueChange={setIsPublic}
          trackColor={{ false: COLORS.border, true: COLORS.amberDim }}
          thumbColor={isPublic ? COLORS.amber : COLORS.textDim}
        />
      </View>
      </>)}

      {/* Submit */}
      <TouchableOpacity style={s.submitBtn} onPress={handleSubmit}>
        <Text style={s.submitText}>{purchase && stage === "Shooting" ? "Load Roll" : "Add Roll"}</Text>
      </TouchableOpacity>

      <LabDropoffModal
        visible={labDetailsOpen}
        onClose={() => setLabDetailsOpen(false)}
        onSubmit={(input: DropoffInput) => {
          const now = new Date().toISOString();
          const dropoffId = uid();
          addDropoff({ id: dropoffId, ...input, createdAt: now, updatedAt: now });
          setLabDetailsOpen(false);
          saveRoll({ dropoffId, droppedOffAt: input.droppedOffAt });
        }}
        onReuse={(dropoffId) => {
          const existing = dropoffs.find((d) => d.id === dropoffId);
          if (!existing) return;
          setLabDetailsOpen(false);
          saveRoll({ dropoffId, droppedOffAt: existing.droppedOffAt });
        }}
        previousLabs={Array.from(new Set(dropoffs.map((d) => d.labName)))}
        openDropoffs={dropoffs.filter((d) => !d.pickedUpAt)}
      />

      {/* Pickers */}
      <PickerModal
        visible={cameraPickerOpen}
        title="Select Camera"
        items={cameraChoices}
        selectedId={cameraId}
        onSelect={(c) => setCameraId(c.id)}
        onClose={() => setCameraPickerOpen(false)}
      />

    </ScrollView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const s = themedStyles(() => ({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 20, paddingBottom: 60 },
  label: {
    fontSize: 9, color: COLORS.amber, letterSpacing: 2,
    textTransform: "uppercase", fontFamily: FONTS.mono,
    marginBottom: 6, marginTop: 20,
  },
  input: { borderRadius: RADIUS.md,
    backgroundColor: COLORS.bgCard, borderWidth: 1, borderColor: COLORS.border,
    color: COLORS.textPrimary, fontFamily: FONTS.sans, fontSize: 13,
    paddingHorizontal: 12, paddingVertical: 10,
  },
  inputMulti: { height: 80, textAlignVertical: "top" },
  nameWarning: { color: COLORS.amber, fontFamily: FONTS.sans, fontSize: 11, marginTop: 6 },
  picker: { borderRadius: RADIUS.lg,
    backgroundColor: COLORS.bgCard, paddingHorizontal: 12, paddingVertical: 10,
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
  },
  pickerText: { fontSize: 13, color: COLORS.textPrimary, fontFamily: FONTS.sans },
  pickerSub: { fontSize: 10, color: COLORS.textMuted, fontFamily: FONTS.sans, marginTop: 2 },
  pickerArrow: { fontSize: 20, color: COLORS.textDim },
  segmented: { flexDirection: "row", gap: 8 },
  stageList: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stage: {
    borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bgCard,
    paddingHorizontal: 12, paddingVertical: 10, flexGrow: 1, flexBasis: "45%",
  },
  stageOn: { borderColor: COLORS.amber, backgroundColor: COLORS.amberDim },
  stageLabel: { fontSize: 14, color: COLORS.textSecondary, fontFamily: FONTS.sansBold },
  stageLabelOn: { color: COLORS.textPrimary },
  stageSub: { fontSize: 12, color: COLORS.textMuted, fontFamily: FONTS.sans, marginTop: 2 },
  segment: { borderRadius: RADIUS.sm,
    flex: 1, paddingVertical: 10, alignItems: "center",
    borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bgCard,
  },
  segmentActive: { borderRadius: RADIUS.sm, borderColor: COLORS.amber, backgroundColor: COLORS.amberDim },
  segmentText: { fontSize: 13, color: COLORS.textMuted, fontFamily: FONTS.sans },
  segmentTextActive: { color: COLORS.textPrimary },
  toggleRow: { borderRadius: RADIUS.lg,
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    backgroundColor: COLORS.bgCard, paddingHorizontal: 12, paddingVertical: 12, marginTop: 0,
  },
  toggleLabel: { fontSize: 13, color: COLORS.textPrimary, fontFamily: FONTS.sans },
  toggleSub: { fontSize: 9, color: COLORS.textMuted, fontFamily: FONTS.sans, marginTop: 2 },
  emptyTitle: { fontSize: 16, color: COLORS.textPrimary, fontFamily: FONTS.sans, textAlign: "center" },
  emptySub: { fontSize: 11, color: COLORS.textMuted, fontFamily: FONTS.sans, textAlign: "center", marginTop: 8 },
  addCameraRow: { flexDirection: "row", gap: 8, marginTop: 8 },
  addCameraBtn: { borderRadius: RADIUS.md, backgroundColor: COLORS.amber, paddingHorizontal: 16, justifyContent: "center" },
  addCameraBtnText: { fontSize: 14, color: COLORS.bg, fontFamily: FONTS.sansBold },
  skipText: { fontSize: 10, color: COLORS.textMuted, fontFamily: FONTS.sans, letterSpacing: 1, textDecorationLine: "underline" },
  submitBtn: { borderRadius: RADIUS.md,
    marginTop: 32, backgroundColor: COLORS.amber,
    paddingVertical: 14, alignItems: "center",
  },
  submitText: {
    fontSize: 14, color: COLORS.bg, fontFamily: FONTS.sansBold,
  },
}));

const m = themedStyles(() => ({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.7)", justifyContent: "flex-end" },
  sheet: {
    backgroundColor: COLORS.bgElevated, borderTopWidth: 1,
    borderTopColor: COLORS.border, paddingTop: 20, paddingBottom: 32,
  },
  sheetTitle: {
    fontSize: 9, color: COLORS.amber, letterSpacing: 3, textTransform: "uppercase",
    fontFamily: FONTS.mono, paddingHorizontal: 20, marginBottom: 12,
  },
  option: {
    paddingHorizontal: 20, paddingVertical: 12,
    borderBottomWidth: 1, borderBottomColor: COLORS.borderSubtle,
  },
  optionSelected: { backgroundColor: COLORS.bgCard },
  optionText: { fontSize: 13, color: COLORS.textSecondary, fontFamily: FONTS.sans },
  optionTextSelected: { color: COLORS.amber },
  optionSub: { fontSize: 10, color: COLORS.textMuted, fontFamily: FONTS.sans, marginTop: 2 },
  cancelBtn: { marginTop: 8, paddingVertical: 14, alignItems: "center" },
  cancelText: { fontSize: 11, color: COLORS.textMuted, fontFamily: FONTS.sans, letterSpacing: 1 },
}));
