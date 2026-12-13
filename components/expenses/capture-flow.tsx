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

/** What a picked file becomes: the XML is the invoice; a photo or a PDF is the receipt. */
function filesOf(file: PickedReceipt, note: string | null): Files {
  return file.kind === "xml" ? { receipt: null, invoice: file, note: null } : { receipt: file, invoice: null, note };
}

/**
 * «Agregar gasto»: the camera first (or Fotos, or the invoice's XML, or the receipt later), then the sheet. The sheet stays
 * mounted while the camera opens again, so what was written stays. With `attach`, the receipt goes to an expense already
 * kept (or to an expense of an advance, with `request`), which needs signal; the face is asked by the call itself. When the
 * server asks why a line went past the policy, «¿Por qué se pasó?» is asked and the same files go again with it.
 */
export function CaptureFlow({ session, company, timezone, expenses, attach, request = null, start = null, advance = null, edit = null, onDone, onAttached }: CaptureFlowProps) {
  const setSession = useSession((state) => state.setSession);
  const entries = useExpenseQueue((state) => state.entries);
  const [editing] = useState(() => (edit === null ? null : (entries.find((entry) => entry.id === edit.toLowerCase() && entry.state === "kept") ?? null)));
  const [camera, setCamera] = useState(editing === null);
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

  const first = files === null;
  const extras = (
    <>
      {problem === null ? null : <Text style={styles.problem}>{problem}</Text>}
      <Button title="Fotos" kind="secondary" glass disabled={busy} onPress={() => void fromPhotos()} />
      {attach === null ? (
        <Button title="Factura XML" kind="secondary" glass disabled={busy} onPress={() => void fromFiles()} />
      ) : (
        <Button title="Elegir archivo (XML o PDF)" kind="secondary" glass disabled={busy} onPress={() => void fromFiles()} />
      )}
      {attach === null && first ? (
        <Button title="Agregar comprobante después" kind="plain" glass onPress={() => {
          setFiles({ receipt: null, invoice: null, note: null });
          setProblem(null);
          setCamera(false);
        }} />
      ) : null}
    </>
  );

  return (
    <View style={styles.flow}>
      {files === null ? null : (
        <View style={camera ? styles.hidden : styles.flow}>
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
              setCamera(true);
            }}
            onAddPdf={() => void addPdf()}
            onClose={onDone}
            onSaved={onDone}
          />
        </View>
      )}
      {camera ? (
        <DocumentCamera
          reason={REASON}
          aim={AIM}
          extras={extras}
          onTaken={(uri, size) => {
            take({ uri, name: "comprobante.jpg", kind: "photo", size: null, pixels: size.width * size.height, mimeType: "image/jpeg" }, `Tomada hoy a las ${stampParts(new Date(), timezone).time}`);
          }}
          onCancel={() => {
            if (first || attach !== null) onDone();
            else setCamera(false);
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
  problem: { color: "#FFFFFF", fontSize: 15, lineHeight: 20, textAlign: "center" },
});
