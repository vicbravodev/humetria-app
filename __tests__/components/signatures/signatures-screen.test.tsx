import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import SignaturesScreen from "../../../components/signatures/signatures-screen";
import { useSession } from "../../../hooks/use-session";
import { fetchActas, fetchCorrections, fetchSignedMarks, type Acta } from "../../../lib/signatures";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock("expo-router", () => ({ router: { back: jest.fn(), push: jest.fn() } }));
jest.mock("../../../lib/signatures", () => ({
  ...jest.requireActual<typeof import("../../../lib/signatures")>("../../../lib/signatures"),
  fetchActas: jest.fn(),
  fetchSignedMarks: jest.fn(),
  fetchCorrections: jest.fn(),
}));

const SESSION = { slug: "alba", name: "Ximena", token: "s-1" };

const ACTA: Acta = {
  id: "a-1",
  kind: "attendance.agreement",
  kindLabel: "Acuerdo de registro de jornada",
  title: "Acuerdo para marcar",
  folio: "ACT-2026-7F3K92QD",
  signedAt: "2026-12-07T15:01:00Z",
  method: "app_key",
  traced: true,
  verificationCode: "K7Q2-M9XD",
};

async function renderSignatures() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <SignaturesScreen />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  useSession.setState({ session: SESSION });
  jest.mocked(fetchActas).mockResolvedValue({ items: [ACTA], nextPage: null });
  jest.mocked(fetchCorrections).mockResolvedValue({ items: [{ id: "c-1", type: "end", day: "2026-11-30", status: "pending", requestedAt: "2026-12-07T20:00:00Z" }], nextPage: null });
  jest.mocked(fetchSignedMarks).mockResolvedValue({
    items: [{ id: "m-1", type: "break_end", day: "2026-12-05", time: "15:02", at: "2026-12-05T21:02:00Z", method: "offline_qr", review: "verified" }],
    nextPage: null,
  });
});

describe("Mis firmas", () => {
  it("lists the actas and the corrections, the newest first, and opens an acta", async () => {
    await renderSignatures();

    expect(screen.getByText("Lo que firmó con la llave de este teléfono.")).toBeTruthy();
    expect(await screen.findByText("Acuerdo para marcar")).toBeTruthy();
    expect(screen.getByText("Acuerdo · 7 dic")).toBeTruthy();
    expect(screen.getByText("Corrección del lunes 30")).toBeTruthy();
    expect(screen.getByText(/^Corrección · pedida el /)).toBeTruthy();
    expect(screen.getByText("En revisión")).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: /Acuerdo para marcar/ }));
    expect(router.push).toHaveBeenCalledWith({ pathname: "/signatures/[id]", params: {
      id: "a-1", title: "Acuerdo para marcar", folio: "ACT-2026-7F3K92QD", signedAt: "2026-12-07T15:01:00Z", method: "app_key", traced: "1", verificationCode: "K7Q2-M9XD",
    } });
  });

  it("names a week's answer by its days", async () => {
    jest.mocked(fetchActas).mockResolvedValue({ items: [{ ...ACTA, kind: "attendance.week", title: "Confirmación de la semana del 2026-11-30" }], nextPage: null });
    await renderSignatures();

    await fireEvent.press(await screen.findByRole("button", { name: /Confirmación de la semana del 30 nov al 6 dic/ }));
    expect(router.push).toHaveBeenCalledWith({ pathname: "/signatures/[id]", params: {
      id: "a-1", title: "Confirmación de la semana del 30 nov al 6 dic", folio: "ACT-2026-7F3K92QD", signedAt: "2026-12-07T15:01:00Z", method: "app_key", traced: "1", verificationCode: "K7Q2-M9XD",
    } });
  });

  it("lists the signed marks by day in their tab", async () => {
    await renderSignatures();

    await fireEvent.press(await screen.findByRole("tab", { name: "Marcas" }));

    expect(await screen.findByText("Regreso de comer")).toBeTruthy();
    expect(screen.getByText(/15:02 · sin internet · verificada$/)).toBeTruthy();
    expect(screen.getByText("15:02")).toBeTruthy();
  });

  it("loads the next page when there is one", async () => {
    jest.mocked(fetchActas).mockResolvedValueOnce({ items: [ACTA], nextPage: 2 }).mockResolvedValueOnce({ items: [{ ...ACTA, id: "a-2", title: "Acuse de su contrato", signedAt: "2026-11-02T15:00:00Z" }], nextPage: null });
    await renderSignatures();

    await fireEvent.press(await screen.findByRole("button", { name: "Ver más" }));

    expect(await screen.findByText("Acuse de su contrato")).toBeTruthy();
    expect(fetchActas).toHaveBeenLastCalledWith(SESSION, 2);
  });

  it("says when nothing was signed yet", async () => {
    jest.mocked(fetchActas).mockResolvedValue({ items: [], nextPage: null });
    jest.mocked(fetchCorrections).mockResolvedValue({ items: [], nextPage: null });
    await renderSignatures();

    expect(await screen.findByText("Aún no ha firmado documentos con este teléfono.")).toBeTruthy();
  });
});
