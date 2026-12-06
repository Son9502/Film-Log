import type React from "react";
import { Tabs, useRouter } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text, TouchableOpacity, View, useWindowDimensions, type ColorValue } from "react-native";
import { COLORS, SOCIAL_ENABLED, FONTS } from "@/constants";
import { useLayout } from "@/hooks/useLayout";
import { CONTENT_MAX_WIDTH, centeringPadding } from "@/utils/layout";
import { Sidebar } from "@/components/Sidebar";
import { getAppearance, themedStyles, themedText } from "@/theme/themedStyles";
import { textScale } from "@/theme/appearance";

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  // Wide windows: a sidebar on the left, and single-column screens kept to a readable width.
  const wide = useLayout() === "wide";
  const { width: windowWidth } = useWindowDimensions();
  const sidePadding = wide ? centeringPadding(windowWidth, CONTENT_MAX_WIDTH + 2 * 24) : 0;

  return (
    <Tabs
      // Wide windows draw their own sidebar (with sign-out); phones use the standard tab bar.
      tabBar={wide ? (props) => <Sidebar {...props} /> : undefined}
      // Wide windows: only the content below the header is centred, so every header runs the
      // full width with its title on the left, by the sidebar (as on Rolls).
      // Rolls uses the full width (list and roll side by side).
      screenLayout={wide
        ? ({ children, route }) => (
            <View style={[styles.centred, route.name !== "index" && { paddingHorizontal: sidePadding }]}>{children}</View>
          )
        : undefined}
      screenOptions={{
        tabBarPosition: wide ? "left" : "bottom",
        tabBarLabelPosition: wide ? "beside-icon" : "below-icon",
        tabBarStyle: wide
          ? {
              backgroundColor: COLORS.bgSidebar,
              borderRightColor: COLORS.borderSubtle,
              borderRightWidth: 1,
              width: 210,
              minWidth: 0, // the navigator's default sidebar is 360px wide
              paddingTop: 12,
            }
          : {
              backgroundColor: COLORS.bg,
              borderTopColor: COLORS.border,
              borderTopWidth: 1,
              // Room for a 22px icon and a Plex label, plus the home-indicator area on phones.
              // Grows with Settings → Appearance → Text size so the labels never clip.
              height: Math.round(64 + 15 * (textScale(getAppearance().textSize) - 1)) + insets.bottom,
              paddingTop: 4,
              paddingBottom: 4 + insets.bottom,
            },
        tabBarActiveTintColor: COLORS.amberLight,
        tabBarInactiveTintColor: COLORS.textMuted,
        tabBarActiveBackgroundColor: wide ? COLORS.bgCard : undefined,
        tabBarItemStyle: wide ? { borderRadius: 6, marginHorizontal: 8, marginVertical: 2 } : undefined,
        tabBarLabelStyle: wide
          ? { fontFamily: FONTS.sans, fontSize: 14, lineHeight: 20 }
          : themedText({
              fontFamily: FONTS.sans,
              fontSize: 11,
              lineHeight: 15, // without it, Plex's taller line box gets clipped
            }),
        // Single-column screens keep a readable width on wide windows; Rolls uses the full width.
        // The scene itself stays full width and opaque (inactive tabs sit underneath it);
        // side padding centres the content instead.
        sceneStyle: wide
          ? { backgroundColor: COLORS.bg }
          : undefined,
        headerStyle: { backgroundColor: COLORS.bg },
        headerTitleAlign: "left",
        headerTintColor: COLORS.textPrimary,
        headerTitleStyle: themedText({
          fontFamily: FONTS.sansBold,
          fontSize: 19,
        }),
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Rolls",
          sceneStyle: { backgroundColor: COLORS.bg },
          headerRight: () => <AdvisorButton />,
          tabBarIcon: ({ color }) => (
            <TabIcon name="filmstrip" color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="inventory"
        options={{
          title: "Film Stash",
          tabBarIcon: ({ color }) => (
            <TabIcon name="package-variant-closed" color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="develop"
        options={{
          title: "Develop",
          tabBarIcon: ({ color }) => (
            <TabIcon name="flask-outline" color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="journal"
        options={{
          title: "Journal",
          tabBarIcon: ({ color }) => (
            <TabIcon name="notebook-outline" color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="walks"
        options={{
          title: "Walks",
          href: SOCIAL_ENABLED ? undefined : null,
          tabBarIcon: ({ color }) => (
            <TabIcon name="walk" color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "Settings",
          tabBarIcon: ({ color }) => (
            <TabIcon name="cog-outline" color={color} />
          ),
        }}
      />
    </Tabs>
  );
}

function TabIcon({ name, color }: { name: React.ComponentProps<typeof MaterialCommunityIcons>["name"]; color: ColorValue }) {
  return <MaterialCommunityIcons name={name} size={22} color={color as string} />;
}

/** Rolls header: opens the film advisor (its opt-in page the first time). */
function AdvisorButton() {
  const router = useRouter();
  return (
    <TouchableOpacity onPress={() => router.push("/advisor")} style={styles.advisor} accessibilityRole="button" accessibilityLabel="Film advisor">
      <MaterialCommunityIcons name="message-text-outline" size={18} color={COLORS.amberLight} />
      <Text style={[styles.advisorText, themedText({ fontFamily: FONTS.sans, fontSize: 14 })]}>Advisor</Text>
    </TouchableOpacity>
  );
}

const styles = themedStyles(() => ({
  centred: { flex: 1 },
  advisor: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 14 },
  advisorText: { color: COLORS.textSecondary },
}));
