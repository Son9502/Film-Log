import { useEffect, useRef, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Platform, TextInput, Switch } from "react-native";
import { useRouter } from "expo-router";
import { COLORS, SOCIAL_ENABLED, FONTS, RADIUS } from "@/constants";
import { useFilmLogStore } from "@/store";
import { signOut, deleteMyAccount } from "@/services/supabase";
import { buildXlsx } from "@/utils/exportXlsx";
import { saveBinaryFile, saveZipFile, XLSX_MIME } from "@/utils/exportFiles";
import { todayISO } from "@/utils";
import { buildScanArchive } from "@/utils/exportZip";
import { exportCurrentLocalSnapshot } from "@/utils/snapshotExport";
import SyncPanel from "@/components/SyncPanel";
import { ShrinkScansPanel } from "@/components/ShrinkScansPanel";
import { TwoFactorPanel } from "@/components/TwoFactorPanel";
import { colorScheme, themedStyles } from "@/theme/themedStyles";
import { ACCENTS, COLOR_MODES, FONT_CHOICES, TEXT_SIZES, fontStacks } from "@/theme/appearance";
import { RESET_WORD, resetConfirmed, resetSummary, resetSummaryLines } from "@/utils/factoryReset";
import { DELETE_WORD, deleteConfirmed } from "@/utils/accountDeletion";
import { ROLL_CARD_STYLES } from "@/utils/rollCover";
import { RollCardSketch } from "@/components/RollCardSketch";

// Where Settings was scrolled to. Changing the font, size or colour rebuilds every screen
// (so all styles pick it up), which would otherwise jump this page back to the top.
let savedScrollY = 0;

export default function SettingsScreen() {
  const scrollRef = useRef<{ scrollTo: (o: { y: number; animated?: boolean }) => void } | null>(null);
  useEffect(() => {
    if (savedScrollY <= 0) return;
    const y = savedScrollY;
    // After layout, so the content is tall enough to scroll that far.
    const t = setTimeout(() => scrollRef.current?.scrollTo({ y, animated: false }), 0);
    return () => clearTimeout(t);
  }, []);
  const router = useRouter();
  const {
    user, clearUserData, rolls, cameras, lenses, filmStocks,
    temperatureUnit, distanceUnit, setTemperatureUnit, setDistanceUnit,
    appearance, setAppearance, advisor, setAdvisor, rollCardStyle, setRollCardStyle, autoLocation, setAutoLocation,
  } = useFilmLogStore();
  const [exportMsg, setExportMsg] = useState("");
  const [scanExportMsg, setScanExportMsg] = useState("");
  const [snapshotMsg, setSnapshotMsg] = useState("");
  // Factory reset
  const { purchases, dropoffs, chemSets, batches, journals, lenses: allLenses, resetAllData } = useFilmLogStore();
  const [resetOpen, setResetOpen] = useState(false);
  const [resetTyped, setResetTyped] = useState("");
  const [resetting, setResetting] = useState(false);
  const [resetMsg, setResetMsg] = useState("");
  const resetLines = resetSummaryLines(resetSummary({ rolls, purchases, dropoffs, chemSets, batches, journals, lenses: allLenses, cameras, filmStocks }));
  // Account deletion
  const clearAllData = useFilmLogStore((st) => st.clearAllData);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteTyped, setDeleteTyped] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteMsg, setDeleteMsg] = useState("");
  const runDeleteAccount = async () => {
    setDeleting(true);
    setDeleteMsg("Deleting your account…");
    try {
      await deleteMyAccount();
      // The account is gone: clear this device and return to sign-in.
      clearAllData();
      await signOut().catch(() => {});
    } catch (e) {
      setDeleteMsg(e instanceof Error ? e.message : String(e));
      setDeleting(false);
    }
  };
  const runReset = async () => {
    setResetting(true);
    setResetMsg("Deleting…");
    try {
      const problems = await resetAllData();
      setResetMsg(problems.length
        ? `Deleted on this device. Some things couldn't be deleted in the cloud yet: ${problems.join("; ")}. Try again later.`
        : "All your data was deleted. Film Log starts fresh on this account.");
      setResetTyped("");
      setResetOpen(false);
    } finally {
      setResetting(false);
    }
  };

  const exportData = async () => {
    const names = {
      film: (id: string) => filmStocks.find((f) => f.id === id)?.name ?? id,
      camera: (id: string) => cameras.find((c) => c.id === id)?.name ?? id,
      lens: (id: string) => lenses.find((l) => l.id === id)?.name,
    };
    try {
      await saveBinaryFile(`filmlog-${todayISO()}.xlsx`, buildXlsx(rolls, names), XLSX_MIME);
      setExportMsg(`Exported ${rolls.length} rolls.`);
    } catch (e) {
      setExportMsg(`Export failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const exportScans = async () => {
    const names = {
      film: (id: string) => filmStocks.find((f) => f.id === id)?.name ?? id,
      camera: (id: string) => cameras.find((c) => c.id === id)?.name ?? id,
      lens: (id: string) => lenses.find((l) => l.id === id)?.name,
    };
    try {
      setScanExportMsg("Preparing archive…");
      const archive = await buildScanArchive(rolls, names);
      await saveZipFile("filmlog-scans.zip", archive.bytes);
      setScanExportMsg(`Exported ${archive.scanCount} scans with frame metadata.`);
    } catch (e) {
      setScanExportMsg(`Scan export failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const exportSnapshot = async () => {
    try {
      await exportCurrentLocalSnapshot();
      setSnapshotMsg("Download or share opened. Confirm the file was saved.");
    } catch (e) {
      console.error("Local snapshot export failed:", e);
      setSnapshotMsg(`Snapshot failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  return (
    <ScrollView
      ref={scrollRef as never}
      style={s.screen}
      contentContainerStyle={s.container}
      scrollEventThrottle={100}
      onScroll={(e) => { savedScrollY = e.nativeEvent.contentOffset.y; }}
    >
      <Text style={s.sectionLabel}>Sync</Text>
      <SyncPanel />
      <View style={{ height: 24 }} />
      <Text style={s.sectionLabel}>General</Text>
      <TouchableOpacity style={s.row} onPress={() => router.push("/settings/gear")}>
        <View>
          <Text style={s.rowLabel}>My Gear</Text>
          <Text style={s.rowSub}>Cameras, lenses &amp; film stocks</Text>
        </View>
        <Text style={s.arrow}>›</Text>
      </TouchableOpacity>
      <TouchableOpacity style={s.row} onPress={exportData}>
        <View>
          <Text style={s.rowLabel}>Export Data (Spreadsheet)</Text>
          <Text style={s.rowSub}>{exportMsg || "One .xlsx: all rolls, all frames, and a sheet per roll"}</Text>
        </View>
        <Text style={s.arrow}>›</Text>
      </TouchableOpacity>
      <TouchableOpacity style={s.row} onPress={exportScans}>
        <View>
          <Text style={s.rowLabel}>Export Scans (ZIP)</Text>
          <Text style={s.rowSub}>{scanExportMsg || "Your scan previews, with frame metadata"}</Text>
        </View>
        <Text style={s.arrow}>›</Text>
      </TouchableOpacity>
      <TouchableOpacity style={s.row} onPress={exportSnapshot}>
        <View style={{ flex: 1 }}>
          <Text style={s.rowLabel}>Export Local Snapshot (JSON)</Text>
          <Text style={s.rowSub}>{snapshotMsg || "Private device data only; scans not included. No in-app restore yet."}</Text>
        </View>
        <Text style={s.arrow}>›</Text>
      </TouchableOpacity>
      <TouchableOpacity style={s.row} onPress={() => router.push("/help")}>
        <View>
          <Text style={s.rowLabel}>Help &amp; Feedback</Text>
          <Text style={s.rowSub}>The intro, common questions, report a problem</Text>
        </View>
        <Text style={s.arrow}>›</Text>
      </TouchableOpacity>
      <View style={s.row}>
        <TouchableOpacity style={{ flex: 1 }} onPress={() => router.push("/advisor")} accessibilityRole="button">
          <Text style={s.rowLabel}>Film Advisor</Text>
          <Text style={s.rowSub}>{advisor.enabled ? "On: ask from the Rolls tab. Notes " + (advisor.shareNotes ? "shared" : "not shared") : "Off. Advice on film and exposure from your log"}</Text>
        </TouchableOpacity>
        <Switch
          value={advisor.enabled}
          onValueChange={(v) => (v ? router.push("/advisor") : setAdvisor({ enabled: false }))}
          accessibilityLabel="Film advisor"
          trackColor={{ false: COLORS.borderSubtle, true: COLORS.amberDim }}
          thumbColor={advisor.enabled ? COLORS.amberLight : COLORS.textMuted}
        />
      </View>
      <TouchableOpacity style={s.row} onPress={() => router.push("/privacy")}>
        <View>
          <Text style={s.rowLabel}>Privacy Policy</Text>
          <Text style={s.rowSub}>What Film Log stores and where</Text>
        </View>
        <Text style={s.arrow}>›</Text>
      </TouchableOpacity>
      <TouchableOpacity style={s.row} onPress={() => router.push("/settings/stats")}>
        <View>
          <Text style={s.rowLabel}>Stats &amp; Badges</Text>
          <Text style={s.rowSub}>Overview &amp; achievements</Text>
        </View>
        <Text style={s.arrow}>›</Text>
      </TouchableOpacity>
      {SOCIAL_ENABLED && (
        <TouchableOpacity style={s.row} onPress={() => router.push("/settings/profile")}>
          <View>
            <Text style={s.rowLabel}>My Profile</Text>
            <Text style={s.rowSub}>Handle, bio &amp; public visibility</Text>
          </View>
          <Text style={s.arrow}>›</Text>
        </TouchableOpacity>
      )}

      <Text style={[s.sectionLabel, { marginTop: 28 }]}>Appearance</Text>
      <View style={s.appRow}>
        <Text style={s.rowLabel}>Mode</Text>
        <View style={s.appChoices}>
          {COLOR_MODES.map((m) => {
            const on = (appearance.mode ?? "dark") === m.id;
            return (
              <TouchableOpacity
                key={m.id}
                style={[s.appChoice, on && s.appChoiceOn]}
                onPress={() => setAppearance({ mode: m.id })}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${m.label} mode${m.id === "auto" ? ", follows your device" : ""}`}
              >
                <Text style={[s.appChoiceText, on && s.appChoiceTextOn]}>{m.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        {appearance.mode === "auto" && <Text style={s.appNote}>Follows your device's light or dark setting.</Text>}
      </View>
      <View style={s.appRow}>
        <Text style={s.rowLabel}>Text size</Text>
        <View style={s.appChoices}>
          {TEXT_SIZES.map((t) => {
            const on = appearance.textSize === t.id;
            return (
              <TouchableOpacity
                key={t.id}
                style={[s.appChoice, on && s.appChoiceOn]}
                onPress={() => setAppearance({ textSize: t.id })}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`Text size ${t.label}`}
              >
                <Text style={[s.appChoiceText, on && s.appChoiceTextOn]}>{t.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
      <View style={s.appRow}>
        <Text style={s.rowLabel}>Font</Text>
        <View style={s.appChoices}>
          {FONT_CHOICES.map((f) => {
            const on = appearance.font === f.id;
            // Each option is drawn in its own font, so you can see it before choosing.
            const stacks = fontStacks(f.id, Platform.OS);
            const preview = stacks ? { fontFamily: stacks.sans } : { fontFamily: FONTS.sans };
            return (
              <TouchableOpacity
                key={f.id}
                style={[s.appChoice, s.fontChoice, on && s.appChoiceOn]}
                onPress={() => setAppearance({ font: f.id })}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`Font ${f.label}`}
              >
                <Text style={[s.appChoiceText, on && s.appChoiceTextOn, preview]}>{f.label}</Text>
                <Text style={[s.fontNote, preview]}>{f.note}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
      <View style={s.appRow}>
        <Text style={s.rowLabel}>Accent colour</Text>
        <View style={s.appChoices}>
          {ACCENTS.map((a) => {
            const on = appearance.accent === a.id;
            return (
              <TouchableOpacity
                key={a.id}
                style={[s.appChoice, s.accentChoice, on && { borderColor: a[colorScheme()].amberLight }]}
                onPress={() => setAppearance({ accent: a.id })}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`Accent ${a.label}`}
              >
                <View style={[s.swatch, { backgroundColor: a[colorScheme()].amberLight }]} />
                <Text style={[s.appChoiceText, on && { color: a[colorScheme()].amberLight }]}>{a.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <View style={s.appRow}>
        <Text style={s.rowLabel}>Roll cards</Text>
        <View style={s.appChoices}>
          {ROLL_CARD_STYLES.map((c) => {
            const on = rollCardStyle === c.id;
            return (
              <TouchableOpacity
                key={c.id}
                style={[s.appChoice, s.fontChoice, on && s.appChoiceOn]}
                onPress={() => setRollCardStyle(c.id)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`Roll cards: ${c.label}`}
              >
                <View style={s.cardChoiceRow}>
                  <RollCardSketch variant={c.id} mini />
                  <View style={s.cardChoiceText}>
                    <Text style={[s.appChoiceText, on && s.appChoiceTextOn]}>{c.label}</Text>
                    <Text style={s.fontNote}>{c.note}</Text>
                  </View>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Preview: the styles below follow the choices above, as every screen does. */}
      <View style={s.preview} accessibilityLabel="Preview of the chosen text size, font and colour">
        <Text style={s.previewLabel}>PREVIEW</Text>
        <Text style={s.previewTitle}>Walking in Monochrome</Text>
        <Text style={s.previewMono}>HP5+ · ISO 1600 · 10 / 36</Text>
        <Text style={s.previewBody}>Overcast afternoon by the river. Pushed two stops, so develop for 1600.</Text>
        <View style={s.previewRow}>
          <View style={s.previewBtn}><Text style={s.previewBtnText}>Log Frame</Text></View>
          <Text style={s.previewSmall}>Loaded Nov 27, 2026</Text>
        </View>
        <Text style={[s.previewLabel, s.previewSubLabel]}>ROLL CARD</Text>
        <RollCardSketch variant={rollCardStyle} />
      </View>

      <Text style={[s.sectionLabel, { marginTop: 28 }]}>Units</Text>
      <View style={s.unitRow}>
        <Text style={s.rowLabel}>Temperature</Text>
        <View style={s.unitChoices}>
          {(["C", "F"] as const).map((unit) => (
            <TouchableOpacity
              key={unit}
              style={[s.unitChoice, temperatureUnit === unit && s.unitChoiceOn]}
              onPress={() => setTemperatureUnit(unit)}
            >
              <Text style={[s.unitText, temperatureUnit === unit && s.unitTextOn]}>°{unit}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
      <View style={s.unitRow}>
        <Text style={s.rowLabel}>Distance</Text>
        <View style={s.unitChoices}>
          {(["km", "mi"] as const).map((unit) => (
            <TouchableOpacity
              key={unit}
              style={[s.unitChoice, distanceUnit === unit && s.unitChoiceOn]}
              onPress={() => setDistanceUnit(unit)}
            >
              <Text style={[s.unitText, distanceUnit === unit && s.unitTextOn]}>{unit}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <Text style={[s.sectionLabel, { marginTop: 28 }]}>Location</Text>
      <View style={s.row}>
        <View style={{ flex: 1 }}>
          <Text style={s.rowLabel}>Tag new frames with your location</Text>
          <Text style={s.rowSub}>
            {autoLocation
              ? "On: each logged frame gets your phone's position (when you've allowed location). It's never shared unless you choose to."
              : "Off: frames get no position. You can still type a place, or use \"Use my location\" on a roll."}
          </Text>
        </View>
        <Switch
          value={autoLocation}
          onValueChange={setAutoLocation}
          accessibilityLabel="Tag new frames with your location"
          trackColor={{ false: COLORS.borderSubtle, true: COLORS.amberDim }}
          thumbColor={autoLocation ? COLORS.amberLight : COLORS.textMuted}
        />
      </View>

      <Text style={[s.sectionLabel, { marginTop: 28 }]}>Account</Text>
      <View style={s.accountCard}>
        <Text style={s.accountFieldLabel}>Signed in as</Text>
        <Text style={s.accountEmail}>{user?.email}</Text>
      </View>
      <TwoFactorPanel />
      <TouchableOpacity
        style={s.signOutBtn}
        onPress={async () => {
          await signOut();
          clearUserData();
        }}
      >
        <Text style={s.signOutText}>Sign out</Text>
      </TouchableOpacity>

      {user && <Text style={[s.sectionLabel, { marginTop: 32 }]}>Cloud storage</Text>}
      <ShrinkScansPanel />

      <Text style={[s.sectionLabel, { marginTop: 32 }]}>Reset</Text>
      {!resetOpen ? (
        <>
          <TouchableOpacity style={s.resetBtn} onPress={() => { setResetOpen(true); setResetMsg(""); }} accessibilityRole="button">
            <Text style={s.resetBtnText}>Delete all my data…</Text>
          </TouchableOpacity>
          <Text style={s.resetNote}>Starts Film Log over on this account. Your account, profile and settings stay.</Text>
          {!!resetMsg && <Text style={s.resetDone}>{resetMsg}</Text>}
        </>
      ) : (
        <View style={s.resetPanel}>
          <Text style={s.resetTitle}>This deletes, here and in the cloud:</Text>
          {resetLines.length > 0
            ? resetLines.map((l) => <Text key={l} style={s.resetLine}>• {l}</Text>)
            : <Text style={s.resetLine}>Nothing: there's no data to delete.</Text>}
          <Text style={s.resetNote}>
            It can't be undone. Export first with Export Data and Export Scans above if you want a copy.
            Sign out on your other phones and browsers first, or they may upload their copies of your stash and gear again.
          </Text>
          <Text style={s.resetNote}>Type {RESET_WORD} to confirm.</Text>
          <TextInput
            style={s.resetInput}
            value={resetTyped}
            onChangeText={setResetTyped}
            placeholder={RESET_WORD}
            placeholderTextColor={COLORS.textDim}
            autoCapitalize="characters"
            autoCorrect={false}
            accessibilityLabel={`Type ${RESET_WORD} to confirm`}
          />
          <View style={s.resetActions}>
            <TouchableOpacity style={s.resetKeep} onPress={() => { setResetOpen(false); setResetTyped(""); }} disabled={resetting}>
              <Text style={s.resetKeepText}>Keep my data</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[s.resetGo, (!resetConfirmed(resetTyped) || resetting) && s.resetGoDisabled]}
              onPress={runReset}
              disabled={!resetConfirmed(resetTyped) || resetting}
            >
              <Text style={s.resetGoText}>{resetting ? "Deleting…" : "Delete everything"}</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <Text style={[s.sectionLabel, { marginTop: 32 }]}>Delete account</Text>
      {!deleteOpen ? (
        <>
          <TouchableOpacity style={s.resetBtn} onPress={() => { setDeleteOpen(true); setDeleteMsg(""); }} accessibilityRole="button">
            <Text style={s.resetBtnText}>Delete my account…</Text>
          </TouchableOpacity>
          <Text style={s.resetNote}>Deletes your account and everything in it. To keep the account and start over, use Reset above.</Text>
        </>
      ) : (
        <View style={s.resetPanel}>
          <Text style={s.resetTitle}>This permanently deletes:</Text>
          <Text style={s.resetLine}>• Your account ({user?.email}), profile and profile photo</Text>
          {resetLines.map((l) => <Text key={l} style={s.resetLine}>• {l}</Text>)}
          <Text style={s.resetNote}>
            It can't be undone, and you'll be signed out. Export first with Export Data and Export Scans above if you want a copy.
            You can sign up again with the same email later, starting empty.
          </Text>
          <Text style={s.resetNote}>Type {DELETE_WORD} to confirm.</Text>
          <TextInput
            style={s.resetInput}
            value={deleteTyped}
            onChangeText={setDeleteTyped}
            placeholder={DELETE_WORD}
            placeholderTextColor={COLORS.textDim}
            autoCapitalize="characters"
            autoCorrect={false}
            accessibilityLabel={`Type ${DELETE_WORD} to confirm`}
          />
          {!!deleteMsg && <Text style={[s.resetNote, { color: COLORS.dangerLight }]}>{deleteMsg}</Text>}
          <View style={s.resetActions}>
            <TouchableOpacity style={s.resetKeep} onPress={() => { setDeleteOpen(false); setDeleteTyped(""); setDeleteMsg(""); }} disabled={deleting}>
              <Text style={s.resetKeepText}>Keep my account</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[s.resetGo, (!deleteConfirmed(deleteTyped) || deleting) && s.resetGoDisabled]}
              onPress={runDeleteAccount}
              disabled={!deleteConfirmed(deleteTyped) || deleting}
            >
              <Text style={s.resetGoText}>{deleting ? "Deleting…" : "Delete account"}</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const s = themedStyles(() => ({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  container: { padding: 20, paddingBottom: 40 },

  sectionLabel: {
    fontSize: 11, color: COLORS.amber, letterSpacing: 3,
    textTransform: "uppercase", fontFamily: FONTS.mono,
    marginBottom: 8, paddingBottom: 8,
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },

  row: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: COLORS.borderSubtle,
  },
  rowLabel: { fontSize: 15, color: COLORS.textPrimary, fontFamily: FONTS.sans },
  rowSub: { fontSize: 13, color: COLORS.textMuted, fontFamily: FONTS.sans, marginTop: 2, flexShrink: 1 },
  arrow: { fontSize: 20, color: COLORS.textDim },
  preview: { marginTop: 12, borderRadius: RADIUS.lg, backgroundColor: COLORS.bgCard, padding: 14, gap: 6, borderWidth: 1, borderColor: COLORS.borderSubtle },
  previewSubLabel: { marginTop: 10 },
  cardChoiceRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  cardChoiceText: { flex: 1 },
  previewLabel: { fontFamily: FONTS.mono, fontSize: 11, letterSpacing: 2, color: COLORS.textMuted },
  previewTitle: { fontFamily: FONTS.sansBold, fontSize: 18, color: COLORS.textPrimary },
  previewMono: { fontFamily: FONTS.mono, fontSize: 13, color: COLORS.amberLight },
  previewBody: { fontFamily: FONTS.sans, fontSize: 14, lineHeight: 20, color: COLORS.textSecondary },
  previewRow: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 4 },
  previewBtn: { backgroundColor: COLORS.amber, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 8 },
  previewBtnText: { fontFamily: FONTS.sansBold, fontSize: 14, color: COLORS.bg },
  previewSmall: { fontFamily: FONTS.sans, fontSize: 12, color: COLORS.textMuted },
  unitRow: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.borderSubtle,
  },
  unitChoices: { flexDirection: "row", gap: 6 },
  unitChoice: { minWidth: 48, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.md, paddingVertical: 7, alignItems: "center" },
  unitChoiceOn: { borderColor: COLORS.amber, backgroundColor: COLORS.bgCard },
  unitText: { fontSize: 13, color: COLORS.textMuted, fontFamily: FONTS.sans },
  unitTextOn: { color: COLORS.amberLight },

  appRow: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: COLORS.borderSubtle, gap: 10 },
  appChoices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  appChoice: {
    borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.md,
    paddingHorizontal: 12, paddingVertical: 8, alignItems: "center",
  },
  appChoiceOn: { borderColor: COLORS.amberLight, backgroundColor: COLORS.bgCard },
  appChoiceText: { fontSize: 14, color: COLORS.textSecondary, fontFamily: FONTS.sans },
  appChoiceTextOn: { color: COLORS.amberLight },
  appNote: { fontFamily: FONTS.sans, fontSize: 12, color: COLORS.textMuted, marginTop: 6 },
  fontChoice: { alignItems: "flex-start", minWidth: 150, flexGrow: 1 },
  fontNote: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  accentChoice: { flexDirection: "row", gap: 8 },
  swatch: { width: 14, height: 14, borderRadius: 7 },

  accountCard: { borderRadius: RADIUS.lg,
    backgroundColor: COLORS.bgCard, padding: 14, marginBottom: 14,
  },
  accountFieldLabel: {
    fontSize: 14, color: COLORS.textSecondary, fontFamily: FONTS.mono,
    letterSpacing: 1.5, textTransform: "uppercase", marginBottom: 4,
  },
  accountEmail: { fontSize: 16, color: COLORS.textPrimary, fontFamily: FONTS.sans },

  signOutBtn: { borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: COLORS.danger,
    minHeight: 48, paddingVertical: 12, alignItems: "center", justifyContent: "center",
  },
  signOutText: { fontSize: 15, color: COLORS.dangerLight, fontFamily: FONTS.sansBold },

  resetBtn: { borderRadius: RADIUS.md, backgroundColor: COLORS.dangerBg, borderWidth: 1, borderColor: COLORS.danger, minHeight: 48, alignItems: "center", justifyContent: "center", marginTop: 4 },
  resetBtnText: { fontSize: 15, color: COLORS.dangerLight, fontFamily: FONTS.sansBold },
  resetNote: { fontSize: 13, color: COLORS.textMuted, fontFamily: FONTS.sans, lineHeight: 19, marginTop: 8 },
  resetDone: { fontSize: 13, color: COLORS.textSecondary, fontFamily: FONTS.sans, lineHeight: 19, marginTop: 8 },
  resetPanel: { borderRadius: RADIUS.lg, backgroundColor: COLORS.dangerBg, borderWidth: 1, borderColor: COLORS.danger, padding: 14, marginTop: 4 },
  resetTitle: { fontSize: 15, color: COLORS.dangerLight, fontFamily: FONTS.sansBold, marginBottom: 6 },
  resetLine: { fontSize: 14, color: COLORS.textPrimary, fontFamily: FONTS.sans, lineHeight: 21 },
  resetInput: {
    borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, color: COLORS.textPrimary,
    fontFamily: FONTS.mono, fontSize: 15, paddingHorizontal: 12, minHeight: 44, marginTop: 8,
  },
  resetActions: { flexDirection: "row", justifyContent: "space-between", gap: 10, marginTop: 12 },
  resetKeep: { flex: 1, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, minHeight: 44, alignItems: "center", justifyContent: "center" },
  resetKeepText: { fontSize: 14, color: COLORS.textSecondary, fontFamily: FONTS.sansBold },
  resetGo: { flex: 1, borderRadius: RADIUS.md, backgroundColor: COLORS.danger, borderWidth: 1, borderColor: COLORS.dangerLight, minHeight: 44, alignItems: "center", justifyContent: "center" },
  resetGoDisabled: { opacity: 0.4 },
  resetGoText: { fontSize: 14, color: COLORS.textPrimary, fontFamily: FONTS.sansBold },
}));
