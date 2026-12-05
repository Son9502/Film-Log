// Web only: turns a drag-and-drop into files, opening dropped folders (and folders inside
// them), as a lab's download or a scanner's output folder usually is one.

type Entry = {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  file?: (ok: (f: File) => void, fail: (e: unknown) => void) => void;
  createReader?: () => { readEntries: (ok: (entries: Entry[]) => void, fail: (e: unknown) => void) => void };
};

export interface DroppedBrowserFile {
  /** Path inside any dropped folder, e.g. "Roll 12/R12-07.tif". */
  name: string;
  size: number;
  head: Uint8Array | null;
  file: File;
}

/** At most this many files from one drop, so a dropped Pictures folder can't hang the page. */
export const MAX_DROPPED_FILES = 500;

/**
 * Call straight from the drop handler: the browser only lets the dropped items be read
 * during the event, so the entries are taken before anything is awaited.
 */
export function readDrop(dt: DataTransfer): Promise<DroppedBrowserFile[]> {
  const entries = Array.from(dt.items ?? [])
    .map((item) => (item.kind === "file" ? (item as unknown as { webkitGetAsEntry?: () => Entry | null }).webkitGetAsEntry?.() : null))
    .filter((e): e is Entry => !!e);
  const plain = Array.from(dt.files ?? []);
  return (async () => {
    const found: { file: File; name: string }[] = [];
    if (entries.length === 0) {
      plain.forEach((file) => found.push({ file, name: file.name }));
    } else {
      const walk = async (entry: Entry, prefix: string): Promise<void> => {
        if (found.length >= MAX_DROPPED_FILES) return;
        if (entry.isFile && entry.file) {
          const file = await new Promise<File>((ok, fail) => entry.file!(ok, fail));
          found.push({ file, name: prefix + file.name });
        } else if (entry.isDirectory && entry.createReader) {
          const reader = entry.createReader();
          // readEntries hands back folders in batches; keep asking until it's empty.
          for (;;) {
            const batch = await new Promise<Entry[]>((ok, fail) => reader.readEntries(ok, fail));
            if (batch.length === 0) break;
            for (const child of batch) await walk(child, `${prefix}${entry.name}/`);
          }
        }
      };
      for (const entry of entries) await walk(entry, "");
    }
    return Promise.all(found.slice(0, MAX_DROPPED_FILES).map(async ({ file, name }) => ({
      name,
      size: file.size,
      head: file.size > 0 ? new Uint8Array(await file.slice(0, 16).arrayBuffer()) : null,
      file,
    })));
  })();
}
