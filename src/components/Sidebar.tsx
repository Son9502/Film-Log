import type React from "react";
import { Pressable, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import type { Tabs } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { COLORS, FONTS, RADIUS } from "@/constants";
import { useFilmLogStore } from "@/store";
import { signOut } from "@/services/supabase";
import { SIDEBAR_WIDTH } from "@/utils/layout";
import { colorScheme, themedStyles } from "@/theme/themedStyles";

type TabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>["tabBar"]>>[0];

/**
 * The tab bar on wide windows: app name, the tabs, and the account with a sign-out
 * button at the bottom. Phones keep the standard bottom tab bar.
 */
export function Sidebar({ state, descriptors, navigateToTab }: TabBarProps) {
  const { user, clearUserData } = useFilmLogStore();

  return (
    <View style={st.bar}>
      <Text style={st.brand}>FILM LOG</Text>

      <View style={st.items}>
        {state.routes.map((route, i) => {
          const options = descriptors[route.key].options as typeof descriptors[string]["options"] & { href?: string | null };
          // Hidden tabs (href: null), e.g. Walks while social features are off.
          if (options.href === null) return null;
          const focused = state.index === i;
          const color = focused ? COLORS.amberLight : COLORS.textMuted;
          const label = typeof options.title === "string" ? options.title : route.name;
          const onPress = () => { if (!focused) navigateToTab(route.key); };
          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              style={({ pressed }) => [st.item, focused && st.itemOn, pressed && !focused && st.itemPressed]}
            >
              {options.tabBarIcon?.({ focused, color, size: 20 })}
              <Text style={[st.label, { color }]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      {user && (
        <View style={st.account}>
          <Text style={st.email} numberOfLines={1}>{user.email}</Text>
          <TouchableOpacity
            onPress={async () => { await signOut(); clearUserData(); }}
            style={st.signOut}
            accessibilityRole="button"
            accessibilityLabel={`Sign out ${user.email}`}
            hitSlop={8}
          >
            <MaterialCommunityIcons name="logout" size={18} color={COLORS.textMuted} />
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const st = themedStyles(() => ({
  bar: {
    width: SIDEBAR_WIDTH, height: "100%", backgroundColor: COLORS.bgSidebar,
    borderRightWidth: 1, borderRightColor: COLORS.borderSubtle, paddingTop: 20, paddingBottom: 12,
  },
  brand: { fontFamily: FONTS.monoBold, fontSize: 14, letterSpacing: 2, color: COLORS.amberLight, paddingHorizontal: 20, marginBottom: 16 },
  items: { flex: 1, gap: 2, paddingHorizontal: 10 },
  item: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 9, borderRadius: RADIUS.md },
  itemOn: { backgroundColor: COLORS.bgCard },
  itemPressed: { backgroundColor: colorScheme() === "light" ? "rgba(255,251,243,0.6)" : "rgba(25,36,45,0.5)" },
  label: { fontFamily: FONTS.sans, fontSize: 14 },
  account: {
    flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 10, paddingTop: 12, paddingHorizontal: 10,
    borderTopWidth: 1, borderTopColor: COLORS.borderSubtle,
  },
  email: { flex: 1, minWidth: 0, fontFamily: FONTS.sans, fontSize: 12, color: COLORS.textMuted },
  signOut: { padding: 6, borderRadius: RADIUS.md },
}));
