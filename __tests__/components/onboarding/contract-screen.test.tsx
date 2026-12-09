import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { lockAsync, unlockAsync } from "expo-screen-orientation";
import type { ReactNode } from "react";

import ContractScreen from "../../../components/onboarding/contract-screen";
import { useSession } from "../../../hooks/use-session";
import { openActa } from "../../../lib/actas";
import { ApiError } from "../../../lib/api";
import type { PadDrawing } from "../../../lib/components/SignaturePad";
import { fetchOnboarding, readSign, signDocument } from "../../../lib/onboarding";
import { ONBOARDING } from "../../support/onboarding";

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
jest.mock("expo-router", () => ({ router: { back: jest.fn() } }));
jest.mock("expo-screen-orientation", () => ({
  OrientationLock: { PORTRAIT_UP: 3 },
  lockAsync: jest.fn(() => Promise.resolve()),
  unlockAsync: jest.fn(() => Promise.resolve()),
}));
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
jest.mock("../../../lib/actas", () => ({ openActa: jest.fn(() => Promise.resolve()) }));
jest.mock("../../../lib/onboarding", () => ({
  ...jest.requireActual<typeof import("../../../lib/onboarding")>("../../../lib/onboarding"),
  fetchOnboarding: jest.fn(),
  readSign: jest.fn(),
  signDocument: jest.fn(),
}));

const SESSION = { slug: "alba", name: "Ximena Chávez", token: "s-1" };
const SIGN = { kind: "onboarding.contract", reference: "c-1" };

async function renderContract() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <ContractScreen />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  useSession.setState({ session: SESSION });
  jest.mocked(fetchOnboarding).mockResolvedValue(ONBOARDING);
  jest.mocked(readSign).mockResolvedValue({ kind: "read", title: "Contrato individual de trabajo", text: "Cláusula primera. La empresa contrata a Ximena." });
  jest.mocked(signDocument).mockResolvedValue({ kind: "signed", acta: "a-1", folio: "ACT-2026-0418C2E1" });
});

describe("Su contrato", () => {
  it("shows the whole contract and what the receipt means", async () => {
    await renderContract();

    expect(await screen.findByText("Contrato individual de trabajo")).toBeTruthy();
    expect(screen.getByRole("header", { name: "Cláusula primera" })).toBeTruthy();
    expect(screen.getByText("La empresa contrata a Ximena.")).toBeTruthy();
    expect(screen.getByText("Firma que lo recibió. Este acuse no sustituye su firma en papel.")).toBeTruthy();
    expect(screen.getByText("Con trazo o solo con su llave, como el acuerdo.")).toBeTruthy();
    expect(readSign).toHaveBeenCalledWith(SESSION, SIGN, expect.any(Function));
  });

  it("signs the receipt with a stroke and shows the acta", async () => {
    await renderContract();
    await fireEvent.press(await screen.findByRole("button", { name: "Firmar que lo recibí" }));
    expect(screen.getByRole("header", { name: "Trace su firma" })).toBeTruthy();
    await fireEvent.press(screen.getByText("Trazar"));
    await fireEvent.press(screen.getByRole("button", { name: "Firmar con mi llave" }));

    expect(signDocument).toHaveBeenCalledWith(SESSION, SIGN, expect.objectContaining({ w: 1000, h: 400 }));
    expect(await screen.findByText("Contrato firmado")).toBeTruthy();
    expect(screen.getByText("Acta ACT-2026-0418C2E1")).toBeTruthy();
    expect(screen.getByText("Su acta queda en «Mis firmas», en Cuenta.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Ver el acta" }));
    expect(openActa).toHaveBeenCalledWith(SESSION, { id: "a-1", folio: "ACT-2026-0418C2E1" }, expect.any(Function));
  });

  it("lets the phone turn sideways only while the person traces", async () => {
    await renderContract();
    await fireEvent.press(await screen.findByRole("button", { name: "Firmar que lo recibí" }));
    expect(unlockAsync).toHaveBeenCalled();

    await fireEvent.press(screen.getByRole("button", { name: "No puedo trazar" }));
    expect(lockAsync).toHaveBeenLastCalledWith(3);
  });

  it("signs with the key alone when the person cannot trace", async () => {
    await renderContract();
    await fireEvent.press(await screen.findByRole("button", { name: "Firmar que lo recibí" }));
    await fireEvent.press(screen.getByRole("button", { name: "No puedo trazar" }));
    await fireEvent.press(screen.getByRole("button", { name: "Firmar con mi llave" }));

    expect(signDocument).toHaveBeenCalledWith(SESSION, SIGN, null);
    expect(await screen.findByText("Contrato firmado")).toBeTruthy();
  });

  it("reads it again when the contract changed before signing", async () => {
    jest.mocked(signDocument).mockResolvedValue({ kind: "changed" });
    await renderContract();
    await fireEvent.press(await screen.findByRole("button", { name: "Firmar que lo recibí" }));
    await fireEvent.press(screen.getByRole("button", { name: "No puedo trazar" }));
    await fireEvent.press(screen.getByRole("button", { name: "Firmar con mi llave" }));

    expect(await screen.findByText("El contrato cambió. Léalo de nuevo antes de firmar.")).toBeTruthy();
    expect(readSign).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("button", { name: "Firmar que lo recibí" })).toBeTruthy();
  });

  it("shows the acta of a contract already signed", async () => {
    jest.mocked(readSign).mockResolvedValue({ kind: "signed", acta: "a-1", folio: "ACT-2026-0418C2E1", signedAt: "2026-12-02T16:30:00Z" });
    await renderContract();

    expect(await screen.findByText("Contrato firmado")).toBeTruthy();
    expect(screen.getByText("Acta ACT-2026-0418C2E1")).toBeTruthy();
    expect(screen.getByText("Firmó que lo recibió el 2 de diciembre de 2026.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ver el acta" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Firmar que lo recibí" })).toBeNull();
  });

  it("says when it could not be signed", async () => {
    jest.mocked(signDocument).mockRejectedValue(new ApiError("network_error", 0));
    await renderContract();
    await fireEvent.press(await screen.findByRole("button", { name: "Firmar que lo recibí" }));
    await fireEvent.press(screen.getByRole("button", { name: "No puedo trazar" }));
    await fireEvent.press(screen.getByRole("button", { name: "Firmar con mi llave" }));

    expect(await screen.findByRole("alert")).toBeTruthy();
  });

  it("says the contract is being prepared when there is nothing to sign yet", async () => {
    jest.mocked(fetchOnboarding).mockResolvedValue({ ...ONBOARDING, contractSheet: { printable: false, kind: "indefinite", acknowledged: false, sign: null } });
    await renderContract();

    expect(await screen.findByText("Recursos Humanos está preparando su contrato. Le avisamos cuando pueda leerlo.")).toBeTruthy();
    expect(readSign).not.toHaveBeenCalled();
  });
});
