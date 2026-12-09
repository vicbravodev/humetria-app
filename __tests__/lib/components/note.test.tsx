import { render, screen } from "@testing-library/react-native";
import { Text } from "react-native";

import { Note } from "../../../lib/components/Note";
import { IOS } from "../../../lib/palette";

describe("Note", () => {
  it("says a warning in the one amber of the app, as a status VoiceOver reads", async () => {
    await render(<Note kind="warn" icon="offline" lead="Sin señal.">Su marca quedó guardada y firmada.</Note>);

    const note = screen.getByRole("alert");
    expect(note).toHaveStyle({ backgroundColor: IOS.light.warnBg, borderRadius: 16 });
    expect(screen.getByText(/Su marca quedó guardada/)).toHaveStyle({ color: IOS.light.warn });
    expect(screen.getByText("Sin señal.")).toBeTruthy();
  });

  it("says what went well in green", async () => {
    await render(<Note kind="ok">Código válido: Alba del Bajío.</Note>);

    expect(screen.getByRole("alert")).toHaveStyle({ backgroundColor: IOS.light.okBg });
  });

  it("tells a plain fact in the company's soft tone", async () => {
    await render(<Note kind="info">5 días laborables. Le quedarían 13.</Note>);

    expect(screen.getByRole("alert")).toHaveStyle({ backgroundColor: "#E5F1EE" });
  });

  it("can carry a link or any content after the text", async () => {
    await render(
      <Note kind="warn">
        <Text>Fuera de la zona.</Text>
      </Note>,
    );

    expect(screen.getByText("Fuera de la zona.")).toBeTruthy();
  });
});
