import { useState } from "react";
import {
  View, Text, ScrollView, TouchableOpacity,
  TextInput, Modal, StyleSheet,
} from "react-native";
import { useFilmLogStore } from "@/store";
import { COLORS, FONTS, RADIUS } from "@/constants";
import { uid, pickableCameras } from "@/utils";
import Dropdown from "@/components/Dropdown";
import { lensChoices, lensName } from "@/utils/lens";
import { Camera, DevProcess, FilmStock, Lens } from "@/types";
import { DEV_PROCESSES, matchFilm } from "@/utils/filmMatch";
import { themedStyles } from "@/theme/themedStyles";

// ── Add/Edit Camera Modal ─────────────────────────────────────────────────────

function CameraModal({
  visible,
  initial,
  lenses,
  onSave,
  onClose,
}: {
  visible: boolean;
  initial?: Camera;
  lenses: Lens[];
  onSave: (c: Camera) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [lensId, setLensId] = useState<string | undefined>(initial?.lensId);

  function handleSave() {
    if (!name.trim()) return;
    onSave({ id: initial?.id ?? uid(), name: name.trim(), isCustom: true, lensId });
    onClose();
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={m.overlay}>
        <View style={m.sheet}>
          <Text style={m.title}>{initial ? "Edit Camera" : "Add Camera"}</Text>
          <Text style={m.label}>Camera Name</Text>
          <TextInput
            style={m.input}
            value={name}
            onChangeText={setName}
            placeholder="e.g. Canon AE-1"
            placeholderTextColor={COLORS.textDim}
            autoFocus
          />
          {lenses.length > 0 && (
            <>
              <Text style={m.label}>Usual or built-in lens</Text>
              <Dropdown
                items={[{ id: "none", label: "No usual lens" }, ...lensChoices(lenses, initial?.id)]}
                selectedId={lensId ?? "none"}
                onSelect={(i) => setLensId(i.id === "none" ? undefined : i.id)}
              />
              <Text style={m.hint}>New rolls on this camera start with this lens. Useful for fixed-lens cameras.</Text>
            </>
          )}
          <View style={m.actions}>
            <TouchableOpacity style={m.btnSecondary} onPress={onClose}>
              <Text style={m.btnSecondaryText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={m.btnPrimary} onPress={handleSave}>
              <Text style={m.btnPrimaryText}>Save</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ── Add/Edit Lens Modal ───────────────────────────────────────────────────────

function LensModal({
  visible,
  initial,
  cameras,
  onSave,
  onClose,
}: {
  visible: boolean;
  initial?: Lens;
  /** Cameras to offer under "Used with". */
  cameras: Camera[];
  onSave: (l: Lens) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [cameraIds, setCameraIds] = useState<string[]>(initial?.cameraIds ?? []);
  const toggleCamera = (id: string) =>
    setCameraIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  function handleSave() {
    if (!name.trim()) return;
    onSave({ id: initial?.id ?? uid(), name: name.trim(), cameraIds: cameraIds.length ? cameraIds : undefined });
    onClose();
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={m.overlay}>
        <View style={m.sheet}>
          <Text style={m.title}>{initial ? "Edit Lens" : "Add Lens"}</Text>
          <Text style={m.label}>Lens Name</Text>
          <TextInput
            style={m.input}
            value={name}
            onChangeText={setName}
            placeholder="e.g. Nikkor 50mm f/1.4"
            placeholderTextColor={COLORS.textDim}
            autoFocus
            onSubmitEditing={handleSave}
          />
          {cameras.length > 0 && (
            <>
              <Text style={m.label}>Used with (optional)</Text>
              <View style={m.chips}>
                {cameras.map((c) => {
                  const on = cameraIds.includes(c.id);
                  return (
                    <TouchableOpacity
                      key={c.id}
                      style={[m.chip, on && m.chipOn]}
                      onPress={() => toggleCamera(c.id)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on }}
                    >
                      <Text style={[m.chipText, on && m.chipTextOn]}>{c.name}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <Text style={m.hint}>Shown first when you pick a lens for a roll on these cameras. Leave empty for any camera.</Text>
            </>
          )}
          <View style={m.actions}>
            <TouchableOpacity style={m.btnSecondary} onPress={onClose}>
              <Text style={m.btnSecondaryText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={m.btnPrimary} onPress={handleSave}>
              <Text style={m.btnPrimaryText}>Save</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ── Add/Edit Film Stock Modal ─────────────────────────────────────────────────

function FilmModal({
  visible,
  initial,
  onSave,
  onClose,
}: {
  visible: boolean;
  initial?: FilmStock;
  onSave: (f: FilmStock) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [iso, setIso] = useState(initial?.iso?.toString() ?? "");
  const [picked, setPicked] = useState<DevProcess | null>(initial?.process ?? null);
  const [error, setError] = useState("");
  // Until the user picks one, suggest the process the reference data knows for this name.
  const guess = name.trim() ? matchFilm({ name, iso: parseInt(iso) || 0 })?.process ?? null : null;
  const process = picked ?? guess;

  function handleSave() {
    if (!name.trim() || !iso.trim()) { setError("Enter a name and ISO."); return; }
    if (!process) { setError("Choose how this film is developed."); return; }
    onSave({ id: initial?.id ?? uid(), name: name.trim(), iso: parseInt(iso), isCustom: true, process });
    onClose();
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={m.overlay}>
        <View style={m.sheet}>
          <Text style={m.title}>{initial ? "Edit Film Stock" : "Add Film Stock"}</Text>
          <Text style={m.label}>Film Name</Text>
          <TextInput
            style={m.input}
            value={name}
            onChangeText={setName}
            placeholder="e.g. CineStill 800T"
            placeholderTextColor={COLORS.textDim}
            autoFocus
          />
          <Text style={m.label}>ISO</Text>
          <TextInput
            style={m.input}
            value={iso}
            onChangeText={setIso}
            placeholder="e.g. 800"
            placeholderTextColor={COLORS.textDim}
            keyboardType="number-pad"
          />
          <Text style={m.label}>Process</Text>
          <View style={m.chips}>
            {DEV_PROCESSES.map((p) => (
              <TouchableOpacity key={p} style={[m.chip, process === p && m.chipOn]} onPress={() => { setPicked(p); setError(""); }}>
                <Text style={[m.chipText, process === p && m.chipTextOn]}>{p}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {!picked && guess ? <Text style={m.hint}>Guessed from the name; tap to change.</Text> : null}
          {error ? <Text style={m.error}>{error}</Text> : null}
          <View style={m.actions}>
            <TouchableOpacity style={m.btnSecondary} onPress={onClose}>
              <Text style={m.btnSecondaryText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={m.btnPrimary} onPress={handleSave}>
              <Text style={m.btnPrimaryText}>Save</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ── Main Screen ───────────────────────────────────────────────────────────────

export default function GearScreen() {
  const { rolls, cameras, lenses, filmStocks, addCamera, updateCamera, deleteCamera, addLens, updateLens, deleteLens, addFilmStock, updateFilmStock, deleteFilmStock } =
    useFilmLogStore();
  // Built-in cameras only appear once a roll uses them.
  const cameraChoices = pickableCameras(cameras, rolls);

  const [cameraModal, setCameraModal] = useState<{ open: boolean; target?: Camera }>({ open: false });
  const [filmModal, setFilmModal] = useState<{ open: boolean; target?: FilmStock }>({ open: false });
  const [lensModal, setLensModal] = useState<{ open: boolean; target?: Lens }>({ open: false });
  const [confirmDelete, setConfirmDelete] = useState<{ type: "camera" | "lens" | "film"; id: string } | null>(null);

  return (
    <ScrollView style={s.container} contentContainerStyle={s.content}>

      {/* ── Cameras ── */}
      <Text style={s.sectionTitle}>Cameras</Text>
      {cameraChoices.length === 0 && <Text style={s.rowLabel}>No cameras yet. Add the ones you shoot with.</Text>}
      {cameraChoices.map((c) => (
        <View key={c.id} style={s.row}>
          <View style={s.rowText}>
            <Text style={s.rowLabel}>{c.name}</Text>
            {lensName(lenses, c.lensId) && <Text style={s.rowSub}>Lens: {lensName(lenses, c.lensId)}</Text>}
          </View>
          {c.isCustom ? (
            confirmDelete?.type === "camera" && confirmDelete.id === c.id ? (
              <View style={s.rowActions}>
                <Text style={s.confirmText}>Delete?</Text>
                <TouchableOpacity onPress={() => { deleteCamera(c.id); setConfirmDelete(null); }} style={s.actionBtn}>
                  <Text style={s.actionDelete}>Yes</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setConfirmDelete(null)} style={s.actionBtn}>
                  <Text style={s.actionEdit}>No</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={s.rowActions}>
                <TouchableOpacity onPress={() => setCameraModal({ open: true, target: c })} style={s.actionBtn}>
                  <Text style={s.actionEdit}>Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setConfirmDelete({ type: "camera", id: c.id })} style={s.actionBtn}>
                  <Text style={s.actionDelete}>Delete</Text>
                </TouchableOpacity>
              </View>
            )
          ) : (
            <Text style={s.defaultBadge}>Default</Text>
          )}
        </View>
      ))}
      <TouchableOpacity style={s.addBtn} onPress={() => setCameraModal({ open: true })}>
        <Text style={s.addBtnText}>+ Add Camera</Text>
      </TouchableOpacity>

      {/* ── Lenses ── */}
      <Text style={[s.sectionTitle, { marginTop: 32 }]}>Lenses</Text>
      {lenses.length === 0 && (
        <Text style={s.rowLabel}>No lenses yet. Add them to record which lens each roll, or frame, was shot with.</Text>
      )}
      {lenses.map((l) => (
        <View key={l.id} style={s.row}>
          <View style={s.rowText}>
            <Text style={s.rowLabel}>{l.name}</Text>
            {l.cameraIds && l.cameraIds.length > 0 && (
              <Text style={s.rowSub}>
                Used with {l.cameraIds.map((id) => cameras.find((c) => c.id === id)?.name ?? "a deleted camera").join(", ")}
              </Text>
            )}
          </View>
          {confirmDelete?.type === "lens" && confirmDelete.id === l.id ? (
            <View style={s.rowActions}>
              <Text style={s.confirmText}>Delete?</Text>
              <TouchableOpacity onPress={() => { deleteLens(l.id); setConfirmDelete(null); }} style={s.actionBtn}>
                <Text style={s.actionDelete}>Yes</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setConfirmDelete(null)} style={s.actionBtn}>
                <Text style={s.actionEdit}>No</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={s.rowActions}>
              <TouchableOpacity onPress={() => setLensModal({ open: true, target: l })} style={s.actionBtn}>
                <Text style={s.actionEdit}>Edit</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setConfirmDelete({ type: "lens", id: l.id })} style={s.actionBtn}>
                <Text style={s.actionDelete}>Delete</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      ))}
      <TouchableOpacity style={s.addBtn} onPress={() => setLensModal({ open: true })}>
        <Text style={s.addBtnText}>+ Add Lens</Text>
      </TouchableOpacity>

      {/* ── Film Stocks ── */}
      <Text style={[s.sectionTitle, { marginTop: 32 }]}>Film Stocks</Text>
      {filmStocks.map((f) => (
        <View key={f.id} style={s.row}>
          <View>
            <Text style={s.rowLabel}>{f.name}</Text>
            <Text style={s.rowSub}>ISO {f.iso}{(f.process ?? matchFilm(f)?.process) ? ` · ${f.process ?? matchFilm(f)?.process}` : " · process not set"}</Text>
          </View>
          {f.isCustom ? (
            confirmDelete?.type === "film" && confirmDelete.id === f.id ? (
              <View style={s.rowActions}>
                <Text style={s.confirmText}>Delete?</Text>
                <TouchableOpacity onPress={() => { deleteFilmStock(f.id); setConfirmDelete(null); }} style={s.actionBtn}>
                  <Text style={s.actionDelete}>Yes</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setConfirmDelete(null)} style={s.actionBtn}>
                  <Text style={s.actionEdit}>No</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={s.rowActions}>
                <TouchableOpacity onPress={() => setFilmModal({ open: true, target: f })} style={s.actionBtn}>
                  <Text style={s.actionEdit}>Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setConfirmDelete({ type: "film", id: f.id })} style={s.actionBtn}>
                  <Text style={s.actionDelete}>Delete</Text>
                </TouchableOpacity>
              </View>
            )
          ) : (
            <Text style={s.defaultBadge}>Default</Text>
          )}
        </View>
      ))}
      <TouchableOpacity style={s.addBtn} onPress={() => setFilmModal({ open: true })}>
        <Text style={s.addBtnText}>+ Add Film Stock</Text>
      </TouchableOpacity>

      {/* ── Modals ── */}
      <CameraModal
        key={`camera-${cameraModal.open ? cameraModal.target?.id ?? "new" : "closed"}`}
        visible={cameraModal.open}
        initial={cameraModal.target}
        lenses={lenses}
        onSave={(c) => cameraModal.target ? updateCamera(c) : addCamera(c)}
        onClose={() => setCameraModal({ open: false })}
      />
      <LensModal
        key={`lens-${lensModal.open ? lensModal.target?.id ?? "new" : "closed"}`}
        visible={lensModal.open}
        initial={lensModal.target}
        cameras={cameraChoices}
        onSave={(l) => lensModal.target ? updateLens(l) : addLens(l)}
        onClose={() => setLensModal({ open: false })}
      />
      <FilmModal
        key={`film-${filmModal.open ? filmModal.target?.id ?? "new" : "closed"}`}
        visible={filmModal.open}
        initial={filmModal.target}
        onSave={(f) => filmModal.target ? updateFilmStock(f) : addFilmStock(f)}
        onClose={() => setFilmModal({ open: false })}
      />

    </ScrollView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const s = themedStyles(() => ({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 20, paddingBottom: 60 },
  sectionTitle: {
    fontSize: 9, color: COLORS.amber, letterSpacing: 3,
    textTransform: "uppercase", fontFamily: FONTS.mono,
    marginBottom: 12, paddingBottom: 8,
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  row: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.borderSubtle,
  },
  rowText: { flex: 1, minWidth: 0, paddingRight: 8 },
  rowLabel: { fontSize: 13, color: COLORS.textPrimary, fontFamily: FONTS.sans },
  rowSub: { fontSize: 10, color: COLORS.textMuted, fontFamily: FONTS.sans, marginTop: 2 },
  rowActions: { flexDirection: "row", gap: 12 },
  actionBtn: { paddingHorizontal: 4 },
  actionEdit: { fontSize: 11, color: COLORS.amber, fontFamily: FONTS.sans },
  actionDelete: { fontSize: 11, color: COLORS.danger, fontFamily: FONTS.sans },
  defaultBadge: { fontSize: 9, color: COLORS.textDim, fontFamily: FONTS.mono, letterSpacing: 1 },
  confirmText: { fontSize: 11, color: COLORS.textMuted, fontFamily: FONTS.sans },
  addBtn: { borderRadius: RADIUS.md,
    marginTop: 12, paddingVertical: 10, borderWidth: 1,
    borderColor: COLORS.amberDim, borderStyle: "dashed", alignItems: "center",
  },
  addBtnText: { fontSize: 11, color: COLORS.amber, fontFamily: FONTS.sans, letterSpacing: 1 },
}));

const m = themedStyles(() => ({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.7)", justifyContent: "flex-end" },
  sheet: { backgroundColor: COLORS.bgElevated, padding: 24, borderTopWidth: 1, borderTopColor: COLORS.border },
  title: {
    fontSize: 11, color: COLORS.amber, letterSpacing: 2,
    textTransform: "uppercase", fontFamily: FONTS.mono, marginBottom: 20,
  },
  label: { fontSize: 9, color: COLORS.textMuted, letterSpacing: 1.5, textTransform: "uppercase", fontFamily: FONTS.mono, marginBottom: 6 },
  input: { borderRadius: RADIUS.md,
    backgroundColor: COLORS.bg, borderWidth: 1, borderColor: COLORS.border,
    color: COLORS.textPrimary, fontFamily: FONTS.sans, fontSize: 13,
    paddingHorizontal: 12, paddingVertical: 10, marginBottom: 16,
  },
  actions: { flexDirection: "row", gap: 12, marginTop: 4 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 8 },
  chip: { borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.border, paddingVertical: 8, paddingHorizontal: 12 },
  chipOn: { borderRadius: RADIUS.sm, borderColor: COLORS.amber, backgroundColor: COLORS.bgCard },
  chipText: { color: COLORS.textMuted, fontFamily: FONTS.mono, fontSize: 12 },
  chipTextOn: { color: COLORS.amberLight },
  hint: { color: COLORS.textDim, fontFamily: FONTS.sans, fontSize: 10, marginBottom: 8 },
  error: { color: COLORS.danger, fontFamily: FONTS.sans, fontSize: 11, marginBottom: 8 },
  btnPrimary: { borderRadius: RADIUS.md, flex: 1, backgroundColor: COLORS.amber, paddingVertical: 12, alignItems: "center" },
  btnPrimaryText: { color: COLORS.bg, fontFamily: FONTS.sansBold, fontSize: 14 },
  btnSecondary: { borderRadius: RADIUS.md, flex: 1, borderWidth: 1, borderColor: COLORS.border, paddingVertical: 12, alignItems: "center" },
  btnSecondaryText: { color: COLORS.textMuted, fontFamily: FONTS.sansBold, fontSize: 14 },
}));
