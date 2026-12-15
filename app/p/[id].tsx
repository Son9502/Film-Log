// A public project page, as visitors see it (no account needed; the auth gate lets /p/ through).
// Served by the public-page Edge Function: only published pages, only the public fields.
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Image, Linking, Platform, ScrollView, Text, TextInput, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { Head } from "expo-router/head";
import { COLORS, FONTS, RADIUS } from "@/constants";
import { fetchPublicPage, reportPublicPage, type VisitorPage } from "@/services/supabase";
import { themedStyles } from "@/theme/themedStyles";
import { createInFlightGuard, publicCaption } from "@/utils/publicPage";

export default function PublicPageScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [page, setPage] = useState<VisitorPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState("");
  const [reportState, setReportState] = useState<"idle" | "sending" | "sent">("idle");
  const [reportError, setReportError] = useState<string | null>(null);
  const sendGuard = useRef(createInFlightGuard()).current;

  useEffect(() => {
    let cancelled = false;
    setPage(null); setError(null);
    fetchPublicPage(String(id ?? ""))
      .then((p) => { if (!cancelled) setPage(p); })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : String(e)); });
    return () => { cancelled = true; };
  }, [id]);

  const imageWidth = Math.min(width, 900) - 32;

  // The guard, not just `disabled`, stops a double tap: both taps can land before the re-render.
  const sendReport = () => sendGuard.run(async () => {
    if (!reason.trim()) return;
    setReportState("sending"); setReportError(null);
    try { await reportPublicPage(String(id), reason.trim()); setReportState("sent"); }
    catch (e) { setReportState("idle"); setReportError(e instanceof Error ? e.message : String(e)); }
  });
  const sending = reportState === "sending";

  const header = (
    <View style={st.top}>
      <Text style={st.brand}>FILM LOG</Text>
      <TouchableOpacity onPress={() => router.replace("/")} accessibilityRole="link">
        <Text style={st.topLink}>What's Film Log?</Text>
      </TouchableOpacity>
    </View>
  );

  if (error) {
    return (
      <View style={st.screen}>
        <Stack.Screen options={{ headerShown: false, title: "Film Log" }} />
        {header}
        <View style={st.center}><Text style={st.body}>{error}</Text></View>
      </View>
    );
  }
  if (!page) {
    return (
      <View style={st.screen}>
        <Stack.Screen options={{ headerShown: false, title: "Film Log" }} />
        {header}
        <View style={st.center}><ActivityIndicator color={COLORS.amberLight} /></View>
      </View>
    );
  }
  if (page.status === "unshared") {
    return (
      <View style={st.screen}>
        <Stack.Screen options={{ headerShown: false, title: "Not shared · Film Log" }} />
        <Head><title>Not shared · Film Log</title></Head>
        {header}
        <View style={st.center}>
          <Text style={st.title} accessibilityRole="header">This page is no longer shared</Text>
          <Text style={[st.body, st.centerText]}>
            The photographer has stopped sharing these photos, or made a new link for them. If they gave you this link or code, ask them for the new one.
          </Text>
        </View>
        <Text style={st.footer}>Film Log · a logbook for film photographers</Text>
      </View>
    );
  }

  return (
    <View style={st.screen}>
      <Stack.Screen options={{ headerShown: false, title: `${page.title} · Film Log` }} />
      <Head><title>{page.title} · Film Log</title></Head>
      {header}
      <ScrollView contentContainerStyle={st.content}>
        <Text style={st.title} accessibilityRole="header">{page.title}</Text>
        {page.blurb ? <Text style={st.body}>{page.blurb}</Text> : null}
        <Text style={st.meta}>{page.frames.length} {page.frames.length === 1 ? "frame" : "frames"}</Text>

        {page.frames.map((f) => (
          <View key={f.frame} style={st.figure}>
            {f.image ? (
              <Image
                source={{ uri: f.image }}
                style={{ width: imageWidth, height: imageWidth * (2 / 3), borderRadius: RADIUS.sm, backgroundColor: COLORS.bgCard }}
                resizeMode="contain"
                accessibilityLabel={`Frame ${f.frame}`}
              />
            ) : (
              <View style={[st.missing, { width: imageWidth, height: imageWidth * (2 / 3) }]}><Text style={st.meta}>Frame {f.frame}</Text></View>
            )}
            <View style={st.captionRow}>
              <Text style={st.caption}>{publicCaption(f) || `Frame ${f.frame}`}</Text>
              {f.download && (
                <TouchableOpacity onPress={() => Linking.openURL(f.download!)} accessibilityRole="link">
                  <Text style={st.download}>Download</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        ))}

        <View style={st.foot}>
          <Text style={st.meta}>{page.allowDownloads ? "Downloads allowed by the photographer" : "Downloads off by the photographer"}</Text>
          {reportState === "sent" ? (
            <Text style={st.meta}>Thanks: the report was sent.</Text>
          ) : reporting ? (
            <View style={st.report}>
              <Text style={st.body}>What's wrong with this page?</Text>
              <TextInput
                style={st.input}
                value={reason}
                onChangeText={setReason}
                placeholder="For example: these are my photos, or the content is harmful"
                placeholderTextColor={COLORS.textMuted}
                multiline
                maxLength={1000}
                accessibilityLabel="Reason for reporting"
              />
              {reportError && <Text style={st.error} accessibilityLiveRegion="polite">{reportError}</Text>}
              <View style={st.btnRow}>
                <TouchableOpacity style={[st.secondary, sending && st.off]} onPress={() => setReporting(false)} disabled={sending} accessibilityRole="button" accessibilityLabel="Cancel report"><Text style={st.secondaryText}>Cancel</Text></TouchableOpacity>
                <TouchableOpacity
                  style={[st.primary, (!reason.trim() || sending) && st.off]}
                  onPress={sendReport}
                  disabled={!reason.trim() || sending}
                  accessibilityRole="button"
                  accessibilityLabel={reportError ? "Try sending the report again" : "Send report"}
                  accessibilityState={{ disabled: !reason.trim() || sending, busy: sending }}
                >
                  <Text style={st.primaryText}>{sending ? "Sending…" : reportError ? "Try again" : "Send report"}</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <TouchableOpacity onPress={() => { setReportError(null); setReporting(true); }} accessibilityRole="button">
              <Text style={st.reportLink}>Report this page</Text>
            </TouchableOpacity>
          )}
        </View>
        <Text style={st.footer}>Shared with Film Log{Platform.OS === "web" ? " · film photography logbook" : ""}</Text>
      </ScrollView>
    </View>
  );
}

const st = themedStyles(() => ({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  top: { height: 52, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: COLORS.borderSubtle },
  brand: { fontFamily: FONTS.monoBold, fontSize: 13, letterSpacing: 3, color: COLORS.amberLight },
  topLink: { fontFamily: FONTS.sans, fontSize: 13, color: COLORS.textSecondary },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 12 },
  centerText: { textAlign: "center", maxWidth: 480 },
  content: { padding: 16, paddingBottom: 48, gap: 14, width: "100%", maxWidth: 932, alignSelf: "center" },
  title: { fontFamily: FONTS.sansBold, fontSize: 26, color: COLORS.textPrimary },
  body: { fontFamily: FONTS.sans, fontSize: 15, lineHeight: 23, color: COLORS.textSecondary },
  meta: { fontFamily: FONTS.mono, fontSize: 12, color: COLORS.textMuted },
  figure: { gap: 6 },
  missing: { borderRadius: RADIUS.sm, backgroundColor: COLORS.bgCard, alignItems: "center", justifyContent: "center" },
  captionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  caption: { flex: 1, fontFamily: FONTS.mono, fontSize: 12, color: COLORS.textMuted },
  download: { fontFamily: FONTS.sansBold, fontSize: 13, color: COLORS.amberLight },
  foot: { borderTopWidth: 1, borderTopColor: COLORS.borderSubtle, paddingTop: 14, gap: 10, marginTop: 8 },
  reportLink: { fontFamily: FONTS.sans, fontSize: 13, color: COLORS.textSecondary, textDecorationLine: "underline" },
  report: { gap: 8 },
  input: {
    minHeight: 80, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bgCard,
    color: COLORS.textPrimary, fontFamily: FONTS.sans, fontSize: 14, padding: 10, textAlignVertical: "top",
  },
  btnRow: { flexDirection: "row", gap: 8 },
  primary: { minHeight: 44, borderRadius: RADIUS.md, backgroundColor: COLORS.amber, alignItems: "center", justifyContent: "center", paddingHorizontal: 14 },
  primaryText: { fontFamily: FONTS.sansBold, fontSize: 14, color: COLORS.bg },
  secondary: { minHeight: 44, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, alignItems: "center", justifyContent: "center", paddingHorizontal: 14 },
  secondaryText: { fontFamily: FONTS.sans, fontSize: 14, color: COLORS.textSecondary },
  off: { opacity: 0.5 },
  error: { fontFamily: FONTS.sans, fontSize: 13, color: COLORS.dangerLight },
  footer: { fontFamily: FONTS.sans, fontSize: 12, color: COLORS.textMuted, textAlign: "center", padding: 16 },
}));
