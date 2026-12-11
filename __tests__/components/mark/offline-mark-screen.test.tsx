import AsyncStorage from "@react-native-async-storage/async-storage";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import type { ReactNode } from "react";
import { Linking } from "react-native";

import OfflineMarkScreen from "../../../components/mark/offline-mark-screen";
import { offlineFor, useOffline } from "../../../hooks/use-offline";
import { useSession } from "../../../hooks/use-session";
import { readDevice } from "../../../lib/auth";
import { useFlash } from "../../../lib/flash";
import { locate } from "../../../lib/mark-flow";
import { signOffline } from "../../../lib/offline/remote";
import { cancelRemindersFor } from "../../../lib/reminders";
import type { OfflineContext } from "../../../lib/offline/tickets";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock("expo-haptics", () => ({
  notificationAsync: jest.fn(() => Promise.resolve()),
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: "light" },
  NotificationFeedbackType: { Success: "success", Warning: "warning", Error: "error" },
}));
jest.mock("expo-router", () => ({ router: { back: jest.fn(), replace: jest.fn() }, useLocalSearchParams: jest.fn() }));
jest.mock("expo-camera", () => {
  const { Pressable, Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    useCameraPermissions: () => [{ granted: true }, jest.fn()],
    CameraView: ({ onBarcodeScanned }: { onBarcodeScanned: (result: { data: string }) => void }): ReactNode => (
      <Pressable accessibilityRole="button" onPress={() => {
        onBarcodeScanned({ data: "https://humetria.com.mx/me/alba/punch?q=CODE9" });
      }}>
        <Text>Cámara</Text>
      </Pressable>
    ),
  };
});
jest.mock("../../../lib/mark-flow", () => ({ locate: jest.fn() }));
jest.mock("../../../lib/offline/remote", () => ({ signOffline: jest.fn(), fetchTickets: jest.fn(), deliverQueue: jest.fn() }));
jest.mock("../../../lib/auth", () => ({ readDevice: jest.fn() }));
jest.mock("../../../lib/reminders", () => ({
  ...jest.requireActual<typeof import("../../../lib/reminders")>("../../../lib/reminders"),
  cancelRemindersFor: jest.fn(() => Promise.resolve()),
}));

const CONTEXT: OfflineContext = { tenantId: "t", employeeId: "e-1", centerId: "c", agreementVersion: 4, rpId: "x", offline: true, qrTypes: ["start", "end"], remote: false };

async function ready(context: OfflineContext = CONTEXT, tickets = 3) {
  const store = offlineFor("alba");
  await store.saveContext(context);
  await store.saveTickets(Array.from({ length: tickets }, (_, index) => ({ ticket: `v1.t${String(index)}.mac`, issuedAt: index })));
}

async function renderOffline(params: Record<string, string>) {
  jest.mocked(useLocalSearchParams).mockReturnValue(params);
  await render(<OfflineMarkScreen />);
}

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  useFlash.setState({ message: null });
  useOffline.setState({ slug: null, marks: [], context: null, tickets: 0 });
  useSession.setState({ session: { slug: "alba", name: "Ximena Chávez", token: "s-1" } });
  jest.mocked(readDevice).mockResolvedValue({ deviceKeyId: "k-1", publicKey: "p", privateKey: "s", slug: "alba" });
  jest.mocked(locate).mockResolvedValue({ kind: "found", position: { latitude: 20.59, longitude: -100.39, accuracy: 12 } });
  jest.mocked(signOffline).mockResolvedValue("sig");
});

describe("Marcar sin conexión", () => {
  it("keeps the mark with the code already read and the position, and says it waits to be sent", async () => {
    await ready();
    await renderOffline({ type: "start", qr: "CODE1" });

    expect(await screen.findByText("Guardada sin conexión")).toBeTruthy();
    const [queued] = await offlineFor("alba").marks();
    expect(queued?.item).toMatchObject({ type: "start", qr: "CODE1", lat_e5: 2059000, lng_e5: -10039000, accuracy_m: 12, signer: "app_key", device_key_id: "k-1", signature: "sig" });
    expect(screen.getByText("Aún no la recibe Recursos Humanos. Se enviará sola en cuanto el teléfono tenga internet.")).toBeTruthy();
    expect(useOffline.getState().marks).toHaveLength(1);
    // Kept in the phone, it still answers the reminder: the person marked.
    expect(cancelRemindersFor).toHaveBeenCalledWith("start");

    await fireEvent.press(screen.getByRole("button", { name: "Listo" }));
    expect(router.back).toHaveBeenCalled();
  });

  it("reads the center's code first when the mark asks for it", async () => {
    await ready();
    await renderOffline({ type: "end" });

    await fireEvent.press(await screen.findByText("Cámara"));

    expect(await screen.findByText("Guardada sin conexión")).toBeTruthy();
    expect((await offlineFor("alba").marks())[0]?.item.qr).toBe("CODE9");
  });

  it("takes no position of a person who works remotely today", async () => {
    await ready({ ...CONTEXT, remote: true, qrTypes: [] });
    await renderOffline({ type: "break_start" });

    expect(await screen.findByText("Guardada sin conexión")).toBeTruthy();
    expect(locate).not.toHaveBeenCalled();
  });

  // Victor, 2026-12-10: no mark is kept without its position, with a connection or without.
  it("keeps no mark without the permission to read the position, and opens Ajustes", async () => {
    const settings = jest.spyOn(Linking, "openSettings").mockResolvedValue(undefined);
    jest.mocked(locate).mockResolvedValueOnce({ kind: "denied" });
    await ready();
    await renderOffline({ type: "start", qr: "CODE1" });

    expect(await screen.findByText(/Humetría no tiene permiso de usar su ubicación/)).toBeTruthy();
    expect(await offlineFor("alba").marks()).toEqual([]);
    expect(signOffline).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText("Abrir ajustes"));
    expect(settings).toHaveBeenCalled();
  });

  it("keeps no mark without a reading in time, and keeps it once another try finds the position", async () => {
    jest.mocked(locate).mockResolvedValueOnce({ kind: "lost" });
    await ready();
    await renderOffline({ type: "start", qr: "CODE1" });

    expect(await screen.findByText(/Para marcar se necesita su ubicación en este momento/)).toBeTruthy();
    expect(await offlineFor("alba").marks()).toEqual([]);
    expect(screen.queryByText("Abrir ajustes")).toBeNull();
    await fireEvent.press(screen.getByText("Intentar otra vez"));

    expect(await screen.findByText("Guardada sin conexión")).toBeTruthy();
    expect((await offlineFor("alba").marks())[0]?.item).toMatchObject({ qr: "CODE1", lat_e5: 2059000 });
  });

  it("says why the phone cannot mark without a connection", async () => {
    await renderOffline({ type: "start", qr: "CODE1" });
    expect(await screen.findByText("Este teléfono aún no puede marcar sin internet. Ábralo una vez con internet.")).toBeTruthy();
  });

  it("says when the permissions to mark without internet ran out", async () => {
    await ready(CONTEXT, 0);
    await renderOffline({ type: "start", qr: "CODE1" });
    expect(await screen.findByText("Se acabaron sus permisos para marcar sin internet. Abra la app con internet para recibir más.")).toBeTruthy();
  });

  it("goes back saying nothing was kept when the person cancels the signature", async () => {
    jest.mocked(signOffline).mockResolvedValue(null);
    await ready();
    await renderOffline({ type: "start", qr: "CODE1" });

    await screen.findByText("Sin conexión");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(router.back).toHaveBeenCalled();
    expect(useFlash.getState().message?.title).toBe("Canceló la verificación.");
    expect(await offlineFor("alba").marks()).toEqual([]);
  });
});
