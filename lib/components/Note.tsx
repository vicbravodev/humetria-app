import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { radius, type, useTheme } from "../tokens";
import { Icon, ICONS } from "./Icon";

export type NoteKind = "warn" | "ok" | "info";

const DEFAULT_ICON = { warn: "warn", ok: "done", info: "info" } as const;

interface NoteProps {
  kind: NoteKind;
  /** A word in bold before the text: «Sin señal.» */
  lead?: string;
  icon?: keyof typeof ICONS;
  children: ReactNode;
}

/**
 * The one notice of the app (canvas «Avisos, una sola pieza»): what is flagged or missing in amber, what went well in green,
 * a plain fact in the company's soft tone. Same corner, padding and text on every screen.
 */
export function Note({ kind, lead, icon, children }: NoteProps) {
  const theme = useTheme();
  const { background, color } = {
    warn: { background: theme.warnBg, color: theme.warn },
    ok: { background: theme.okBg, color: theme.ok },
    info: { background: theme.soft, color: theme.onSoft },
  }[kind];
  const body =
    typeof children === "string" ? (
      <Text style={[styles.text, { color }]}>
        {lead === undefined ? null : <Text style={styles.lead}>{lead} </Text>}
        {children}
      </Text>
    ) : (
      <View style={styles.content}>{children}</View>
    );
  return (
    <View accessible={typeof children === "string"} accessibilityRole="alert" style={[styles.note, { backgroundColor: background }]}>
      <Icon name={ICONS[icon ?? DEFAULT_ICON[kind]]} color={color} size={20} />
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  note: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderRadius: radius.note },
  text: { ...type.subhead, flex: 1 },
  lead: { fontWeight: "600" },
  content: { flex: 1 },
});
