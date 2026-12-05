import { useEffect, useState } from "react";
import { ActivityIndicator, Image, Linking, Platform, Text, TextInput, TouchableOpacity, View } from "react-native";
import { COLORS, FONTS, RADIUS } from "@/constants";
import { useFilmLogStore } from "@/store";
import { startTwoFactorSetup, turnOffTwoFactor, twoFactorStatus, verifyTwoFactorCode } from "@/services/supabase";
import { themedStyles } from "@/theme/themedStyles";
import { CODE_LENGTH, cleanCode, codeComplete, groupKey, qrImageUri, twoFactorErrorMessage } from "@/utils/twoFactor";

type Phase =
  | { kind: "loading" }
  | { kind: "off" }
  | { kind: "setup"; factorId: string; qrCode: string; secret: string; uri: string }
  | { kind: "on"; factorId: string; confirmingOff: boolean };

/**
 * Settings → Two-factor sign-in. With it on, signing in also needs a code from an
 * authenticator app, and the database refuses password-only sessions (supabase/27).
 */
export function TwoFactorPanel() {
  const user = useFilmLogStore((st) => st.user);
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    twoFactorStatus()
      .then((s) => setPhase(s.enabled && s.factorId ? { kind: "on", factorId: s.factorId, confirmingOff: false } : { kind: "off" }))
      .catch(() => setPhase({ kind: "off" }));
  }, [user?.id]);

  if (!user) return null;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try { await fn(); } catch (e) { setError(twoFactorErrorMessage(e)); } finally { setBusy(false); }
  };

  const start = () => run(async () => {
    const setup = await startTwoFactorSetup();
    setCode("");
    setPhase({ kind: "setup", ...setup });
  });

  const confirm = (factorId: string) => run(async () => {
    await verifyTwoFactorCode(factorId, code);
    setCode("");
    setPhase({ kind: "on", factorId, confirmingOff: false });
    setMessage("Two-factor sign-in is on. You'll need a code from your authenticator app each time you sign in.");
  });

  const turnOff = (factorId: string) => run(async () => {
    await turnOffTwoFactor(factorId);
    setPhase({ kind: "off" });
    setMessage("Two-factor sign-in is off.");
  });

  return (
    <View style={st.box}>
      <Text style={st.title}>Two-factor sign-in</Text>

      {phase.kind === "loading" && <ActivityIndicator color={COLORS.amberLight} />}

      {phase.kind === "off" && (
        <>
          <Text style={st.body}>
            Ask for a code from an authenticator app (Google Authenticator, 1Password, Authy…) when you sign in,
            so your password alone isn't enough.
          </Text>
          <TouchableOpacity style={st.primary} onPress={start} disabled={busy} accessibilityRole="button">
            {busy ? <ActivityIndicator color={COLORS.bg} /> : <Text style={st.primaryText}>Turn on</Text>}
          </TouchableOpacity>
        </>
      )}

      {phase.kind === "setup" && (
        <>
          <Text style={st.body}>
            {Platform.OS === "web"
              ? "1. Scan this with your authenticator app."
              : "1. Add Film Log to your authenticator app with the button, or type the key into it."}
          </Text>
          {Platform.OS === "web" ? (
            <View style={st.qrWrap}>
              <Image source={{ uri: qrImageUri(phase.qrCode) }} style={st.qr} accessibilityLabel="QR code to add Film Log to an authenticator app" />
            </View>
          ) : (
            <TouchableOpacity style={st.secondary} onPress={() => Linking.openURL(phase.uri).catch(() => setError("No authenticator app opened it. Type the key in instead."))} accessibilityRole="button">
              <Text style={st.secondaryText}>Open authenticator app</Text>
            </TouchableOpacity>
          )}
          <Text style={st.small}>Key: <Text style={st.key} selectable>{groupKey(phase.secret)}</Text></Text>
          <Text style={st.body}>2. Enter the {CODE_LENGTH}-digit code it shows.</Text>
          <TextInput
            style={st.codeInput}
            value={code}
            onChangeText={(v) => setCode(cleanCode(v))}
            placeholder="123456"
            placeholderTextColor={COLORS.textMuted}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            maxLength={CODE_LENGTH + 2}
            accessibilityLabel="Code from your authenticator app"
          />
          <View style={st.row}>
            <TouchableOpacity style={st.secondaryFlex} onPress={() => { setPhase({ kind: "off" }); setCode(""); setError(null); }} disabled={busy}>
              <Text style={st.secondaryText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[st.primaryFlex, !codeComplete(code) && st.disabled]}
              onPress={() => confirm(phase.factorId)}
              disabled={busy || !codeComplete(code)}
              accessibilityRole="button"
            >
              {busy ? <ActivityIndicator color={COLORS.bg} /> : <Text style={st.primaryText}>Turn on</Text>}
            </TouchableOpacity>
          </View>
        </>
      )}

      {phase.kind === "on" && (
        <>
          <Text style={st.body}>On. Signing in needs a code from your authenticator app.</Text>
          {phase.confirmingOff ? (
            <View style={st.row}>
              <TouchableOpacity style={st.secondaryFlex} onPress={() => setPhase({ ...phase, confirmingOff: false })} disabled={busy}>
                <Text style={st.secondaryText}>Keep it on</Text>
              </TouchableOpacity>
              <TouchableOpacity style={st.dangerFlex} onPress={() => turnOff(phase.factorId)} disabled={busy} accessibilityRole="button">
                {busy ? <ActivityIndicator color={COLORS.textPrimary} /> : <Text style={st.dangerText}>Turn off</Text>}
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity style={st.secondary} onPress={() => setPhase({ ...phase, confirmingOff: true })} accessibilityRole="button">
              <Text style={st.secondaryText}>Turn off…</Text>
            </TouchableOpacity>
          )}
        </>
      )}

      {message && <Text style={st.ok}>{message}</Text>}
      {error && <Text style={st.error} accessibilityRole="alert">{error}</Text>}
    </View>
  );
}

const st = themedStyles(() => ({
  box: { backgroundColor: COLORS.bgCard, borderRadius: RADIUS.lg, padding: 14, gap: 10, marginTop: 10 },
  title: { fontFamily: FONTS.sansBold, fontSize: 15, color: COLORS.textPrimary },
  body: { fontFamily: FONTS.sans, fontSize: 14, lineHeight: 20, color: COLORS.textSecondary },
  small: { fontFamily: FONTS.sans, fontSize: 13, color: COLORS.textMuted },
  key: { fontFamily: FONTS.mono, fontSize: 13, color: COLORS.textPrimary },
  qrWrap: { alignSelf: "flex-start", backgroundColor: "#ffffff", padding: 8, borderRadius: RADIUS.sm },
  qr: { width: 180, height: 180 },
  codeInput: {
    borderRadius: RADIUS.md, backgroundColor: COLORS.bg, borderWidth: 1, borderColor: COLORS.border, color: COLORS.textPrimary,
    fontFamily: FONTS.mono, fontSize: 20, letterSpacing: 6, textAlign: "center", minHeight: 48, maxWidth: 240,
  },
  row: { flexDirection: "row", gap: 10 },
  primary: { minHeight: 44, borderRadius: RADIUS.md, backgroundColor: COLORS.amber, alignItems: "center", justifyContent: "center", alignSelf: "flex-start", paddingHorizontal: 20 },
  primaryFlex: { flex: 1, minHeight: 44, borderRadius: RADIUS.md, backgroundColor: COLORS.amber, alignItems: "center", justifyContent: "center" },
  primaryText: { fontFamily: FONTS.sansBold, fontSize: 14, color: COLORS.bg },
  secondary: { minHeight: 44, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, alignItems: "center", justifyContent: "center", alignSelf: "flex-start", paddingHorizontal: 16 },
  secondaryFlex: { flex: 1, minHeight: 44, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border, alignItems: "center", justifyContent: "center" },
  secondaryText: { fontFamily: FONTS.sansBold, fontSize: 14, color: COLORS.textSecondary },
  dangerFlex: { flex: 1, minHeight: 44, borderRadius: RADIUS.md, backgroundColor: COLORS.danger, alignItems: "center", justifyContent: "center" },
  dangerText: { fontFamily: FONTS.sansBold, fontSize: 14, color: COLORS.textPrimary },
  disabled: { opacity: 0.5 },
  ok: { fontFamily: FONTS.sans, fontSize: 13, lineHeight: 19, color: COLORS.amberLight },
  error: { fontFamily: FONTS.sans, fontSize: 13, lineHeight: 19, color: COLORS.dangerLight },
}));
