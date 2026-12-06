import { useEffect, useMemo, useRef, useState } from "react";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, useRouter, useSegments } from "expo-router";
import { useColorScheme } from "react-native";
import { StatusBar } from "expo-status-bar";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase, twoFactorStatus } from "@/services/supabase";
import { useFilmLogStore } from "@/store";
import { COLORS, SOCIAL_ENABLED, FONTS } from "@/constants";
import * as SplashScreen from "expo-splash-screen";
import {
  useFonts,
  IBMPlexSans_400Regular, IBMPlexSans_400Regular_Italic, IBMPlexSans_500Medium, IBMPlexSans_600SemiBold,
} from "@expo-google-fonts/ibm-plex-sans";
import { IBMPlexMono_400Regular, IBMPlexMono_600SemiBold } from "@expo-google-fonts/ibm-plex-mono";

// Keep the native splash up until the fonts are ready, so text doesn't jump from the
// system font to Plex. On the web there's no splash; text swaps in once loaded.
SplashScreen.preventAutoHideAsync().catch(() => {});
import { BadgeToast } from "@/components/BadgeToast";
import { ACCOUNT_SWITCH_BLOCKED_MESSAGE, isAccountSwitchBlocked } from "@/utils/accountSyncSafety";
import { introAction, introSeenKey } from "@/utils/intro";
import { useLayout } from "@/hooks/useLayout";
import { CONTENT_MAX_WIDTH } from "@/utils/layout";
import { appearanceVersion, applyAppearance, colorScheme, themedText } from "@/theme/themedStyles";
import { applyWebChrome } from "@/theme/webChrome";

export default function RootLayout() {
  // The keys must match the family names in FONTS (src/constants).
  const [fontsLoaded, fontError] = useFonts({
    IBMPlexSans_400Regular, IBMPlexSans_400Regular_Italic, IBMPlexSans_500Medium, IBMPlexSans_600SemiBold,
    IBMPlexMono_400Regular, IBMPlexMono_600SemiBold,
  });
  useEffect(() => {
    if (fontsLoaded || fontError) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded, fontError]);
  // Screens opened over the tabs keep a readable width on wide windows.
  const wide = useLayout() === "wide";

  // Settings → Appearance. Applied before any screen draws; a change redraws the app
  // (the Stack is keyed on the appearance version) so every style sheet rebuilds.
  // Auto follows the device's light/dark setting, and switches when it changes.
  const appearance = useFilmLogStore((st) => st.appearance);
  const systemScheme = useColorScheme();
  applyAppearance(appearance, systemScheme);
  const scheme = colorScheme();
  const appearanceKey = appearanceVersion();
  // Safari's bars and the page behind the app follow the app's background (not white).
  useEffect(() => { applyWebChrome(COLORS.bg); }, [appearanceKey]);
  // Navigation chrome in the app's colours. Without it, areas the screens don't cover
  // (beside a width-capped screen on a wide window) show the default light grey.
  const navTheme = useMemo(() => {
    const base = scheme === "light" ? DefaultTheme : DarkTheme;
    return {
    ...base,
    colors: {
      ...base.colors,
      background: COLORS.bg,
      card: COLORS.bg,
      border: COLORS.borderSubtle,
      primary: COLORS.amberLight,
      text: COLORS.textPrimary,
    },
    };
  }, [appearanceKey]);
  const router = useRouter();
  const segments = useSegments();
  const { hydrate, user, setUser, syncFromSupabase, uploadLocalToSupabase, clearUserData, clearAllData, subscribeToCreatorNotifications, subscribeToNewRolls, loadMyProfile } = useFilmLogStore();
  const [ready, setReady] = useState(false);

  // Initialise: hydrate local store, then restore Supabase session if one exists.
  // Hydrate before checking the account so local-only data is never cleared unseen.
  useEffect(() => {
    // Tracks which userId was handled by init() so the onAuthStateChange listener
    // can skip the initial SIGNED_IN event without double-syncing.
    let initHandledUserId: string | null = null;

    const hydration = hydrate();

    function rejectAccountSwitch(rejectedUserId: string) {
      useFilmLogStore.setState({ authSafetyError: ACCOUNT_SWITCH_BLOCKED_MESSAGE });
      setTimeout(() => {
        void supabase.auth.getSession().then(async ({ data, error }) => {
          if (error) throw error;
          if (data.session?.user.id !== rejectedUserId) return;
          const result = await supabase.auth.signOut();
          if (result.error) throw result.error;
        }).catch((error) => {
          console.error("Could not sign out rejected account:", error);
        });
      }, 0);
    }

    async function init() {
      await hydration;
      const { data: { session } } = await supabase.auth.getSession();
      // Password done but two-factor code still owed: stay signed out (the login screen asks).
      if (session?.user && (await twoFactorStatus().catch(() => null))?.needsCode) {
        setReady(true);
        return;
      }
      if (session?.user) {
        const storedUserId = await AsyncStorage.getItem("filmlog:userId");
        if (isAccountSwitchBlocked(storedUserId, session.user.id, useFilmLogStore.getState())) {
          rejectAccountSwitch(session.user.id);
          setReady(true);
          return;
        }
        const isDifferentUser = storedUserId !== null && storedUserId !== session.user.id;
        if (isDifferentUser) {
          clearAllData();
        }
        const userId = session.user.id;
        setUser({ id: userId, email: session.user.email ?? "" });
        initHandledUserId = userId;
        // Local data is already hydrated, so show the app now and sync in the background.
        // Upload must finish before the download so un-synced local changes aren't overwritten.
        setReady(true);
        const upload = isDifferentUser ? Promise.resolve() : uploadLocalToSupabase(userId);
        await Promise.all([
          upload.then(() => syncFromSupabase(userId)),
          loadMyProfile(),
        ]);
        return;
      }
      setReady(true);
    }
    init();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      // A reset link can land on any page (Supabase falls back to the Site URL):
      // send it to the screen that sets the new password.
      if (event === "PASSWORD_RECOVERY") router.replace("/auth/reset-password");
      await hydration;
      if (!session?.user) {
        initHandledUserId = null;
        clearUserData();
        return;
      }
      // Skip if init() already handled this exact user — avoids double-sync on startup
      if (initHandledUserId === session.user.id) return;
      // Two-factor on and the code not entered yet: not signed in until it is
      // (MFA_CHALLENGE_VERIFIED comes through here once it is).
      if ((await twoFactorStatus().catch(() => null))?.needsCode) return;
      // Mid-session sign-in (e.g. user switched accounts without a page reload)
      const storedUserId = await AsyncStorage.getItem("filmlog:userId");
      if (isAccountSwitchBlocked(storedUserId, session.user.id, useFilmLogStore.getState())) {
        rejectAccountSwitch(session.user.id);
        return;
      }
      const isDifferentUser = storedUserId !== null && storedUserId !== session.user.id;
      if (isDifferentUser) {
        clearAllData();
      } else if (storedUserId === session.user.id) {
        await uploadLocalToSupabase(session.user.id);
      }
      setUser({ id: session.user.id, email: session.user.email ?? "" });
      await syncFromSupabase(session.user.id);
      await loadMyProfile();
      initHandledUserId = session.user.id;
    });

    return () => subscription.unsubscribe();
  }, []);

  // Subscribe to Supabase Realtime for walk completion notifications
  useEffect(() => {
    if (!user || !SOCIAL_ENABLED) return;
    return subscribeToCreatorNotifications(user.id);
  }, [user?.id]);

  useEffect(() => {
    if (!user) return;
    return subscribeToNewRolls(user.id);
  }, [user?.id]);

  // First-run intro: once per account per device, for accounts with no rolls.
  const rollCount = useFilmLogStore((st) => st.rolls.length);
  const syncSettled = useFilmLogStore((st) =>
    !!st.rollSync.lastSyncedAt || st.rollSync.state === "offline" || st.rollSync.state === "error" || st.rollSync.state === "setup-needed");
  const introCheckedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!ready || !user || segments[0] === "auth" || segments[0] === "intro") return;
    if (introCheckedFor.current === user.id) return;
    const userId = user.id;
    let cancelled = false;
    AsyncStorage.getItem(introSeenKey(userId)).then((seen) => {
      if (cancelled) return;
      const action = introAction({ seen: seen !== null, rollCount, syncSettled });
      if (action === "wait") return;
      introCheckedFor.current = userId;
      if (action === "mark-seen") void AsyncStorage.setItem(introSeenKey(userId), "1");
      if (action === "show") router.push("/intro");
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [ready, user?.id, rollCount, syncSettled, segments]);

  // Auth gate: runs after init so we never redirect before knowing the real auth state
  useEffect(() => {
    if (!ready) return;
    const inAuthGroup = segments[0] === "auth";
    // The reset link signs the user in, but they still need to set the new password.
    const settingNewPassword = inAuthGroup && (segments as string[])[1] === "reset-password";
    // The privacy policy is public: it's linked from the sign-in screen and app store listings.
    const publicPage = segments[0] === "privacy" || segments[0] === "p"; // /p/<link>: public project pages
    if (!user && !inAuthGroup && !publicPage) {
      router.replace("/auth/login");
    } else if (user && inAuthGroup && !settingNewPassword) {
      router.replace("/(tabs)");
    }
  }, [user, ready, segments]);

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={scheme === "light" ? "dark" : "light"} />
      <Stack
        key={appearanceKey}
        screenOptions={{
          headerStyle: { backgroundColor: COLORS.bg },
          headerTintColor: COLORS.textPrimary,
          headerTitleStyle: themedText({
            fontFamily: FONTS.sansMedium,
            fontSize: 16,
          }),
          contentStyle: wide
            ? { backgroundColor: COLORS.bg, maxWidth: CONTENT_MAX_WIDTH + 2 * 24, width: "100%", alignSelf: "center" }
            : { backgroundColor: COLORS.bg },
        }}
      >
        {/* The tabs lay out their own sidebar and panes, so they get the full width. */}
        <Stack.Screen name="(tabs)" options={{ headerShown: false, contentStyle: { backgroundColor: COLORS.bg } }} />
        <Stack.Screen name="roll/[id]" options={{ title: "Roll Detail" }} />
        <Stack.Screen name="roll/new" options={{ title: "New Roll", presentation: "modal" }} />
        <Stack.Screen name="settings/gear" options={{ title: "My Gear" }} />
        <Stack.Screen name="calculator" options={{ title: "Development Calculator" }} />
        <Stack.Screen name="batch/new" options={{ title: "New Batch", presentation: "modal" }} />
        <Stack.Screen name="settings/stats" options={{ title: "Stats & Badges" }} />
        <Stack.Screen name="roll/import" options={{ title: "Import Scans" }} />
        <Stack.Screen name="journal/[label]" options={{ title: "Location" }} />
        <Stack.Screen name="walks/[id]" options={{ title: "Walk" }} />
        <Stack.Screen name="walks/new" options={{ title: "New Walk", presentation: "modal" }} />
        <Stack.Screen name="settings/profile" options={{ title: "My Profile" }} />
        <Stack.Screen name="profile/[userId]" options={{ title: "Profile" }} />
        <Stack.Screen name="auth/login" options={{ title: "Account", headerShown: false }} />
        <Stack.Screen name="auth/signup" options={{ title: "Create Account", headerShown: false }} />
        <Stack.Screen name="project/[id]" options={{ title: "Project" }} />
        <Stack.Screen name="project/edit" options={{ title: "New Project", presentation: "modal" }} />
        <Stack.Screen name="project/add" options={{ title: "Add Frames", presentation: "modal" }} />
        <Stack.Screen name="help" options={{ title: "Help & Feedback" }} />
        <Stack.Screen name="privacy" options={{ title: "Privacy Policy" }} />
        <Stack.Screen name="p/[id]" options={{ headerShown: false, title: "Film Log" }} />
        <Stack.Screen name="advisor" options={{ title: "Film Advisor" }} />
        <Stack.Screen name="intro" options={{ title: "Welcome", headerShown: false, presentation: "fullScreenModal" }} />
        <Stack.Screen name="auth/reset-password" options={{ title: "Reset Password", headerShown: false }} />
      </Stack>
      <BadgeToast />
    </ThemeProvider>
  );
}
