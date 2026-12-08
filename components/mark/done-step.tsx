import { StyleSheet, Text, View } from "react-native";

import { Button } from "../../lib/components/Button";
import { ListGroup, ListRow } from "../../lib/components/ListGroup";
import { Icon, ICONS } from "../../lib/components/Icon";
import { Tile } from "../../lib/components/Tile";
import { doneTitle, markHow, nextLine } from "../../lib/mark-messages";
import type { MarkResult } from "../../lib/punch";
import { fonts, spacing, useTheme } from "../../lib/tokens";

const FLAGS: Partial<Record<string, string>> = {
  outside_zone: "Fuera de la zona: Recursos Humanos la verá señalada",
  no_location: "Sin ubicación: Recursos Humanos la verá señalada",
  away_center: "Fuera de su centro: Recursos Humanos la verá señalada",
};

interface DoneStepProps {
  result: Extract<MarkResult, { ok: true }>;
  center: string | null;
  onDone: () => void;
  onWeek: () => void;
}

/** «Entrada registrada»: when, where and how, and what comes next. */
export function DoneStep({ result, center, onDone, onWeek }: DoneStepProps) {
  const theme = useTheme();
  const last = result.marks.at(-1);
  if (last === undefined) return null;
  const how = markHow(result.evidence, result.flag);
  const flagged = FLAGS[result.flag ?? ""];
  const next = nextLine(result.next);

  return (
    <View style={styles.page}>
      <View style={styles.head}>
        <Icon name={ICONS.check} color={theme.primary} size={56} />
        <Text accessibilityRole="header" style={[styles.title, { color: theme.foreground }]}>{doneTitle(last.type)}</Text>
        <Text style={[styles.time, { color: theme.foreground }]}>{last.time.replace(/^0(\d)/, "$1")}</Text>
      </View>
      <ListGroup>
        {center !== null ? <ListRow first title={center} {...(flagged === undefined ? {} : { subtitle: flagged })} leading={<Tile icon={ICONS.pin} />} /> : null}
        {how !== null ? <ListRow first={center === null} title={how} leading={<Tile icon={ICONS.key} />} /> : null}
      </ListGroup>
      {next !== null ? <Text style={[styles.next, { color: theme.mutedForeground }]}>{next}</Text> : null}
      <Text style={[styles.note, { color: theme.mutedForeground }]}>Su registro no se puede borrar. Si hay un error, pida una corrección en Mi semana.</Text>
      <Button title="Listo" onPress={onDone} />
      <Button title="Ver mi semana" kind="plain" onPress={onWeek} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: spacing.md },
  head: { alignItems: "center", gap: spacing.xs, paddingVertical: spacing.lg },
  title: { fontSize: 26, fontFamily: fonts.semibold },
  time: { fontSize: 44, fontFamily: fonts.semibold, fontVariant: ["tabular-nums"] },
  next: { fontSize: 16, fontFamily: fonts.medium, textAlign: "center" },
  note: { fontSize: 14, fontFamily: fonts.regular, textAlign: "center" },
});
