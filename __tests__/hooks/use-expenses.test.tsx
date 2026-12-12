import AsyncStorage from "@react-native-async-storage/async-storage";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";

import { useExpenses } from "../../hooks/use-expenses";
import { ApiError, apiFetch } from "../../lib/api";
import { readDevice } from "../../lib/auth";
import { expenseSnapshots } from "../../lib/expenses-offline/snapshot";
import { EXPENSES_ROOT } from "../../lib/expenses-offline/store";
import { asyncStore } from "../../lib/offline/async-store";
import { EXPENSES } from "../support/expenses";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("../../lib/api", () => ({
  ...jest.requireActual<typeof import("../../lib/api")>("../../lib/api"),
  apiFetch: jest.fn(),
}));
jest.mock("../../lib/auth", () => ({ readDevice: jest.fn() }));

const SESSION = { slug: "acme", name: "María López", token: "s-1" };
const copies = () => expenseSnapshots(asyncStore("acme", EXPENSES_ROOT));

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  jest.mocked(readDevice).mockResolvedValue({ slug: "acme", deviceKeyId: "key-1", publicKey: "p", privateKey: "s", hardware: false });
});

describe("useExpenses with no signal", () => {
  it("keeps a copy of the first page it read", async () => {
    jest.mocked(apiFetch).mockResolvedValue(EXPENSES);

    const { result } = await renderHook(() => useExpenses(SESSION, 1), { wrapper });

    await waitFor(() => {
      expect(result.current.data).toEqual({ ...EXPENSES, offline: false });
    });
    await waitFor(async () => {
      expect(await copies().readIndex("key-1")).toEqual(EXPENSES);
    });
  });

  it("gives the copy, marked as one, when there is no signal", async () => {
    await copies().saveIndex("key-1", EXPENSES);
    jest.mocked(apiFetch).mockRejectedValue(new ApiError("network_error", 0));

    const { result } = await renderHook(() => useExpenses(SESSION, 1), { wrapper });

    await waitFor(() => {
      expect(result.current.data).toEqual({ ...EXPENSES, offline: true });
    });
  });

  it("says there is no signal when there is no copy of this key", async () => {
    await copies().saveIndex("key-other", EXPENSES);
    jest.mocked(apiFetch).mockRejectedValue(new ApiError("network_error", 0));

    const { result } = await renderHook(() => useExpenses(SESSION, 1), { wrapper });

    await waitFor(() => {
      expect(result.current.error).toMatchObject({ code: "network_error" });
    });
  });

  it("gives no copy for any other failure", async () => {
    await copies().saveIndex("key-1", EXPENSES);
    jest.mocked(apiFetch).mockRejectedValue(new ApiError("not_found", 404));

    const { result } = await renderHook(() => useExpenses(SESSION, 1), { wrapper });

    await waitFor(() => {
      expect(result.current.error).toMatchObject({ code: "not_found" });
    });
  });
});
