import { useEffect, useState } from "react";
import { Linking, View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator, Platform } from "react-native";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { SELF_HOSTING_URL, signupsOpen } from "@/utils/signups";
import { signIn, signOut, resetPassword, supabase, twoFactorStatus, verifyTwoFactorCode } from "@/services/supabase";
import { CODE_LENGTH, cleanCode, codeComplete, twoFactorErrorMessage } from "@/utils/twoFactor";
import { useFilmLogStore } from "@/store";
import { COLORS, FONTS, RADIUS } from "@/constants";
import AuthScreen from "@/components/AuthScreen";
import PasswordInput from "@/components/PasswordInput";
import { ACCOUNT_SWITCH_BLOCKED_MESSAGE, isAccountSwitchBlocked, unsyncedRollChanges } from "@/utils/accountSyncSafety";
import { exportCurrentLocalSnapshot } from "@/utils/snapshotExport";
import { themedStyles } from "@/theme/themedStyles";

/**
 * Where the reset email's link goes. The password is always reset on the web:
 * the phone app can't read the link's token, and in Expo Go the link would be an
 * exp:// address that a computer can't open. On a phone this uses
 * EXPO_PUBLIC_WEB_URL (the live site); without it, Supabase falls back to the
 * Site URL set under Authentication → URL Configuration.
 */
function resetRedirectUrl(): string | undefined {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    return `${window.location.origin}/auth/reset-password`;
  }
  const web = process.env.EXPO_PUBLIC_WEB_URL?.trim().replace(/\/+$/, "");
  return web ? `${web}/auth/reset-password` : undefined;
}

export default function LoginScreen() {
  const router = useRouter();
  const { user, setUser, syncFromSupabase, uploadLocalToSupabase, clearUserData, clearAllData, authSafetyError } = useFilmLogStore();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [snapshotMessage, setSnapshotMessage] = useState<string | null>(null);

  const [forgotMode, setForgotMode] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  // Two-factor: the password was right, and this account also needs a code.
  const [codeFactorId, setCodeFactorId] = useState<string | null>(null);
  const [code, setCode] = useState("");

  // Reopened part-way through (password done, code not yet): go straight to the code.
  useEffect(() => {
    if (user) return;
    let cancelled = false;
    supabase.auth.getSession().then(async ({ data }) => {
      if (cancelled || !data.session) return;
      const status = await twoFactorStatus().catch(() => null);
      if (!cancelled && status?.needsCode && status.factorId) setCodeFactorId(status.factorId);
    });
    return () => { cancelled = true; };
  }, [user]);

  // ── Logged-in view ──────────────────────────────────────────────────────────
  if (user) {
    return (
      <AuthScreen>
        <Text style={s.sectionTitle}>Account</Text>
        <View style={s.card}>
          <Text style={s.label}>Signed in as</Text>
          <Text style={s.email}>{user.email}</Text>
        </View>
        <TouchableOpacity
          style={s.signOutBtn}
          onPress={async () => {
            await signOut();
            clearUserData();
          }}
        >
          <Text style={s.signOutText}>Sign Out</Text>
        </TouchableOpacity>
      </AuthScreen>
    );
  }

  // ── Forgot password view ────────────────────────────────────────────────────
  if (forgotMode) {
    if (resetSent) {
      return (
        <AuthScreen>
          <Text style={s.title}>Check your email</Text>
          <Text style={s.subtitle}>
            If an account exists with the email {email}, you should have received a password reset link. Please follow the link to choose a new password.
          </Text>
          <TouchableOpacity style={s.primaryBtn} onPress={() => { setForgotMode(false); setResetSent(false); }}>
            <Text style={s.primaryBtnText}>Back to Sign In</Text>
          </TouchableOpacity>
        </AuthScreen>
      );
    }

    return (
      <AuthScreen>
        <Text style={s.title}>Reset Password</Text>
        <Text style={s.subtitle}>Enter your email and we'll send you a reset link.</Text>

        {error && <Text style={s.error}>{error}</Text>}

        <Text style={s.label}>Email</Text>
        <TextInput
          style={s.input}
          value={email}
          onChangeText={setEmail}
          placeholder="you@example.com"
          placeholderTextColor={COLORS.textMuted}
          autoCapitalize="none"
          keyboardType="email-address"
          autoFocus
        />

        <TouchableOpacity
          style={s.primaryBtn}
          disabled={loading}
          onPress={async () => {
            setError(null);
            if (!email.trim()) { setError("Enter your email address."); return; }
            setLoading(true);
            try {
              await resetPassword(email.trim(), resetRedirectUrl());
              setResetSent(true);
            } catch (e: any) {
              setError(e.message ?? "Could not send reset email.");
            } finally {
              setLoading(false);
            }
          }}
        >
          {loading
            ? <ActivityIndicator color={COLORS.bg} />
            : <Text style={s.primaryBtnText}>Send Reset Link</Text>
          }
        </TouchableOpacity>

        <TouchableOpacity style={s.linkBtn} onPress={() => { setForgotMode(false); setError(null); }}>
          <Text style={s.linkText}>← Back to sign in</Text>
        </TouchableOpacity>
      </AuthScreen>
    );
  }

  // ── Login form ──────────────────────────────────────────────────────────────
  async function handleLogin() {
    setError(null);
    useFilmLogStore.setState({ authSafetyError: null });
    if (!email.trim() || !password.trim()) {
      setError("Email and password are required.");
      return;
    }
    setLoading(true);
    try {
      const data = await signIn(email.trim(), password.trim());
      // Two-factor on: the password is right, but the app stays signed out until the code.
      const status = await twoFactorStatus().catch(() => null);
      if (status?.needsCode && status.factorId) {
        setCodeFactorId(status.factorId);
        return;
      }
      await finishSignIn(data.user);
    } catch (e: any) {
      setError(e.message ?? "Sign in failed. Check your credentials.");
    } finally {
      setLoading(false);
    }
  }

  async function submitCode() {
    if (!codeFactorId || !codeComplete(code)) return;
    setError(null);
    setLoading(true);
    try {
      await verifyTwoFactorCode(codeFactorId, code);
      const { data } = await supabase.auth.getUser();
      setCodeFactorId(null);
      setCode("");
      await finishSignIn(data.user);
    } catch (e) {
      setError(twoFactorErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  async function finishSignIn(sbUser: { id: string; email?: string } | null) {
    {
      if (sbUser) {
        const storedUserId = await AsyncStorage.getItem("filmlog:userId");
        if (isAccountSwitchBlocked(storedUserId, sbUser.id, useFilmLogStore.getState())) {
          await signOut();
          throw new Error(ACCOUNT_SWITCH_BLOCKED_MESSAGE);
        }
        if (storedUserId && storedUserId !== sbUser.id) {
          // Different account on this device — wipe local rolls so they don't bleed in
          clearAllData();
        } else {
          // Same user (or first sign-in) — push any local rolls to Supabase first
          await uploadLocalToSupabase(sbUser.id);
        }
        setUser({ id: sbUser.id, email: sbUser.email ?? "" });
        await syncFromSupabase(sbUser.id);
      }
      router.replace("/(tabs)");
    }
  }

  // ── Two-factor code ─────────────────────────────────────────────────────────
  if (codeFactorId) {
    return (
      <AuthScreen>
        <Text style={s.title}>Enter your code</Text>
        <Text style={s.subtitle}>Open your authenticator app and enter the {CODE_LENGTH}-digit code for Film Log.</Text>
        {error && <Text style={s.error}>{error}</Text>}
        <Text style={s.label}>Code</Text>
        <TextInput
          style={[s.input, s.codeInput]}
          value={code}
          onChangeText={(v) => setCode(cleanCode(v))}
          placeholder="123456"
          placeholderTextColor={COLORS.textMuted}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          maxLength={CODE_LENGTH + 2}
          autoFocus
          onSubmitEditing={submitCode}
          accessibilityLabel="Two-factor code"
        />
        <TouchableOpacity style={[s.primaryBtn, !codeComplete(code) && { opacity: 0.5 }]} onPress={submitCode} disabled={loading || !codeComplete(code)}>
          {loading ? <ActivityIndicator color={COLORS.bg} /> : <Text style={s.primaryBtnText}>Verify</Text>}
        </TouchableOpacity>
        <TouchableOpacity
          style={s.linkBtn}
          onPress={async () => { await signOut().catch(() => {}); setCodeFactorId(null); setCode(""); setError(null); }}
        >
          <Text style={s.linkText}>← Use a different account</Text>
        </TouchableOpacity>
        <Text style={[s.subtitle, { marginTop: 16, fontSize: 13 }]}>
          Lost your authenticator? Ask the app's owner to remove two-factor from your account in Supabase (Authentication → Users).
        </Text>
      </AuthScreen>
    );
  }

  return (
    <AuthScreen>
      <Text style={s.title}>Film Log</Text>
      <Text style={s.subtitle}>Sign in to sync across devices</Text>

      {(error || authSafetyError) && <Text style={s.error}>{error || authSafetyError}</Text>}
      {unsyncedRollChanges(useFilmLogStore.getState()) > 0 && (
        <TouchableOpacity style={s.linkBtn} onPress={async () => {
          setSnapshotMessage(null);
          try {
            await exportCurrentLocalSnapshot();
            setSnapshotMessage("Download or share opened. Confirm the snapshot was saved.");
          } catch (snapshotError) {
            console.error("Local snapshot export failed:", snapshotError);
            setSnapshotMessage(`Snapshot failed: ${snapshotError instanceof Error ? snapshotError.message : String(snapshotError)}`);
          }
        }}>
          <Text style={s.linkText}>Export local snapshot before signing in</Text>
        </TouchableOpacity>
      )}
      {snapshotMessage && <Text style={s.subtitle}>{snapshotMessage}</Text>}

      <Text style={s.label}>Email</Text>
      <TextInput
        style={s.input}
        value={email}
        onChangeText={setEmail}
        placeholder="you@example.com"
        placeholderTextColor={COLORS.textMuted}
        autoCapitalize="none"
        keyboardType="email-address"
      />

      <Text style={s.label}>Password</Text>
      <PasswordInput
        style={s.input}
        value={password}
        onChangeText={setPassword}
        placeholder="••••••••"
        placeholderTextColor={COLORS.textMuted}
      />

      <TouchableOpacity style={s.primaryBtn} onPress={handleLogin} disabled={loading}>
        {loading
          ? <ActivityIndicator color={COLORS.bg} />
          : <Text style={s.primaryBtnText}>Sign In</Text>
        }
      </TouchableOpacity>

      <TouchableOpacity style={s.linkBtn} onPress={() => { setForgotMode(true); setError(null); }}>
        <Text style={s.linkText}>Forgot password?</Text>
      </TouchableOpacity>

      {signupsOpen(process.env.EXPO_PUBLIC_SIGNUPS) ? (
        <TouchableOpacity style={s.linkBtn} onPress={() => router.push("/auth/signup")}>
          <Text style={s.linkText}>No account? Create one →</Text>
        </TouchableOpacity>
      ) : (
        <TouchableOpacity style={s.linkBtn} onPress={() => Linking.openURL(SELF_HOSTING_URL).catch(() => {})} accessibilityRole="link">
          <Text style={s.linkText}>This is a personal Film Log. Run your own →</Text>
        </TouchableOpacity>
      )}
    </AuthScreen>
  );
}

const s = themedStyles(() => ({
  title: { fontSize: 22, color: COLORS.amber, fontFamily: FONTS.mono, letterSpacing: 4, textTransform: "uppercase", marginBottom: 4 },
  subtitle: { fontSize: 15, color: COLORS.textMuted, fontFamily: FONTS.sans, marginBottom: 24, lineHeight: 22 },
  sectionTitle: { fontSize: 14, color: COLORS.amberLight, letterSpacing: 2, textTransform: "uppercase", fontFamily: FONTS.mono, marginBottom: 20, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  label: { fontSize: 14, color: COLORS.textSecondary, letterSpacing: 1, textTransform: "uppercase", fontFamily: FONTS.mono, marginBottom: 6, marginTop: 16 },
  input: { borderRadius: RADIUS.md, backgroundColor: COLORS.bgCard, borderWidth: 1, borderColor: COLORS.border, color: COLORS.textPrimary, fontFamily: FONTS.sans, fontSize: 16, minHeight: 48, paddingHorizontal: 12, paddingVertical: 10 },
  primaryBtn: { borderRadius: RADIUS.md, marginTop: 24, minHeight: 48, backgroundColor: COLORS.amber, paddingVertical: 12, alignItems: "center", justifyContent: "center" },
  primaryBtnText: { color: COLORS.bg, fontFamily: FONTS.sansBold, fontSize: 15 },
  codeInput: { fontFamily: FONTS.mono, fontSize: 22, letterSpacing: 6, textAlign: "center" },
  linkBtn: { marginTop: 8, minHeight: 44, alignItems: "center", justifyContent: "center" },
  linkText: { fontSize: 15, color: COLORS.textSecondary, fontFamily: FONTS.sans },
  error: { fontSize: 14, color: COLORS.dangerLight, fontFamily: FONTS.sans, marginBottom: 8, lineHeight: 20 },
  card: { borderRadius: RADIUS.lg, backgroundColor: COLORS.bgCard, padding: 16, marginBottom: 24 },
  email: { fontSize: 16, color: COLORS.textPrimary, fontFamily: FONTS.sans, marginTop: 4 },
  signOutBtn: { borderRadius: RADIUS.md, minHeight: 48, borderWidth: 1, borderColor: COLORS.danger, paddingVertical: 12, alignItems: "center", justifyContent: "center" },
  signOutText: { fontSize: 15, color: COLORS.dangerLight, fontFamily: FONTS.sansBold },
}));
