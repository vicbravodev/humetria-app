import { Image, StyleSheet, Text, View } from "react-native";

import type { OpenedInvitation } from "../../lib/auth";
import { Button } from "../../lib/components/Button";
import { Icon, ICONS } from "../../lib/components/Icon";
import { ListGroup, ListRow } from "../../lib/components/ListGroup";
import { fonts, useTheme } from "../../lib/tokens";
import { EntryPage } from "./entry-page";

const STEPS = [
  { title: "Cree su llave", detail: "Para que solo usted marque desde este teléfono." },
  { title: "Firme su acuerdo", detail: "El de marcar con el teléfono, art. 25 LFT." },
  { title: "Marque su primera entrada", detail: "Con el código del centro y su ubicación." },
];

/**
 * The first use, whole, with the promise of privacy in sight. The invitation does not say who the person is (a code alone must not
 * reveal a name), so the page names the company.
 */
export function StepsIntro({ invitation, onStart }: { invitation: OpenedInvitation; onStart: () => void }) {
  const theme = useTheme();
  const { company } = invitation;

  return (
    <EntryPage
      title="Le damos la bienvenida"
      subtitle={`${company.name} usa Humetría para registrar su jornada. Son tres pasos y toman un par de minutos.`}
      footer={<Button title="Empezar" onPress={onStart} />}
    >
      {company.logo ? (
        <Image accessibilityLabel={`Logotipo de ${company.name}`} resizeMode="contain" source={{ uri: company.logo.url }} style={styles.logo} />
      ) : null}
      <ListGroup>
        {STEPS.map((step, index) => (
          <ListRow
            key={step.title}
            first={index === 0}
            title={step.title}
            subtitle={step.detail}
            leading={
              <View style={[styles.number, { backgroundColor: theme.accent }]}>
                <Text style={[styles.digit, { color: theme.primary }]}>{index + 1}</Text>
              </View>
            }
          />
        ))}
      </ListGroup>
      <View style={styles.promise}>
        <Icon name={ICONS.shield} color={theme.mutedForeground} size={18} />
        <Text style={[styles.promiseText, { color: theme.mutedForeground }]}>Su rostro y su huella nunca salen del teléfono.</Text>
      </View>
    </EntryPage>
  );
}

const styles = StyleSheet.create({
  logo: { width: 120, height: 40 },
  number: { width: 30, height: 30, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  digit: { fontSize: 14, fontFamily: fonts.semibold },
  promise: { flexDirection: "row", gap: 8, alignItems: "center" },
  promiseText: { flex: 1, fontSize: 14, fontFamily: fonts.regular },
});
