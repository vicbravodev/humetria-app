import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";

import { CaptureFlow } from "../../../components/expenses/capture-flow";
import { pickFile, pickFromPhotos } from "../../../components/expenses/receipt-picker";
import { keepExpense, useExpenseQueue } from "../../../hooks/use-expense-queue";
import { ApiError } from "../../../lib/api";
import { replaceLineReceipt } from "../../../lib/expense-advances";
import { attachPendingReceipt, readInvoice } from "../../../lib/expense-drafts";
import type { PickedReceipt } from "../../../lib/expenses";
import { keptAs, newEntry } from "../../../lib/expenses-offline/entry";
import { confirmLocally } from "../../../lib/proof";
import { DETAIL, DRAFTS, EXPENSES } from "../../support/expenses";

jest.mock("expo-crypto", () => ({ randomUUID: () => "9F1C2B3A-0000-4000-8000-00000000AAAA" }));
jest.mock("../../../lib/proof", () => ({ confirmLocally: jest.fn() }));
jest.mock("../../../hooks/use-expense-queue", () => ({
  ...jest.requireActual<typeof import("../../../hooks/use-expense-queue")>("../../../hooks/use-expense-queue"),
  keepExpense: jest.fn(),
}));
jest.mock("../../../lib/expense-drafts", () => ({
  ...jest.requireActual<typeof import("../../../lib/expense-drafts")>("../../../lib/expense-drafts"),
  readInvoice: jest.fn(),
  attachPendingReceipt: jest.fn(),
}));
jest.mock("../../../lib/expense-advances", () => ({
  ...jest.requireActual<typeof import("../../../lib/expense-advances")>("../../../lib/expense-advances"),
  replaceLineReceipt: jest.fn(),
}));
jest.mock("../../../components/expenses/receipt-picker", () => ({
  ...jest.requireActual<typeof import("../../../components/expenses/receipt-picker")>("../../../components/expenses/receipt-picker"),
  pickFromPhotos: jest.fn(),
  pickFile: jest.fn(),
}));
interface CameraProps {
  aim: string;
  onTaken: (uri: string, size: { width: number; height: number }) => void;
  onCancel: () => void;
  extras?: ReactNode;
}
jest.mock("../../../components/camera/document-camera", () => {
  const { Pressable, Text, View } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    DocumentCamera: ({ aim, onTaken, onCancel, extras }: CameraProps) => (
      <View>
        <Text>{aim}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Tomar foto" onPress={() => {
          onTaken("file:///cache/shot.jpg", { width: 1000, height: 1000 });
        }} />
        {extras}
        <Pressable accessibilityRole="button" accessibilityLabel="Cancelar la cámara" onPress={onCancel} />
      </View>
    ),
  };
});
jest.mock("@expo/ui/swift-ui", () => ({ Host: () => null, DatePicker: () => null }));
jest.mock("@expo/ui/swift-ui/modifiers", () => ({ datePickerStyle: jest.fn(), labelsHidden: jest.fn(), environment: jest.fn() }));
jest.mock("@expo/ui/jetpack-compose", () => ({ Host: () => null, DatePickerDialog: () => null }));

const SESSION = { slug: "alba", name: "Ximena Chávez", token: "s-1" };
const DATA = { ...EXPENSES, offline: false };
const PHOTO: PickedReceipt = { uri: "file:///cache/fotos.jpg", name: "comprobante.jpg", kind: "photo", size: 1000, pixels: 1000, mimeType: "image/jpeg" };
const XML: PickedReceipt = { uri: "file:///cache/factura.xml", name: "FAC-1.xml", kind: "xml", size: 2048, pixels: null, mimeType: "text/xml" };
const HEAVY: PickedReceipt = { ...PHOTO, size: 9000 * 1024 };
const [KEPT] = DRAFTS;
if (KEPT === undefined) throw new Error("no draft");
const onDone = jest.fn();
const onAttached = jest.fn();

async function open(attach: string | null = null, data = DATA, start: "photos" | "xml" | null = null) {
  await render(<CaptureFlow session={SESSION} company="Alba del Bajío" timezone="America/Mexico_City" expenses={data} attach={attach} start={start} onDone={onDone} onAttached={onAttached} />);
}

beforeEach(() => {
  jest.clearAllMocks();
  useExpenseQueue.setState({ entries: [] });
  jest.mocked(confirmLocally).mockResolvedValue(true);
});

describe("CaptureFlow", () => {
  // Staging test of Dec 13: the camera opened with every option over it. Now it asks first, and opens only what it takes.
  it("asks first which receipt it has: the SAT invoice, a photo of the ticket, or none for now", async () => {
    await open();

    expect(screen.getByText("¿Qué comprobante tiene?")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Factura del SAT" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Foto del ticket" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sin comprobante por ahora" })).toBeTruthy();
    expect(screen.queryByText("Comprobante del gasto. Que se lean el total y la fecha.")).toBeNull();
    expect(screen.queryByText("Nuevo gasto")).toBeNull();
  });

  it("opens the camera for the photo of the ticket, with only «Elegir de Fotos» beside it", async () => {
    await open();

    await fireEvent.press(screen.getByRole("button", { name: "Foto del ticket" }));

    expect(screen.getByText("Comprobante del gasto. Que se lean el total y la fecha.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Elegir de Fotos" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Factura XML" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Agregar comprobante después" })).toBeNull();
  });

  it("goes back to the question when the camera or the files are cancelled, and closes from the question", async () => {
    jest.mocked(pickFile).mockResolvedValue(null);
    await open();

    await fireEvent.press(screen.getByRole("button", { name: "Foto del ticket" }));
    await fireEvent.press(screen.getByRole("button", { name: "Cancelar la cámara" }));
    expect(screen.getByText("¿Qué comprobante tiene?")).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Factura del SAT" }));
    await waitFor(() => {
      expect(pickFile).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByText("¿Qué comprobante tiene?")).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole("button", { name: "Cancelar" }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("goes from the photo to the sheet, with when it was taken", async () => {
    await open();

    await fireEvent.press(screen.getByRole("button", { name: "Foto del ticket" }));
    await fireEvent.press(screen.getByRole("button", { name: "Tomar foto" }));

    expect(screen.getByText("Nuevo gasto")).toBeTruthy();
    expect(screen.getByText("Foto del ticket")).toBeTruthy();
    expect(screen.getByText(/^Tomada hoy a las \d{1,2}:\d{2}$/)).toBeTruthy();
  });

  it("goes to the sheet without a receipt", async () => {
    await open();

    await fireEvent.press(screen.getByRole("button", { name: "Sin comprobante por ahora" }));

    expect(screen.getByText("Sin comprobante")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Guardar sin comprobante" })).toBeTruthy();
  });

  it("says a file that weighs too much and keeps it out", async () => {
    jest.mocked(pickFromPhotos).mockResolvedValue(HEAVY);
    await open();

    await fireEvent.press(screen.getByRole("button", { name: "Foto del ticket" }));
    await fireEvent.press(screen.getByRole("button", { name: "Elegir de Fotos" }));

    expect(await screen.findByText(/La foto debe pesar menos de/)).toBeTruthy();
    expect(screen.queryByText("Nuevo gasto")).toBeNull();
  });

  it("says on the question when the invoice picked is not a file it takes", async () => {
    jest.mocked(pickFile).mockResolvedValue("unknown");
    await open();

    await fireEvent.press(screen.getByRole("button", { name: "Factura del SAT" }));

    expect(await screen.findByText("Elija una foto JPG o PNG, un PDF o el XML de su factura.")).toBeTruthy();
    expect(screen.getByText("¿Qué comprobante tiene?")).toBeTruthy();
  });

  it("reads the XML with signal and fills the sheet", async () => {
    jest.mocked(pickFile).mockResolvedValue(XML);
    jest.mocked(readInvoice).mockResolvedValue({ kind: "read", invoice: { issuer: "Gasolinera Los Altos", issuedOn: "2026-10-30", total: "1100.00", categoryId: "c-food", forCompany: true } });
    await open();

    await fireEvent.press(screen.getByRole("button", { name: "Factura del SAT" }));

    expect(await screen.findByText("Leído de su factura")).toBeTruthy();
    expect(screen.getByLabelText("¿Cuánto pide?").props.value).toBe("1100.00");
  });

  it("adds the invoice's PDF from the files, and says when what was picked is not one", async () => {
    jest.mocked(pickFile).mockResolvedValueOnce(XML).mockResolvedValueOnce(PHOTO).mockResolvedValueOnce({ ...PHOTO, uri: "file:///cache/f.pdf", name: "FAC-1.pdf", kind: "pdf" });
    await open(null, { ...DATA, offline: true });
    await fireEvent.press(screen.getByRole("button", { name: "Factura del SAT" }));

    await fireEvent.press(await screen.findByRole("button", { name: "Agregar el PDF de la factura" }));
    expect(await screen.findByText("Elija el PDF de su factura.")).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Agregar el PDF de la factura" }));
    expect(await screen.findByText("FAC-1.pdf")).toBeTruthy();
    expect(screen.queryByText("Elija el PDF de su factura.")).toBeNull();
  });

  it("asks the amount and the day for the XML without signal", async () => {
    jest.mocked(pickFile).mockResolvedValue(XML);
    await open(null, { ...DATA, offline: true });

    await fireEvent.press(screen.getByRole("button", { name: "Factura del SAT" }));

    expect(await screen.findByText("¿Qué día?")).toBeTruthy();
    expect(screen.getByLabelText("¿Cuánto pagó?")).toBeTruthy();
    expect(readInvoice).not.toHaveBeenCalled();
  });

  it("takes «Hoy» from the phone's clock where the company is when the copy without signal was read days ago", async () => {
    jest.useFakeTimers({ now: new Date("2026-11-06T05:00:00Z"), advanceTimers: true });
    jest.mocked(keepExpense).mockResolvedValue(jest.requireActual<typeof import("../../../lib/expenses-offline/entry")>("../../../lib/expenses-offline/entry").newEntry({ id: "x", owner: "k", createdAt: 1, target: { kind: "pending" }, fields: { amount: "450.00", categoryId: "c-food", spentOn: "2026-11-05", description: "", overrunReason: "" }, files: { invoice: null, receipt: null } }));
    try {
      await open(null, { ...DATA, offline: true });
      await fireEvent.press(screen.getByRole("button", { name: "Sin comprobante por ahora" }));
      await fireEvent.press(screen.getByRole("radio", { name: "Alimentos" }));
      await fireEvent.changeText(screen.getByLabelText("¿Cuánto pagó?"), "450");
      await fireEvent.press(screen.getByRole("button", { name: "Guardar sin comprobante" }));

      await waitFor(() => {
        expect(keepExpense).toHaveBeenCalled();
      });
      expect(jest.mocked(keepExpense).mock.calls[0]?.[1].fields.spentOn).toBe("2026-11-05");
    } finally {
      jest.useRealTimers();
    }
  });

  it("goes back to the question from the sheet, with only the receipts, and keeps what was written", async () => {
    await open();
    await fireEvent.press(screen.getByRole("button", { name: "Sin comprobante por ahora" }));
    await fireEvent.changeText(screen.getByLabelText("¿Cuánto pagó?"), "450");

    await fireEvent.press(screen.getByRole("button", { name: "Agregar el comprobante" }));
    expect(screen.getByText("¿Qué comprobante tiene?")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Sin comprobante por ahora" })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Foto del ticket" }));
    await fireEvent.press(screen.getByRole("button", { name: "Tomar foto" }));

    expect(screen.getByText("Foto del ticket")).toBeTruthy();
    expect(screen.getByLabelText("¿Cuánto pagó?").props.value).toBe("450");
  });

  it("goes back to the sheet when the question is closed from it", async () => {
    await open();
    await fireEvent.press(screen.getByRole("button", { name: "Sin comprobante por ahora" }));
    await fireEvent.changeText(screen.getByLabelText("¿Cuánto pagó?"), "450");
    await fireEvent.press(screen.getByRole("button", { name: "Agregar el comprobante" }));

    await fireEvent.press(screen.getByRole("button", { name: "Cancelar" }));

    expect(onDone).not.toHaveBeenCalled();
    expect(screen.getByLabelText("¿Cuánto pagó?").props.value).toBe("450");
  });

  it("closes when the question is closed, and when it is saved", async () => {
    jest.mocked(keepExpense).mockResolvedValue(jest.requireActual<typeof import("../../../lib/expenses-offline/entry")>("../../../lib/expenses-offline/entry").newEntry({ id: "x", owner: "k", createdAt: 1, target: { kind: "pending" }, fields: { amount: "450.00", categoryId: "c-food", spentOn: "2026-11-02", description: "", overrunReason: "" }, files: { invoice: null, receipt: null } }));
    await open();
    await fireEvent.press(screen.getByRole("button", { name: "Cancelar" }));
    expect(onDone).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByRole("button", { name: "Sin comprobante por ahora" }));
    await fireEvent.press(screen.getByRole("radio", { name: "Alimentos" }));
    await fireEvent.changeText(screen.getByLabelText("¿Cuánto pagó?"), "450");
    await fireEvent.press(screen.getByRole("button", { name: "Guardar sin comprobante" }));

    await waitFor(() => {
      expect(onDone).toHaveBeenCalledTimes(2);
    });
  });

  it("starts from Fotos when the list's menu said so, and closes if nothing is chosen", async () => {
    jest.mocked(pickFromPhotos).mockResolvedValueOnce(PHOTO).mockResolvedValueOnce(null);
    await open(null, DATA, "photos");

    expect(await screen.findByText("Elegida de Fotos")).toBeTruthy();
    expect(screen.getByText("Nuevo gasto")).toBeTruthy();

    await open(null, DATA, "photos");
    await waitFor(() => {
      expect(onDone).toHaveBeenCalled();
    });
  });

  it("starts from the invoice's XML when the list's menu said so", async () => {
    jest.mocked(pickFile).mockResolvedValue(XML);
    await open(null, { ...DATA, offline: true }, "xml");

    expect(await screen.findByText("Factura XML")).toBeTruthy();
    expect(pickFile).toHaveBeenCalledTimes(1);
  });

  describe("correcting one on the phone the server did not take", () => {
    const KEPT_ENTRY = keptAs(newEntry({
      id: "e-1", owner: "k", createdAt: 1, target: { kind: "pending" },
      fields: { amount: "120.00", categoryId: "c-food", spentOn: "2026-11-02", description: "", overrunReason: "" },
      files: { invoice: null, receipt: { path: "file:///docs/e-1/receipt-comprobante.jpg", name: "comprobante.jpg", kind: "photo" } },
    }), "Esa categoría ya no está disponible. Elija otra.");

    async function edit(id: string) {
      useExpenseQueue.setState({ entries: [KEPT_ENTRY] });
      await render(<CaptureFlow session={SESSION} company="Alba del Bajío" timezone="America/Mexico_City" expenses={DATA} attach={null} edit={id} onDone={onDone} onAttached={onAttached} />);
    }

    it("opens its sheet with what it has, without the camera", async () => {
      await edit("e-1");

      expect(screen.getByText("Un gasto")).toBeTruthy();
      expect(screen.getByLabelText("¿Cuánto pagó?").props.value).toBe("120.00");
      expect(screen.getByText("Foto del ticket")).toBeTruthy();
      expect(screen.queryByText("Comprobante del gasto. Que se lean el total y la fecha.")).toBeNull();
    });

    it("asks again which receipt to change it for", async () => {
      await edit("e-1");

      await fireEvent.press(screen.getByRole("button", { name: "Cambiar el comprobante" }));
      expect(screen.getByText("¿Qué comprobante tiene?")).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Foto del ticket" }));

      expect(screen.getByText("Comprobante del gasto. Que se lean el total y la fecha.")).toBeTruthy();
    });

    it("says when it is no longer on the phone", async () => {
      await edit("gone");

      expect(screen.getByText("Este gasto ya no está en el teléfono.")).toBeTruthy();
    });
  });

  describe("changing the receipt of a line already sent", () => {
    const OVERRUN = "Este gasto pasa de lo que permite su política. Cuéntenos por qué se pasó.";
    const [SENT_LINE] = DETAIL.lines;
    if (SENT_LINE === undefined) throw new Error("no line");

    async function replace() {
      jest.mocked(pickFromPhotos).mockResolvedValue(PHOTO);
      await render(<CaptureFlow session={SESSION} company="Alba del Bajío" timezone="America/Mexico_City" expenses={DATA} attach="l-1" request="r-1" onDone={onDone} onAttached={onAttached} />);
      await fireEvent.press(screen.getByRole("button", { name: "Foto del ticket" }));
      await fireEvent.press(screen.getByRole("button", { name: "Elegir de Fotos" }));
    }

    it("asks why it went past the policy when the server does, and sends it again with the same files", async () => {
      jest.mocked(replaceLineReceipt).mockResolvedValueOnce({ kind: "refused", fields: { overrun_reason: OVERRUN } }).mockResolvedValueOnce({ kind: "saved", line: SENT_LINE });
      await replace();

      expect(await screen.findByText(OVERRUN)).toBeTruthy();
      expect(screen.getByRole("button", { name: "Cambiar comprobante" }).props.accessibilityState).toMatchObject({ disabled: true });
      await fireEvent.changeText(screen.getByLabelText("¿Por qué se pasó?"), "Fuimos cinco personas");
      await fireEvent.press(screen.getByRole("button", { name: "Cambiar comprobante" }));

      await waitFor(() => {
        expect(onAttached).toHaveBeenCalled();
      });
      expect(replaceLineReceipt).toHaveBeenNthCalledWith(1, SESSION, "r-1", "l-1", { invoice: null, receipt: PHOTO }, expect.any(Function));
      expect(replaceLineReceipt).toHaveBeenNthCalledWith(2, SESSION, "r-1", "l-1", { invoice: null, receipt: PHOTO, overrunReason: "Fuimos cinco personas" }, expect.any(Function));
    });

    it("says what the server refused the second time, and closes when cancelled", async () => {
      jest.mocked(replaceLineReceipt).mockResolvedValueOnce({ kind: "refused", fields: { overrun_reason: OVERRUN } }).mockResolvedValueOnce({ kind: "refused", fields: { receipt: "Este comprobante ya está en otro gasto." } });
      await replace();
      await fireEvent.changeText(await screen.findByLabelText("¿Por qué se pasó?"), "Fuimos cinco personas");
      await fireEvent.press(screen.getByRole("button", { name: "Cambiar comprobante" }));

      expect(await screen.findByText("Este comprobante ya está en otro gasto.")).toBeTruthy();
      expect(onAttached).not.toHaveBeenCalled();
      await fireEvent.press(screen.getByRole("button", { name: "Cancelar" }));
      expect(onDone).toHaveBeenCalled();
    });

    it("does not ask why when the server refuses anything else", async () => {
      jest.mocked(replaceLineReceipt).mockResolvedValue({ kind: "refused", fields: { receipt: "Este comprobante ya está en otro gasto." } });
      await replace();

      expect(await screen.findByText("Este comprobante ya está en otro gasto.")).toBeTruthy();
      expect(screen.queryByLabelText("¿Por qué se pasó?")).toBeNull();
    });
  });

  describe("adding the receipt to an expense kept", () => {
    it("asks only for the invoice or the photo, and adds it without asking for the face again", async () => {
      jest.mocked(pickFromPhotos).mockResolvedValue(PHOTO);
      jest.mocked(attachPendingReceipt).mockResolvedValue({ kind: "saved", pending: { ...KEPT, id: "d-1" } });
      await open("d-1");

      expect(screen.getByText("¿Qué comprobante tiene?")).toBeTruthy();
      expect(screen.getByRole("button", { name: "Factura del SAT" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Sin comprobante por ahora" })).toBeNull();
      await fireEvent.press(screen.getByRole("button", { name: "Foto del ticket" }));
      await fireEvent.press(screen.getByRole("button", { name: "Elegir de Fotos" }));

      await waitFor(() => {
        expect(onAttached).toHaveBeenCalled();
      });
      expect(attachPendingReceipt).toHaveBeenCalledWith(SESSION, "d-1", { invoice: null, receipt: PHOTO });
      expect(confirmLocally).not.toHaveBeenCalled();
    });

    it("sends the XML as the invoice", async () => {
      jest.mocked(pickFile).mockResolvedValue(XML);
      jest.mocked(attachPendingReceipt).mockResolvedValue({ kind: "saved", pending: { ...KEPT, id: "d-1" } });
      await open("d-1");

      await fireEvent.press(screen.getByRole("button", { name: "Factura del SAT" }));

      await waitFor(() => {
        expect(attachPendingReceipt).toHaveBeenCalledWith(SESSION, "d-1", { invoice: XML, receipt: null });
      });
    });

    it("stays quiet when the face is cancelled, and says what the server refused", async () => {
      jest.mocked(pickFromPhotos).mockResolvedValue(PHOTO);
      jest.mocked(attachPendingReceipt).mockRejectedValueOnce(new ApiError("cancelled", 0)).mockResolvedValueOnce({ kind: "refused", fields: { receipt: "La foto no se puede leer." } });
      await open("d-1");
      await fireEvent.press(screen.getByRole("button", { name: "Foto del ticket" }));

      await fireEvent.press(screen.getByRole("button", { name: "Elegir de Fotos" }));
      await waitFor(() => {
        expect(attachPendingReceipt).toHaveBeenCalledTimes(1);
      });
      expect(onAttached).not.toHaveBeenCalled();
      expect(screen.getByRole("button", { name: "Elegir de Fotos" })).toBeTruthy();

      await fireEvent.press(screen.getByRole("button", { name: "Elegir de Fotos" }));
      expect(await screen.findByText("La foto no se puede leer.")).toBeTruthy();
      expect(onAttached).not.toHaveBeenCalled();
    });

    it("says it needs signal when there is none", async () => {
      await open("d-1", { ...DATA, offline: true });

      expect(screen.getByText("Para agregar el comprobante hace falta señal. Inténtelo cuando vuelva.")).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Foto del ticket" })).toBeNull();
      await fireEvent.press(screen.getByRole("button", { name: "Cancelar" }));
      expect(onDone).toHaveBeenCalled();
    });
  });
});
