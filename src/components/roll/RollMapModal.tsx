import { View, Text, TouchableOpacity, Modal, ScrollView, Platform } from "react-native";
import MapView, { Marker } from "react-native-maps";
import { COLORS, FONTS } from "@/constants";
import { Shot } from "@/types";
import { themedStyles } from "@/theme/themedStyles";
import { WebMap } from "@/components/WebMap";

// ── Roll Map Modal ────────────────────────────────────────────────────────────

export function RollMapModal({
  visible,
  shots,
  onClose,
  onMarkerPress,
}: {
  visible: boolean;
  shots: Shot[];
  onClose: () => void;
  onMarkerPress: (shotId: string) => void;
}) {
  const geoShots = shots.filter((s) => s.location);

  // Centre the map on the average of all tagged locations
  const region = (() => {
    if (!geoShots.length) return null;
    const lats = geoShots.map((s) => s.location!.latitude);
    const lngs = geoShots.map((s) => s.location!.longitude);
    const minLat = Math.min(...lats), maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
    const pad = 0.005;
    return {
      latitude:  (minLat + maxLat) / 2,
      longitude: (minLng + maxLng) / 2,
      latitudeDelta:  Math.max(maxLat - minLat, pad) * 1.4,
      longitudeDelta: Math.max(maxLng - minLng, pad) * 1.4,
    };
  })();

  return (
    <Modal visible={visible} transparent={false} animationType="slide" onRequestClose={onClose}>
      <View style={mp.container}>
        <View style={mp.header}>
          <Text style={mp.title}>Shot Locations</Text>
          <TouchableOpacity onPress={onClose}>
            <Text style={mp.closeBtn}>✕</Text>
          </TouchableOpacity>
        </View>

        {!geoShots.length ? (
          <View style={mp.empty}>
            <Text style={mp.emptyText}>No GPS data yet.{"\n"}Log frames while location is enabled to tag shots.</Text>
          </View>
        ) : Platform.OS === "web" ? (
          // Web: a Leaflet map (react-native-maps is phone-only), with the frames listed below.
          <View style={mp.webBody}>
          <WebMap
            points={geoShots.map((s) => ({
              id: s.id, latitude: s.location!.latitude, longitude: s.location!.longitude,
              label: String(s.frame).padStart(2, "0"), title: `Frame ${s.frame}${s.subject ? ` · ${s.subject}` : ""}`,
            }))}
            onPress={(id) => { onClose(); onMarkerPress(id); }}
          />
          <ScrollView style={mp.webList}>
            {geoShots.map((s) => (
              <TouchableOpacity key={s.id} style={mp.listRow} onPress={() => { onClose(); onMarkerPress(s.id); }}>
                <Text style={mp.listFrame}>Frame {String(s.frame).padStart(2, "0")}</Text>
                <Text style={mp.listCoord}>{s.location!.latitude.toFixed(5)}, {s.location!.longitude.toFixed(5)}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          </View>
        ) : (
          region && (
            <MapView style={mp.map} initialRegion={region}>
              {geoShots.map((s) => (
                <Marker
                  key={s.id}
                  coordinate={{ latitude: s.location!.latitude, longitude: s.location!.longitude }}
                  onPress={() => { onClose(); onMarkerPress(s.id); }}
                >
                  <View style={mp.markerBubble}>
                    <Text style={mp.markerText}>{String(s.frame).padStart(2, "0")}</Text>
                  </View>
                </Marker>
              ))}
            </MapView>
          )
        )}
      </View>
    </Modal>
  );
}

// ── Roll map stylesheet ───────────────────────────────────────────────────────

const mp = themedStyles(() => ({
  container: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    paddingHorizontal: 20, paddingTop: 56, paddingBottom: 16,
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  title: { fontSize: 13, color: COLORS.amber, fontFamily: FONTS.mono, letterSpacing: 2, textTransform: "uppercase" },
  closeBtn: { fontSize: 20, color: COLORS.textDim, paddingLeft: 16 },
  map: { flex: 1 },
  markerBubble: {
    backgroundColor: COLORS.amber, paddingHorizontal: 6, paddingVertical: 3,
    borderRadius: 2,
  },
  markerText: { fontSize: 10, color: COLORS.bg, fontFamily: FONTS.sansBold },
  empty: { flex: 1, justifyContent: "center", alignItems: "center", padding: 40 },
  emptyText: { fontSize: 12, color: COLORS.textDim, fontFamily: FONTS.sans, textAlign: "center", lineHeight: 20 },
  list: { flex: 1 },
  webBody: { flex: 1, padding: 12, gap: 8 },
  webList: { flexGrow: 0, maxHeight: 180 },
  listRow: {
    paddingHorizontal: 20, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: COLORS.borderSubtle,
  },
  listFrame: { fontSize: 11, color: COLORS.amber, fontFamily: FONTS.mono, letterSpacing: 1 },
  listCoord: { fontSize: 10, color: COLORS.textDim, fontFamily: FONTS.sans, marginTop: 2 },
}));
