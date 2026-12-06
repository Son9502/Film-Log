import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Platform, Share, Switch, Text, TouchableOpacity, View } from "react-native";
import { COLORS, FONTS, RADIUS } from "@/constants";
import { useFilmLogStore } from "@/store";
import { getMyPublicPage, publishPublicPage, updatePublicPage, type MyPublicPage } from "@/services/supabase";
import { themedStyles } from "@/theme/themedStyles";
import { QrCode, qrMatrix } from "@/components/QrCode";
import { lensName } from "@/utils/lens";
import { projectFrames } from "@/utils/projects";
import { pageUrl, publicFrames } from "@/utils/publicPage";
import { canSaveQrCard, saveQrCard } from "@/utils/qrCard";
import type { Project } from "@/types";

const siteBase = () =>
  Platform.OS === "web" && typeof window !== "undefined"
    ? window.location.origin
    : process.env.EXPO_PUBLIC_WEB_URL?.trim() || "https://filmlog-theta.vercel.app";

/**
 * Share sheet → Public page for a project: publish it at a random link anyone can open,
 * with a QR code. Visitors see only film, camera, lens and exposure with each scan.
 */
export function PublicPageSection({ project }: { project: Project }) {
  const { user, rolls, filmStocks, cameras, lenses } = useFilmLogStore();
  const [page, setPage] = useState<MyPublicPage | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [confirmNewLink, setConfirmNewLink] = useState(false);

  const names = useMemo(() => ({
    film: (id: string) => filmStocks.find((f) => f.id === id)?.name ?? id,
    camera: (id: string) => cameras.find((c) => c.id === id)?.name ?? id,
    lens: (id: string) => lensName(lenses, id),
  }), [filmStocks, cameras, lenses]);
  const frames = useMemo(() => publicFrames(projectFrames(project, rolls, names), names), [project, rolls, names]);

  useEffect(() => {
    if (!user) return;
    getMyPublicPage(project.id)
      .then(setPage)
      .catch((e) => { setPage(null); setError(/public_pages|schema cache|relation/i.test(String(e?.message)) ? "Public pages aren't set up on the server yet (run supabase/28_public_pages.sql)." : String(e?.message ?? e)); });
  }, [user?.id, project.id]);

  if (!user) return <Text style={st.muted}>Sign in to publish a page.</Text>;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError(null); setNote(null);
    try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  const publish = (newLink = false) => run(async () => {
    if (frames.length === 0) throw new Error("Add frames with scans to the project first.");
    setPage(await publishPublicPage({
      userId: user.id, projectId: project.id, title: project.title, blurb: project.blurb, frames,
      allowDownloads: page?.allowDownloads ?? false, existingId: page?.id, newLink,
    }));
    if (newLink) setNote("New link made. The old link and its QR codes now show “no longer shared”.");
    else if (page?.published) setNote(`Page updated: ${frames.length} ${frames.length === 1 ? "frame" : "frames"}.`);
    setConfirmNewLink(false);
  });
  const turnOff = () => run(async () => { if (page) setPage(await updatePublicPage(page.id, { published: false })); });
  const setDownloads = (allow: boolean) => run(async () => { if (page) setPage(await updatePublicPage(page.id, { allowDownloads: allow })); });

  const live = !!page?.published;
  const url = page ? pageUrl(page.id, siteBase()) : "";
  const copy = () => run(async () => {
    if (Platform.OS === "web" && navigator.clipboard) { await navigator.clipboard.writeText(url); setNote("Link copied."); }
    else await Share.share({ message: url, url });
  });

  const toggle = (label: string, value: boolean, onChange: (v: boolean) => void) => (
    <Switch
      value={value}
      onValueChange={onChange}
      disabled={busy || page === undefined}
      accessibilityLabel={label}
      trackColor={{ false: COLORS.borderSubtle, true: COLORS.amberDim }}
      thumbColor={value ? COLORS.amberLight : COLORS.textMuted}
    />
  );

  return (
    <View style={st.box}>
      <View style={st.row}>
        <View style={st.rowText}>
          <Text style={st.label}>Public page</Text>
          <Text style={st.sub}>Anyone with the link or QR code can see it</Text>
        </View>
        {page === undefined ? <ActivityIndicator color={COLORS.amberLight} /> : toggle("Public page", live, (v) => (v ? publish() : turnOff()))}
      </View>

      {live && page && (
        <>
          <View style={st.linkRow}>
            <QrCode value={url} size={128} label="QR code for the page's link" />
            <View style={st.linkSide}>
              <Text style={st.url} selectable numberOfLines={2}>{url.replace(/^https?:\/\//, "")}</Text>
              <TouchableOpacity style={st.primary} onPress={copy} disabled={busy} accessibilityRole="button">
                <Text style={st.primaryText}>{Platform.OS === "web" ? "Copy link" : "Share link"}</Text>
              </TouchableOpacity>
              {canSaveQrCard && (
                <TouchableOpacity
                  style={st.secondary}
                  onPress={() => run(() => saveQrCard({ title: project.title, subtitle: `${frames.length} frames`, url, matrix: qrMatrix(url) }))}
                  disabled={busy}
                  accessibilityRole="button"
                >
                  <Text style={st.secondaryText}>Save QR image</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          <View style={st.facts}>
            <View style={st.fact}><Text style={st.factHead}>Visitors see</Text><Text style={st.factBody}>Title, description, scans, film, camera, lens, exposure</Text></View>
            <View style={st.fact}><Text style={st.factHead}>Never shown</Text><Text style={st.factBody}>GPS, notes, places, subjects, lab, prices</Text></View>
          </View>

          <View style={st.row}>
            <Text style={[st.label, st.rowText]}>Allow downloads</Text>
            {toggle("Allow downloads", page.allowDownloads, setDownloads)}
          </View>

          <TouchableOpacity style={st.secondary} onPress={() => publish()} disabled={busy} accessibilityRole="button">
            <Text style={st.secondaryText}>Update page ({frames.length} {frames.length === 1 ? "frame" : "frames"} now)</Text>
          </TouchableOpacity>
          <Text style={st.muted}>The page is a copy: after changing the project, press Update page.</Text>

          {confirmNewLink ? (
            <View style={st.confirm}>
              <Text style={st.sub}>Make a new link? The current link and any printed QR codes will show “no longer shared”.</Text>
              <View style={st.btnRow}>
                <TouchableOpacity style={[st.secondary, st.flex]} onPress={() => setConfirmNewLink(false)}><Text style={st.secondaryText}>Keep this link</Text></TouchableOpacity>
                <TouchableOpacity style={[st.primary, st.flex]} onPress={() => publish(true)} disabled={busy}><Text style={st.primaryText}>New link</Text></TouchableOpacity>
              </View>
            </View>
          ) : (
            <TouchableOpacity onPress={() => setConfirmNewLink(true)} accessibilityRole="button" style={st.link}>
              <Text style={st.linkText}>Make a new link…</Text>
            </TouchableOpacity>
          )}
        </>
      )}

      {!live && page && <Text style={st.muted}>Off. The link {url.replace(/^https?:\/\//, "")} shows “no longer shared”; turn it on to show it again.</Text>}
      {busy && <ActivityIndicator color={COLORS.amberLight} />}
      {note && <Text style={st.note}>{note}</Text>}
      {error && <Text style={st.error} accessibilityRole="alert">{error}</Text>}
    </View>
  );
}

const st = themedStyles(() => ({
  box: { backgroundColor: COLORS.bg, borderRadius: RADIUS.lg, padding: 12, gap: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  rowText: { flex: 1, gap: 2 },
  label: { fontFamily: FONTS.sans, fontSize: 15, color: COLORS.textPrimary },
  sub: { fontFamily: FONTS.sans, fontSize: 12, lineHeight: 17, color: COLORS.textMuted },
  muted: { fontFamily: FONTS.sans, fontSize: 12, lineHeight: 17, color: COLORS.textMuted },
  linkRow: { flexDirection: "row", gap: 12, alignItems: "center" },
  linkSide: { flex: 1, minWidth: 0, gap: 8 },
  url: { fontFamily: FONTS.mono, fontSize: 12, color: COLORS.textSecondary },
  facts: { flexDirection: "row", gap: 10, backgroundColor: COLORS.bgCard, borderRadius: RADIUS.md, padding: 10 },
  fact: { flex: 1, gap: 2 },
  factHead: { fontFamily: FONTS.sansBold, fontSize: 12, color: COLORS.textSecondary },
  factBody: { fontFamily: FONTS.sans, fontSize: 12, lineHeight: 17, color: COLORS.textMuted },
  primary: { minHeight: 40, borderRadius: RADIUS.md, backgroundColor: COLORS.amber, alignItems: "center", justifyContent: "center", paddingHorizontal: 12 },
  primaryText: { fontFamily: FONTS.sansBold, fontSize: 14, color: COLORS.bg },
  secondary: { minHeight: 40, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, alignItems: "center", justifyContent: "center", paddingHorizontal: 12 },
  secondaryText: { fontFamily: FONTS.sans, fontSize: 14, color: COLORS.textPrimary },
  confirm: { gap: 8 },
  btnRow: { flexDirection: "row", gap: 8 },
  flex: { flex: 1 },
  link: { minHeight: 32, justifyContent: "center", alignSelf: "flex-start" },
  linkText: { fontFamily: FONTS.sansBold, fontSize: 13, color: COLORS.amberLight },
  note: { fontFamily: FONTS.sans, fontSize: 13, lineHeight: 19, color: COLORS.amberLight },
  error: { fontFamily: FONTS.sans, fontSize: 13, lineHeight: 19, color: COLORS.dangerLight },
}));
