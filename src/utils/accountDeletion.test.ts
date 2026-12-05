import { accountDeletionMessage, deleteConfirmed } from "./accountDeletion";

describe("deleteConfirmed", () => {
  it("needs the word typed", () => {
    expect(deleteConfirmed(" delete")).toBe(true);
    expect(deleteConfirmed("del")).toBe(false);
  });
});

describe("accountDeletionMessage", () => {
  it("explains a function that isn't deployed, an expired sign-in, and no connection", () => {
    expect(accountDeletionMessage(404)).toMatch(/isn't set up on the server/);
    expect(accountDeletionMessage(401)).toMatch(/sign-in has expired/);
    expect(accountDeletionMessage(undefined)).toMatch(/Couldn't reach the account deletion service.*may not be set up/);
  });
  it("passes on the server's own explanation", () => {
    expect(accountDeletionMessage(500, "Couldn't delete your scans: timeout.")).toMatch(/^Couldn't delete your scans: timeout\. Try again/);
  });
});
