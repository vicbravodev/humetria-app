import { File, Paths } from "expo-file-system";
import { printToFileAsync } from "expo-print";
import { shareAsync } from "expo-sharing";

import type { WorkerSession } from "../types/worker";
import { apiFetchText } from "./api";
import { withProof } from "./proof";

/**
 * «Ver el acta»: the sheet the portal prints (firmas.md §2), read behind a recent proof, turned into a PDF on the phone, named by
 * its folio so the person finds it again, and handed to the share sheet, where they keep it or send it.
 */
export async function openActa(session: WorkerSession, acta: { id: string; folio: string }, onRenewed: (session: WorkerSession) => Promise<void>): Promise<void> {
  const path = `/companies/${encodeURIComponent(session.slug)}/signatures/${encodeURIComponent(acta.id)}/print`;
  const html = await withProof(session, (token) => apiFetchText(path, token), onRenewed);
  const { uri } = await printToFileAsync({ html });
  const named = new File(Paths.cache, `${acta.folio}.pdf`);
  if (named.exists) named.delete();
  await new File(uri).move(named);
  await shareAsync(named.uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: "Acta de firma" });
}
