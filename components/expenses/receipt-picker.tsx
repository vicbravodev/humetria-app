import { getDocumentAsync } from "expo-document-picker";
import { launchImageLibraryAsync, UIImagePickerPreferredAssetRepresentationMode } from "expo-image-picker";
import { StyleSheet, Text, View } from "react-native";

import { Button } from "../../lib/components/Button";
import { fileProblem, receiptKindOf } from "../../lib/expense-form";
import type { ExpenseLimits, PickedReceipt } from "../../lib/expenses";
import { spacing, useTheme } from "../../lib/tokens";

interface ReceiptPickerProps {
  receipt: PickedReceipt | null;
  invoice: PickedReceipt | null;
  limits: ExpenseLimits;
  receiptError: string | undefined;
  invoiceError: string | undefined;
  /** A file picked: the XML goes as the invoice, a photo or a PDF as the receipt. */
  onPicked: (file: PickedReceipt) => void;
  /** Why a picked file cannot go, said under the receipt; it is not kept. */
  onRefused: (field: "receipt" | "invoice", message: string) => void;
  onRemove: (field: "receipt" | "invoice") => void;
  onCamera: () => void;
}

function photoName(mimeType: string | null): string {
  return mimeType === "image/png" ? "comprobante.png" : "comprobante.jpg";
}

/** A photo from Fotos, with its weight and pixels; null when the person closes Fotos. */
export async function pickFromPhotos(): Promise<PickedReceipt | null> {
  // «Compatible»: iOS hands a JPEG instead of the HEIC it keeps in Fotos, which the server does not take.
  const picked = await launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7, preferredAssetRepresentationMode: UIImagePickerPreferredAssetRepresentationMode.Compatible });
  const asset = picked.canceled ? undefined : picked.assets[0];
  if (asset === undefined) return null;
  const mimeType = asset.mimeType ?? null;
  return { uri: asset.uri, name: photoName(mimeType), kind: "photo", size: asset.fileSize ?? null, pixels: asset.width * asset.height, mimeType };
}

/** The XML of an invoice, a PDF or a photo from the files, by its extension; `unknown` for anything else, null when closed. */
export async function pickFile(): Promise<PickedReceipt | "unknown" | null> {
  const picked = await getDocumentAsync({ type: "*/*", copyToCacheDirectory: true });
  const asset = picked.canceled ? undefined : picked.assets[0];
  if (asset === undefined) return null;
  const kind = receiptKindOf(asset.name);
  if (kind === null) return "unknown";
  return { uri: asset.uri, name: asset.name, kind, size: asset.size ?? null, pixels: null, mimeType: asset.mimeType ?? null };
}

/** What a file from the files that is no receipt is told. */
export const NOT_A_FILE = "Elija una foto JPG o PNG, un PDF o el XML de su factura.";

function fileLine(file: PickedReceipt): string {
  if (file.kind === "xml") return `Factura XML: ${file.name}`;
  if (file.kind === "pdf") return `PDF: ${file.name}`;
  return "Foto del comprobante";
}

/**
 * The receipt of a line: a photo (the camera or Fotos), a PDF, or the XML of its invoice with its PDF. Each file is checked
 * against the limits as it is picked, so the person learns at once what will not go.
 */
export function ReceiptPicker({ receipt, invoice, limits, receiptError, invoiceError, onPicked, onRefused, onRemove, onCamera }: ReceiptPickerProps) {
  const theme = useTheme();

  function keep(file: PickedReceipt) {
    const problem = fileProblem(file, limits);
    if (problem === null) onPicked(file);
    else onRefused(file.kind === "xml" ? "invoice" : "receipt", problem);
  }

  async function fromPhotos() {
    const picked = await pickFromPhotos();
    if (picked !== null) keep(picked);
  }

  async function fromFiles() {
    const picked = await pickFile();
    if (picked === "unknown") onRefused("receipt", NOT_A_FILE);
    else if (picked !== null) keep(picked);
  }

  const files = [invoice, receipt].filter((file) => file !== null);
  return (
    <View style={styles.picker}>
      <Text accessibilityRole="header" style={[styles.heading, { color: theme.mutedForeground }]}>Comprobante</Text>
      {files.length === 0 ? (
        <Text style={[styles.help, { color: theme.mutedForeground }]}>Una foto o el PDF del ticket, o el XML de su factura con su PDF si lo tiene.</Text>
      ) : null}
      {files.map((file) => (
        <View key={file.kind} style={styles.file}>
          <Text style={[styles.fileName, { color: theme.foreground }]} numberOfLines={1}>{fileLine(file)}</Text>
          <Button kind="plain" small title="Quitar" accessibilityLabel={file.kind === "xml" ? "Quitar la factura XML" : "Quitar el comprobante"} onPress={() => {
            onRemove(file.kind === "xml" ? "invoice" : "receipt");
          }} />
        </View>
      ))}
      {invoiceError === undefined ? null : <Text style={[styles.error, { color: theme.danger }]}>{invoiceError}</Text>}
      {receiptError === undefined ? null : <Text style={[styles.error, { color: theme.danger }]}>{receiptError}</Text>}
      {receipt === null && invoice === null ? (
        <>
          <Button kind="secondary" title="Tomar foto" onPress={onCamera} />
          <Button kind="secondary" title="Elegir de Fotos" onPress={() => void fromPhotos()} />
          <Button kind="secondary" title="Elegir archivo (XML o PDF)" onPress={() => void fromFiles()} />
        </>
      ) : null}
      {receipt === null && invoice !== null ? <Button kind="secondary" title="Agregar el PDF de la factura" onPress={() => void fromFiles()} /> : null}
      {receipt?.kind === "pdf" && invoice === null ? <Button kind="secondary" title="Agregar el XML de la factura" onPress={() => void fromFiles()} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  picker: { gap: spacing.sm },
  heading: { fontSize: 13, fontWeight: "500", marginHorizontal: spacing.md },
  help: { fontSize: 14, lineHeight: 19, marginHorizontal: spacing.md },
  file: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingLeft: spacing.md },
  fileName: { flex: 1, fontSize: 16 },
  error: { fontSize: 14, fontWeight: "400", marginHorizontal: spacing.md },
});
