import { printToFileAsync } from "expo-print";
import { shareAsync } from "expo-sharing";

import type { WorkerSession } from "../types/worker";
import { apiFetchText } from "./api";
import { withProof } from "./proof";

/**
 * «Ver el acta»: the sheet the portal prints (firmas.md §2), read behind a recent proof, turned into a PDF on the phone and
 * handed to the share sheet, where the person keeps it in Archivos or sends it.
 */
export async function openActa(session: WorkerSession, id: string, onRenewed: (session: WorkerSession) => Promise<void>): Promise<void> {
  const path = `/companies/${encodeURIComponent(session.slug)}/signatures/${encodeURIComponent(id)}/print`;
  const html = await withProof(session, (token) => apiFetchText(path, token), onRenewed);
  const { uri } = await printToFileAsync({ html });
  await shareAsync(uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: "Acta de firma" });
}
