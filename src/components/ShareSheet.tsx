import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, Switch, Text, TouchableOpacity, View } from "react-native";
import { COLORS, FONTS, RADIUS } from "@/constants";
import { useFilmLogStore } from "@/store";
import { getScanUrl } from "@/services/supabase";
import { storedScanAsJpeg } from "@/services/scanPreview";
import { canShareFiles, shareFiles } from "@/services/shareFiles";
import { themedStyles } from "@/theme/themedStyles";
import { isMissingScanError } from "@/utils/scanErrors";
import { PublicPageSection } from "@/components/PublicPageSection";
import type { Project } from "@/types";
import { lensName } from "@/utils/lens";
import type { FrameHit } from "@/utils/frameSearch";
import { DEFAULT_SHARE_OPTIONS, shareCaption, shareCopy, shareFileName, type ShareOptions } from "@/utils/shareCopies";

/** At most five problems, then a count. */
const listed = (problems: string[]) =>
  problems.slice(0, 5).map((p) => `• ${p}`).join("\n") + (problems.length > 5 ? `\n…and ${problems.length - 5} more` : "");

type Phase =
  | { kind: "options" }
  | { kind: "preparing"; done: number }
  | { kind: "ready"; files: { name: string; bytes: Uint8Array }[]; problems: string[] }
  | { kind: "finished"; message: string };

/**
 * Sends copies of scans to other apps. Copies are made fresh: everything in the file is
 * removed (a phone photo can carry its own GPS), then the frame's film details are written
 * back if wanted. Location stays out unless switched on. Notes never go.
 */
export function ShareSheet({ frames, title, onClose, project }: {
  /** The frames to share; ones without a scan are skipped. Null closes the sheet. */
  frames: FrameHit[] | null;
  title: string;
  onClose: () => void;
  /** Sharing a project also offers its public page (link and QR code). */
  project?: Project;
}) {
  const { filmStocks, cameras, lenses } = useFilmLogStore();
  const [opts, setOpts] = useState<ShareOptions>(DEFAULT_SHARE_OPTIONS);
  const [phase, setPhase] = useState<Phase>({ kind: "options" });
  const scanned = useMemo(() => (frames ?? []).filter((f) => f.shot.scanUri), [frames]);
  useEffect(() => { if (frames) setPhase({ kind: "options" }); }, [frames]);

  const names = useMemo(() => ({
    film: (id: string) => filmStocks.find((f) => f.id === id)?.name ?? id,
    camera: (id: string) => cameras.find((c) => c.id === id)?.name ?? id,
    lens: (id: string) => lensName(lenses, id),
  }), [filmStocks, cameras, lenses]);

  const browserShares = Platform.OS !== "web" || canShareFiles();
  const several = scanned.length > 1;
  const how = Platform.OS === "web"
    ? browserShares
      ? "Opens your browser's share menu."
      : several ? "This browser can't send photos to other apps, so they're downloaded as a ZIP." : "This browser can't send photos to other apps, so it's downloaded."
    : several ? "Several photos are shared as one ZIP; share from the photo viewer to send one straight to an app." : "Opens the share menu.";

  const prepare = async () => {
    setPhase({ kind: "preparing", done: 0 });
    const files: { name: string; bytes: Uint8Array }[] = [];
    const problems: string[] = [];
    const used = new Set<string>();
    for (let i = 0; i < scanned.length; i++) {
      const { roll, shot } = scanned[i];
      setPhase({ kind: "preparing", done: i });
      try {
        const jpeg = await storedScanAsJpeg(await getScanUrl(shot.scanUri!));
        let name = shareFileName(roll, shot, names.film(roll.filmStockId));
        for (let n = 2; used.has(name); n++) name = name.replace(/(_\d+)?\.jpg$/, `_${n}.jpg`);
        used.add(name);
        files.push({ name, bytes: shareCopy(jpeg, roll, shot, names, opts) });
      } catch (e) {
        problems.push(`Frame ${shot.frame}: ${isMissingScanError(e) ? "the scan file is missing from storage" : e instanceof Error ? e.message : String(e)}`);
      }
    }
    if (files.length === 0) {
      setPhase({ kind: "finished", message: `Nothing could be prepared.\n${listed(problems)}` });
      return;
    }
    setPhase({ kind: "ready", files, problems });
  };

  // A separate tap: browsers only open the share menu straight from a click.
  const send = async (files: { name: string; bytes: Uint8Array }[]) => {
    try {
      const outcome = await shareFiles(files, { title, text: shareCaption(scanned, names, opts, several ? title : undefined) });
      if (outcome === "cancelled") return; // still ready; they can try again
      setPhase({ kind: "finished", message: outcome === "saved" ? `Downloaded ${files.length === 1 ? "the photo" : `${files.length} photos as a ZIP`}.` : "Shared." });
    } catch (e) {
      setPhase({ kind: "finished", message: e instanceof Error ? e.message : String(e) });
    }
  };

  const toggle = (label: string, sub: string, value: boolean, onChange: (v: boolean) => void) => (
    <View style={st.toggleRow}>
      <View style={st.toggleText}>
        <Text style={st.toggleLabel}>{label}</Text>
        <Text style={st.toggleSub}>{sub}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        accessibilityLabel={label}
        trackColor={{ false: COLORS.borderSubtle, true: COLORS.amberDim }}
        thumbColor={value ? COLORS.amberLight : COLORS.textMuted}
      />
    </View>
  );

  return (
    <Modal visible={!!frames} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={st.backdrop} onPress={phase.kind === "preparing" ? undefined : onClose} accessibilityLabel="Close">
        <Pressable style={st.sheet} onPress={() => {}}>
          <ScrollView contentContainerStyle={st.scroll} keyboardShouldPersistTaps="handled">
          <Text style={st.title} accessibilityRole="header" numberOfLines={2}>
            Share {scanned.length === 1 ? "this scan" : `${scanned.length} scans`}{several ? ` from “${title}”` : ""}
          </Text>

          {scanned.length === 0 ? (
            <Text style={st.body}>There are no scans here to share yet.</Text>
          ) : phase.kind === "options" ? (
            <>
              {toggle("Film details", "Camera, film, lens, exposure and date in each photo's info", opts.filmDetails, (v) => setOpts((o) => ({ ...o, filmDetails: v })))}
              {toggle("Include location", "Off: GPS is taken out of every copy, including any the scan already had", opts.keepLocation, (v) => setOpts((o) => ({ ...o, keepLocation: v })))}
              <Text style={st.note}>Notes are never included. {how}</Text>
              <TouchableOpacity style={st.primary} onPress={prepare} accessibilityRole="button">
                <Text style={st.primaryText}>Prepare {scanned.length === 1 ? "copy" : `${scanned.length} copies`}</Text>
              </TouchableOpacity>
            </>
          ) : phase.kind === "preparing" ? (
            <View style={st.busy}>
              <ActivityIndicator color={COLORS.amberLight} />
              <Text style={st.body} accessibilityLiveRegion="polite">Preparing {phase.done + 1} of {scanned.length}…</Text>
            </View>
          ) : phase.kind === "ready" ? (
            <>
              <Text style={st.body}>
                {phase.files.length === 1 ? "Ready." : `${phase.files.length} copies ready.`}
                {opts.keepLocation ? " Location included." : " Location removed."}
              </Text>
              {phase.problems.length > 0 && <Text style={st.problem}>{listed(phase.problems)}</Text>}
              <TouchableOpacity style={st.primary} onPress={() => send(phase.files)} accessibilityRole="button">
                <Text style={st.primaryText}>{browserShares ? "Share" : "Download"}</Text>
              </TouchableOpacity>
            </>
          ) : (
            <Text style={st.body}>{phase.message}</Text>
          )}

          {project && phase.kind === "options" && (
            <>
              <Text style={st.section}>PUBLIC PAGE</Text>
              <PublicPageSection project={project} />
            </>
          )}

          {phase.kind !== "preparing" && (
            <TouchableOpacity style={st.secondary} onPress={onClose} accessibilityRole="button">
              <Text style={st.secondaryText}>{phase.kind === "finished" ? "Done" : "Close"}</Text>
            </TouchableOpacity>
          )}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const st = themedStyles(() => ({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "flex-end", alignItems: "center" },
  sheet: {
    width: "100%", maxWidth: 560, backgroundColor: COLORS.bgCard, borderTopLeftRadius: 12, borderTopRightRadius: 12,
    maxHeight: "92%",
  },
  scroll: { padding: 18, paddingBottom: 28, gap: 12 },
  section: { fontFamily: FONTS.mono, fontSize: 12, letterSpacing: 2, color: COLORS.amberLight, marginTop: 6 },
  title: { fontFamily: FONTS.sansBold, fontSize: 18, color: COLORS.textPrimary },
  body: { fontFamily: FONTS.sans, fontSize: 15, color: COLORS.textSecondary, lineHeight: 21 },
  note: { fontFamily: FONTS.sans, fontSize: 13, color: COLORS.textMuted, lineHeight: 19 },
  problem: { fontFamily: FONTS.sans, fontSize: 13, color: COLORS.dangerLight, lineHeight: 19 },
  busy: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8 },
  toggleRow: {
    flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: COLORS.bg, borderRadius: RADIUS.lg, padding: 12,
  },
  toggleText: { flex: 1, gap: 2 },
  toggleLabel: { fontFamily: FONTS.sans, fontSize: 15, color: COLORS.textPrimary },
  toggleSub: { fontFamily: FONTS.sans, fontSize: 12, color: COLORS.textMuted, lineHeight: 17 },
  primary: { minHeight: 48, borderRadius: RADIUS.md, backgroundColor: COLORS.amber, alignItems: "center", justifyContent: "center" },
  primaryText: { fontFamily: FONTS.sansBold, fontSize: 15, color: COLORS.bg },
  secondary: { minHeight: 44, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, alignItems: "center", justifyContent: "center" },
  secondaryText: { fontFamily: FONTS.sansBold, fontSize: 14, color: COLORS.textSecondary },
}));
