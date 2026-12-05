import { useEffect, useRef, useState } from "react";
import { Image, Text, View } from "react-native";
import { COLORS, FONTS } from "@/constants";
import { getScanUrl } from "@/services/supabase";
import { readScanImageSize } from "@/utils/scanImageSize";
import { isMissingScanError } from "@/utils/scanErrors";

/**
 * A scan from storage: fetches a signed URL on mount and retries twice if it expires.
 * A file that's no longer in Storage shows "Scan missing" instead of an empty box.
 */
export function ScanThumb({ path, style, resizeMode = "contain", onSize }: {
  path: string;
  style?: import("react-native").StyleProp<import("react-native").ImageStyle>;
  resizeMode?: "cover" | "contain";
  onSize?: (size: { width: number; height: number }) => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const retries = useRef(0);

  // A missing file is expected (e.g. deleted in Storage): say so quietly, not as an error.
  const fail = (error: unknown, what: string) => {
    if (isMissingScanError(error)) {
      setMissing(true);
      console.warn(`Scan file missing from Storage: ${path}`);
    } else {
      console.error(what, error);
    }
  };

  useEffect(() => {
    let cancelled = false;
    retries.current = 0;
    setUrl(null);
    setMissing(false);
    getScanUrl(path)
      .then((u) => { if (!cancelled) setUrl(u); })
      .catch((error) => { if (!cancelled) fail(error, "Could not load scan URL:"); });
    return () => { cancelled = true; };
  }, [path]);

  useEffect(() => {
    if (!url || !onSize) return;
    return readScanImageSize(url, onSize);
  }, [url, onSize]);

  function handleError() {
    if (retries.current >= 2) return;
    retries.current++;
    setUrl(null);
    // The remembered link failed to load (expired early or the file changed): get a new one.
    getScanUrl(path, true).then((u) => setUrl(u)).catch((error) => fail(error, "Could not refresh scan URL:"));
  }

  if (missing) {
    return (
      <View
        style={[style, { backgroundColor: COLORS.bgCard, alignItems: "center", justifyContent: "center", padding: 4 }]}
        accessibilityLabel="Scan missing"
      >
        <Text style={{ color: COLORS.textMuted, fontFamily: FONTS.sans, fontSize: 11, textAlign: "center" }}>Scan missing</Text>
      </View>
    );
  }
  if (!url) return <View style={[style, { backgroundColor: COLORS.bgCard }]} />;
  return <Image source={{ uri: url }} style={style} resizeMode={resizeMode} onError={handleError} />;
}
