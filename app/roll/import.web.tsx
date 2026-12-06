import { useEffect, useRef, useState } from "react";
import {
  View, Text, FlatList, TouchableOpacity, Image, ScrollView,
  StyleSheet, Modal,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { unzip } from "fflate";
import { useFilmLogStore } from "@/store";
import { COLORS, FONTS, RADIUS } from "@/constants";
import { uploadScanData } from "@/services/supabase";
import { makeScanPreview } from "@/services/scanPreview";
import { needsPreview } from "@/utils/scanPreview";
import { ScanFileError, checkScanFile, checkZipSize, friendlyUploadError, logUploadError } from "@/utils/scanUploadSafety";
import ScanUploadProgress from "@/components/ScanUploadProgress";
import { backOrReplace } from "@/utils/navigation";
import { useScanImportFrames } from "@/utils/useScanImportFrames";
import { useKeepAwakeWhile } from "@/utils/useKeepAwakeWhile";
import { assignScanFrames, framesFromFileNames, identifyScanFiles, planMissingScanFrames } from "@/utils/scanImport";
import { themedStyles } from "@/theme/themedStyles";
import { rejectedNotice, sortDroppedFiles } from "@/utils/droppedFiles";
import { readDrop } from "@/utils/readDrop";

const IMAGE_EXTS = /\.(jpg|jpeg|png|heic|heif|tiff|tif)$/i;

type FileEntry = { id: string; name: string; uri: string; ownedUri?: boolean; ext: string };
type Assignments = Record<string, number | null>;

/** A ZIP's images as files ready to assign, in file-name order, and how many other files it held. */
async function unzipScans(buffer: ArrayBuffer, zipName: string): Promise<{ images: Omit<FileEntry, "id">[]; skipped: number }> {
  let skipped = 0;
  const unzipped = await new Promise<Record<string, Uint8Array>>((resolve, reject) => {
    unzip(new Uint8Array(buffer), {
      filter: (entry) => {
        const keep = IMAGE_EXTS.test(entry.name) && !entry.name.includes("__MACOSX");
        if (!keep && !entry.name.endsWith("/")) skipped++;
        return keep;
      },
    }, (err, files) => {
      if (err) reject(new ScanFileError(`"${zipName}" isn't a readable ZIP. It may be damaged or not a ZIP file.`));
      else resolve(files);
    });
  });
  const images = Object.entries(unzipped)
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }))
    .map(([name, data]) => {
      const ext = name.split(".").pop()?.toLowerCase() ?? "jpg";
      const uri = URL.createObjectURL(new Blob([new Uint8Array(data)], { type: "image/jpeg" }));
      return { name, uri, ownedUri: true, ext };
    });
  return { images, skipped };
}

/** Checks the bytes (empty, too big, not an image), then uploads with a timeout and one retry. */
async function uploadRaw(
  userId: string, rollId: string, shotId: string,
  data: Uint8Array, ext: string,
): Promise<string> {
  const kind = checkScanFile({ size: data.length, head: data.subarray(0, 16) });
  // The cloud keeps a preview, not the full-resolution original (which stays with you).
  if (needsPreview(kind, data.length)) {
    const preview = await makeScanPreview({ data });
    if (preview && "data" in preview) return uploadScanData(userId, rollId, shotId, preview.data, "jpg", "jpeg", preview.data.length);
  }
  return uploadScanData(userId, rollId, shotId, data, ext, kind, data.length);
}

export default function ImportScansScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { rolls, updateShot, user } = useFilmLogStore();
  const { create, creating } = useScanImportFrames();

  const roll = rolls.find((r) => r.id === id);

  const [step, setStep] = useState<"pick" | "preview" | "uploading" | "done">("pick");
  // A locked screen stops uploads, so keep it on until they finish.
  useKeepAwakeWhile(step === "uploading", "scan-import");
  const [files, setFiles] = useState<FileEntry[]>([]);
  const [assignments, setAssignments] = useState<Assignments>({});
  const [assigningFile, setAssigningFile] = useState<string | null>(null);
  const [uploadDone, setUploadDone] = useState(0);
  const [uploadTotal, setUploadTotal] = useState(0);
  const [uploadFailed, setUploadFailed] = useState(0);
  const [currentFile, setCurrentFile] = useState<string>();
  const [failures, setFailures] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Release object URLs for files that left the list (kept ones stay usable for a retry),
  // and everything on unmount.
  const ownedUris = useRef(new Set<string>());
  useEffect(() => {
    const current = new Set(files.filter((f) => f.ownedUri).map((f) => f.uri));
    ownedUris.current.forEach((uri) => { if (!current.has(uri)) URL.revokeObjectURL(uri); });
    ownedUris.current = current;
  }, [files]);
  useEffect(() => () => { ownedUris.current.forEach((uri) => URL.revokeObjectURL(uri)); }, []);

  // Drag and drop from the desktop: files, a folder or a ZIP, anywhere on the page.
  const [dragging, setDragging] = useState(false);
  const [readingDrop, setReadingDrop] = useState(false);
  const dropRef = useRef<(dt: DataTransfer) => void>(() => {});
  dropRef.current = (dt) => { if (step === "pick") void importDrop(dt); };
  useEffect(() => {
    let depth = 0; // dragenter/dragleave fire for every child element crossed
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");
    const enter = (e: DragEvent) => { if (!hasFiles(e)) return; e.preventDefault(); depth++; setDragging(true); };
    const over = (e: DragEvent) => { if (!hasFiles(e)) return; e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = "copy"; };
    const leave = (e: DragEvent) => { if (!hasFiles(e)) return; depth = Math.max(0, depth - 1); if (depth === 0) setDragging(false); };
    // Always caught while this screen is open, so a missed drop never opens the file in the tab.
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      if (e.dataTransfer) dropRef.current(e.dataTransfer);
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
      window.removeEventListener("dragleave", leave);
    };
  }, []);

  if (!roll) {
    return (
      <View style={s.center}>
        <Text style={s.muted}>Roll not found.</Text>
      </View>
    );
  }

  const sortedShots = [...roll.shots].sort((a, b) => a.frame - b.frame);
  const frameNumbers = sortedShots.map((sh) => sh.frame);

  async function createFramesForPhotos() {
    setError(null);
    try {
      const result = await create(roll!.id, files.map((file) => file.id), frameNumbers, assignments, framesFromFileNames(files) ?? undefined);
      if (result) setAssignments(result);
    } catch (e: unknown) {
      console.error("Could not create scan frames:", e);
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function pickZip() {
    setError(null);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "*/*",
        copyToCacheDirectory: false,
      });
      if (result.canceled) return;
      const zip = result.assets[0];
      checkZipSize(zip.name, zip.size);

      const response = await fetch(zip.uri);
      if (!response.ok) throw new Error(`Could not read the ZIP file (HTTP ${response.status}).`);
      const { images, skipped } = await unzipScans(await response.arrayBuffer(), zip.name);
      setNotice(skipped > 0 ? `${skipped} non-image file${skipped === 1 ? "" : "s"} in the ZIP skipped.` : null);
      const imageFiles: FileEntry[] = identifyScanFiles(images);

      if (imageFiles.length === 0) {
        setError(`"${zip.name}" has no JPEG, PNG, TIFF or HEIC images in it.`);
        return;
      }

      setFiles(imageFiles);
      setAssignments(assignScanFrames(imageFiles, frameNumbers));
      setStep("preview");
    } catch (e: unknown) {
      setError(friendlyUploadError(e) || "Failed to read ZIP file.");
    }
  }

  async function importDrop(dt: DataTransfer) {
    setError(null);
    setNotice(null);
    setReadingDrop(true);
    try {
      const { images, zips, rejected } = sortDroppedFiles(await readDrop(dt));
      const entries: Omit<FileEntry, "id">[] = images.map((d) => ({
        name: d.name,
        uri: URL.createObjectURL(d.file),
        ownedUri: true,
        ext: d.name.split(".").pop()?.toLowerCase() ?? "jpg",
      }));
      let skippedInZips = 0;
      for (const zip of zips) {
        const { images: fromZip, skipped } = await unzipScans(await zip.file.arrayBuffer(), zip.name);
        entries.push(...fromZip);
        skippedInZips += skipped;
      }
      const notes = [rejectedNotice(rejected), skippedInZips > 0 ? `${skippedInZips} non-image file${skippedInZips === 1 ? "" : "s"} in the ZIP skipped.` : null]
        .filter(Boolean).join("\n");
      if (entries.length === 0) {
        setError(notes || "Nothing to import: drop JPEG, PNG, TIFF or HEIC scans, a folder of them, or a ZIP.");
        return;
      }
      const imageFiles: FileEntry[] = identifyScanFiles(entries);
      setNotice(notes || null);
      setFiles(imageFiles);
      setAssignments(assignScanFrames(imageFiles, frameNumbers));
      setStep("preview");
    } catch (e: unknown) {
      setError(friendlyUploadError(e) || "Couldn't read the dropped files.");
    } finally {
      setReadingDrop(false);
    }
  }

  async function pickPhotos() {
    setError(null);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"] as any,
        allowsMultipleSelection: true,
        quality: 1,
      });
      if (result.canceled) return;

      if (result.assets.length === 0) {
        setError("No photos selected.");
        return;
      }

      const imageFiles: FileEntry[] = identifyScanFiles(result.assets.map((asset, i) => {
        const name = asset.fileName ?? `photo_${i + 1}.jpg`;
        const ext = name.split(".").pop()?.toLowerCase() ?? "jpg";
        return { name, uri: asset.uri, ext };
      }));

      setFiles(imageFiles);
      setAssignments(assignScanFrames(imageFiles, frameNumbers));
      setStep("preview");
    } catch (e: any) {
      setError(e.message ?? "Failed to pick photos.");
    }
  }

  async function confirmImport(only?: FileEntry[]) {
    if (!user) {
      setError("Sign in required to upload scans.");
      return;
    }

    const toUpload = only ?? files.filter((f) => assignments[f.id] != null);
    if (toUpload.length === 0) {
      setError("Assign at least one file to a frame.");
      return;
    }

    setStep("uploading");
    const retryable: FileEntry[] = [];
    setUploadTotal(toUpload.length);
    setUploadDone(0);
    setUploadFailed(0);
    setFailures([]);

    const r = roll!;
    let done = 0;
    let failed = 0;
    for (const file of toUpload) {
      setCurrentFile(file.name);
      const frameNum = assignments[file.id];
      // Read the frame fresh: sync may have merged changes from another device mid-import.
      const shot = useFilmLogStore.getState().rolls.find((x) => x.id === r.id)?.shots.find((sh) => sh.frame === frameNum);
      try {
        if (!shot) throw new Error("The assigned frame no longer exists.");
        const resp = await fetch(file.uri);
        if (!resp.ok) throw new Error(`Could not read the file (HTTP ${resp.status}).`);
        const data = new Uint8Array(await resp.arrayBuffer());
        const path = await uploadRaw(user.id, r.id, shot.id, data, file.ext);
        updateShot(r.id, { ...shot, scanUri: path });
        done++;
        setUploadDone(done);
      } catch (e: unknown) {
        logUploadError(`Upload failed for frame ${frameNum}:`, e);
        setFailures((previous) => [...previous, `${file.name} (frame ${frameNum}): ${friendlyUploadError(e)}`]);
        if (!(e instanceof ScanFileError)) retryable.push(file);
        failed++;
        setUploadFailed(failed);
      }
    }

    // Keep only what a retry could fix; the rest of the object URLs are released.
    setFiles(retryable);
    setStep("done");
  }

  function assignFrame(fileId: string, frame: number | null) {
    setAssignments((prev) => {
      const next = { ...prev };
      if (frame !== null) {
        const prevOwner = Object.keys(next).find(
          (k) => k !== fileId && next[k] === frame,
        );
        if (prevOwner) next[prevOwner] = null;
      }
      next[fileId] = frame;
      return next;
    });
    setAssigningFile(null);
  }

  // ── Done ──────────────────────────────────────────────────────────────────────
  if (step === "done") {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: COLORS.bg }} contentContainerStyle={[s.center, { flex: 0, flexGrow: 1 }]}>
        <Text style={s.doneTitle}>{uploadFailed > 0 ? (uploadDone > 0 ? "Import Partially Complete" : "Import Failed") : "Import Complete"}</Text>
        <Text style={s.doneSub}>
          {uploadDone} scan{uploadDone !== 1 ? "s" : ""} uploaded.
          {uploadFailed > 0 && `\n${uploadFailed} failed. The reasons are below.`}
          {"\nFrame metadata sync is separate; verify your scans on another device before deleting originals."}
        </Text>
        {failures.map((failure, index) => <Text key={index} style={s.error}>{failure}</Text>)}
        {files.length > 0 && (
          <TouchableOpacity style={s.btnBlock} onPress={() => confirmImport(files)}>
            <Text style={s.btnText}>Retry {files.length} failed</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={s.btnBlock} onPress={() => backOrReplace(router, { pathname: "/roll/[id]", params: { id: roll.id } })}>
          <Text style={s.btnText}>Back to Roll</Text>
        </TouchableOpacity>
      </ScrollView>
    );
  }

  // ── Uploading ─────────────────────────────────────────────────────────────────
  if (step === "uploading") {
    return (
      <View style={s.center}>
        <ScanUploadProgress uploaded={uploadDone} failed={uploadFailed} total={uploadTotal} currentFile={currentFile} />
      </View>
    );
  }

  // ── Pick ──────────────────────────────────────────────────────────────────────
  if (step === "pick") {
    return (
      <View style={s.container}>
        <Text style={s.sectionTitle}>Import Scans</Text>
        <Text style={s.instructions}>
          Choose where your scans are. Lab and scanner frame numbers in the file names
          (R1-07, frame-007, 000123450007) put each scan on its frame; otherwise files are
          matched in file-name order. You can reassign them before uploading. Film Log keeps a preview (about 2,000 px) of each scan; keep your full-size originals.
        </Text>
        {error && <Text style={s.error}>{error}</Text>}
        <View style={[s.dropZone, dragging && s.dropZoneActive]} accessibilityLabel="Drop scans here">
          <Text style={[s.dropTitle, dragging && s.dropTitleActive]}>
            {readingDrop ? "Checking files…" : dragging ? "Drop to check and import" : "Drag scans here"}
          </Text>
          <Text style={s.dropSub}>
            Image files, a whole folder or a ZIP, from your desktop or any folder. Each file is
            checked first: anything that isn't a JPEG, PNG, TIFF or HEIC scan (or is over 50 MB) is left out, with the reason.
          </Text>
        </View>
        <Text style={s.orText}>or</Text>
        <TouchableOpacity
          style={s.optionBtn}
          onPress={pickZip}
        >
          <Text style={s.optionBtnTitle}>Select ZIP File</Text>
          <Text style={s.optionBtnSub}>Extract and import a ZIP of scan images</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={s.optionBtn}
          onPress={pickPhotos}
        >
          <Text style={s.optionBtnTitle}>Select Individual Photos</Text>
          <Text style={s.optionBtnSub}>Pick one or more images from your library</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // ── Preview / assignment ──────────────────────────────────────────────────────
  const assignedCount = Object.values(assignments).filter((v) => v !== null).length;
  // The frames "Create missing frames" would add: named ones (R1-14) or the next numbers.
  const framesToCreate = planMissingScanFrames(files.map((f) => f.id), frameNumbers, assignments, framesFromFileNames(files) ?? undefined).frames;
  const unassignedFiles = files.length - assignedCount;
  const framesWithoutScan = frameNumbers.length - assignedCount;

  return (
    <View style={s.container}>
      <FlatList
        data={files}
        keyExtractor={(f) => f.id}
        contentContainerStyle={s.listContent}
        ListHeaderComponent={
          <>
            <Text style={s.sectionTitle}>Assign Scans to Frames</Text>
            {notice && <Text style={s.mismatchText}>{notice}</Text>}

            {(files.length !== frameNumbers.length || framesToCreate.length > 0) && (
              <View style={s.mismatchBanner}>
                {files.length > frameNumbers.length ? (
                  <Text style={s.mismatchText}>
                    {files.length} photos · {frameNumbers.length} frame{frameNumbers.length === 1 ? "" : "s"} —{" "}
                    <Text style={s.mismatchHighlight}>
                      {unassignedFiles} photo{unassignedFiles !== 1 ? "s" : ""} won't be imported
                    </Text>
                    . Create the missing frames or tap rows to reassign.
                  </Text>
                ) : (
                  <Text style={s.mismatchText}>
                    {files.length} photos · {frameNumbers.length} frame{frameNumbers.length === 1 ? "" : "s"} —{" "}
                    <Text style={s.mismatchHighlight}>
                      {framesWithoutScan} frame{framesWithoutScan !== 1 ? "s" : ""} won't have a scan
                    </Text>
                    . Tap rows to reassign.
                  </Text>
                )}
                {framesToCreate.length > 0 && (
                  <TouchableOpacity style={s.createFramesBtn} onPress={createFramesForPhotos} disabled={creating}>
                    <Text style={s.createFramesText}>
                      {creating ? "Creating frames…" : framesToCreate.length === 1 ? `Create frame ${framesToCreate[0]}` : `Create ${framesToCreate.length} missing frames`}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            <Text style={s.instructions}>
              {framesFromFileNames(files)
                ? "Matched by the frame numbers in the file names. "
                : "Matched to frames in file-name order. "}
              Tap a row to change its frame assignment. Unassigned photos won't be uploaded.
            </Text>
          </>
        }
        renderItem={({ item }) => {
          const frame = assignments[item.id];
          return (
            <TouchableOpacity style={s.fileRow} onPress={() => setAssigningFile(item.id)} disabled={creating}>
              <Image source={{ uri: item.uri }} style={s.fileThumb} resizeMode="contain" />
              <View style={s.fileInfo}>
                <Text style={s.fileName} numberOfLines={1}>{item.name}</Text>
                <Text style={frame !== null ? s.frameAssigned : s.frameUnassigned}>
                  {frame !== null ? `Frame ${frame}` : "Unassigned — tap to assign"}
                </Text>
              </View>
              <Text style={s.chevron}>›</Text>
            </TouchableOpacity>
          );
        }}
        ListFooterComponent={
          <View style={s.footer}>
            {error && <Text style={s.error}>{error}</Text>}
            <View style={s.footerBtns}>
              <TouchableOpacity style={s.btnSecondary} onPress={() => setStep("pick")} disabled={creating}>
                <Text style={s.btnSecondaryText}>Back</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.btn, creating && s.btnDisabled]} onPress={() => confirmImport()} disabled={creating}>
                <Text style={s.btnText}>
                  Upload {assignedCount} Scan{assignedCount !== 1 ? "s" : ""}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        }
      />

      <Modal
        visible={assigningFile !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setAssigningFile(null)}
      >
        <View style={s.pickerOverlay}>
          <View style={s.pickerSheet}>
            <Text style={s.pickerTitle}>Assign to Frame</Text>
            {/* The frames scroll; the title and Cancel stay put. */}
            <ScrollView style={s.pickerList} contentContainerStyle={s.pickerListContent}>
              <TouchableOpacity
                style={s.pickerOption}
                onPress={() => assigningFile && assignFrame(assigningFile, null)}
              >
                <Text style={s.pickerOptionMuted}>Unassigned</Text>
              </TouchableOpacity>
              {frameNumbers.map((fn) => {
                const isCurrentFile = assigningFile !== null && assignments[assigningFile] === fn;
                const takenBy = Object.keys(assignments).find(
                  (k) => k !== assigningFile && assignments[k] === fn,
                );
                return (
                  <TouchableOpacity
                    key={fn}
                    style={[s.pickerOption, isCurrentFile && s.pickerOptionActive]}
                    onPress={() => assigningFile && assignFrame(assigningFile, fn)}
                  >
                    <Text style={[s.pickerOptionText, isCurrentFile && s.pickerOptionTextActive]}>
                      Frame {fn}
                    </Text>
                    {takenBy && !isCurrentFile && (
                      <Text style={s.pickerOptionSub} numberOfLines={1}>
                        Currently: {files.find((file) => file.id === takenBy)?.name}
                      </Text>
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <TouchableOpacity style={s.pickerCancel} onPress={() => setAssigningFile(null)}>
              <Text style={s.pickerCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const s = themedStyles(() => ({
  container: { flex: 1, backgroundColor: COLORS.bg, padding: 16 },
  center: { flex: 1, backgroundColor: COLORS.bg, justifyContent: "center", alignItems: "center", padding: 24 },
  listContent: { paddingBottom: 32 },

  sectionTitle: {
    fontSize: 16, color: COLORS.amberLight, letterSpacing: 1, textTransform: "uppercase",
    fontFamily: FONTS.mono, marginBottom: 10, paddingBottom: 8,
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  instructions: {
    fontSize: 15, color: COLORS.textMuted, fontFamily: FONTS.sans,
    lineHeight: 22, marginBottom: 16,
  },
  warning: { fontSize: 14, color: COLORS.amberLight, fontFamily: FONTS.sans, marginBottom: 16 },
  error: { fontSize: 14, color: COLORS.dangerLight, fontFamily: FONTS.sans, marginBottom: 12, lineHeight: 20 },
  muted: { fontSize: 15, color: COLORS.textMuted, fontFamily: FONTS.sans },

  dropZone: {
    borderRadius: RADIUS.lg, borderWidth: 2, borderStyle: "dashed", borderColor: COLORS.border,
    backgroundColor: COLORS.bgCard, paddingVertical: 28, paddingHorizontal: 20, alignItems: "center", gap: 8, marginBottom: 4,
  },
  dropZoneActive: { borderColor: COLORS.amberLight, backgroundColor: COLORS.bgElevated },
  dropTitle: { fontSize: 17, color: COLORS.textPrimary, fontFamily: FONTS.sansBold },
  dropTitleActive: { color: COLORS.amberLight },
  dropSub: { fontSize: 13, color: COLORS.textMuted, fontFamily: FONTS.sans, textAlign: "center", lineHeight: 19, maxWidth: 520 },
  orText: { fontSize: 13, color: COLORS.textMuted, fontFamily: FONTS.sans, textAlign: "center", marginVertical: 10 },
  optionBtn: { borderRadius: RADIUS.md,
    borderWidth: 1, borderColor: COLORS.border,
    padding: 16, marginBottom: 12, backgroundColor: COLORS.bgCard,
  },
  optionBtnTitle: { fontSize: 16, color: COLORS.textPrimary, fontFamily: FONTS.sans, marginBottom: 4 },
  optionBtnSub: { fontSize: 14, color: COLORS.textMuted, fontFamily: FONTS.sans },

  mismatchBanner: {
    borderWidth: 1, borderColor: COLORS.amberDim,
    backgroundColor: COLORS.bgCard, padding: 12, marginBottom: 12,
  },
  mismatchText: { fontSize: 14, color: COLORS.textMuted, fontFamily: FONTS.sans, lineHeight: 21 },
  createFramesBtn: { borderRadius: RADIUS.md, marginTop: 10, borderWidth: 1, borderColor: COLORS.amber, padding: 10, alignItems: "center" },
  createFramesText: { fontSize: 14, color: COLORS.amberLight, fontFamily: FONTS.sans, textAlign: "center" },
  mismatchHighlight: { color: COLORS.amber },

  btn: { borderRadius: RADIUS.md, flex: 1, backgroundColor: COLORS.amber, paddingVertical: 14, alignItems: "center" },
  btnBlock: { borderRadius: RADIUS.md, backgroundColor: COLORS.amber, paddingVertical: 14, paddingHorizontal: 40, alignItems: "center" },
  btnText: { color: COLORS.bg, fontFamily: FONTS.sansBold, fontSize: 14 },
  btnDisabled: { opacity: 0.4 },
  btnSecondary: { borderRadius: RADIUS.md, flex: 1, borderWidth: 1, borderColor: COLORS.border, paddingVertical: 14, alignItems: "center", marginRight: 12 },
  btnSecondaryText: { color: COLORS.textMuted, fontFamily: FONTS.sansBold, fontSize: 14 },

  fileRow: {
    flexDirection: "row", alignItems: "center", gap: 12,
    paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.borderSubtle,
  },
  fileThumb: { width: 52, height: 52, backgroundColor: COLORS.bgCard },
  fileInfo: { flex: 1 },
  fileName: { fontSize: 14, color: COLORS.textPrimary, fontFamily: FONTS.sans },
  frameAssigned: { fontSize: 14, color: COLORS.amberLight, fontFamily: FONTS.mono, marginTop: 3 },
  frameUnassigned: { fontSize: 14, color: COLORS.textDim, fontFamily: FONTS.mono, marginTop: 3 },
  chevron: { fontSize: 18, color: COLORS.textDim },

  footer: { paddingTop: 20 },
  footerBtns: { flexDirection: "row" },

  doneTitle: { fontSize: 16, color: COLORS.amber, fontFamily: FONTS.mono, letterSpacing: 2, textTransform: "uppercase", marginBottom: 8 },
  doneSub: { fontSize: 14, color: COLORS.textMuted, fontFamily: FONTS.sans, lineHeight: 21, marginBottom: 24 },

  pickerOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.75)", justifyContent: "flex-end" },
  pickerSheet: {
    backgroundColor: COLORS.bgElevated, borderTopWidth: 1,
    borderTopColor: COLORS.border, paddingTop: 20, paddingBottom: 40, maxHeight: "80%",
  },
  pickerList: { flexShrink: 1 },
  pickerListContent: { paddingBottom: 4 },
  pickerTitle: {
    fontSize: 15, color: COLORS.amberLight, letterSpacing: 1, textTransform: "uppercase",
    fontFamily: FONTS.mono, marginBottom: 8, paddingHorizontal: 20,
  },
  pickerOption: {
    paddingHorizontal: 20, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: COLORS.borderSubtle,
  },
  pickerOptionActive: { backgroundColor: COLORS.bgCard },
  pickerOptionText: { fontSize: 13, color: COLORS.textSecondary, fontFamily: FONTS.sans },
  pickerOptionTextActive: { color: COLORS.amber },
  pickerOptionSub: { fontSize: 13, color: COLORS.textDim, fontFamily: FONTS.sans, marginTop: 2 },
  pickerOptionMuted: { fontSize: 13, color: COLORS.textDim, fontFamily: FONTS.sans },
  pickerCancel: { paddingVertical: 16, alignItems: "center" },
  pickerCancelText: { fontSize: 14, color: COLORS.textMuted, fontFamily: FONTS.sans },
}));
