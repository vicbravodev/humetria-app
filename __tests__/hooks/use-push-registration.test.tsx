import { renderHook } from "@testing-library/react-native";

import { usePushRegistration } from "../../hooks/use-push-registration";
import { registerPush } from "../../lib/push";

jest.mock("../../lib/push", () => ({ registerPush: jest.fn(() => Promise.resolve(true)) }));

const ana = { slug: "alba", name: "Ana", token: "s-1" };

beforeEach(() => {
  jest.clearAllMocks();
});

describe("usePushRegistration", () => {
  it("waits for Hoy to load before asking, so the question never covers the entrance", async () => {
    const { rerender } = await renderHook(({ ready }: { ready: boolean }) => {
      usePushRegistration(ana, ready);
    }, { initialProps: { ready: false } });
    expect(registerPush).not.toHaveBeenCalled();

    await rerender({ ready: true });

    expect(registerPush).toHaveBeenCalledWith({ slug: "alba", token: "s-1" });
  });

  it("hands the token once per session, and again for a new one", async () => {
    const { rerender } = await renderHook(({ session }: { session: typeof ana }) => {
      usePushRegistration(session, true);
    }, { initialProps: { session: ana } });
    await rerender({ session: { ...ana } });
    expect(registerPush).toHaveBeenCalledTimes(1);

    await rerender({ session: { ...ana, token: "s-2" } });

    expect(registerPush).toHaveBeenCalledTimes(2);
  });

  it("hands nothing without a session", async () => {
    await renderHook(() => {
      usePushRegistration(null, true);
    });

    expect(registerPush).not.toHaveBeenCalled();
  });
});
