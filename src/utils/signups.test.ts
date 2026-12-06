import { signupErrorMessage, signupsOpen } from "./signups";

it("is open unless set to closed", () => {
  expect(signupsOpen(undefined)).toBe(true);
  expect(signupsOpen("")).toBe(true);
  expect(signupsOpen("open")).toBe(true);
  expect(signupsOpen(" Closed ")).toBe(false);
});

it("explains when the server refuses new accounts", () => {
  expect(signupErrorMessage(new Error("Signups not allowed for this instance"))).toMatch(/isn't taking new accounts/);
  expect(signupErrorMessage(new Error("Email signups are disabled"))).toMatch(/isn't taking new accounts/);
  expect(signupErrorMessage(new Error("Password should be at least 8 characters"))).toBe("Password should be at least 8 characters");
});
