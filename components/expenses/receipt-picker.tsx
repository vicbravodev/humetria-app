import { getDocumentAsync } from "expo-document-picker";
import { launchImageLibraryAsync, UIImagePickerPreferredAssetRepresentationMode } from "expo-image-picker";

import { receiptKindOf } from "../../lib/expense-form";
import type { PickedReceipt } from "../../lib/expenses";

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

