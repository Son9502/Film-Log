import { ReactNode } from "react";
import { ScrollView, Text, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { COLORS, FONTS } from "@/constants";
import { themedStyles } from "@/theme/themedStyles";

export default function AuthScreen({ children }: { children: ReactNode }) {
  const router = useRouter();
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.content}>
        {children}
        <TouchableOpacity style={styles.privacy} onPress={() => router.push("/privacy")} accessibilityRole="link">
          <Text style={styles.privacyText}>Privacy Policy</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = themedStyles(() => ({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  container: { flexGrow: 1, padding: 24, justifyContent: "center" },
  content: { width: "100%", maxWidth: 520, alignSelf: "center" },
  privacy: { marginTop: 16, minHeight: 44, alignItems: "center", justifyContent: "center" },
  privacyText: { fontFamily: FONTS.sans, fontSize: 13, color: COLORS.textMuted, textDecorationLine: "underline" },
}));
