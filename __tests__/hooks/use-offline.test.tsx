import AsyncStorage from "@react-native-async-storage/async-storage";
import { renderHook } from "@testing-library/react-native";
import { AppState, type AppStateStatus } from "react-native";

import { discardMark, offlineFor, syncOffline, useOffline, useOfflineSync } from "../../hooks/use-offline";
import { QUEUE_SCHEMA, type QueuedMark } from "../../lib/offline/queue";
import { keepDeliveryScheduled } from "../../lib/offline/background";
import { deliverQueue, fetchTickets } from "../../lib/offline/remote";
import { stepFeel } from "../../lib/feel";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("../../lib/offline/remote", () => ({ fetchTickets: jest.fn(), deliverQueue: jest.fn() }));
jest.mock("../../lib/feel", () => ({ stepFeel: jest.fn() }));
jest.mock("../../lib/offline/background", () => ({ keepDeliveryScheduled: jest.fn(() => Promise.resolve()) }));

const SESSION = { slug: "alba", name: "Ximena", token: "s-1" };

function mark(seq: number, state: QueuedMark["state"] = "queued"): QueuedMark {
  return {
    schema: QUEUE_SCHEMA,
    seq,
    employeeId: "e-1",
    createdAt: 1,
    item: { seq, type: "start", ticket: "v1.t.mac", center_id: "c", declared_at: 1, agreement_version: 4, signer: "app_key", device_key_id: "k", signature: "s" },
    state,
    reason: state === "kept" ? "wrong_center" : null,
  };
}

async function settle() {
  for (let round = 0; round < 10; round += 1) await Promise.resolve();
}

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  useOffline.setState({ slug: null, marks: [], context: null, tickets: 0 });
  jest.mocked(fetchTickets).mockResolvedValue();
  jest.mocked(deliverQueue).mockResolvedValue({ notices: [], nextAt: null });
});

describe("syncOffline", () => {
  it("asks tickets, delivers what waits and shows the queue as it stays", async () => {
    await offlineFor("alba").commitMark(mark(1), [{ ticket: "v1.a.mac", issuedAt: 1 }]);

    await syncOffline(SESSION);

    expect(fetchTickets).toHaveBeenCalledWith(expect.anything(), "alba", "s-1");
    expect(deliverQueue).toHaveBeenCalledWith(expect.anything(), "alba", expect.any(Function));
    expect(useOffline.getState()).toMatchObject({ slug: "alba", tickets: 1 });
    expect(useOffline.getState().marks.map((queued) => queued.seq)).toEqual([1]);
  });

  it("keeps the system waking the app while a mark waits, and stops it once none does", async () => {
    await offlineFor("alba").commitMark(mark(1), []);
    await syncOffline(SESSION);
    expect(keepDeliveryScheduled).toHaveBeenLastCalledWith(true);

    await offlineFor("alba").discard(1);
    await offlineFor("alba").commitMark(mark(2, "kept"), []);
    await syncOffline(SESSION);
    expect(keepDeliveryScheduled).toHaveBeenLastCalledWith(false);
  });

  it("taps the hand lightly when a mark that waited went, only with the app in front (canvas «Sin señal → enviada»)", async () => {
    const before = AppState.currentState;
    Object.assign(AppState, { currentState: "active" });
    await offlineFor("alba").commitMark(mark(1), []);
    await syncOffline(SESSION);
    expect(stepFeel).not.toHaveBeenCalled();

    jest.mocked(deliverQueue).mockImplementation(async (store) => {
      await store.discard(1);
      return { notices: [], nextAt: null };
    });
    await syncOffline(SESSION);
    expect(stepFeel).toHaveBeenCalledTimes(1);

    await offlineFor("alba").commitMark(mark(2), []);
    await syncOffline(SESSION);
    Object.assign(AppState, { currentState: "background" });
    jest.mocked(deliverQueue).mockImplementation(async (store) => {
      await store.discard(2);
      return { notices: [], nextAt: null };
    });
    await syncOffline(SESSION);
    expect(stepFeel).toHaveBeenCalledTimes(1);
    Object.assign(AppState, { currentState: before });
  });

  it("still delivers when the tickets cannot be asked for", async () => {
    jest.mocked(fetchTickets).mockRejectedValue(new Error("offline"));

    await syncOffline(SESSION);

    expect(deliverQueue).toHaveBeenCalled();
  });
});

describe("discardMark", () => {
  it("takes a refused mark out of the phone once the person understood", async () => {
    await offlineFor("alba").commitMark(mark(1, "kept"), []);

    await discardMark("alba", 1);

    expect(useOffline.getState().marks).toEqual([]);
  });
});

describe("useOfflineSync", () => {
  it("syncs on opening and each time the app comes back to the front, and stops when it goes", async () => {
    const listeners: ((state: AppStateStatus) => void)[] = [];
    const remove = jest.fn();
    jest.spyOn(AppState, "addEventListener").mockImplementation((_type, handler) => {
      listeners.push(handler);
      return { remove };
    });

    const { unmount } = await renderHook(() => {
      useOfflineSync(SESSION);
    });
    await settle();
    expect(deliverQueue).toHaveBeenCalledTimes(1);

    listeners.forEach((listener) => {
      listener("background");
    });
    await settle();
    expect(deliverQueue).toHaveBeenCalledTimes(1);

    listeners.forEach((listener) => {
      listener("active");
    });
    await settle();
    expect(deliverQueue).toHaveBeenCalledTimes(2);

    await unmount();
    expect(remove).toHaveBeenCalled();
  });
});
