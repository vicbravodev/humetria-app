import { StyleSheet, Text, View } from "react-native";

import type { OpenedInvitation } from "../../lib/auth";
import { Button } from "../../lib/components/Button";
import { ICONS } from "../../lib/components/Icon";
import { Tile } from "../../lib/components/Tile";
import { fonts, useTheme } from "../../lib/tokens";
import { EntryPage } from "./entry-page";
import { EntryProblem } from "./entry-problem";

interface ActivateKeyProps {
  invitation: OpenedInvitation;
  loading: boolean;
  problem: string | null;
  onActivate: () => void;
}

/** The phone becomes the key: the system asks for Face ID, Touch ID or the code. One phone active. */
export function ActivateKey({ invitation, loading, problem, onActivate }: ActivateKeyProps) {
  const theme = useTheme();

  return (
    <EntryPage
      title={`Hola, ${invitation.person.firstName}`}
      subtitle={invitation.center === null ? invitation.company.name : `${invitation.company.name} · ${invitation.center}`}
      footer={<Button title={loading ? "Un momento…" : "Activar mi llave"} disabled={loading} onPress={onActivate} />}
    >
      <View style={[styles.card, { backgroundColor: theme.card }]}>
        <View style={styles.lead}>
          <Tile icon={ICONS.key} large />
          <View style={styles.leadText}>
            <Text style={[styles.title, { color: theme.foreground }]}>Este teléfono será su llave</Text>
            <Text style={[styles.body, { color: theme.mutedForeground }]}>Con ella marca y firma</Text>
          </View>
        </View>
        <Text style={[styles.body, { color: theme.mutedForeground }]}>
          Para usarla, el teléfono le pedirá su rostro, su huella o su código. Humetría no ve ni guarda esos datos.
        </Text>
        <Text style={[styles.small, { color: theme.mutedForeground }]}>
          Solo puede haber un teléfono activo. Si cambia de teléfono, Recursos Humanos le manda otra invitación.
        </Text>
      </View>
      <EntryProblem problem={problem} />
    </EntryPage>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 26, padding: 20, gap: 14 },
  lead: { flexDirection: "row", gap: 14, alignItems: "center" },
  leadText: { flex: 1, gap: 2 },
  title: { fontSize: 19, fontFamily: fonts.semibold },
  body: { fontSize: 15, lineHeight: 21, fontFamily: fonts.regular },
  small: { fontSize: 14, lineHeight: 20, fontFamily: fonts.regular },
});
