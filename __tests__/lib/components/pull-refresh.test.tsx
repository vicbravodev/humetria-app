import { act, renderHook } from "@testing-library/react-native";

import { usePull } from "../../../lib/components/PullRefresh";

describe("usePull", () => {
  it("spins from the pull until the page's answer is back", async () => {
    let finish: () => void = () => undefined;
    const refresh = jest.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    const { result } = await renderHook(() => usePull(refresh));

    await act(async () => {
      result.current.pull();
      await Promise.resolve();
    });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(result.current.refreshing).toBe(true);

    await act(async () => {
      finish();
      await Promise.resolve();
    });
    expect(result.current.refreshing).toBe(false);
  });

  it("stops spinning also when the page could not reload", async () => {
    const { result } = await renderHook(() => usePull(() => Promise.reject(new Error("sin red"))));

    await act(async () => {
      result.current.pull();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(result.current.refreshing).toBe(false);
  });
});
