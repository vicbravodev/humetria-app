import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { useOnboarding } from "../../hooks/use-onboarding";
import { useSession } from "../../hooks/use-session";
import { Badge, type BadgeTone } from "../../lib/components/Badge";
import { Icon, ICONS } from "../../lib/components/Icon";
import { ListGroup, ListRow } from "../../lib/components/ListGroup";
import { LoadState } from "../../lib/components/LoadState";
import { Screen } from "../../lib/components/Screen";
import { Tile } from "../../lib/components/Tile";
import type { Onboarding } from "../../lib/onboarding";
import { DOCUMENT_STATUS, documentLine, missingData } from "../../lib/onboarding-words";
import { fonts, useTheme } from "../../lib/tokens";

function Progress({ ready, total }: { ready: number; total: number }) {
  const theme = useTheme();
  return (
    <View style={styles.progress}>
      <View style={styles.progressHead}>
        <Text style={[styles.progressLabel, { color: theme.foreground }]}>Su expediente</Text>
        <Text style={[styles.progressCount, { color: theme.mutedForeground }]}>{`${String(ready)} de ${String(total)} listos`}</Text>
      </View>
      <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: total, now: ready }} style={[styles.track, { backgroundColor: theme.separator }]}>
        <View style={[styles.fill, { backgroundColor: theme.primary, width: `${String(total === 0 ? 0 : Math.round((ready / total) * 100))}%` }]} />
      </View>
    </View>
  );
}

function Trailing({ label, tone, opens }: { label: string; tone: BadgeTone; opens: boolean }) {
  const theme = useTheme();
  return (
    <View style={styles.trailing}>
      <Badge label={label} tone={tone} />
      {opens ? <Icon name={ICONS.chevron} color={theme.mutedForeground} size={16} /> : null}
    </View>
  );
}

function Documents({ onboarding }: { onboarding: Onboarding }) {
  if (onboarding.documents.length === 0) return null;
  return (
    <ListGroup title="1 · Sus documentos">
      {onboarding.documents.map((document, index) => {
        const status = DOCUMENT_STATUS[document.status];
        const opens = document.status === "pending" || document.status === "rejected";
        const line = documentLine(document);
        return (
          <ListRow
            key={document.id}
            first={index === 0}
            title={document.name}
            {...(line === undefined ? {} : { subtitle: line })}
            accessibilityLabel={`${document.name}, ${status.label}`}
            leading={<Tile icon={ICONS.document} />}
            trailing={<Trailing label={status.label} tone={status.tone} opens={opens} />}
            {...(opens ? { onPress: () => {
              router.push({ pathname: "/onboarding/document", params: { id: document.id } });
            } } : {})}
          />
        );
      })}
    </ListGroup>
  );
}

function Contract({ onboarding }: { onboarding: Onboarding }) {
  const sheet = onboarding.contractSheet;
  if (sheet === null) return null;
  const state: { label: string; tone: BadgeTone } = sheet.acknowledged ? { label: "Firmado", tone: "success" } : sheet.sign !== null ? { label: "Por firmar", tone: "warning" } : { label: "En preparación", tone: "muted" };
  const opens = sheet.acknowledged || sheet.sign !== null;
  return (
    <ListGroup title="3 · Su contrato">
      <ListRow
        first
        title="Su contrato"
        subtitle="Léalo y firme que lo recibió"
        accessibilityLabel={`Su contrato, ${state.label}`}
        leading={<Tile icon={ICONS.key} />}
        trailing={<Trailing label={state.label} tone={state.tone} opens={opens} />}
        {...(opens ? { onPress: () => {
          router.push("/onboarding/contract");
        } } : {})}
      />
    </ListGroup>
  );
}

/** «Mi ingreso»: three steps of the file of a new person; a rejected document says why. */
export default function OnboardingScreen() {
  const session = useSession((state) => state.session);
  const { data, error, refetch } = useOnboarding(session);

  if (data === undefined) {
    return (
      <LoadState
        error={error}
        onRetry={() => void refetch()}
        onBack={() => { router.back(); }}
        absent={{ title: "No tiene un ingreso en curso", detail: "Cuando Recursos Humanos abra su expediente, lo verá aquí." }}
      />
    );
  }
  const missing = missingData(data);
  const dataState: { label: string; tone: BadgeTone } = missing === 0 ? { label: "Completos", tone: "success" } : { label: `Faltan ${String(missing)}`, tone: "warning" };

  return (
    <Screen title="Mi ingreso" onBack={() => {
      router.back();
    }}>
      <Progress ready={data.progress.ready} total={data.progress.total} />
      <Documents onboarding={data} />
      <ListGroup title="2 · Sus datos">
        <ListRow
          first
          title="Sus datos"
          subtitle="CURP, RFC, NSS, domicilio y beneficiarios"
          accessibilityLabel={`Sus datos, ${dataState.label}`}
          leading={<Tile icon={ICONS.person} />}
          trailing={<Trailing label={dataState.label} tone={dataState.tone} opens />}
          onPress={() => {
            router.push("/onboarding/data");
          }}
        />
      </ListGroup>
      <Contract onboarding={data} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  progress: { gap: 8 },
  progressHead: { flexDirection: "row", justifyContent: "space-between" },
  progressLabel: { fontSize: 15, fontFamily: fonts.semibold },
  progressCount: { fontSize: 15, fontFamily: fonts.regular },
  track: { height: 8, borderRadius: 999, overflow: "hidden" },
  fill: { height: 8, borderRadius: 999 },
  trailing: { flexDirection: "row", alignItems: "center", gap: 6 },
});
