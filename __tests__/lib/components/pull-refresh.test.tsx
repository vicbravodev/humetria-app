import { act, render, renderHook, screen } from "@testing-library/react-native";
import { Text } from "react-native";

import { PullRefresh, usePull } from "../../../lib/components/PullRefresh";

// The native pull control drops what it holds in jest; as on an Android phone, here it shows it.
jest.mock("react-native/Libraries/Components/RefreshControl/RefreshControl", () => {
  const { View } = jest.requireActual<typeof import("react-native")>("react-native");
  return { __esModule: true, default: View };
});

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

describe("PullRefresh", () => {
  it("wraps the page on Android: Android's scroll view puts the page inside the pull control, so it must keep it", async () => {
    await render(
      <PullRefresh onRefresh={() => Promise.resolve()}>
        <Text>Marcas de hoy</Text>
      </PullRefresh>,
    );
    expect(screen.getByText("Marcas de hoy")).toBeTruthy();
  });
});
