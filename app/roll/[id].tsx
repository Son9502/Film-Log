import { useLocalSearchParams } from "expo-router";
import { RollDetail } from "@/components/RollDetail";

/** /roll/[id]: a roll on its own screen (phones, and links on any width). */
export default function RollDetailScreen() {
  // ?frame= opens that frame's editor (links from frame search).
  const { id, frame } = useLocalSearchParams<{ id: string; frame?: string }>();
  return <RollDetail rollId={id} initialFrameId={frame} />;
}
