import { Button as SwiftButton, Host, Menu } from "@expo/ui/swift-ui";
import { useEffect, useState } from "react";
import { Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { chooseLook, type Look, LOOK_NAMES, savedLook } from "../../lib/appearance";
import { Dialog } from "../../lib/components/Dialog";
import { Icon, ICONS } from "../../lib/components/Icon";
import { ListRow } from "../../lib/components/ListGroup";
import { Tile } from "../../lib/components/Tile";
import { useTheme } from "../../lib/tokens";

const LOOKS: readonly Look[] = ["auto", "light", "dark"];

/** Android's dialog says what «Automática» means; the iPhone's menu keeps the short word, as Settings does. */
const ANDROID_NAMES: Record<Look, string> = { auto: "Automática (como el teléfono)", light: "Clara", dark: "Oscura" };

/** Material 3's radio list inside the dialog: the choice is kept until «Aceptar». */
function Choices({ value, onChange }: { value: Look; onChange: (look: Look) => void }) {
  const theme = useTheme();
  return (
    <View accessibilityRole="radiogroup" style={styles.choices}>
      {LOOKS.map((option) => {
        const on = option === value;
        return (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={ANDROID_NAMES[option]}
            onPress={() => {
              onChange(option);
            }}
            style={styles.choice}
          >
            <View style={[styles.radio, { borderColor: on ? theme.acc : theme.ink2 }]}>{on ? <View style={[styles.dot, { backgroundColor: theme.acc }]} /> : null}</View>
            <Text style={[styles.choiceText, { color: theme.ink }]}>{ANDROID_NAMES[option]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** «Apariencia»: Automática follows the phone; Clara or Oscura keep it so in this app only. iPhone: the system's menu; Android: a dialog. */
export function AppearanceRow({ first = false }: { first?: boolean }) {
  const theme = useTheme();
  const [look, setLook] = useState<Look>("auto");
  const [asking, setAsking] = useState(false);
  const [picked, setPicked] = useState<Look>("auto");

  useEffect(() => {
    void savedLook().then(setLook);
  }, []);

  function choose(option: Look) {
    setLook(option);
    void chooseLook(option);
  }

  if (Platform.OS === "ios") {
    return (
      <ListRow
        first={first}
        title="Apariencia"
        leading={<Tile icon={ICONS.appearance} />}
        trailing={
          <Host matchContents>
            <Menu label={LOOK_NAMES[look]}>
              {LOOKS.map((option) => (
                <SwiftButton
                  key={option}
                  label={LOOK_NAMES[option]}
                  {...(option === look ? { systemImage: "checkmark" } : {})}
                  onPress={() => {
                    choose(option);
                  }}
                />
              ))}
            </Menu>
          </Host>
        }
      />
    );
  }

  return (
    <>
      <ListRow
        first={first}
        title="Apariencia"
        subtitle={LOOK_NAMES[look]}
        accessibilityLabel={`Apariencia: ${LOOK_NAMES[look]}`}
        leading={<Tile icon={ICONS.appearance} />}
        trailing={<Icon name={ICONS.chevron} color={theme.ink3} size={16} />}
        onPress={() => {
          setPicked(look);
          setAsking(true);
        }}
      />
      <Modal transparent visible={asking} animationType="none" onRequestClose={() => { setAsking(false); }} statusBarTranslucent navigationBarTranslucent>
        <Dialog
          title="Apariencia"
          buttons={[
            { label: "Cancelar", onPress: () => { setAsking(false); } },
            {
              label: "Aceptar",
              primary: true,
              onPress: () => {
                setAsking(false);
                choose(picked);
              },
            },
          ]}
        >
          <Choices value={picked} onChange={setPicked} />
        </Dialog>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  choices: { marginTop: 16 },
  choice: { flexDirection: "row", alignItems: "center", gap: 16, minHeight: 48 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  dot: { width: 10, height: 10, borderRadius: 5 },
  choiceText: { fontSize: 16, lineHeight: 24 },
});
