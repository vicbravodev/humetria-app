import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { lockAsync, unlockAsync } from "expo-screen-orientation";
import type { ReactNode } from "react";

import AgreementScreen from "../../../components/agreement/agreement-screen";
import type { PadDrawing } from "../../../lib/components/SignaturePad";
import { useSession } from "../../../hooks/use-session";
import { ApiError, apiFetch } from "../../../lib/api";
import { openActa } from "../../../lib/actas";
import { signAgreement } from "../../../lib/mark-flow";
import type { PunchScreen } from "../../../lib/punch";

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
jest.mock("expo-router", () => ({ router: { back: jest.fn(), replace: jest.fn() } }));
jest.mock("expo-screen-orientation", () => ({
  OrientationLock: { PORTRAIT_UP: 3 },
  lockAsync: jest.fn(() => Promise.resolve()),
  unlockAsync: jest.fn(() => Promise.resolve()),
}));
// The pad draws one line across when the test presses it.
jest.mock("../../../lib/components/SignaturePad", () => {
  const { Pressable, Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    SignaturePad: ({ onChange }: { onChange: (drawing: PadDrawing) => void }): ReactNode => (
      <Pressable accessibilityRole="button" onPress={() => {
          onChange({ width: 250, height: 100, lines: [[{ x: 0, y: 0 }, { x: 250, y: 100 }]] });
        }}>
        <Text>Trazar</Text>
      </Pressable>
    ),
  };
});
jest.mock("../../../lib/api", () => ({
  ...jest.requireActual<typeof import("../../../lib/api")>("../../../lib/api"),
  apiFetch: jest.fn(),
}));
jest.mock("../../../lib/mark-flow");
jest.mock("../../../lib/actas", () => ({ openActa: jest.fn(() => Promise.resolve()) }));

const PUNCH: PunchScreen = {
  now: "2026-12-07T15:00:00Z",
  center: "Oficinas Querétaro",
  timezone: "America/Mexico_City",
  mode: "onsite",
  marks: [],
  next: ["start"],
  qrTypes: [],
  zones: [],
  agreement: { version: 4, body: "Cómo se registra. Acepto registrar mi asistencia con la llave de este teléfono." },
};

const HOME = {
  now: "2026-12-07T15:00:00Z",
  company: { name: "Alba del Bajío" },
  person: { firstName: "Ximena", fullName: "Ximena Chávez" },
  day: null,
  sections: [],
};

async function renderAgreement() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <AgreementScreen />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  useSession.setState({ session: { slug: "alba", name: "Ximena Chávez", token: "s-1" } });
  jest.mocked(apiFetch).mockImplementation((path) => Promise.resolve(path.endsWith("/home") ? HOME : PUNCH));
  jest.mocked(signAgreement).mockResolvedValue({ kind: "accepted", acta: { id: "a-1", folio: "ACT-2026-7F3K92QD" } });
});

describe("Firmar el acuerdo", () => {
  it("shows the whole text, by section, before anything is signed", async () => {
    await renderAgreement();

    expect(await screen.findByText("Acepto registrar mi asistencia con la llave de este teléfono.")).toBeTruthy();
    expect(screen.getByRole("header", { name: "Acuerdo de registro electrónico" })).toBeTruthy();
    expect(screen.getByRole("header", { name: "Cómo se registra" })).toBeTruthy();
    expect(screen.getByText("Lo firma una vez antes de su primera marca.")).toBeTruthy();
    expect(screen.getByText("1 de 2 · Leer")).toBeTruthy();
    expect(await screen.findByLabelText("Alba del Bajío")).toBeTruthy();
    expect(screen.getByText("Versión 4")).toBeTruthy();
    expect(screen.getByText("Se firma una vez por versión. Su acta queda en Mis firmas.")).toBeTruthy();
    expect(signAgreement).not.toHaveBeenCalled();
  });

  it("goes back without signing", async () => {
    await renderAgreement();

    await fireEvent.press(await screen.findByRole("button", { name: "Atrás" }));

    expect(router.back).toHaveBeenCalled();
    expect(signAgreement).not.toHaveBeenCalled();
  });

  it("names who signs and the day under the pad", async () => {
    await renderAgreement();

    await fireEvent.press(await screen.findByRole("button", { name: "Firmar el acuerdo" }));

    expect(screen.getByRole("header", { name: "Trace su firma" })).toBeTruthy();
    expect(screen.getByText("2 de 2")).toBeTruthy();
    expect(screen.getByText("2 de 2 · Firmar")).toBeTruthy();
    expect(screen.getByText("Ximena Chávez · 7 de diciembre de 2026")).toBeTruthy();
    expect(screen.getByText(/^Se abre con /)).toBeTruthy();
  });

  it("lets the phone turn sideways only while the person traces", async () => {
    await renderAgreement();
    await fireEvent.press(await screen.findByRole("button", { name: "Firmar el acuerdo" }));
    expect(unlockAsync).toHaveBeenCalled();

    await fireEvent.press(screen.getByRole("button", { name: "No puedo trazar" }));
    expect(lockAsync).toHaveBeenLastCalledWith(3);
  });

  it("signs the version read with the stroke, in the server's box", async () => {
    await renderAgreement();

    await fireEvent.press(await screen.findByRole("button", { name: "Firmar el acuerdo" }));
    expect(screen.getByRole("button", { name: "Firmar con mi llave" })).toBeDisabled();
    await fireEvent.press(screen.getByText("Trazar"));
    await fireEvent.press(screen.getByRole("button", { name: "Firmar con mi llave" }));

    expect(await screen.findByText("Acuerdo firmado")).toBeTruthy();
    expect(screen.getByRole("image", { name: /^Sello: acuerdo firmado, / })).toBeTruthy();
    expect(screen.getByText("Ya puede marcar con este teléfono")).toBeTruthy();
    expect(screen.getByText("Su acta queda en Cuenta › Mis firmas.")).toBeTruthy();
    expect(screen.getByText("Trazo y su llave")).toBeTruthy();
    expect(screen.getByText("Firmado")).toBeTruthy();
    expect(signAgreement).toHaveBeenCalledWith("alba", "s-1", 4, { w: 1000, h: 400, strokes: [[[0, 0], [1000, 400]]] });
  });

  it("lets the person start the stroke over", async () => {
    await renderAgreement();

    await fireEvent.press(await screen.findByRole("button", { name: "Firmar el acuerdo" }));
    await fireEvent.press(screen.getByText("Trazar"));
    await fireEvent.press(screen.getByRole("button", { name: "Borrar" }));

    expect(screen.getByRole("button", { name: "Firmar con mi llave" })).toBeDisabled();
  });

  it("signs with the key alone when the person cannot trace, and the acta says so", async () => {
    await renderAgreement();

    await fireEvent.press(await screen.findByRole("button", { name: "Firmar el acuerdo" }));
    await fireEvent.press(screen.getByRole("button", { name: "No puedo trazar" }));
    expect(screen.getByRole("header", { name: "Firmar solo con su llave" })).toBeTruthy();
    expect(screen.getByText("Vale igual. El acta dirá que no trazó y mostrará su nombre: Ximena Chávez.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Firmar con mi llave" }));

    expect(await screen.findByText("Acuerdo firmado")).toBeTruthy();
    expect(screen.getByText("Solo su llave")).toBeTruthy();
    expect(signAgreement).toHaveBeenCalledWith("alba", "s-1", 4, null);
  });

  it("shows the new text when it changed while the person read", async () => {
    jest.mocked(signAgreement).mockResolvedValue({ kind: "outdated", agreement: { version: 5, body: "Texto nuevo." } });
    await renderAgreement();

    await fireEvent.press(await screen.findByRole("button", { name: "Firmar el acuerdo" }));
    await fireEvent.press(screen.getByRole("button", { name: "No puedo trazar" }));
    await fireEvent.press(screen.getByRole("button", { name: "Firmar con mi llave" }));

    expect(await screen.findByText("El acuerdo cambió. Léalo de nuevo antes de firmar.")).toBeTruthy();
    expect(screen.getByText("Texto nuevo.")).toBeTruthy();
  });

  it("keeps the stroke and says so when the person cancels the finger or the face", async () => {
    jest.mocked(signAgreement).mockRejectedValue(new ApiError("cancelled", 0));
    await renderAgreement();

    await fireEvent.press(await screen.findByRole("button", { name: "Firmar el acuerdo" }));
    await fireEvent.press(screen.getByText("Trazar"));
    await fireEvent.press(screen.getByRole("button", { name: "Firmar con mi llave" }));

    expect(await screen.findByText("No se confirmó su huella o su rostro. Intente de nuevo.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Firmar con mi llave" })).toBeEnabled();
  });

  it("goes back to tracing from the key-only page", async () => {
    await renderAgreement();

    await fireEvent.press(await screen.findByRole("button", { name: "Firmar el acuerdo" }));
    await fireEvent.press(screen.getByRole("button", { name: "No puedo trazar" }));
    await fireEvent.press(screen.getByRole("button", { name: "Volver a trazar" }));

    expect(screen.getByRole("header", { name: "Trace su firma" })).toBeTruthy();
  });

  it("lowers the sheet back to the text, as dragging it down does", async () => {
    await renderAgreement();

    await fireEvent.press(await screen.findByRole("button", { name: "Firmar el acuerdo" }));
    await fireEvent.press(screen.getByRole("button", { name: "Bajar la hoja" }));

    expect(screen.queryByRole("header", { name: "Trace su firma" })).toBeNull();
    expect(screen.getByRole("button", { name: "Firmar el acuerdo" })).toBeTruthy();
  });

  it("goes back to Inicio to mark once signed", async () => {
    await renderAgreement();

    await fireEvent.press(await screen.findByRole("button", { name: "Firmar el acuerdo" }));
    await fireEvent.press(screen.getByRole("button", { name: "No puedo trazar" }));
    await fireEvent.press(screen.getByRole("button", { name: "Firmar con mi llave" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Ir a marcar" }));

    await waitFor(() => {
      expect(router.back).toHaveBeenCalled();
    });
  });

  it("shows the acta's folio and opens it as a PDF", async () => {
    await renderAgreement();

    await fireEvent.press(await screen.findByRole("button", { name: "Firmar el acuerdo" }));
    await fireEvent.press(screen.getByRole("button", { name: "No puedo trazar" }));
    await fireEvent.press(screen.getByRole("button", { name: "Firmar con mi llave" }));

    expect(await screen.findByText("ACT-2026-7F3K92QD")).toBeTruthy();
    expect(screen.getByText("Folio")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Ver el acta" }));

    expect(openActa).toHaveBeenCalledWith(expect.objectContaining({ slug: "alba", token: "s-1" }), { id: "a-1", folio: "ACT-2026-7F3K92QD" }, expect.any(Function));
  });

  it("says why the acta did not open", async () => {
    jest.mocked(openActa).mockRejectedValueOnce(new ApiError("network_error", 0));
    await renderAgreement();

    await fireEvent.press(await screen.findByRole("button", { name: "Firmar el acuerdo" }));
    await fireEvent.press(screen.getByRole("button", { name: "No puedo trazar" }));
    await fireEvent.press(screen.getByRole("button", { name: "Firmar con mi llave" }));
    await fireEvent.press(await screen.findByRole("button", { name: "Ver el acta" }));

    expect(await screen.findByRole("alert")).toBeTruthy();
  });

  it("shows no folio when another signature accepted it first", async () => {
    jest.mocked(signAgreement).mockResolvedValue({ kind: "accepted", acta: null });
    await renderAgreement();

    await fireEvent.press(await screen.findByRole("button", { name: "Firmar el acuerdo" }));
    await fireEvent.press(screen.getByRole("button", { name: "No puedo trazar" }));
    await fireEvent.press(screen.getByRole("button", { name: "Firmar con mi llave" }));

    expect(await screen.findByText("Acuerdo firmado")).toBeTruthy();
    expect(screen.queryByText("Folio")).toBeNull();
    expect(screen.queryByRole("button", { name: "Ver el acta" })).toBeNull();
  });

  it("goes back when there is nothing left to sign", async () => {
    jest.mocked(apiFetch).mockImplementation((path) => Promise.resolve(path.endsWith("/home") ? HOME : { ...PUNCH, agreement: null }));
    await renderAgreement();

    await waitFor(() => {
      expect(router.back).toHaveBeenCalled();
    });
  });
});
