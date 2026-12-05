// The film advisor: an opt-in page that says exactly what it sees, then a conversation.
// Answers come from the film-advisor Edge Function; the API key never reaches the app.
import { useMemo, useRef, useState } from "react";
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, Switch, Text, TextInput, TouchableOpacity, View,
} from "react-native";
import { Stack, useRouter } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { COLORS, FONTS, RADIUS } from "@/constants";
import { useFilmLogStore } from "@/store";
import { askAdvisor } from "@/services/supabase";
import { themedStyles } from "@/theme/themedStyles";
import { advisorSummary } from "@/utils/advisorSummary";
import { ADVISOR_CHOICES, ADVISOR_MAX_MESSAGE, advisorRequestTurns, type AdvisorTurn } from "@/utils/advisor";

const SUGGESTIONS = [
  "Which of my films do best in flat, overcast light?",
  "What should I improve, going by my ratings?",
  "I'm pushing HP5 to 1600. How should I develop it?",
  "Give me three ideas for my next roll.",
];

export default function AdvisorScreen() {
  const router = useRouter();
  const { user, rolls, filmStocks, cameras, lenses, advisor, setAdvisor } = useFilmLogStore();
  const [turns, setTurns] = useState<AdvisorTurn[]>([]);
  const [draft, setDraft] = useState("");
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const scroll = useRef<{ scrollToEnd: (o?: { animated?: boolean }) => void } | null>(null);

  const summary = useMemo(
    () => advisorSummary(rolls, { filmStocks, cameras, lenses }, { includeNotes: advisor.shareNotes }),
    [rolls, filmStocks, cameras, lenses, advisor.shareNotes],
  );
  const frameCount = rolls.reduce((n, r) => n + r.shots.length, 0);

  const notesSwitch = (
    <View style={st.switchRow}>
      <Text style={st.switchLabel}>
        Your roll and frame notes <Text style={st.muted}>(off unless you allow it)</Text>
      </Text>
      <Switch
        value={advisor.shareNotes}
        onValueChange={(v) => setAdvisor({ shareNotes: v })}
        accessibilityLabel="Share roll and frame notes with the advisor"
        trackColor={{ false: COLORS.borderSubtle, true: COLORS.amberDim }}
        thumbColor={advisor.shareNotes ? COLORS.amberLight : COLORS.textMuted}
      />
    </View>
  );

  // ── Opt-in ─────────────────────────────────────────────────────────────────
  if (!advisor.enabled) {
    return (
      <ScrollView style={st.screen} contentContainerStyle={st.consent}>
        <Stack.Screen options={{ title: "Film Advisor" }} />
        <Text style={st.title} accessibilityRole="header">Ask about film, exposure and what to try next</Text>
        <Text style={st.lead}>Answers are based on your own log. The advisor only gives advice: it can't change anything in Film Log.</Text>

        <View style={st.card}>
          <Text style={st.cardLabel}>WHAT IT SEES</Text>
          <Text style={st.item}>+  Your film stocks, cameras and lenses</Text>
          <Text style={st.item}>+  Each roll's results: ratings, exposures, push/pull and development</Text>
          <Text style={st.item}>+  Lighting, weather and tags on your frames</Text>
          {notesSwitch}
        </View>

        <View style={st.card}>
          <Text style={[st.cardLabel, st.cardLabelPlain]}>NEVER SENT</Text>
          <Text style={st.item}>–  Scans and photos</Text>
          <Text style={st.item}>–  GPS, place names and roll names</Text>
          <Text style={st.item}>–  Subjects, prices, your email or account details</Text>
        </View>

        <Text style={st.small}>
          Questions and that summary go to an AI model (Claude, by Anthropic) through Film Log's server, with a daily limit.
          You can turn this off in Settings; the privacy policy explains more.
        </Text>
        {!user && <Text style={st.error}>Sign in to use the advisor.</Text>}
        <TouchableOpacity
          style={[st.primary, !user && st.disabled]}
          disabled={!user}
          onPress={() => setAdvisor({ enabled: true })}
          accessibilityRole="button"
        >
          <Text style={st.primaryText}>Turn on advisor</Text>
        </TouchableOpacity>
        <TouchableOpacity style={st.secondary} onPress={() => router.back()} accessibilityRole="button">
          <Text style={st.secondaryText}>Not now</Text>
        </TouchableOpacity>
      </ScrollView>
    );
  }

  // ── Conversation ───────────────────────────────────────────────────────────
  const ask = async (text: string) => {
    const question = text.trim();
    if (!question || asking) return;
    if (question.length > ADVISOR_MAX_MESSAGE) { setError(`Keep questions under ${ADVISOR_MAX_MESSAGE} characters.`); return; }
    const messages = advisorRequestTurns(turns, question);
    setTurns((t) => [...t, { role: "user", content: question }]);
    setDraft("");
    setError(null);
    setAsking(true);
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    try {
      const result = await askAdvisor({ model: advisor.choice, messages, summary });
      setTurns((t) => [...t, { role: "assistant", content: result.reply }]);
      setRemaining(result.remaining);
    } catch (e) {
      // Take the question back out so it can be asked again.
      setTurns((t) => t.slice(0, -1));
      setDraft(question);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setAsking(false);
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    }
  };

  return (
    <KeyboardAvoidingView style={st.screen} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={90}>
      <Stack.Screen
        options={{
          title: "Film Advisor",
          headerRight: () => (
            turns.length > 0 ? (
              <TouchableOpacity onPress={() => { setTurns([]); setError(null); }} style={st.headerBtn} accessibilityRole="button">
                <Text style={st.headerBtnText}>New</Text>
              </TouchableOpacity>
            ) : null
          ),
        }}
      />
      <View style={st.status}>
        <Text style={st.statusText}>
          USING {rolls.length} ROLLS · {frameCount} FRAMES · NOTES {advisor.shareNotes ? "ON" : "OFF"}
          {remaining !== null ? ` · ${remaining} LEFT TODAY` : ""}
        </Text>
      </View>
      <View style={st.choiceRow} accessibilityRole="radiogroup">
        {ADVISOR_CHOICES.map((c) => {
          const on = advisor.choice === c.id;
          return (
            <TouchableOpacity
              key={c.id}
              style={[st.choice, on && st.choiceOn]}
              onPress={() => setAdvisor({ choice: c.id })}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityHint={c.sub}
            >
              <Text style={[st.choiceText, on && st.choiceTextOn]}>{c.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView ref={scroll as never} style={st.flex} contentContainerStyle={st.thread} keyboardShouldPersistTaps="handled">
        {turns.length === 0 && (
          <View style={st.empty}>
            <Text style={st.emptyText}>Ask anything about your film photography. Some ideas:</Text>
            {SUGGESTIONS.map((q) => (
              <TouchableOpacity key={q} style={st.suggestion} onPress={() => ask(q)} accessibilityRole="button">
                <Text style={st.suggestionText}>{q}</Text>
              </TouchableOpacity>
            ))}
            <Text style={st.small}>
              {ADVISOR_CHOICES.find((c) => c.id === advisor.choice)?.sub}. Advice from your log; check it against the light on the day.
            </Text>
          </View>
        )}
        {turns.map((t, i) => (
          <View key={i} style={t.role === "user" ? st.mine : st.theirs}>
            <Text style={t.role === "user" ? st.mineText : st.theirsText} selectable>{t.content}</Text>
          </View>
        ))}
        {asking && (
          <View style={[st.theirs, st.thinking]}>
            <ActivityIndicator color={COLORS.amberLight} size="small" />
            <Text style={st.muted}>Thinking…</Text>
          </View>
        )}
        {error && <Text style={st.error} accessibilityRole="alert">{error}</Text>}
      </ScrollView>

      <View style={st.inputRow}>
        <TextInput
          style={st.input}
          value={draft}
          onChangeText={setDraft}
          placeholder="Ask about film, exposure, development…"
          placeholderTextColor={COLORS.textMuted}
          multiline
          maxLength={ADVISOR_MAX_MESSAGE}
          accessibilityLabel="Ask the advisor"
          onKeyPress={(e) => {
            // Enter sends on the web; Shift+Enter makes a new line.
            const ne = e.nativeEvent as { key: string; shiftKey?: boolean };
            if (Platform.OS === "web" && ne.key === "Enter" && !ne.shiftKey) {
              (e as unknown as { preventDefault: () => void }).preventDefault();
              void ask(draft);
            }
          }}
        />
        <TouchableOpacity
          style={[st.send, (!draft.trim() || asking) && st.disabled]}
          onPress={() => ask(draft)}
          disabled={!draft.trim() || asking}
          accessibilityRole="button"
          accessibilityLabel="Send"
        >
          <MaterialCommunityIcons name="arrow-up" size={20} color={COLORS.bg} />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const st = themedStyles(() => ({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  flex: { flex: 1 },
  consent: { padding: 20, paddingBottom: 48, gap: 14, width: "100%", maxWidth: 640, alignSelf: "center" },
  title: { fontFamily: FONTS.sansBold, fontSize: 22, lineHeight: 29, color: COLORS.textPrimary },
  lead: { fontFamily: FONTS.sans, fontSize: 15, lineHeight: 22, color: COLORS.textSecondary },
  card: { backgroundColor: COLORS.bgCard, borderRadius: RADIUS.lg, padding: 14, gap: 8 },
  cardLabel: { fontFamily: FONTS.mono, fontSize: 12, letterSpacing: 2, color: COLORS.amberLight },
  cardLabelPlain: { color: COLORS.textSecondary },
  item: { fontFamily: FONTS.sans, fontSize: 14, lineHeight: 20, color: COLORS.textPrimary },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 10, borderTopWidth: 1, borderTopColor: COLORS.borderSubtle, paddingTop: 10, marginTop: 2 },
  switchLabel: { flex: 1, fontFamily: FONTS.sans, fontSize: 14, color: COLORS.textPrimary },
  muted: { fontFamily: FONTS.sans, fontSize: 13, color: COLORS.textMuted },
  small: { fontFamily: FONTS.sans, fontSize: 13, lineHeight: 19, color: COLORS.textMuted },
  error: { fontFamily: FONTS.sans, fontSize: 14, lineHeight: 20, color: COLORS.dangerLight },
  primary: { minHeight: 48, borderRadius: RADIUS.md, backgroundColor: COLORS.amber, alignItems: "center", justifyContent: "center" },
  primaryText: { fontFamily: FONTS.sansBold, fontSize: 15, color: COLORS.bg },
  secondary: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  secondaryText: { fontFamily: FONTS.sans, fontSize: 15, color: COLORS.textSecondary },
  disabled: { opacity: 0.45 },
  headerBtn: { paddingHorizontal: 12, minHeight: 44, justifyContent: "center" },
  headerBtnText: { fontFamily: FONTS.sans, fontSize: 15, color: COLORS.amberLight },
  status: { backgroundColor: COLORS.bgCard, paddingHorizontal: 16, paddingVertical: 8 },
  statusText: { fontFamily: FONTS.mono, fontSize: 11, color: COLORS.textMuted },
  choiceRow: { flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingTop: 10, width: "100%", maxWidth: 720, alignSelf: "center" },
  choice: { borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.md, paddingHorizontal: 14, minHeight: 36, justifyContent: "center" },
  choiceOn: { borderColor: COLORS.amberLight, backgroundColor: COLORS.bgCard },
  choiceText: { fontFamily: FONTS.sans, fontSize: 13, color: COLORS.textSecondary },
  choiceTextOn: { color: COLORS.amberLight },
  thread: { padding: 16, gap: 12, width: "100%", maxWidth: 720, alignSelf: "center" },
  empty: { gap: 8 },
  emptyText: { fontFamily: FONTS.sans, fontSize: 15, color: COLORS.textSecondary, marginBottom: 4 },
  suggestion: { borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.md, padding: 12 },
  suggestionText: { fontFamily: FONTS.sans, fontSize: 14, color: COLORS.textPrimary },
  mine: { alignSelf: "flex-end", maxWidth: "85%", backgroundColor: COLORS.bgElevated, borderRadius: 12, borderBottomRightRadius: 2, padding: 12 },
  mineText: { fontFamily: FONTS.sans, fontSize: 15, lineHeight: 21, color: COLORS.textPrimary },
  theirs: { alignSelf: "flex-start", maxWidth: "92%" },
  theirsText: { fontFamily: FONTS.sans, fontSize: 15, lineHeight: 22, color: COLORS.textSecondary },
  thinking: { flexDirection: "row", alignItems: "center", gap: 8 },
  inputRow: {
    flexDirection: "row", alignItems: "flex-end", gap: 8, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 16,
    borderTopWidth: 1, borderTopColor: COLORS.border, width: "100%", maxWidth: 720, alignSelf: "center",
  },
  input: {
    flex: 1, minHeight: 44, maxHeight: 140, borderRadius: 22, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bgCard,
    color: COLORS.textPrimary, fontFamily: FONTS.sans, fontSize: 15, paddingHorizontal: 14, paddingTop: 11, paddingBottom: 11,
  },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.amber, alignItems: "center", justifyContent: "center" },
}));
