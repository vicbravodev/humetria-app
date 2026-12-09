import { needsScreenLock } from "../../lib/screen-lock";

describe("needsScreenLock: Android asks for a screen lock before making the key", () => {
  it("asks for one on an Android phone without any lock", () => {
    expect(needsScreenLock("android", 0)).toBe(true);
  });

  it("goes on with a PIN, a pattern, a password or a fingerprint", () => {
    expect(needsScreenLock("android", 1)).toBe(false);
    expect(needsScreenLock("android", 3)).toBe(false);
  });

  it("never stops an iPhone: its key opens with the passcode the system asks for", () => {
    expect(needsScreenLock("ios", 0)).toBe(false);
  });
});
