import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";

import Mark from "../../../app/(worker)/mark";
import { useSession } from "../../../hooks/use-session";
import { ApiError } from "../../../lib/api";
import { currentPosition, signAgreement, takeMark } from "../../../lib/mark-flow";
import type { PunchScreen } from "../../../lib/punch";
import { fetchPunch } from "../../../lib/punch";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
// The camera reads whatever the test says the screen of the center shows.
let mockScanned = "https://humetria.com.mx/me/acme/punch?q=CODE1";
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
jest.mock("../../../lib/punch", () => ({
  ...jest.requireActual<typeof import("../../../lib/punch")>("../../../lib/punch"),
  fetchPunch: jest.fn(),
}));
jest.mock("../../../lib/mark-flow");

const mockedFetch = jest.mocked(fetchPunch);
const mockedTake = jest.mocked(takeMark);
const mockedPosition = jest.mocked(currentPosition);
const mockedSignAgreement = jest.mocked(signAgreement);

const POSITION = { latitude: 19.4, longitude: -99.1, accuracy: 12 };
const SCREEN: PunchScreen = {
  now: "2026-11-09T15:00:00Z",
  center: "Planta Norte",
  timezone: "America/Mexico_City",
  mode: "onsite",
  marks: [],
  next: ["start"],
  qrTypes: ["start", "end"],
  agreement: null,
};
const STARTED = [{ type: "start" as const, time: "09:00", date: "2026-11-09", clock: null }];

async function renderMark() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <Mark />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockScanned = "https://humetria.com.mx/me/acme/punch?q=CODE1";
  mockedFetch.mockResolvedValue(SCREEN);
  mockedPosition.mockResolvedValue(POSITION);
  mockedTake.mockResolvedValue({ ok: true, marks: STARTED, next: ["break_start", "end"], flag: null, evidence: "strong" });
  useSession.setState({ session: { slug: "acme", name: "María López", token: "s-1" } });
});

describe("Mark", () => {
  it("shows the center, the marks of the day and only the steps the server offers", async () => {
    mockedFetch.mockResolvedValue({ ...SCREEN, marks: STARTED, next: ["break_start", "end"] });
    await renderMark();

    expect(await screen.findByText("Planta Norte")).toBeTruthy();
    expect(screen.getByText("Entrada · 09:00")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Salir a comer" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Marcar salida" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Marcar entrada" })).toBeNull();
    expect(mockedFetch).toHaveBeenCalledWith("acme", "s-1");
  });

  it("reads the center's code first where the mark asks for it, then marks with the code and the position", async () => {
    await renderMark();

    await fireEvent.press(await screen.findByRole("button", { name: "Marcar entrada" }));
    expect(screen.getByText("Apunte la cámara al código QR de la pantalla de su centro.")).toBeTruthy();
    await fireEvent.press(screen.getByText("Cámara"));

    expect(await screen.findByText("Listo: se registró su entrada a las 09:00.")).toBeTruthy();
    expect(mockedTake).toHaveBeenCalledWith({ slug: "acme", token: "s-1", type: "start", qr: "CODE1", position: POSITION });
  });

  it("does not send a code of another company", async () => {
    mockScanned = "https://humetria.com.mx/me/otra/punch?q=CODE1";
    await renderMark();

    await fireEvent.press(await screen.findByRole("button", { name: "Marcar entrada" }));
    await fireEvent.press(screen.getByText("Cámara"));

    expect(await screen.findByText("Este código es de otra empresa. Escanee el de la pantalla de su centro.")).toBeTruthy();
    expect(mockedTake).not.toHaveBeenCalled();
  });

  it("marks with no code nor camera where the mark does not ask for it", async () => {
    mockedFetch.mockResolvedValue({ ...SCREEN, marks: STARTED, next: ["break_start", "end"] });
    await renderMark();

    await fireEvent.press(await screen.findByRole("button", { name: "Salir a comer" }));

    await waitFor(() => {
      expect(mockedTake).toHaveBeenCalledWith({ slug: "acme", token: "s-1", type: "break_start", qr: null, position: POSITION });
    });
  });

  it("asks a remote person for neither the code nor the position", async () => {
    mockedFetch.mockResolvedValue({ ...SCREEN, mode: "remote", qrTypes: [] });
    await renderMark();

    await fireEvent.press(await screen.findByRole("button", { name: "Marcar entrada" }));

    await waitFor(() => {
      expect(mockedTake).toHaveBeenCalledWith({ slug: "acme", token: "s-1", type: "start", qr: null, position: null });
    });
    expect(mockedPosition).not.toHaveBeenCalled();
  });

  it("says why a mark was refused", async () => {
    mockedTake.mockResolvedValue({ ok: false, reason: "outside_zone", next: ["start"], agreement: null, center: null });
    await renderMark();

    await fireEvent.press(await screen.findByRole("button", { name: "Marcar entrada" }));
    await fireEvent.press(screen.getByText("Cámara"));

    expect(await screen.findByText(/Está fuera de la zona de su centro de trabajo/)).toBeTruthy();
  });

  it("says nothing was marked when the person did not confirm", async () => {
    mockedTake.mockRejectedValue(new ApiError("cancelled", 0));
    mockedFetch.mockResolvedValue({ ...SCREEN, mode: "remote", qrTypes: [] });
    await renderMark();

    await fireEvent.press(await screen.findByRole("button", { name: "Marcar entrada" }));

    expect(await screen.findByText("No se confirmó su huella o su rostro. Intente de nuevo.")).toBeTruthy();
  });

  it("asks to read and sign the agreement before the first mark, and then offers to mark", async () => {
    mockedFetch.mockResolvedValueOnce({ ...SCREEN, agreement: { version: 4, body: "Cómo se registra." } });
    mockedSignAgreement.mockResolvedValue({ kind: "accepted" });
    await renderMark();

    expect(await screen.findByText("Cómo se registra.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Marcar entrada" })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Acepto y firmo el acuerdo" }));

    expect(await screen.findByRole("button", { name: "Marcar entrada" })).toBeTruthy();
    expect(mockedSignAgreement).toHaveBeenCalledWith("acme", "s-1", 4);
  });
});
