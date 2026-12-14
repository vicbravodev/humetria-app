import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { DocumentCamera } from "../camera/document-camera";
import { CaptureSheet } from "./capture-sheet";
import { useExpenseQueue } from "../../hooks/use-expense-queue";
import { useExpenses } from "../../hooks/use-expenses";
import { useHome } from "../../hooks/use-home";
import { useSession } from "../../hooks/use-session";
import { NOT_A_FILE, pickFile, pickFromPhotos } from "./receipt-picker";
import { ApiError } from "../../lib/api";
import { Button } from "../../lib/components/Button";
import { Icon, ICONS } from "../../lib/components/Icon";
import { ListGroup, ListRow } from "../../lib/components/ListGroup";
import { LoadState } from "../../lib/components/LoadState";
import { Note } from "../../lib/components/Note";
import { ReasonField } from "../../lib/components/ReasonField";
import { Sheet } from "../../lib/components/Sheet";
import { offlineToday, stampParts } from "../../lib/day";
import { replaceLineReceipt } from "../../lib/expense-advances";
import { attachPendingReceipt, type ReceiptFiles } from "../../lib/expense-drafts";
import { fileProblem } from "../../lib/expense-form";
import type { Expenses, PickedReceipt } from "../../lib/expenses";
import type { QueuedExpense } from "../../lib/expenses-offline/entry";
import { errorMessage } from "../../lib/error-messages";
import { spacing, useTheme } from "../../lib/tokens";
import type { WorkerSession } from "../../types/worker";

interface CaptureFlowProps {
  session: WorkerSession;
  /** Whom the invoices are made out to: «Para Alba del Bajío». */
  company: string | null;
  /** Where the center is: «Tomada hoy a las 14:32». */
  timezone: string;
  expenses: Expenses & { offline: boolean };
  /** The id of an expense kept without its receipt: the flow only adds the receipt to it. */
  attach: string | null;
  /** The advance `attach` is an expense of: the receipt goes to it through the advance. */
  request?: string | null;
  /** «Elegir de Fotos» or «Subir factura XML» from the list's menu: that picker opens first; closed, nothing opens. */
  start?: "photos" | "xml" | null;
  /** «Agregar gasto» of an advance: the new expense goes to it, without asking. */
  advance?: string | null;
  /** «Corregir» one on the phone the server did not take: its sheet opens with what it has, without the camera. */
  edit?: string | null;
  onDone: () => void;
  /** The receipt went up with the expense kept (attach): the list reads again. */
  onAttached: () => void;
}

interface Files {
  receipt: PickedReceipt | null;
  invoice: PickedReceipt | null;
  note: string | null;
}

const AIM = "Comprobante del gasto. Que se lean el total y la fecha.";
const REASON = "Para fotografiar el comprobante de su gasto. Solo usa la cámara mientras toma la foto.";
const NOT_A_PDF = "Elija el PDF de su factura.";
const WHY_MAX = 500;

/** The files of one on the phone, as the sheet holds them: from the app's storage, where they were copied. */
function filesOfEntry(entry: QueuedExpense): Files {
  const { invoice, receipt } = entry.files;
  return {
    invoice: invoice === null ? null : { uri: invoice.path, name: invoice.name, kind: "xml", size: null, pixels: null, mimeType: null },
    receipt: receipt === null ? null : { uri: receipt.path, name: receipt.name, kind: receipt.kind, size: null, pixels: null, mimeType: null },
    note: null,
  };
}

/**
 * «¿Qué comprobante tiene?» (Ajustes tras probar en staging, AjAgregar): the invoice from the files, the photo from the camera,
 * or none for now. `later` is null where a receipt is what is missing (adding it to one kept, or from the sheet).
 */
function ReceiptQuestion({ title, problem, busy, later, onInvoice, onPhoto, onClose }: {
  title: string;
  problem: string | null;
  busy: boolean;
  later: { line: string; onPress: () => void } | null;
  onInvoice: () => void;
  onPhoto: () => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  // While a receipt goes up, a second press does nothing.
  const press = (go: () => void) => () => {
    if (!busy) go();
  };
  const mark = (name: (typeof ICONS)[keyof typeof ICONS]) => (
    <View style={[styles.mark, { backgroundColor: theme.soft }]}><Icon name={name} color={theme.onSoft} size={22} /></View>
  );
  const chevron = <Icon name={ICONS.chevron} color={theme.ink3} size={16} />;
  return (
    <Sheet fullScreen title={title} onClose={onClose}>
      <View style={styles.ask}>
        <Text accessibilityRole="header" style={[styles.question, { color: theme.ink }]}>¿Qué comprobante tiene?</Text>
        <Text style={[styles.hint, { color: theme.ink2 }]}>Elija uno. Puede cambiarlo después.</Text>
      </View>
      <ListGroup>
        <ListRow first title="Factura del SAT" subtitle="XML o PDF. Con el XML se llenan solos el monto, la fecha y el RFC." leading={mark(ICONS.document)} trailing={chevron} onPress={press(onInvoice)} />
        <ListRow title="Foto del ticket" subtitle="Tome la foto o elíjala de sus Fotos." leading={mark(ICONS.camera)} trailing={chevron} onPress={press(onPhoto)} />
        {later === null ? null : <ListRow title="Sin comprobante por ahora" subtitle={later.line} leading={mark(ICONS.receipt)} trailing={chevron} onPress={later.onPress} />}
      </ListGroup>
      {problem === null ? null : <Note kind="warn">{problem}</Note>}
    </Sheet>
  );
}

/** What a picked file becomes: the XML is the invoice; a photo or a PDF is the receipt. */
function filesOf(file: PickedReceipt, note: string | null): Files {
  return file.kind === "xml" ? { receipt: null, invoice: file, note: null } : { receipt: file, invoice: null, note };
}

/**
 * «Agregar gasto»: «¿Qué comprobante tiene?» first (the invoice from the files, the photo from the camera with «Elegir de
 * Fotos» beside it, or none for now), then the sheet; cancelling the camera or the files goes back to the question. The sheet
 * stays mounted while the question and the camera open again, so what was written stays. With `attach`, the receipt goes to an expense already
 * kept (or to an expense of an advance, with `request`), which needs signal; the face is asked by the call itself. When the
 * server asks why a line went past the policy, «¿Por qué se pasó?» is asked and the same files go again with it.
 */
export function CaptureFlow({ session, company, timezone, expenses, attach, request = null, start = null, advance = null, edit = null, onDone, onAttached }: CaptureFlowProps) {
  const setSession = useSession((state) => state.setSession);
  const entries = useExpenseQueue((state) => state.entries);
  const [editing] = useState(() => (edit === null ? null : (entries.find((entry) => entry.id === edit.toLowerCase() && entry.state === "kept") ?? null)));
  // A new expense, or a receipt for one kept, starts on the question; one being corrected, on its sheet.
  const [choosing, setChoosing] = useState(editing === null);
  const [camera, setCamera] = useState(false);
  const [files, setFiles] = useState<Files | null>(() => (editing === null ? null : filesOfEntry(editing)));
  const [problem, setProblem] = useState<string | null>(null);
  const [pdfNote, setPdfNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The server asked why a line went past the policy: the files chosen wait for the answer.
  const [asked, setAsked] = useState<{ files: ReceiptFiles; message: string } | null>(null);
  const [why, setWhy] = useState("");

  async function attachFiles(chosen: ReceiptFiles, overrunReason?: string) {
    if (attach === null) return;
    setBusy(true);
    setProblem(null);
    try {
      const result = request === null
        ? await attachPendingReceipt(session, attach, chosen)
        : await replaceLineReceipt(session, request, attach, overrunReason === undefined ? chosen : { ...chosen, overrunReason }, setSession);
      if (result.kind === "saved") {
        onAttached();
        return;
      }
      const overrun = request === null ? undefined : result.fields["overrun_reason"];
      if (overrun !== undefined) {
        setAsked({ files: chosen, message: overrun });
        return;
      }
      setProblem(result.fields["invoice"] ?? result.fields["receipt"] ?? Object.values(result.fields)[0] ?? "No se pudo agregar el comprobante.");
    } catch (error) {
      if (!(error instanceof ApiError && error.code === "cancelled")) setProblem(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  function take(file: PickedReceipt, note: string | null) {
    const refused = fileProblem(file, expenses.limits);
    if (refused !== null) {
      setProblem(refused);
      return;
    }
    setProblem(null);
    if (attach !== null) {
      const chosen = filesOf(file, note);
      void attachFiles({ invoice: chosen.invoice, receipt: chosen.receipt });
      return;
    }
    setFiles(filesOf(file, note));
    setCamera(false);
    setChoosing(false);
  }

  async function fromPhotos(opening = false) {
    const picked = await pickFromPhotos();
    if (picked !== null) take(picked, "Elegida de Fotos");
    else if (opening) onDone();
  }

  async function fromFiles(opening = false) {
    const picked = await pickFile();
    if (picked === "unknown") setProblem(NOT_A_FILE);
    else if (picked !== null) take(picked, picked.name);
    else if (opening) onDone();
  }

  // The list's menu chose the way in: its picker opens once, over the camera.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || start === null || attach !== null) return;
    opened.current = true;
    if (start === "photos") void fromPhotos(true);
    else void fromFiles(true);
  });

  async function addPdf() {
    const picked = await pickFile();
    if (picked === null) return;
    if (picked === "unknown" || picked.kind !== "pdf") {
      setPdfNote(NOT_A_PDF);
      return;
    }
    const refused = fileProblem(picked, expenses.limits);
    setPdfNote(refused);
    if (refused === null) setFiles((current) => ({ receipt: picked, invoice: current?.invoice ?? null, note: picked.name }));
  }

  if (edit !== null && editing === null) {
    return (
      <Sheet fullScreen title="Un gasto" onClose={onDone}>
        <Note kind="info">Este gasto ya no está en el teléfono.</Note>
      </Sheet>
    );
  }

  if (asked !== null) {
    return (
      <Sheet fullScreen title="Cambiar comprobante" onClose={onDone}>
        <Note kind="warn">{asked.message}</Note>
        <ReasonField label="¿Por qué se pasó?" value={why} onChange={setWhy} min={1} max={WHY_MAX} placeholder="Por ejemplo: fuimos cinco personas a la comida." />
        {problem === null ? null : <Note kind="warn">{problem}</Note>}
        <Button title="Cambiar comprobante" disabled={busy || why.trim() === ""} onPress={() => void attachFiles(asked.files, why)} />
      </Sheet>
    );
  }

  if (attach !== null && expenses.offline) {
    return (
      <Sheet fullScreen title="Agregar comprobante" onClose={onDone}>
        <Note kind="warn">Para agregar el comprobante hace falta señal. Inténtelo cuando vuelva.</Note>
      </Sheet>
    );
  }

  const extras = (
    <>
      {problem === null ? null : <Text style={styles.problem}>{problem}</Text>}
      <Button title="Elegir de Fotos" kind="secondary" glass disabled={busy} onPress={() => void fromPhotos()} />
    </>
  );
  // «Sin comprobante por ahora» only where nothing was chosen yet for a new expense.
  const later = attach === null && files === null ? {
    line: advance === null ? "Lo agrega antes de pedir el reembolso." : "Lo agrega antes de enviar la comprobación.",
    onPress: () => {
      setFiles({ receipt: null, invoice: null, note: null });
      setProblem(null);
      setChoosing(false);
    },
  } : null;

  return (
    <View style={styles.flow}>
      {files === null ? null : (
        <View style={camera || choosing ? styles.hidden : styles.flow}>
          <CaptureSheet
            session={session}
            company={company}
            expenses={expenses.offline ? { ...expenses, today: offlineToday(expenses.today, new Date(), timezone) } : expenses}
            receipt={files.receipt}
            invoice={files.invoice}
            receiptNote={files.note}
            fileNote={pdfNote}
            advance={advance}
            editing={editing}
            onAddReceipt={() => {
              setProblem(null);
              setChoosing(true);
            }}
            onAddPdf={() => void addPdf()}
            onClose={onDone}
            onSaved={onDone}
          />
        </View>
      )}
      {choosing && !camera ? (
        <ReceiptQuestion
          title={attach === null && files === null ? "Agregar gasto" : "Agregar comprobante"}
          problem={problem}
          busy={busy}
          later={later}
          onInvoice={() => void fromFiles()}
          onPhoto={() => {
            setProblem(null);
            setCamera(true);
          }}
          onClose={() => {
            setProblem(null);
            if (files === null) onDone();
            else setChoosing(false);
          }}
        />
      ) : null}
      {camera ? (
        <DocumentCamera
          reason={REASON}
          aim={AIM}
          extras={extras}
          onTaken={(uri, size) => {
            take({ uri, name: "comprobante.jpg", kind: "photo", size: null, pixels: size.width * size.height, mimeType: "image/jpeg" }, `Tomada hoy a las ${stampParts(new Date(), timezone).time}`);
          }}
          onCancel={() => {
            setProblem(null);
            setCamera(false);
          }}
        />
      ) : null}
    </View>
  );
}

/**
 * `expenses/capture`: a new expense (`?from=photos|xml` opens that picker first; `?advance={id}` keeps it in that advance), or
 * `?attach={id}` to add the receipt to one kept without it (`&request={id}` when it is an expense of that advance), or
 * `?edit={id}` to correct one on the phone the server did not take.
 */
export default function CaptureScreen() {
  const { attach, request, from, advance, edit } = useLocalSearchParams();
  const session = useSession((state) => state.session);
  const { data, error, refetch } = useExpenses(session, 1);
  const home = useHome(session);
  const client = useQueryClient();
  const back = () => {
    router.back();
  };

  if (session === null || data === undefined) {
    return <LoadState error={error} onRetry={() => void refetch()} onBack={back} absent={{ title: "Gastos ya no está disponible", detail: "Su empresa ya no ofrece Gastos en la app. Si cree que es un error, avise a Recursos Humanos." }} />;
  }
  return (
    <CaptureFlow
      session={session}
      company={home.data?.company.name ?? null}
      timezone={home.data?.day?.timezone ?? "America/Mexico_City"}
      expenses={data}
      attach={typeof attach === "string" && attach !== "" ? attach : null}
      request={typeof request === "string" && request !== "" ? request : null}
      start={from === "photos" || from === "xml" ? from : null}
      advance={typeof advance === "string" && advance !== "" ? advance : null}
      edit={typeof edit === "string" && edit !== "" ? edit : null}
      onDone={back}
      onAttached={() => {
        void client.invalidateQueries({ queryKey: ["expenses"] });
        back();
      }}
    />
  );
}

const styles = StyleSheet.create({
  flow: { flex: 1 },
  hidden: { display: "none" },
  ask: { gap: 4, paddingHorizontal: spacing.md, paddingBottom: spacing.sm },
  question: { fontSize: 28, lineHeight: 34, fontWeight: "700" },
  hint: { fontSize: 15, lineHeight: 20 },
  mark: { width: 44, height: 44, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  problem: { color: "#FFFFFF", fontSize: 15, lineHeight: 20, textAlign: "center" },
});
