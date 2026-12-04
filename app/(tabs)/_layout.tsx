import type React from "react";
import { Tabs } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { ColorValue } from "react-native";
import { COLORS, SOCIAL_ENABLED, FONTS } from "@/constants";

export default function TabLayout() {
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        tabBarStyle: {
          backgroundColor: COLORS.bg,
          borderTopColor: COLORS.border,
          borderTopWidth: 1,
          // Room for a 22px icon and a Plex label, plus the home-indicator area on phones.
          height: 64 + insets.bottom,
          paddingTop: 4,
          paddingBottom: 4 + insets.bottom,
        },
        tabBarActiveTintColor: COLORS.amberLight,
        tabBarInactiveTintColor: COLORS.textMuted,
        tabBarLabelStyle: {
          fontFamily: FONTS.sans,
          fontSize: 11,
          lineHeight: 15, // without it, Plex's taller line box gets clipped
        },
        headerStyle: { backgroundColor: COLORS.bg },
        headerTintColor: COLORS.textPrimary,
        headerTitleStyle: {
          fontFamily: FONTS.sansBold,
          fontSize: 19,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Rolls",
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
