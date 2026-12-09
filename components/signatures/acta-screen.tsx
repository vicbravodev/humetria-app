import { router, useLocalSearchParams } from "expo-router";
import { Platform, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useBrand } from "../../hooks/use-brand";
import { useActa } from "../../hooks/use-acta";
import { useSession } from "../../hooks/use-session";
import { Button } from "../../lib/components/Button";
import { ICONS } from "../../lib/components/Icon";
import { ListGroup } from "../../lib/components/ListGroup";
import { Screen } from "../../lib/components/Screen";
import { actaHow, signedStamp } from "../../lib/signatures";
import { spacing, useTheme } from "../../lib/tokens";
import { LogoChip } from "../home/logo-chip";

const ANDROID = Platform.OS === "android";

function back() {
  router.back();
}

function param(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : "";
}

/** A label and its value on one line: the label keeps its word whole, the value gives way. */
function Row({ label, value, first = false, figure = false }: { label: string; value: string; first?: boolean; figure?: boolean }) {
  const theme = useTheme();
  return (
    <View style={[styles.row, first ? null : { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.line }]}>
      <Text numberOfLines={1} style={[styles.label, { color: theme.ink }]}>{label}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.value, figure ? styles.figure : null, { color: theme.ink2 }]}>{value}</Text>
    </View>
  );
}

interface PaperProps {
  folio: string;
  title: string;
  signer: string;
  /** «7 dic 2026 · 9:01». */
  stamp: string;
  /** «trazo y su llave». */
  how: string;
}

/** The acta as it prints: white paper, slightly turned, with the letterhead, the folio and who signed. */
function ActaPaper({ folio, title, signer, stamp, how }: PaperProps) {
  const theme = useTheme();
  const company = useBrand((state) => state.company);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Vista previa del acta ${folio}: ${title}, firmada por ${signer} el ${stamp}, ${how}`}
      style={[styles.paper, { borderColor: theme.line }]}
    >
      <View style={styles.paperHead}>
        {company === null ? <View /> : <LogoChip company={company} outlined onPaper />}
        <Text style={styles.folio}>{folio}</Text>
      </View>
      <Text style={styles.kind}>Acta de firma electrónica</Text>
      <Text style={styles.docTitle}>{title}</Text>
      <View style={styles.signLine} />
      <Text style={styles.signer}>{signer}</Text>
      <Text style={styles.signedLine}>{`${stamp} · ${how}`}</Text>
    </View>
  );
}

/** An acta of «Mis firmas»: a view of the paper, when and how, its code, and the acta itself as a PDF. */
export default function ActaScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const acta = useActa();
  const name = useSession((state) => state.session?.name ?? "");
  const id = param(params["id"]);
  const folio = param(params["folio"]);
  const title = param(params["title"]);
  const signedAt = param(params["signedAt"]);
  const stamp = signedAt === "" ? "" : signedStamp(signedAt);
  const how = actaHow({ method: param(params["method"]), traced: param(params["traced"]) === "1" });

  return (
    <View style={styles.page}>
      <Screen title={title} onBack={back}>
        <ActaPaper folio={folio} title={title} signer={name} stamp={stamp} how={`${how.charAt(0).toLowerCase()}${how.slice(1)}`} />
        <View>
          <ListGroup>
            <Row first label="Firmado" value={stamp} />
            <Row label="Cómo" value={how} />
            <Row label="Verificación" value={param(params["verificationCode"])} figure />
          </ListGroup>
          <Text style={[styles.note, { color: theme.ink2 }]}>Cualquiera comprueba el acta con el QR impreso o con este código.</Text>
        </View>
      </Screen>
      <View style={[styles.foot, { bottom: insets.bottom + (ANDROID ? 16 : 8), left: ANDROID ? 16 : 20, right: ANDROID ? 16 : 20 }]}>
        <Button title={acta.title} icon={ICONS.document} disabled={acta.opening} onPress={() => { acta.open({ id, folio }); }} />
        <Text style={[styles.caption, { color: theme.ink2 }]}>{Platform.OS === "android" ? "Guárdela en su teléfono o compártala." : "Guárdela en Archivos o compártala."}</Text>
        {acta.failure === null ? null : <Text accessibilityRole="alert" style={[styles.caption, { color: theme.danger }]}>{acta.failure}</Text>}
      </View>
    </View>
  );
}

// The paper keeps its own white and ink in dark mode too: it is the acta as it prints.
const PAPER_INK = "#1A1A1A";
const PAPER_MUTED = "#555555";

const styles = StyleSheet.create({
  page: { flex: 1 },
  paper: {
    backgroundColor: "#FFFFFF",
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: ANDROID ? 16 : 18,
    paddingHorizontal: 18,
    paddingVertical: 16,
    transform: [{ rotate: "-0.6deg" }],
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 15,
    shadowOffset: { width: 0, height: 14 },
    elevation: 3,
  },
  paperHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  folio: { color: PAPER_MUTED, fontFamily: "Figtree-SemiBold", fontSize: 12, lineHeight: 16, fontVariant: ["tabular-nums"] },
  kind: { color: PAPER_INK, marginTop: 12, fontSize: 15, lineHeight: 20, fontWeight: "600" },
  docTitle: { color: PAPER_MUTED, marginTop: 2, fontSize: 12, lineHeight: 17 },
  signLine: { marginTop: 34, width: 170, height: 1, backgroundColor: "#999999" },
  signer: { color: PAPER_INK, marginTop: 4, fontSize: 12, lineHeight: 16, fontWeight: "500" },
  signedLine: { color: PAPER_MUTED, fontSize: 11, lineHeight: 15 },
  row: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: spacing.md },
  label: { flexShrink: 0, fontSize: 16, lineHeight: 21 },
  value: { flex: 1, textAlign: "right", fontSize: 16, lineHeight: 21 },
  figure: { fontFamily: "Figtree-Medium", fontVariant: ["tabular-nums"] },
  note: { fontSize: 13, lineHeight: 18, marginHorizontal: spacing.md, marginTop: 8 },
  foot: { position: "absolute", gap: 6 },
  caption: { fontSize: 13, lineHeight: 18, textAlign: "center" },
});
