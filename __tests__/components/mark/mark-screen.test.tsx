import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { impactAsync, notificationAsync } from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import type { ReactNode } from "react";
import { Linking } from "react-native";

import MarkScreen from "../../../components/mark/mark-screen";
import { useMarkFlags } from "../../../hooks/use-mark-flags";
import { useSession } from "../../../hooks/use-session";
import { ApiError, apiFetch } from "../../../lib/api";
import { refreshArrival } from "../../../lib/arrival";
import { useFlash } from "../../../lib/flash";
import { askLiveDay } from "../../../lib/live-day";
import { locate, locationAllowed, takeMark } from "../../../lib/mark-flow";
import type { MarkResult, PunchScreen } from "../../../lib/punch";
import { cancelRemindersFor } from "../../../lib/reminders";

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
  selectionAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Success: "success", Warning: "warning", Error: "error" },
}));
jest.mock("expo-router", () => ({
  router: { back: jest.fn(), replace: jest.fn(), push: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: jest.fn(),
}));
jest.mock("expo-maps", () => {
  const { View } = jest.requireActual<typeof import("react-native")>("react-native");
  return { AppleMaps: { View: (): ReactNode => <View /> } };
});
// The camera reads whatever the test says the screen of the center shows.
let mockScanned = "https://humetria.com.mx/me/alba/punch?q=CODE1";
jest.mock("expo-camera", () => {
  const { Pressable, Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    useCameraPermissions: () => [{ granted: true }, jest.fn()],
    CameraView: ({ onBarcodeScanned }: { onBarcodeScanned: (result: { data: string }) => void }): ReactNode => (
      <Pressable accessibilityRole="button" onPress={() => {
          onBarcodeScanned({ data: mockScanned });
        }}>
        <Text>Cámara</Text>
      </Pressable>
    ),
  };
});
jest.mock("../../../lib/api", () => ({
  ...jest.requireActual<typeof import("../../../lib/api")>("../../../lib/api"),
  apiFetch: jest.fn(),
}));
jest.mock("../../../lib/mark-flow");
jest.mock("expo-local-authentication", () => ({
  ...jest.requireActual<object>("expo-local-authentication"),
  supportedAuthenticationTypesAsync: jest.fn(() => Promise.resolve([2])),
  isEnrolledAsync: jest.fn(() => Promise.resolve(true)),
}));
jest.mock("expo-status-bar", () => {
  const { View } = jest.requireActual<typeof import("react-native")>("react-native");
  const Bar = ({ style }: { style: string }): ReactNode => <View testID={`status-bar-${style}`} />;
  return { StatusBar: Object.assign(Bar, { setStyle: jest.fn() }) };
});
jest.mock("../../../lib/arrival", () => ({ refreshArrival: jest.fn(() => Promise.resolve()) }));
jest.mock("../../../lib/live-day", () => ({ askLiveDay: jest.fn(() => Promise.resolve()) }));
jest.mock("../../../lib/reminders", () => ({
  ...jest.requireActual<typeof import("../../../lib/reminders")>("../../../lib/reminders"),
  cancelRemindersFor: jest.fn(() => Promise.resolve()),
}));

const ZONE = { latitude: 20.58984, longitude: -100.39, radius: 80 };
const POSITION = { latitude: 20.59, longitude: -100.39, accuracy: 12 };
const start = { type: "start", time: "09:02", at: "2026-12-07T15:02:00Z" };
const PUNCH: PunchScreen = {
  now: "2026-12-07T18:12:00Z",
  center: "Oficinas Querétaro",
  timezone: "America/Mexico_City",
  mode: "onsite",
  marks: [],
  next: ["start"],
  qrTypes: ["start", "end"],
  zones: [],
  agreement: null,
};

function home(marks: unknown[], next: string[]) {
  return {
    now: "2026-12-07T18:12:00Z",
    company: { slug: "alba", name: "Alba del Bajío" },
    person: { firstName: "Ximena", fullName: "Ximena Chávez" },
    day: { center: "Oficinas Querétaro", timezone: "America/Mexico_City", schedule: { start: "09:00", minutes: 480 }, marks, next },
    sections: [],
  };
}

function serve(punch: PunchScreen, homeBody: unknown) {
  jest.mocked(apiFetch).mockImplementation((path: string) => Promise.resolve(path.endsWith("/punch") ? punch : homeBody));
}

const taken: MarkResult = {
  ok: true,
  marks: [{ type: "start", time: "09:02", date: "2026-12-07", clock: null }],
  next: ["break_start", "end"],
  flag: null,
  evidence: "strong",
};

let client: QueryClient;

async function renderMark(type: string) {
  jest.mocked(useLocalSearchParams).mockReturnValue({ type });
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <MarkScreen />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  useMarkFlags.setState({ date: null, flags: {} });
  jest.clearAllMocks();
  jest.mocked(router.canGoBack).mockReturnValue(true);
  mockScanned = "https://humetria.com.mx/me/alba/punch?q=CODE1";
  useSession.setState({ session: { slug: "alba", name: "Ximena Chávez", token: "s-1" } });
  useFlash.setState({ message: null });
  serve(PUNCH, home([], ["start"]));
  jest.mocked(locationAllowed).mockResolvedValue(true);
  jest.mocked(locate).mockResolvedValue({ kind: "found", position: POSITION });
  jest.mocked(takeMark).mockResolvedValue(taken);
});

/** The mark went with this code and, once found, this position (the search runs while the face is asked). */
async function expectMarked(qr: string | null, position: typeof POSITION | null) {
  const attempt = jest.mocked(takeMark).mock.calls[0]?.[0];
  expect(attempt).toEqual(expect.objectContaining({ slug: "alba", token: "s-1", type: "start", qr }));
  expect(await attempt?.position).toEqual(position);
}

describe("Marcar", () => {
  it("asks for the face without waiting for the position", async () => {
    jest.mocked(locate).mockReturnValue(new Promise(() => undefined));
    serve({ ...PUNCH, qrTypes: [] }, home([], ["start"]));
    await renderMark("start");

    await waitFor(() => {
      expect(takeMark).toHaveBeenCalled();
    });
  });

  it("says each step as it truly goes: the position found, how far from the zone, and the face awaited", async () => {
    jest.mocked(takeMark).mockReturnValue(new Promise(() => undefined));
    serve({ ...PUNCH, qrTypes: [], next: ["break_start", "end"], zones: [{ latitude: 20.58984, longitude: -100.39, radius: 80 }] }, home([start], ["break_start", "end"]));
    await renderMark("break_start");

    expect(await screen.findByText("Marcando su salida a comer")).toBeTruthy();
    expect(await screen.findByText("Lista: a 18 m del centro, en la zona")).toBeTruthy();
    expect(await screen.findByText("Esperando Face ID…")).toBeTruthy();
    expect(screen.getByText("Al terminar lo anterior")).toBeTruthy();
  });

  it("ticks the face once the key signed, with a light tap, and only then sends", async () => {
    jest.mocked(takeMark).mockImplementation(({ onSigned }) => {
      onSigned?.();
      return new Promise(() => undefined);
    });
    serve({ ...PUNCH, qrTypes: [] }, home([], ["start"]));
    await renderMark("start");

    expect(await screen.findByLabelText("Que es usted: Listo")).toBeTruthy();
    expect(screen.getByLabelText("Envío: Enviando…")).toBeTruthy();
    expect(impactAsync).toHaveBeenCalledWith("light");
  });

  it("never says the position is ready when there was no reading", async () => {
    jest.mocked(takeMark).mockReturnValue(new Promise(() => undefined));
    jest.mocked(locate).mockResolvedValue({ kind: "denied" });
    serve({ ...PUNCH, qrTypes: [] }, home([], ["start"]));
    await renderMark("start");

    expect(await screen.findByText("Sin lectura a tiempo")).toBeTruthy();
    expect(screen.queryByText(/^Lista/)).toBeNull();
  });

  it("does not look for a remote person's position", async () => {
    jest.mocked(takeMark).mockReturnValue(new Promise(() => undefined));
    serve({ ...PUNCH, qrTypes: [], mode: "remote" }, home([], ["start"]));
    await renderMark("start");

    expect(await screen.findByText("Marcando su entrada")).toBeTruthy();
    expect(screen.queryByText("Su ubicación")).toBeNull();
  });

  it("reads the center's code where the mark asks for it, then marks with the code and the position", async () => {
    await renderMark("start");

    // The guide on a dark chip, readable over any camera picture, and what is being marked on top.
    expect(await screen.findByText("Apunte al código QR de la pantalla del centro")).toBeTruthy();
    expect(screen.getByText("Oficinas Querétaro · su ubicación se toma solo al marcar")).toBeTruthy();
    expect(screen.getByRole("header", { name: "Marcar entrada" })).toBeTruthy();
    await fireEvent.press(screen.getByText("Cámara"));

    expect(await screen.findByText("Entrada registrada")).toBeTruthy();
    await expectMarked("CODE1", POSITION);
    expect(screen.getByText("9:02")).toBeTruthy();
    expect(screen.getByLabelText("Sello: Entrada, 9:02, Alba del Bajío, 7 dic 2026")).toBeTruthy();
    expect(screen.getByText("QR del centro")).toBeTruthy();
    expect(screen.getByText(/^Siguiente: salir a comer o marcar su salida\. ¿Algo está mal\?/)).toBeTruthy();
    expect(notificationAsync).toHaveBeenCalledWith("success");
  });

  it("counts the accepted mark as the person's confirmation: Hoy shows the hours right after, without asking again", async () => {
    useSession.setState({ verifiedAt: null });
    await renderMark("start");
    await fireEvent.press(await screen.findByRole("button", { name: "Cámara" }));

    expect(await screen.findByText("Entrada registrada")).toBeTruthy();
    expect(useSession.getState().verifiedAt).not.toBeNull();
  });

  it("takes away the reminder the mark answers as soon as the server takes it", async () => {
    await renderMark("start");
    await fireEvent.press(await screen.findByRole("button", { name: "Cámara" }));

    expect(await screen.findByText("Entrada registrada")).toBeTruthy();
    expect(cancelRemindersFor).toHaveBeenCalledWith("start");
  });

  it("turns the clock and the battery light over the camera", async () => {
    await renderMark("start");
    expect(await screen.findByText("Marcar entrada")).toBeTruthy();

    // A declared bar, not a one-off call: a re-render of the root's «auto» bar (a renewed session) no longer turns it dark.
    expect(screen.getByTestId("status-bar-light", { includeHiddenElements: true })).toBeTruthy();
    // A veil under the clock so it reads over a light picture too (Android measured 2.5:1 without it).
    expect(screen.getByTestId("scan-top-veil", { includeHiddenElements: true })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Cerrar" }));
  });

  it("closes the camera without marking, and turns the flashlight on to read in the dark", async () => {
    await renderMark("start");

    expect(await screen.findByText("Marcar entrada")).toBeTruthy();
    const light = screen.getByRole("switch", { name: "Linterna" });
    expect(light).not.toBeChecked();
    await fireEvent.press(light);
    expect(screen.getByRole("switch", { name: "Linterna" })).toBeChecked();
    await fireEvent.press(screen.getByRole("button", { name: "Cerrar" }));

    expect(router.back).toHaveBeenCalled();
    expect(takeMark).not.toHaveBeenCalled();
  });

  it("keeps the reminder on arrival watching the zones as the center has them now", async () => {
    serve({ ...PUNCH, zones: [{ latitude: 19.4, longitude: -99.1, radius: 80 }] }, home([], ["start"]));
    await renderMark("start");

    await waitFor(() => {
      expect(refreshArrival).toHaveBeenCalledWith("alba", [{ latitude: 19.4, longitude: -99.1, radius: 80 }]);
    });
  });

  it("does not send a code of another company, and lets the person read again", async () => {
    mockScanned = "https://humetria.com.mx/me/otra/punch?q=CODE1";
    await renderMark("start");

    await fireEvent.press(await screen.findByText("Cámara"));

    expect(await screen.findByText("Este código es de otra empresa. Escanee el de la pantalla de su centro.")).toBeTruthy();
    expect(takeMark).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: "Leer de nuevo" }));
    expect(await screen.findByText("Apunte al código QR de la pantalla del centro")).toBeTruthy();
  });

  it("marks with no camera where the mark does not ask for the code", async () => {
    serve({ ...PUNCH, qrTypes: [] }, home([], ["start"]));
    await renderMark("start");

    expect(await screen.findByText("Entrada registrada")).toBeTruthy();
    await expectMarked(null, POSITION);
  });

  it("asks a remote person for neither the code nor the position", async () => {
    serve({ ...PUNCH, mode: "remote" }, home([], ["start"]));
    await renderMark("start");

    expect(await screen.findByText("Entrada registrada")).toBeTruthy();
    expect(locate).not.toHaveBeenCalled();
    expect(locationAllowed).not.toHaveBeenCalled();
    expect(jest.mocked(takeMark).mock.calls[0]?.[0].needsPosition).toBe(false);
    await expectMarked(null, null);
  });

  // Victor, 2026-12-10: no mark is taken without a position, in a store or in the field. The app never offers to mark without
  // it: without the permission it sends the person to Ajustes, without a reading it asks to try again.
  describe("without the permission to read the position", () => {
    beforeEach(() => {
      serve({ ...PUNCH, qrTypes: [] }, home([], ["start"]));
      jest.mocked(locationAllowed).mockResolvedValueOnce(false);
    });

    it("asks for no face and sends nothing: it says why and opens Ajustes", async () => {
      const settings = jest.spyOn(Linking, "openSettings").mockResolvedValue(undefined);
      await renderMark("start");

      expect(await screen.findByText("No se registró la marca")).toBeTruthy();
      expect(screen.getByText(/Humetría no tiene permiso de usar su ubicación/)).toBeTruthy();
      expect(takeMark).not.toHaveBeenCalled();
      expect(locate).not.toHaveBeenCalled();
      expect(screen.queryByText("Marcar sin ubicación")).toBeNull();
      await fireEvent.press(screen.getByText("Abrir ajustes"));

      expect(settings).toHaveBeenCalled();
    });

    it("marks on another try once the person allowed it", async () => {
      await renderMark("start");

      await fireEvent.press(await screen.findByText("Intentar otra vez"));

      expect(await screen.findByText("Entrada registrada")).toBeTruthy();
      await expectMarked(null, POSITION);
    });
  });

  describe("when the phone gives no position in time", () => {
    const refusedWithout: MarkResult = { ok: false, reason: "no_location", next: ["start"], agreement: null, center: null };

    beforeEach(() => {
      serve({ ...PUNCH, qrTypes: [], zones: [ZONE] }, home([], ["start"]));
      jest.mocked(locate).mockResolvedValue({ kind: "lost" });
    });

    it("asks the mark to go only with a position: without one it is not sent", async () => {
      jest.mocked(takeMark).mockResolvedValue(refusedWithout);
      await renderMark("start");

      expect(await screen.findByText("No se registró la marca")).toBeTruthy();
      expect(jest.mocked(takeMark).mock.calls[0]?.[0].needsPosition).toBe(true);
      expect(screen.queryByText("Marcar sin ubicación")).toBeNull();
      expect(screen.queryByText("Abrir ajustes")).toBeNull();
    });

    it("says why when the policy asks for it, and searches again on another try, never offering to mark without it", async () => {
      jest.mocked(takeMark).mockResolvedValueOnce(refusedWithout).mockResolvedValueOnce(taken);
      jest.mocked(locate).mockResolvedValueOnce({ kind: "lost" }).mockResolvedValueOnce({ kind: "found", position: POSITION });
      await renderMark("start");

      expect(await screen.findByText("No se registró la marca")).toBeTruthy();
      expect(screen.getByText(/Para marcar se necesita su ubicación en este momento/)).toBeTruthy();
      expect(screen.queryByText("Marcar sin ubicación")).toBeNull();
      await fireEvent.press(screen.getByText("Intentar otra vez"));

      expect(await screen.findByText("Entrada registrada")).toBeTruthy();
      expect(locate).toHaveBeenCalledTimes(2);
      expect(await jest.mocked(takeMark).mock.calls[1]?.[0].position).toEqual(POSITION);
    });

    it("goes back without marking when the person leaves the refusal", async () => {
      jest.mocked(takeMark).mockResolvedValue(refusedWithout);
      await renderMark("start");

      await fireEvent.press(await screen.findByText("Volver"));

      await waitFor(() => {
        expect(router.back).toHaveBeenCalled();
      });
      expect(screen.queryByText("Entrada registrada")).toBeNull();
    });

    it("says the reading did not come, never that the mark will go without it", async () => {
      jest.mocked(takeMark).mockReturnValue(new Promise(() => undefined));
      await renderMark("start");

      expect(await screen.findByText("Sin lectura a tiempo")).toBeTruthy();
      expect(screen.queryByText(/irá sin ubicación/)).toBeNull();
    });
  });

  // Victor, 2026-12-08: the Live Activity still said «Salir a comer» after the break began; its old link asked for the break
  // again, the face confirmed it and the server refused it. A mark that is not the day's next step is never attempted.
  it("marks nothing when the link asks for a step that is no longer next, and goes back to Hoy saying so", async () => {
    serve({ ...PUNCH, qrTypes: [], next: ["break_end", "end"] }, home([start, { type: "break_start", time: "12:49", at: "2026-12-07T18:49:00Z" }], ["break_end", "end"]));
    await renderMark("break_start");

    await waitFor(() => {
      expect(router.back).toHaveBeenCalled();
    });
    expect(takeMark).not.toHaveBeenCalled();
    expect(useFlash.getState().message).toEqual({ title: "Ese paso ya no toca.", body: "En Hoy está el siguiente." });
  });

  // Validation, 2026-12-09: once marked, the screen of Marcar reloaded, the step was no longer next, and the stamp closed itself
  // with «Ese paso ya no toca». The check is of the step asked at opening only.
  it("keeps the stamp once marked, though the screen reloads and the step is no longer next", async () => {
    serve({ ...PUNCH, qrTypes: [] }, home([], ["start"]));
    await renderMark("start");
    expect(await screen.findByText("Entrada registrada")).toBeTruthy();

    // Signing with the face renewed the session: a new token, so the screen of Marcar is read again, with the next step.
    serve({ ...PUNCH, qrTypes: [], next: ["break_start", "end"] }, home([start], ["break_start", "end"]));
    await act(async () => {
      useSession.setState({ session: { slug: "alba", name: "Ximena Chávez", token: "s-2" } });
      await client.invalidateQueries();
    });
    await waitFor(() => {
      expect(client.getQueryData<PunchScreen>(["punch", "alba", "s-2"])?.next).toEqual(["break_start", "end"]);
    });

    expect(screen.getByText("Entrada registrada")).toBeTruthy();
    expect(router.back).not.toHaveBeenCalled();
    expect(useFlash.getState().message).toBeNull();
  });

  it("refreshes Inicio as soon as the mark is taken, so the widget and the Live Activity already say the next step", async () => {
    serve({ ...PUNCH, qrTypes: [] }, home([], ["start"]));
    jest.mocked(useLocalSearchParams).mockReturnValue({ type: "start" });
    client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
    const invalidate = jest.spyOn(client, "invalidateQueries");
    await render(
      <QueryClientProvider client={client}>
        <MarkScreen />
      </QueryClientProvider>,
    );

    expect(await screen.findByText("Entrada registrada")).toBeTruthy();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["home"] });
  });

  // Victor, 2026-12-08: the Live Activity is the person's choice; the moment to ask is right after the entry.
  it("asks once whether to show the day on the locked screen after the entry, and puts it on at once if so", async () => {
    serve({ ...PUNCH, qrTypes: [] }, home([], ["start"]));
    jest.mocked(useLocalSearchParams).mockReturnValue({ type: "start" });
    client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
    const invalidate = jest.spyOn(client, "invalidateQueries");
    await render(
      <QueryClientProvider client={client}>
        <MarkScreen />
      </QueryClientProvider>,
    );

    expect(await screen.findByText("Entrada registrada")).toBeTruthy();
    expect(askLiveDay).toHaveBeenCalledTimes(1);
    invalidate.mockClear();
    jest.mocked(askLiveDay).mock.calls[0]?.[0]();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["home"] });
  });

  it("asks nothing after a mark other than the entry", async () => {
    serve({ ...PUNCH, qrTypes: [], next: ["break_start", "end"] }, home([start], ["break_start", "end"]));
    await renderMark("break_start");

    await waitFor(() => {
      expect(takeMark).toHaveBeenCalled();
    });
    expect(askLiveDay).not.toHaveBeenCalled();
  });

  it("refreshes Inicio and goes back to it when the person is done", async () => {
    serve({ ...PUNCH, qrTypes: [] }, home([], ["start"]));
    await renderMark("start");
    const invalidate = jest.spyOn(client, "invalidateQueries");

    await fireEvent.press(await screen.findByRole("button", { name: "Listo" }));

    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["home"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["punch"] });
    expect(router.back).toHaveBeenCalled();
  });

  it("goes to Inicio when the mark was opened from outside the app and there is nothing to go back to", async () => {
    jest.mocked(router.canGoBack).mockReturnValue(false);
    serve({ ...PUNCH, qrTypes: [] }, home([], ["start"]));
    await renderMark("start");

    await fireEvent.press(await screen.findByRole("button", { name: "Listo" }));

    expect(router.back).not.toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith("/");
  });

  it("leaves at once, without waiting for Inicio to reload", async () => {
    serve({ ...PUNCH, qrTypes: [] }, home([], ["start"]));
    await renderMark("start");
    jest.spyOn(client, "invalidateQueries").mockReturnValue(new Promise<void>(() => undefined));

    await fireEvent.press(await screen.findByRole("button", { name: "Listo" }));

    expect(router.back).toHaveBeenCalled();
  });

  it("shows on the map of the zone where the mark was taken, and how far from its center", async () => {
    serve({ ...PUNCH, qrTypes: [], zones: [{ latitude: 20.58984, longitude: -100.39, radius: 80 }] }, home([], ["start"]));
    await renderMark("start");

    expect(await screen.findByRole("image", { name: "Mapa: marcó dentro de la zona de Oficinas Querétaro" })).toBeTruthy();
    // The map draws it; the words say it once, under the time.
    expect(screen.queryByText("Dentro de la zona")).toBeNull();
    expect(screen.getByText("Oficinas Querétaro, a 18 m del centro de la zona.")).toBeTruthy();
  });

  it("says on the map when the mark was taken outside the zone", async () => {
    jest.mocked(takeMark).mockResolvedValue({ ...taken, flag: "outside_zone" });
    serve({ ...PUNCH, qrTypes: [], zones: [{ latitude: 20.595, longitude: -100.39, radius: 80 }] }, home([], ["start"]));
    await renderMark("start");

    expect(await screen.findByRole("image", { name: "Mapa: marcó fuera de la zona de Oficinas Querétaro" })).toBeTruthy();
    // Said once, in one amber notice under the time: not on the map, the line and a chip again.
    // Said once, in one amber notice under the map, and its chip on the band.
    expect(screen.getByRole("alert")).toHaveTextContent("Marcó a 556 m de la zona. Su marca cuenta, y Recursos Humanos la verá señalada.");
    expect(screen.getAllByText("Fuera de la zona")).toHaveLength(1);
    expect(screen.getByText("Entrada registrada y señalada")).toBeTruthy();
    // It stayed, but flagged: the hand feels a warning, not a success.
    expect(notificationAsync).toHaveBeenCalledWith("warning");
    expect(notificationAsync).not.toHaveBeenCalledWith("success");
  });

  it("remembers the flagged mark for the card of Hoy, which the API of Hoy does not say", async () => {
    jest.mocked(takeMark).mockResolvedValue({ ...taken, flag: "outside_zone" });
    serve({ ...PUNCH, qrTypes: [], zones: [{ latitude: 20.595, longitude: -100.39, radius: 80 }] }, home([], ["start"]));
    await renderMark("start");

    await screen.findByText("Entrada registrada y señalada");
    expect(useMarkFlags.getState()).toMatchObject({ date: "2026-12-07", flags: { "start@9:02": { reason: "outside_zone", meters: 556 } } });
  });

  it("puts the stamp with the time on the company's band", async () => {
    serve({ ...PUNCH, qrTypes: [] }, home([], ["start"]));
    await renderMark("start");

    expect(await screen.findByLabelText("Sello: Entrada, 9:02, Alba del Bajío, 7 dic 2026")).toBeTruthy();
    expect(screen.getByTestId("stamp-ring")).toBeTruthy();
  });

  it("shows where the mark was taken even when the zone is far away, and how far it is", async () => {
    jest.mocked(takeMark).mockResolvedValue({ ...taken, flag: "outside_zone" });
    serve({ ...PUNCH, qrTypes: [], zones: [{ latitude: 25.79, longitude: -100.39, radius: 120 }] }, home([], ["start"]));
    await renderMark("start");

    expect(await screen.findByRole("image", { name: "Mapa: marcó a 578 km de la zona de Oficinas Querétaro" })).toBeTruthy();
    expect(screen.getByRole("alert")).toHaveTextContent("Marcó a 578 km de la zona. Su marca cuenta, y Recursos Humanos la verá señalada.");
    expect(screen.getAllByText("Fuera de la zona")).toHaveLength(1);
  });

  it("shows where the mark was taken when the center has no zone", async () => {
    serve({ ...PUNCH, qrTypes: [], zones: [] }, home([], ["start"]));
    await renderMark("start");

    expect(await screen.findByRole("image", { name: "Mapa: donde marcó" })).toBeTruthy();
    expect(screen.queryByText("Dentro de la zona")).toBeNull();
  });

  it("draws no map without a position or zones", async () => {
    serve({ ...PUNCH, qrTypes: [], mode: "remote", zones: [{ latitude: 20.58984, longitude: -100.39, radius: 80 }] }, home([], ["start"]));
    await renderMark("start");

    expect(await screen.findByText("Entrada registrada")).toBeTruthy();
    expect(screen.queryByRole("image", { name: /^Mapa/ })).toBeNull();
  });

  it("asks for a correction of the day just marked", async () => {
    serve({ ...PUNCH, qrTypes: [] }, home([], ["start"]));
    await renderMark("start");

    await fireEvent.press(await screen.findByRole("link", { name: "Pida una corrección" }));

    expect(router.push).toHaveBeenCalledWith({ pathname: "/correction", params: { start: "2026-12-07", date: "2026-12-07" } });
  });

  it("says with what the mark was proved, in chips: the center's QR, the face and the location", async () => {
    serve({ ...PUNCH, zones: [{ latitude: 20.58984, longitude: -100.39, radius: 80 }] }, home([], ["start"]));
    await renderMark("start");
    await fireEvent.press(await screen.findByText("Cámara"));

    expect(await screen.findByText("Entrada registrada")).toBeTruthy();
    expect(screen.getByText("QR del centro")).toBeTruthy();
    expect(await screen.findByText("Face ID")).toBeTruthy();
    expect(screen.getByText("En la zona")).toBeTruthy();
  });

  it("has no QR chip where the mark did not read it, nor a location chip without a position", async () => {
    serve({ ...PUNCH, qrTypes: [], mode: "remote" }, home([], ["start"]));
    await renderMark("start");

    expect(await screen.findByText("Entrada registrada")).toBeTruthy();
    expect(screen.queryByText("QR del centro")).toBeNull();
    expect(screen.queryByText("En la zona")).toBeNull();
  });

  it("closes with one wide «Listo» at the foot, as the canvas draws it", async () => {
    serve({ ...PUNCH, qrTypes: [] }, home([], ["start"]));
    await renderMark("start");

    expect(await screen.findByText("Entrada registrada")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Listo" })).toHaveLength(1);
  });

  it("says what comes next and how to fix it in one line, without a second way out", async () => {
    serve({ ...PUNCH, qrTypes: [] }, home([], ["start"]));
    await renderMark("start");

    expect(await screen.findByText(/¿Algo está mal\?/)).toHaveTextContent(/^Siguiente: .+\. ¿Algo está mal\? Pida una corrección\.$/);
    expect(screen.queryByRole("button", { name: "Ver mi semana" })).toBeNull();
  });

  it("keeps the mark in the phone when the connection fails while marking, with the code already read", async () => {
    jest.mocked(takeMark).mockRejectedValue(new ApiError("network_error", 0));
    await renderMark("start");
    await fireEvent.press(await screen.findByText("Cámara"));

    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith({ pathname: "/mark-offline", params: { type: "start", qr: "CODE1" } });
    });
  });

  // Inicio's own retries (1 s, then 2 s) go first.
  it("goes to marking without a connection when the screen cannot load", async () => {
    jest.mocked(apiFetch).mockRejectedValue(new ApiError("network_error", 0));
    await renderMark("end");

    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith({ pathname: "/mark-offline", params: { type: "end" } });
    }, { timeout: 5000 });
  });

  it("says why a mark was refused", async () => {
    serve({ ...PUNCH, qrTypes: [] }, home([], ["start"]));
    jest.mocked(takeMark).mockResolvedValue({ ok: false, reason: "outside_zone", next: ["start"], agreement: null, center: null });
    await renderMark("start");

    expect(await screen.findByText(/Está fuera de la zona de su centro de trabajo/)).toBeTruthy();
    expect(notificationAsync).toHaveBeenCalledWith("error");
    await fireEvent.press(screen.getByRole("button", { name: "Volver" }));
    expect(router.back).toHaveBeenCalled();
  });

  it("says how far from the zone the phone read it, and lets the person try again (canvas DsMarcar)", async () => {
    serve({ ...PUNCH, qrTypes: [], zones: [{ latitude: 20.595, longitude: -100.39, radius: 80 }] }, home([], ["start"]));
    jest.mocked(takeMark).mockResolvedValue({ ok: false, reason: "outside_zone", next: ["start"], agreement: null, center: null });
    await renderMark("start");

    expect(await screen.findByText(/^Su teléfono lo ubicó a 556 m de la zona\./)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Intentar otra vez" }));

    await waitFor(() => {
      expect(takeMark).toHaveBeenCalledTimes(2);
    });
  });

  it("goes back to Inicio saying nothing was marked when the person cancels the confirmation", async () => {
    serve({ ...PUNCH, qrTypes: [] }, home([], ["start"]));
    jest.mocked(takeMark).mockRejectedValue(new ApiError("cancelled", 0));
    await renderMark("start");

    await waitFor(() => {
      expect(router.back).toHaveBeenCalled();
    });
    expect(useFlash.getState().message).toEqual({ title: "Canceló la verificación.", body: "No se registró ninguna marca." });
    expect(notificationAsync).toHaveBeenCalledWith("warning");
  });

  it("asks to sign the agreement before the first mark", async () => {
    serve({ ...PUNCH, agreement: { version: 2, body: "Texto" } }, home([], ["start"]));
    await renderMark("start");

    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith("/agreement");
    });
    expect(takeMark).not.toHaveBeenCalled();
  });

  it("asks without the hours when Hoy hides them (round 5)", async () => {
    useSession.setState({ verifiedAt: null });
    serve({ ...PUNCH, qrTypes: [], next: ["break_start", "end"] }, home([start], ["break_start", "end"]));
    await renderMark("end");

    expect(await screen.findByRole("header", { name: "¿Terminar su jornada?" })).toBeTruthy();
    expect(screen.getByText("Aún falta para su hora de salida. Después de marcar su salida ya no puede marcar otra pausa hoy.")).toBeTruthy();
    expect(screen.queryByText(/Lleva/)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Cancelar" }));
  });

  it("asks before ending the day with hours to go, and marks once confirmed", async () => {
    useSession.setState({ verifiedAt: Date.now() });
    serve({ ...PUNCH, qrTypes: [], next: ["break_start", "end"] }, home([start], ["break_start", "end"]));
    await renderMark("end");

    // A dialog of the system's shape, as the canvas draws it: the question, what it means, and two buttons.
    expect(await screen.findByRole("header", { name: "¿Terminar su jornada?" })).toBeTruthy();
    expect(screen.getByText("Lleva 3 h 10 min de 8 h. Después de marcar su salida ya no puede marcar otra pausa hoy.")).toBeTruthy();
    expect(takeMark).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: "Marcar salida" }));

    await waitFor(() => {
      expect(takeMark).toHaveBeenCalledWith(expect.objectContaining({ type: "end" }));
    });
  });

  it("marks nothing when the person goes back from the question", async () => {
    serve({ ...PUNCH, qrTypes: [], next: ["break_start", "end"] }, home([start], ["break_start", "end"]));
    await renderMark("end");

    await fireEvent.press(await screen.findByRole("button", { name: "Cancelar" }));

    expect(router.back).toHaveBeenCalled();
    expect(takeMark).not.toHaveBeenCalled();
  });

  it("goes back when the mark is not one the app knows", async () => {
    await renderMark("lunch");

    expect(router.back).toHaveBeenCalled();
  });
});
