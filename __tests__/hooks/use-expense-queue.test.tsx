import AsyncStorage from "@react-native-async-storage/async-storage";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { AppState, type AppStateStatus } from "react-native";

import {
  discardExpense,
  expenseQueueFor,
  keepExpense,
  sendToPending,
  syncExpenses,
  useExpenseQueue,
  useExpenseSync,
  type KeepInput,
} from "../../hooks/use-expense-queue";
import { useSession } from "../../hooks/use-session";
import { ApiError, apiFetch, apiSend } from "../../lib/api";
import { readDevice } from "../../lib/auth";
import { keptAs } from "../../lib/expenses-offline/entry";
import { runExpenseUpload, type UploadDeps } from "../../lib/expenses-offline/upload";
import { EXPENSES } from "../support/expenses";
import { memoryFiles } from "../support/memory-files";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("../../lib/api", () => ({
  ...jest.requireActual<typeof import("../../lib/api")>("../../lib/api"),
  apiFetch: jest.fn(),
  apiSend: jest.fn(),
}));
jest.mock("../../lib/auth", () => ({ readDevice: jest.fn() }));
const mockFiles = memoryFiles();
jest.mock("../../lib/expenses-offline/files", () => ({ deviceFiles: () => mockFiles }));
jest.mock("../../lib/expenses-offline/upload", () => ({
  ...jest.requireActual<typeof import("../../lib/expenses-offline/upload")>("../../lib/expenses-offline/upload"),
  runExpenseUpload: jest.fn(),
}));

const SESSION = { slug: "acme", name: "María López", token: "s-1" };
const ID = "0b6f9c2e-7d1a-4c3b-9e8f-1a2b3c4d5e6f";

function keepInput(): KeepInput {
  return {
    id: ID,
    target: { kind: "pending" },
    fields: { amount: "350", categoryId: "c-food", spentOn: "2026-12-11", description: "", overrunReason: "" },
    invoice: null,
    receipt: { uri: "file:///cache/ticket.jpg", name: "ticket.jpg", kind: "photo" },
  };
}

function lastDeps(): UploadDeps {
  const deps = jest.mocked(runExpenseUpload).mock.calls.at(-1)?.[1];
  if (deps === undefined) throw new Error("It ran.");
  return deps;
}

async function settle() {
  for (let round = 0; round < 20; round += 1) await Promise.resolve();
}

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>;
}

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  mockFiles.paths.clear();
  useExpenseQueue.setState({ slug: null, entries: [], uploading: new Set(), uploadedAt: 0 });
  useSession.setState({ session: SESSION });
  jest.mocked(readDevice).mockResolvedValue({ slug: "acme", deviceKeyId: "key-1", publicKey: "p", privateKey: "s", hardware: false });
  jest.mocked(runExpenseUpload).mockResolvedValue({ uploaded: [], nextAt: null });
});

describe("keeping and uploading an expense", () => {
  it("keeps it for the key of this phone, shows it waiting and starts an upload", async () => {
    const kept = await keepExpense(SESSION, keepInput());

    expect(kept).toMatchObject({ id: ID, owner: "key-1", state: "queued" });
    expect(useExpenseQueue.getState().entries.map((entry) => entry.id)).toEqual([ID]);
    await settle();
    expect(runExpenseUpload).toHaveBeenCalledTimes(1);
  });

  it("keeps nothing without a key on the phone", async () => {
    jest.mocked(readDevice).mockResolvedValue(null);

    await expect(keepExpense(SESSION, keepInput())).rejects.toMatchObject({ code: "key_unusable" });
    expect(await expenseQueueFor("acme").count("key-1")).toBe(0);
  });

  it("uploads with the session of the moment, the long timeout and GET / kept as the copy", async () => {
    jest.mocked(apiFetch).mockResolvedValue(EXPENSES);
    jest.mocked(apiSend).mockResolvedValue({ status: 201, json: {}, retryAfter: null });
    await syncExpenses(SESSION);
    const deps = lastDeps();

    expect(deps).toMatchObject({ owner: "key-1", slug: "acme" });
    useSession.setState({ session: { ...SESSION, token: "s-2" } });
    expect(deps.token()).toBe("s-2");
    useSession.setState({ session: { ...SESSION, slug: "otra" } });
    expect(deps.token()).toBeNull();

    expect(await deps.fetchIndex("s-2")).toEqual({ kind: "ok", value: EXPENSES });
    expect(await expenseQueueFor("acme").count("key-1")).toBe(0);
    const build = () => Promise.resolve(new FormData());
    await deps.send("/x", build, "s-2");
    expect(apiSend).toHaveBeenCalledWith("/x", build, "s-2", 120_000);
  });

  it("reads no signal as nothing and a refusal as its status", async () => {
    await syncExpenses(SESSION);
    const deps = lastDeps();

    jest.mocked(apiFetch).mockRejectedValueOnce(new ApiError("network_error", 0));
    expect(await deps.fetchIndex("s-1")).toEqual({ kind: "none" });
    jest.mocked(apiFetch).mockRejectedValueOnce(new ApiError("not_found", 404));
    expect(await deps.fetchRequest("s-1", "r-1")).toEqual({ kind: "refused", status: 404 });
  });

  it("shows which one is going up while it goes", async () => {
    await syncExpenses(SESSION);
    const deps = lastDeps();

    deps.sending?.(ID);
    expect(useExpenseQueue.getState().uploading.has(ID)).toBe(true);
    deps.sending?.(null);
    expect(useExpenseQueue.getState().uploading.size).toBe(0);
  });

  it("drops a kept one with its files («Borrar»)", async () => {
    const kept = await keepExpense(SESSION, keepInput());
    await expenseQueueFor("acme").put(keptAs(kept, "No"));

    await discardExpense("acme", ID);

    expect(useExpenseQueue.getState().entries).toEqual([]);
    expect(mockFiles.paths.size).toBe(0);
  });

  it("sends one its advance no longer takes to «Por enviar», with the same id, and uploads it", async () => {
    const kept = await keepExpense(SESSION, { ...keepInput(), target: { kind: "advance", requestId: "a-1", paidWith: null } });
    await expenseQueueFor("acme").put(keptAs(kept, "Este anticipo ya no admite gastos: ya se envió a revisión.", "closed"));
    jest.mocked(runExpenseUpload).mockClear();

    await sendToPending(SESSION, ID);
    await settle();

    expect(useExpenseQueue.getState().entries).toEqual([expect.objectContaining({ id: ID, target: { kind: "pending" }, state: "queued" })]);
    expect(runExpenseUpload).toHaveBeenCalledTimes(1);
  });
});

describe("useExpenseSync", () => {
  it("uploads on opening and each time the app comes back to the front", async () => {
    const listeners: ((state: AppStateStatus) => void)[] = [];
    const remove = jest.fn();
    jest.spyOn(AppState, "addEventListener").mockImplementation((_type, handler) => {
      listeners.push(handler);
      return { remove };
    });

    const { unmount } = await renderHook(() => {
      useExpenseSync(SESSION);
    }, { wrapper });
    await settle();
    expect(runExpenseUpload).toHaveBeenCalledTimes(1);

    listeners.forEach((listener) => {
      listener("active");
    });
    await settle();
    expect(runExpenseUpload).toHaveBeenCalledTimes(2);

    await unmount();
    expect(remove).toHaveBeenCalled();
  });

  it("tries each minute only while one waits", async () => {
    jest.useFakeTimers();
    try {
      await renderHook(() => {
        useExpenseSync(SESSION);
      }, { wrapper });
      await act(async () => {
        await settle();
      });
      expect(runExpenseUpload).toHaveBeenCalledTimes(1);

      await act(async () => {
        jest.advanceTimersByTime(60_000);
        await settle();
      });
      expect(runExpenseUpload).toHaveBeenCalledTimes(1);

      await act(async () => {
        await keepExpense(SESSION, keepInput());
      });
      expect(runExpenseUpload).toHaveBeenCalledTimes(2);
      await act(async () => {
        jest.advanceTimersByTime(60_000);
        await settle();
      });
      expect(runExpenseUpload).toHaveBeenCalledTimes(3);
    } finally {
      jest.useRealTimers();
    }
  });

  it("reads «Mis gastos» again once something went up", async () => {
    const client = new QueryClient();
    const invalidate = jest.spyOn(client, "invalidateQueries");
    jest.mocked(runExpenseUpload).mockResolvedValue({ uploaded: [ID], nextAt: null });

    await renderHook(() => {
      useExpenseSync(SESSION);
    }, { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
    await act(async () => {
      await settle();
    });

    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["expenses"] });
  });
});
