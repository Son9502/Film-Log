import { useEffect, useRef, useState } from "react";
import { Image, View } from "react-native";
import { COLORS } from "@/constants";
import { getScanUrl } from "@/services/supabase";
import { readScanImageSize } from "@/utils/scanImageSize";

/** A scan from storage: fetches a signed URL on mount and retries twice if it expires. */
export function ScanThumb({ path, style, resizeMode = "contain", onSize }: {
  path: string;
  style?: import("react-native").StyleProp<import("react-native").ImageStyle>;
  resizeMode?: "cover" | "contain";
  onSize?: (size: { width: number; height: number }) => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const retries = useRef(0);

  useEffect(() => {
    let cancelled = false;
    retries.current = 0;
    setUrl(null);
    getScanUrl(path)
      .then((u) => { if (!cancelled) setUrl(u); })
      .catch((error) => { if (!cancelled) console.error("Could not load scan URL:", error); });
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
    getScanUrl(path).then((u) => setUrl(u)).catch((error) => console.error("Could not refresh scan URL:", error));
  }

  if (!url) return <View style={[style, { backgroundColor: COLORS.bgCard }]} />;
  return <Image source={{ uri: url }} style={style} resizeMode={resizeMode} onError={handleError} />;
}
