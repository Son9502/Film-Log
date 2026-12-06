import { useState, useEffect } from "react";
import { View, Text, TouchableOpacity, TextInput, Modal, ScrollView, ActivityIndicator } from "react-native";
import * as Location from "expo-location";
import { useFilmLogStore } from "@/store";
import { COLORS, LIGHTING_CONDITIONS, FILTER_OPTIONS, WEATHER_CONDITIONS, MAX_STARS } from "@/constants";
import { uid } from "@/utils";
import { Shot } from "@/types";
import Dropdown from "@/components/Dropdown";
import { frameLensOverride, lensChoices } from "@/utils/lens";
import { geocodeLocationText } from "@/utils/geocode";
import { m } from "@/components/roll/modalStyles";

// ── Log Frame Modal ───────────────────────────────────────────────────────────

export function LogFrameModal({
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
      if (useFilmLogStore.getState().autoLocation) Location.requestForegroundPermissionsAsync().catch(() => {});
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
    if (!location && !locationLabel.trim() && useFilmLogStore.getState().autoLocation) {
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
