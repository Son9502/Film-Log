import { cleanCode, codeComplete, groupKey, needsTwoFactorCode, qrImageUri, twoFactorErrorMessage } from "./twoFactor";

it("cleans pasted codes", () => {
  expect(cleanCode(" 123 456 ")).toBe("123456");
  expect(cleanCode("12-34-5678")).toBe("123456");
  expect(codeComplete("123 45")).toBe(false);
  expect(codeComplete("123456")).toBe(true);
});

it("asks for a code only when two-factor is on and not yet passed", () => {
  expect(needsTwoFactorCode({ currentLevel: "aal1", nextLevel: "aal2" })).toBe(true);
  expect(needsTwoFactorCode({ currentLevel: "aal2", nextLevel: "aal2" })).toBe(false);
  expect(needsTwoFactorCode({ currentLevel: "aal1", nextLevel: "aal1" })).toBe(false);
  expect(needsTwoFactorCode(null)).toBe(false);
});

it("groups the setup key", () => {
  expect(groupKey("JBSWY3DPEHPK3PXP")).toBe("JBSW Y3DP EHPK 3PXP");
});

it("explains failures in plain words", () => {
  expect(twoFactorErrorMessage(new Error("Invalid TOTP code entered"))).toMatch(/didn't work/);
  expect(twoFactorErrorMessage(new Error("MFA enroll is disabled for TOTP"))).toMatch(/isn't switched on/);
  expect(twoFactorErrorMessage(new Error("AAL2 required to unenroll verified factor"))).toMatch(/current code first/);
  expect(twoFactorErrorMessage(new TypeError("Failed to fetch"))).toMatch(/Couldn't reach/);
});

it("encodes the QR code so images can show it", () => {
  const raw = 'data:image/svg+xml;utf-8,<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg>';
  expect(qrImageUri(raw)).toBe(`data:image/svg+xml;charset=utf-8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg>')}`);
  expect(qrImageUri(qrImageUri(raw))).toBe(qrImageUri(raw)); // already encoded: unchanged
  expect(qrImageUri("data:image/png;base64,AAAA")).toBe("data:image/png;base64,AAAA");
});
