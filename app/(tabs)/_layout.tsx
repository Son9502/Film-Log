import type React from "react";
import { Tabs } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text, TouchableOpacity, ColorValue } from "react-native";
import { COLORS, SOCIAL_ENABLED, FONTS } from "@/constants";
import { useFilmLogStore } from "@/store";
import { signOut } from "@/services/supabase";

export default function TabLayout() {
  const { user, clearUserData } = useFilmLogStore();
  const insets = useSafeAreaInsets();

  function HeaderAccount() {
    if (!user) return null;
    return (
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`Sign out ${user.email}`}
        style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 16 }}
        onPress={async () => {
          await signOut();
          clearUserData();
        }}
      >
        <Text style={{ fontSize: 14, color: COLORS.amberLight, fontFamily: FONTS.sansBold }}>
          Sign Out
        </Text>
      </TouchableOpacity>
    );
  }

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
        headerRight: () => <HeaderAccount />,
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
