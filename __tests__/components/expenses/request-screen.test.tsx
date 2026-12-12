import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { getDocumentAsync } from "expo-document-picker";
import { launchImageLibraryAsync } from "expo-image-picker";
import { router } from "expo-router";
import * as ReactNative from "react-native";
import { StyleSheet } from "react-native";

import RequestScreen from "../../../components/expenses/request-screen";
import { useSession } from "../../../hooks/use-session";
import { ApiError } from "../../../lib/api";
import { type BrandedPalette } from "../../../lib/brand";
import { fetchExpenses, submitReimbursement } from "../../../lib/expenses";
import { useTheme } from "../../../lib/tokens";
import { EXPENSES } from "../../support/expenses";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(() => Promise.resolve(null)),
  setItemAsync: jest.fn(() => Promise.resolve()),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock("expo-router", () => ({ router: { back: jest.fn(), replace: jest.fn(), push: jest.fn() } }));
jest.mock("expo-image-picker", () => ({
  launchImageLibraryAsync: jest.fn(),
  UIImagePickerPreferredAssetRepresentationMode: { Automatic: "automatic", Compatible: "compatible", Current: "current" },
}));
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
jest.mock("../../../lib/expenses", () => ({
  ...jest.requireActual<typeof import("../../../lib/expenses")>("../../../lib/expenses"),
  fetchExpenses: jest.fn(),
  submitReimbursement: jest.fn(),
}));
jest.mock("../../../components/camera/document-camera", () => {
  const { Pressable, Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    DocumentCamera: ({ reason, onTaken }: { reason: string; onTaken: (uri: string, size: { width: number; height: number }) => void }) => (
      <Pressable accessibilityRole="button" accessibilityHint={reason} onPress={() => {
        onTaken("file:///cache/photo-1.jpg", { width: 3024, height: 4032 });
      }}>
        <Text>Disparar</Text>
      </Pressable>
    ),
  };
});

const SESSION = { slug: "alba", name: "Ximena Chávez", token: "s-1" };
const CAMERA_PHOTO = { uri: "file:///cache/photo-1.jpg", name: "comprobante.jpg", kind: "photo", size: null, pixels: 3024 * 4032, mimeType: "image/jpeg" };

async function renderRequest() {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  await render(
    <QueryClientProvider client={client}>
      <RequestScreen />
    </QueryClientProvider>,
  );
}

async function openLine() {
  await fireEvent.press(await screen.findByRole("button", { name: "Agregar gasto" }));
}

/** A line of food with a photo of its ticket, saved. */
async function addFood(amount = "350") {
  await openLine();
  await fireEvent.press(screen.getByRole("radio", { name: "Alimentos" }));
  await fireEvent.changeText(screen.getByLabelText("Monto en pesos"), amount);
  await fireEvent.press(screen.getByRole("button", { name: "Tomar foto" }));
  await fireEvent.press(screen.getByText("Disparar"));
  await fireEvent.press(screen.getByRole("button", { name: "Guardar gasto" }));
}

beforeEach(() => {
  jest.clearAllMocks();
  useSession.setState({ session: SESSION });
  jest.mocked(fetchExpenses).mockResolvedValue(EXPENSES);
  jest.mocked(submitReimbursement).mockResolvedValue({ kind: "sent", id: "r-9" });
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("Pedir reembolso", () => {
  it("sends the reason and a line with the photo of its ticket, then shows the request", async () => {
    await renderRequest();
    await fireEvent.changeText(await screen.findByLabelText("Motivo"), "Visita a la planta de Monterrey");
    await openLine();
    await fireEvent.press(screen.getByRole("radio", { name: "Alimentos" }));
    await fireEvent.changeText(screen.getByLabelText("Monto en pesos"), "350");
    await fireEvent.changeText(screen.getByLabelText("Descripción (opcional)"), "Comida con el proveedor");
    await fireEvent.press(screen.getByRole("button", { name: "Tomar foto" }));
    expect(screen.getByRole("button", { name: "Disparar" }).props.accessibilityHint).toBe("Para fotografiar el comprobante de su gasto. Solo usa la cámara mientras toma la foto.");
    await fireEvent.press(screen.getByText("Disparar"));
    expect(screen.getByText("Foto del comprobante")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Guardar gasto" }));

    expect(screen.getByText("Alimentos · $350.00")).toBeTruthy();
    expect(screen.getByText("2 de noviembre de 2026 · Foto")).toBeTruthy();
    expect(screen.getByText("Total: $350.00")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Enviar solicitud" }));

    expect(submitReimbursement).toHaveBeenCalledTimes(1);
    const [session, draft] = jest.mocked(submitReimbursement).mock.calls[0] ?? [];
    expect(session).toBe(SESSION);
    expect(draft?.reason).toBe("Visita a la planta de Monterrey");
    expect(draft?.projectId).toBeNull();
    expect(draft?.lines.map((line) => typeof line.key)).toEqual(["string"]);
    expect(draft?.lines.map((line) => ({ ...line, key: "" }))).toEqual([
      { key: "", categoryId: "c-food", amount: "350", spentOn: "2026-11-02", description: "Comida con el proveedor", overrunReason: "", receipt: CAMERA_PHOTO, invoice: null },
    ]);
    expect(router.replace).toHaveBeenCalledWith({ pathname: "/expenses/[id]", params: { id: "r-9", sent: "1" } });
  });

  it("takes a photo from Fotos as JPEG on iPhone, never HEIC", async () => {
    jest.mocked(launchImageLibraryAsync).mockResolvedValue({
      canceled: false,
      assets: [{ uri: "file:///photos/ticket.jpg", width: 1200, height: 1600, fileSize: 400_000, mimeType: "image/jpeg", fileName: "IMG_0042.HEIC" }],
    });
    await renderRequest();
    await openLine();

    await fireEvent.press(screen.getByRole("button", { name: "Elegir de Fotos" }));

    expect(launchImageLibraryAsync).toHaveBeenCalledWith({ mediaTypes: ["images"], quality: 0.7, preferredAssetRepresentationMode: "compatible" });
    expect(screen.getByText("Foto del comprobante")).toBeTruthy();
  });

  it("refuses a photo of more than 25 megapixels from Fotos, and suggests the camera", async () => {
    jest.mocked(launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [{ uri: "file:///photos/big.jpg", width: 8064, height: 6048, fileSize: 6_000_000, mimeType: "image/jpeg" }] });
    await renderRequest();
    await openLine();

    await fireEvent.press(screen.getByRole("button", { name: "Elegir de Fotos" }));

    expect(screen.getByText("Esta foto es demasiado grande (más de 25 megapíxeles). Tome la foto con la cámara de la app.")).toBeTruthy();
    expect(screen.queryByText("Foto del comprobante")).toBeNull();
  });

  it("takes the XML of an invoice, in any case, and its PDF, and leaves the category to the invoice", async () => {
    jest.mocked(getDocumentAsync)
      .mockResolvedValueOnce({ canceled: false, assets: [{ uri: "file:///cache/FACTURA.XML", name: "FACTURA.XML", size: 8_000, mimeType: "text/xml", lastModified: 0 }] })
      .mockResolvedValueOnce({ canceled: false, assets: [{ uri: "file:///cache/factura.pdf", name: "factura.pdf", size: 90_000, mimeType: "application/pdf", lastModified: 0 }] });
    await renderRequest();
    await fireEvent.changeText(await screen.findByLabelText("Motivo"), "Hotel en Monterrey");
    await openLine();
    await fireEvent.changeText(screen.getByLabelText("Monto en pesos"), "1,200.50");

    await fireEvent.press(screen.getByRole("button", { name: "Elegir archivo (XML o PDF)" }));
    expect(getDocumentAsync).toHaveBeenCalledWith({ type: "*/*", copyToCacheDirectory: true });
    expect(screen.getByText("Factura XML: FACTURA.XML")).toBeTruthy();
    expect(screen.getByText("Con factura puede dejarla sin elegir: se toma de la factura.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Agregar el PDF de la factura" }));
    expect(screen.getByText("PDF: factura.pdf")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Guardar gasto" }));
    expect(screen.getByText("Categoría de la factura · $1,200.50")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Enviar solicitud" }));

    const [, draft] = jest.mocked(submitReimbursement).mock.calls[0] ?? [];
    expect(draft?.lines[0]).toMatchObject({
      categoryId: null,
      invoice: { uri: "file:///cache/FACTURA.XML", kind: "xml", size: 8_000 },
      receipt: { uri: "file:///cache/factura.pdf", kind: "pdf", size: 90_000 },
    });
  });

  it("refuses a file that is no receipt, and a PDF past its weight", async () => {
    jest.mocked(getDocumentAsync)
      .mockResolvedValueOnce({ canceled: false, assets: [{ uri: "file:///cache/notas.docx", name: "notas.docx", size: 8_000, lastModified: 0 }] })
      .mockResolvedValueOnce({ canceled: false, assets: [{ uri: "file:///cache/grande.pdf", name: "grande.pdf", size: 30 * 1024 * 1024, lastModified: 0 }] });
    await renderRequest();
    await openLine();

    await fireEvent.press(screen.getByRole("button", { name: "Elegir archivo (XML o PDF)" }));
    expect(screen.getByText("Elija una foto JPG o PNG, un PDF o el XML de su factura.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Elegir archivo (XML o PDF)" }));
    expect(screen.getByText("El PDF debe pesar menos de 20 MB.")).toBeTruthy();
    expect(screen.queryByText("PDF: grande.pdf")).toBeNull();
  });

  it("says what a line is missing before saving it", async () => {
    await renderRequest();
    await openLine();

    await fireEvent.press(screen.getByRole("button", { name: "Guardar gasto" }));

    expect(screen.getByText("Elija la categoría de este concepto.")).toBeTruthy();
    expect(screen.getByText("Escriba un monto mayor a cero, en pesos, como 1500.50.")).toBeTruthy();
    expect(screen.getByText("Cada gasto necesita su comprobante.")).toBeTruthy();
  });

  it("asks why a line passes the policy, with the cap of its category", async () => {
    await renderRequest();
    await openLine();
    await fireEvent.press(screen.getByRole("radio", { name: "Hospedaje" }));
    await fireEvent.changeText(screen.getByLabelText("Monto en pesos"), "3000");
    await fireEvent.press(screen.getByRole("button", { name: "Tomar foto" }));
    await fireEvent.press(screen.getByText("Disparar"));

    expect(screen.getByText("Su política acepta hasta $2,500.00 por gasto de Hospedaje. Puede enviarlo si nos dice por qué se pasó.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Guardar gasto" }));
    expect(screen.getByText("Este gasto pasa de lo que permite su política. Cuéntenos por qué se pasó.")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Por qué se pasó"), "No había otro hotel cerca");
    await fireEvent.press(screen.getByRole("button", { name: "Guardar gasto" }));

    expect(screen.getByText("Hospedaje · $3,000.00")).toBeTruthy();
  });

  it("picks the day of the expense, never after today", async () => {
    await renderRequest();
    await openLine();

    expect(screen.getByRole("button", { name: "Día siguiente" }).props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(screen.getByRole("button", { name: "Día anterior" }));

    expect(screen.getByText("1 de noviembre de 2026")).toBeTruthy();
  });

  it("edits and removes a line", async () => {
    await renderRequest();
    await addFood();

    await fireEvent.press(screen.getByRole("button", { name: "Gasto 1: Alimentos · $350.00, 2 de noviembre de 2026 · Foto" }));
    await fireEvent.changeText(screen.getByLabelText("Monto en pesos"), "420");
    await fireEvent.press(screen.getByRole("button", { name: "Guardar gasto" }));
    expect(screen.getByText("Alimentos · $420.00")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Quitar gasto 1" }));

    expect(screen.queryByText("Alimentos · $420.00")).toBeNull();
  });

  it("names a project when the person picks one", async () => {
    await renderRequest();
    await fireEvent.changeText(await screen.findByLabelText("Motivo"), "Visita a la planta");
    await fireEvent.press(screen.getByRole("radio", { name: "Planta norte" }));
    await addFood();

    await fireEvent.press(screen.getByRole("button", { name: "Enviar solicitud" }));

    expect(jest.mocked(submitReimbursement).mock.calls[0]?.[1].projectId).toBe("p-1");
  });

  it("says what the request is missing, without sending it", async () => {
    await renderRequest();

    await fireEvent.press(await screen.findByRole("button", { name: "Enviar solicitud" }));

    expect(screen.getByText("El campo motivo es obligatorio.")).toBeTruthy();
    expect(screen.getByText("Agregue al menos un gasto con su comprobante.")).toBeTruthy();
    expect(submitReimbursement).not.toHaveBeenCalled();
  });

  it("takes at most the lines of the limits", async () => {
    jest.mocked(fetchExpenses).mockResolvedValue({ ...EXPENSES, limits: { ...EXPENSES.limits, maxLines: 1 } });
    await renderRequest();
    await addFood();

    expect(screen.queryByRole("button", { name: "Agregar gasto" })).toBeNull();
    expect(screen.getByText("Una solicitud lleva a lo más 1 gasto. Para más, haga otra solicitud.")).toBeTruthy();
  });

  it("shows what the server refused under its line and its field", async () => {
    jest.mocked(submitReimbursement).mockResolvedValue({
      kind: "refused",
      fields: { "lines.0.amount": "Escriba un monto mayor a cero, en pesos, como 1500.50.", receipt_0: "El comprobante debe ser una foto JPG o PNG, o un PDF.", project_id: "Ese proyecto ya no está disponible. Elija otro." },
    });
    await renderRequest();
    await fireEvent.changeText(await screen.findByLabelText("Motivo"), "Visita a la planta");
    await addFood();

    await fireEvent.press(screen.getByRole("button", { name: "Enviar solicitud" }));

    expect(await screen.findByText("Escriba un monto mayor a cero, en pesos, como 1500.50.")).toBeTruthy();
    expect(screen.getByText("El comprobante debe ser una foto JPG o PNG, o un PDF.")).toBeTruthy();
    expect(screen.getByText("Ese proyecto ya no está disponible. Elija otro.")).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("says the request may have gone already when its receipt was used, and offers the list", async () => {
    jest.mocked(submitReimbursement).mockResolvedValue({ kind: "refused", fields: { receipt_0: "Este comprobante ya se presentó en otro gasto." } });
    await renderRequest();
    await fireEvent.changeText(await screen.findByLabelText("Motivo"), "Visita a la planta");
    await addFood();

    await fireEvent.press(screen.getByRole("button", { name: "Enviar solicitud" }));

    expect(await screen.findByText("Puede que esta solicitud ya se haya enviado: uno de sus comprobantes ya aparece en otro gasto. Revise sus solicitudes antes de enviarla de nuevo.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Ver mis solicitudes" }));
    expect(router.back).toHaveBeenCalled();
  });

  it("keeps everything written when there is no connection", async () => {
    jest.mocked(submitReimbursement).mockRejectedValue(new ApiError("network_error", 0));
    await renderRequest();
    await fireEvent.changeText(await screen.findByLabelText("Motivo"), "Visita a la planta");
    await addFood();

    await fireEvent.press(screen.getByRole("button", { name: "Enviar solicitud" }));

    await waitFor(() => {
      expect(screen.getByText("Revise su conexión e intente de nuevo.")).toBeTruthy();
    });
    expect(screen.getByLabelText("Motivo").props.value).toBe("Visita a la planta");
    expect(screen.getByText("Alimentos · $350.00")).toBeTruthy();
  });

  it("asks nothing new where the person's center does not take requests", async () => {
    jest.mocked(fetchExpenses).mockResolvedValue({ ...EXPENSES, canAsk: false });
    await renderRequest();

    expect(await screen.findByText("Pedir un reembolso nuevo no está disponible en su centro de trabajo.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Enviar solicitud" })).toBeNull();
  });
});

let theme: BrandedPalette | undefined;

function Palette() {
  theme = useTheme();
  return null;
}

function backgroundOf(testID: string): unknown {
  const flat: unknown = StyleSheet.flatten(screen.getByTestId(testID).props.style);
  return typeof flat === "object" && flat !== null && "backgroundColor" in flat ? flat.backgroundColor : undefined;
}

// The fields of «Sus datos» vanished on iPhone's Sheet (2026-12-11): a line and the day picker are filled like a field, a
// shade off the Sheet, on both platforms and in both looks.
describe.each(["light", "dark"] as const)("the lines in %s mode", (scheme) => {
  it.each(["ios", "android"] as const)("on %s stand out from the sheet they sit on", async (os) => {
    jest.replaceProperty(ReactNative.Platform, "OS", os);
    jest.spyOn(ReactNative, "useColorScheme").mockReturnValue(scheme);
    const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
    await render(
      <QueryClientProvider client={client}>
        <Palette />
        <RequestScreen />
      </QueryClientProvider>,
    );
    await addFood();
    if (theme === undefined) throw new Error("no palette");
    const sheet = os === "ios" ? theme.card : theme.page;

    expect(backgroundOf("expense-line-0")).toBe(theme.container);
    expect(backgroundOf("expense-line-0")).not.toBe(sheet);
    await fireEvent.press(screen.getByRole("button", { name: "Gasto 1: Alimentos · $350.00, 2 de noviembre de 2026 · Foto" }));
    expect(backgroundOf("expense-day")).toBe(theme.container);
    expect(backgroundOf("expense-day")).not.toBe(sheet);
  });
});
