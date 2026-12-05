import { useCallback, useEffect, useRef, useState } from "react";
import {
  FlatList, Platform, Pressable, StyleSheet, Text, TouchableOpacity, View,
  useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent,
} from "react-native";
import { COLORS, FONTS } from "@/constants";
import { fitContain } from "@/utils/layout";
import { ScanThumb } from "@/components/ScanThumb";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { themedStyles } from "@/theme/themedStyles";

export interface ViewerFrame {
  id: string;
  frame: number;
  scanUri: string;
  /** One line under the photo, e.g. subject and exposure. */
  caption?: string;
}

/** Space kept clear above and below the photo for the counter and caption. */
const CHROME_HEIGHT = 190;

/**
 * Full-screen scans: swipe (or arrow keys / arrows on the web) between frames,
 * tap or click anywhere outside the photo to close. Tapping the photo itself does nothing.
 * Controlled: the parent owns `index`, so its keyboard shortcuts keep working.
 */
export function ScanViewer({ frames, index, onIndexChange, onClose, onShare }: {
  frames: ViewerFrame[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  /** Shows a share button for the frame on screen. */
  onShare?: (index: number) => void;
}) {
  const { width, height } = useWindowDimensions();
  const listRef = useRef<FlatList<ViewerFrame>>(null);
  const shown = useRef(index);
  const [sizes, setSizes] = useState<Record<string, { width: number; height: number }>>({});

  // One stable callback per frame, so ScanThumb doesn't re-read the image size every render.
  const sizeCallbacks = useRef(new Map<string, (s: { width: number; height: number }) => void>());
  const onSizeFor = useCallback((id: string) => {
    let cb = sizeCallbacks.current.get(id);
    if (!cb) {
      cb = (size) => setSizes((cur) => (cur[id] ? cur : { ...cur, [id]: size }));
      sizeCallbacks.current.set(id, cb);
    }
    return cb;
  }, []);

  // The parent moved the index (keyboard, arrows): scroll to it.
  useEffect(() => {
    if (index === shown.current || index < 0 || index >= frames.length) return;
    shown.current = index;
    listRef.current?.scrollToIndex({ index, animated: true });
  }, [index, frames.length]);

  // A swipe settled on another page: tell the parent.
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / width);
    if (i !== shown.current && i >= 0 && i < frames.length) {
      shown.current = i;
      onIndexChange(i);
    }
  };

  const current = frames[index];
  const boxW = Math.min(width - 32, 1600);
  const boxH = Math.max(120, height - CHROME_HEIGHT);
  const showArrows = Platform.OS === "web" && frames.length > 1;

  return (
    <View style={st.overlay}>
      <FlatList
        // Page width follows the window; a resize rebuilds the pages at the current frame.
        key={width}
        ref={listRef}
        data={frames}
        keyExtractor={(f) => f.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={Math.max(0, index)}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        onScroll={onScroll}
        scrollEventThrottle={32}
        renderItem={({ item }) => {
          const fit = fitContain(sizes[item.id], boxW, boxH);
          return (
            // The whole page closes the viewer...
            <Pressable
              style={[st.page, { width, height }]}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close photo"
            >
              {/* ...except the photo, which swallows the tap. */}
              <Pressable onPress={() => {}} style={{ width: fit.width, height: fit.height }} accessibilityLabel={`Frame ${item.frame}`}>
                <ScanThumb path={item.scanUri} style={st.fill} resizeMode="contain" onSize={onSizeFor(item.id)} />
              </Pressable>
            </Pressable>
          );
        }}
      />

      {/* Chrome sits above the pages; boxes-none lets taps on empty space reach the page and close. */}
      <View style={st.top} pointerEvents="box-none">
        <TouchableOpacity onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
          <Text style={st.close}>✕</Text>
        </TouchableOpacity>
        {frames.length > 1 && <Text style={st.counter}>{index + 1} / {frames.length}</Text>}
        {onShare ? (
          <TouchableOpacity onPress={() => onShare(index)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Share this scan" style={st.share}>
            <MaterialCommunityIcons name="export-variant" size={22} color={COLORS.textPrimary} />
          </TouchableOpacity>
        ) : <View style={st.share} />}
      </View>

      {showArrows && index > 0 && (
        <TouchableOpacity style={[st.arrow, st.arrowLeft]} onPress={() => onIndexChange(index - 1)} accessibilityLabel="Previous frame">
          <Text style={st.arrowText}>‹</Text>
        </TouchableOpacity>
      )}
      {showArrows && index < frames.length - 1 && (
        <TouchableOpacity style={[st.arrow, st.arrowRight]} onPress={() => onIndexChange(index + 1)} accessibilityLabel="Next frame">
          <Text style={st.arrowText}>›</Text>
        </TouchableOpacity>
      )}

      {current && (
        <View style={st.bottom} pointerEvents="none">
          <Text style={st.frame}>Frame {String(current.frame).padStart(2, "0")}</Text>
          {!!current.caption && <Text style={st.caption} numberOfLines={2}>{current.caption}</Text>}
          <Text style={st.hint}>
            {Platform.OS === "web" ? "← →  move  ·  click outside or Esc  close" : "Swipe to move  ·  tap outside to close"}
          </Text>
        </View>
      )}
    </View>
  );
}

const st = themedStyles(() => ({
  overlay: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.96)", zIndex: 20 },
  // Each page fills the window, so a tap anywhere around the photo lands on it and closes.
  page: { alignItems: "center", justifyContent: "center" },
  fill: { width: "100%", height: "100%" },
  top: {
    position: "absolute", top: 0, left: 0, right: 0, paddingTop: 44, paddingHorizontal: 20,
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
  },
  close: { fontSize: 22, color: COLORS.textPrimary, padding: 4 },
  share: { padding: 4, minWidth: 30 },
  counter: { fontFamily: FONTS.mono, fontSize: 13, color: COLORS.textSecondary },
  arrow: { position: "absolute", top: "50%", marginTop: -32, width: 56, height: 64, alignItems: "center", justifyContent: "center" },
  arrowLeft: { left: 8 },
  arrowRight: { right: 8 },
  arrowText: { fontSize: 44, color: COLORS.textPrimary, opacity: 0.8 },
  bottom: { position: "absolute", left: 16, right: 16, bottom: 28, alignItems: "center", gap: 4 },
  frame: { fontFamily: FONTS.mono, fontSize: 14, color: COLORS.amberLight },
  caption: { fontFamily: FONTS.sans, fontSize: 14, color: COLORS.textSecondary, textAlign: "center" },
  hint: { fontFamily: FONTS.sans, fontSize: 12, color: COLORS.textDim, marginTop: 6 },
}));
