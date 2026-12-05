import piexif from "piexifjs";
import type { Roll, Shot } from "@/types";
import { addExif, shotMetadata } from "./exportZip";
import { DEFAULT_SHARE_OPTIONS, isJpeg, shareCaption, shareCopy, shareFileName } from "./shareCopies";

jest.mock("@/services/supabase", () => ({ getScanUrl: jest.fn() }));

// A valid 1×1 JPEG.
const TINY_JPEG = Uint8Array.from(
  atob("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA="),
  (c) => c.charCodeAt(0),
);
const latin1 = (b: Uint8Array) => Array.from(b, (c) => String.fromCharCode(c)).join("");
const toDataUrl = (b: Uint8Array) => `data:image/jpeg;base64,${btoa(latin1(b))}`;
const exifOf = (b: Uint8Array) => piexif.load(toDataUrl(b));

const shot = { id: "s7", frame: 7, shutter: "1/125", aperture: "f/5.6", timestamp: "2026-04-03 10:00", location: { latitude: 38.71, longitude: -9.14 }, locationLabel: "Alfama", notes: "private note" } as Shot;
const roll = { id: "r1", name: "Lisbon, spring", filmStockId: "hp5", cameraId: "fm2", iso: "800", shots: [shot] } as unknown as Roll;
const names = { film: () => "HP5+", camera: () => "Nikon FM2", lens: () => undefined };

// A file that already has GPS in it, like a phone photo or an earlier export.
const withGps = addExif(TINY_JPEG, shotMetadata(roll, shot, names));

it("removes location by default and keeps the film details", () => {
  expect(Object.keys(exifOf(withGps).GPS ?? {})).not.toHaveLength(0);
  const copy = shareCopy(withGps, roll, shot, names, DEFAULT_SHARE_OPTIONS);
  const exif = exifOf(copy);
  expect(isJpeg(copy)).toBe(true);
  expect(Object.keys(exif.GPS ?? {})).toHaveLength(0);
  expect(exif["0th"]?.[piexif.ImageIFD.Model]).toBe("Nikon FM2");
  expect(exif.Exif?.[piexif.ExifIFD.ISOSpeedRatings]).toBe(800);
});

it("keeps location only when asked", () => {
  const copy = shareCopy(withGps, roll, shot, names, { keepLocation: true, filmDetails: true });
  expect(exifOf(copy).GPS?.[piexif.GPSIFD.GPSLatitudeRef]).toBe("N");
});

it("can send a bare copy with nothing in it", () => {
  const exif = exifOf(shareCopy(withGps, roll, shot, names, { keepLocation: false, filmDetails: false }));
  expect(Object.keys(exif["0th"] ?? {})).toHaveLength(0);
  expect(Object.keys(exif.GPS ?? {})).toHaveLength(0);
});

it("never writes notes", () => {
  const copy = shareCopy(withGps, roll, shot, names, { keepLocation: true, filmDetails: true });
  expect(latin1(copy)).not.toContain("private note");
});

it("names files by roll and frame", () => {
  expect(shareFileName(roll, shot, "HP5+")).toBe("Lisbon,-spring_07.jpg");
  expect(shareFileName({ ...roll, name: "" } as Roll, shot, "HP5+")).toBe("HP5+_07.jpg");
});

it("writes a caption, with the place only when location is kept", () => {
  expect(shareCaption([{ roll, shot }], names, DEFAULT_SHARE_OPTIONS)).toBe("HP5+ @ 800 · Nikon FM2 · 1/125 · f/5.6");
  expect(shareCaption([{ roll, shot }], names, { keepLocation: true, filmDetails: true })).toContain("Alfama");
  expect(shareCaption([{ roll, shot }, { roll, shot }], names, DEFAULT_SHARE_OPTIONS, "Lisbon")).toBe("Lisbon: 2 frames on HP5+");
});
