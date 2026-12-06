// The privacy policy. Readable while signed out (the auth gate lets /privacy through),
// so it can be linked from the sign-in screen and from an app store listing.
import { ScrollView, Text, View } from "react-native";
import { COLORS, FONTS, RADIUS } from "@/constants";
import { PRIVACY_SECTIONS, PRIVACY_UPDATED } from "@/content/privacy";
import { colorScheme, themedStyles } from "@/theme/themedStyles";

export default function PrivacyScreen() {
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.container}>
      <Text style={s.title}>Privacy Policy</Text>
      <Text style={s.updated}>Last updated {PRIVACY_UPDATED}</Text>
      {PRIVACY_SECTIONS.map((section) => (
        <View key={section.heading} style={s.section}>
          <Text style={s.heading} accessibilityRole="header">{section.heading}</Text>
          {section.paragraphs?.map((p) => <Text key={p} style={s.body}>{p}</Text>)}
          {section.bullets?.map((b) => (
            <View key={b} style={s.bulletRow}>
              <Text style={s.bulletDot}>•</Text>
              <Text style={[s.body, s.bulletText]}>{b}</Text>
            </View>
          ))}
        </View>
      ))}
    </ScrollView>
  );
}

const s = themedStyles(() => ({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  container: { padding: 20, paddingBottom: 56, width: "100%", maxWidth: 680, alignSelf: "center" },
  title: { fontFamily: FONTS.sansBold, fontSize: 24, color: COLORS.textPrimary },
  updated: { fontFamily: FONTS.mono, fontSize: 12, color: COLORS.textMuted, marginTop: 4, marginBottom: 8 },
  section: { marginTop: 20, gap: 8, paddingTop: 16, borderTopWidth: 1, borderTopColor: COLORS.borderSubtle, borderRadius: RADIUS.sm },
  heading: { fontFamily: FONTS.mono, fontSize: 12, letterSpacing: 2, textTransform: "uppercase", color: COLORS.amberLight },
  body: { fontFamily: FONTS.sans, fontSize: 15, lineHeight: 23, color: COLORS.textSecondary },
  bulletRow: { flexDirection: "row", gap: 8 },
  bulletDot: { fontSize: 15, lineHeight: 23, color: colorScheme() === "light" ? COLORS.border : COLORS.amberDim },
  bulletText: { flex: 1 },
}));
