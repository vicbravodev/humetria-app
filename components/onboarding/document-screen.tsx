import { useQueryClient } from "@tanstack/react-query";
import { launchImageLibraryAsync, UIImagePickerPreferredAssetRepresentationMode } from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";

import { useOnboarding } from "../../hooks/use-onboarding";
import { useSession } from "../../hooks/use-session";
import { Button } from "../../lib/components/Button";
import { LoadState } from "../../lib/components/LoadState";
import { Sheet } from "../../lib/components/Sheet";
import { errorMessage } from "../../lib/error-messages";
import { useFlash } from "../../lib/flash";
import { uploadDocument, type OnboardingDocument } from "../../lib/onboarding";
import { documentLine } from "../../lib/onboarding-words";
import { useTheme } from "../../lib/tokens";
import type { WorkerSession } from "../../types/worker";
import { DocumentCamera } from "../camera/document-camera";
import { pickFile } from "../expenses/receipt-picker";

/** The file module keeps a PDF or a JPG or PNG photo; an invoice XML or anything else is told so. */
const NOT_A_DOCUMENT = "Elija un PDF o una foto JPG o PNG.";

/** What the person will send: a photo shows itself, a PDF from Files shows its name. */
interface Chosen {
  uri: string;
  kind: "photo" | "pdf";
  name: string;
}

/** «Comprobante de domicilio» → «comprobante-de-domicilio.jpg» (or «.pdf»): RH reads the name of what it got. */
export function fileName(documentName: string, kind: Chosen["kind"]): string {
  const slug = documentName
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${slug === "" ? "documento" : slug}.${kind === "pdf" ? "pdf" : "jpg"}`;
}

function Rejection({ document }: { document: OnboardingDocument }) {
  const theme = useTheme();
  if (document.rejection === null) return null;
  return (
    <View style={[styles.rejection, { backgroundColor: theme.warning }]}>
      <Text style={[styles.rejectionTitle, { color: theme.warningForeground }]}>Lo que dijo Recursos Humanos</Text>
      <Text style={[styles.body, { color: theme.warningForeground }]}>{documentLine(document)}</Text>
    </View>
  );
}

function DocumentForm({ session, document }: { session: WorkerSession; document: OnboardingDocument }) {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const setSession = useSession((state) => state.setSession);
  const [camera, setCamera] = useState(false);
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  if (camera) {
    return (
      <DocumentCamera
        reason="Para fotografiar su documento. Solo usa la cámara mientras toma la foto."
        aim="Encuadre la hoja completa, con buena luz"
        onTaken={(uri) => {
          setChosen({ uri, kind: "photo", name: "" });
          setNotice(null);
          setCamera(false);
        }}
        onCancel={() => {
          setCamera(false);
        }}
      />
    );
  }

  async function choose() {
    // «Compatible»: iOS hands a JPEG instead of the HEIC it keeps in Fotos, which the server does not take.
    const picked = await launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7, preferredAssetRepresentationMode: UIImagePickerPreferredAssetRepresentationMode.Compatible });
    const uri = picked.canceled ? undefined : picked.assets[0]?.uri;
    if (uri === undefined) return;
    setChosen({ uri, kind: "photo", name: "" });
    setNotice(null);
  }

  async function chooseFile() {
    const picked = await pickFile();
    if (picked === null) return;
    if (picked === "unknown" || picked.kind === "xml") {
      setNotice(NOT_A_DOCUMENT);
      return;
    }
    setChosen({ uri: picked.uri, kind: picked.kind, name: picked.name });
    setNotice(null);
  }

  async function send(file: Chosen) {
    setBusy(true);
    setNotice(null);
    try {
      const result = await uploadDocument(session, document.id, { uri: file.uri, name: fileName(document.name, file.kind) }, setSession);
      if (result.kind === "refused") {
        setNotice(result.fields.file ?? Object.values(result.fields)[0] ?? "No se pudo enviar. Intente de nuevo.");
        return;
      }
      void queryClient.invalidateQueries({ queryKey: ["onboarding"] });
      useFlash.getState().show({ title: "Documento enviado", body: "Recursos Humanos lo revisa; le avisamos." });
      router.back();
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet title="Entregar documento" onClose={() => {
      router.back();
    }}>
      <Text accessibilityRole="header" style={[styles.name, { color: theme.foreground }]}>{document.name}</Text>
      <Rejection document={document} />
      {chosen === null ? (
        <>
          <Text style={[styles.body, { color: theme.mutedForeground }]}>Tome una foto de la hoja completa, sin reflejos y con buena luz, o elija una foto o un PDF que ya tenga. Solo se envía cuando usted lo decide.</Text>
          <Button title="Tomar foto" onPress={() => {
            setCamera(true);
          }} />
          <Button title="Elegir de Fotos" kind="secondary" onPress={() => void choose()} />
          <Button title="Elegir archivo (PDF)" kind="secondary" onPress={() => void chooseFile()} />
          {notice !== null ? <Text accessibilityRole="alert" style={[styles.box, { color: theme.warningForeground, backgroundColor: theme.warning }]}>{notice}</Text> : null}
        </>
      ) : (
        <>
          {chosen.kind === "pdf" ? (
            <View accessible accessibilityLabel="El PDF que eligió" style={[styles.pdf, { backgroundColor: theme.separator }]}>
              <Text style={[styles.pdfTitle, { color: theme.foreground }]}>PDF</Text>
              <Text style={[styles.body, { color: theme.mutedForeground }]}>{chosen.name}</Text>
            </View>
          ) : (
            <Image accessible accessibilityLabel="La foto que tomó" source={{ uri: chosen.uri }} resizeMode="contain" style={[styles.preview, { backgroundColor: theme.separator }]} />
          )}
          {notice !== null ? <Text accessibilityRole="alert" style={[styles.box, { color: theme.warningForeground, backgroundColor: theme.warning }]}>{notice}</Text> : null}
          <Button title="Enviar" disabled={busy} onPress={() => void send(chosen)} />
          {chosen.kind === "pdf" ? (
            <Button title="Elegir otro" kind="secondary" disabled={busy} onPress={() => void chooseFile()} />
          ) : (
            <Button title="Tomar otra" kind="secondary" disabled={busy} onPress={() => {
              setCamera(true);
            }} />
          )}
        </>
      )}
    </Sheet>
  );
}

/** «Entregar documento»: a photo of the page, seen before it is sent; a rejected one says what RH asked for. */
export default function DocumentScreen() {
  const session = useSession((state) => state.session);
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, refetch } = useOnboarding(session);
  const document = data?.documents.find((candidate) => candidate.id === id);

  if (session === null || document === undefined) return <LoadState error={error} onRetry={() => void refetch()} />;
  return <DocumentForm session={session} document={document} />;
}

const styles = StyleSheet.create({
  name: { fontSize: 22, fontWeight: "600" },
  body: { fontSize: 16, fontWeight: "400", lineHeight: 22 },
  rejection: { padding: 14, borderRadius: 16, gap: 4 },
  rejectionTitle: { fontSize: 15, fontWeight: "600" },
  preview: { width: "100%", aspectRatio: 3 / 4, borderRadius: 16 },
  pdf: { padding: 16, borderRadius: 16, gap: 4 },
  pdfTitle: { fontSize: 17, fontWeight: "600" },
  box: { fontSize: 15, fontWeight: "500", padding: 12, borderRadius: 16, overflow: "hidden" },
});
