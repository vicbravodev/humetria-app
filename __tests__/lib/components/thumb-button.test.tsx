import { fireEvent, render, screen } from "@testing-library/react-native";

import { ICONS } from "../../../lib/components/Icon";
import { ThumbButton } from "../../../lib/components/ThumbButton";

jest.mock("expo-haptics", () => ({ impactAsync: jest.fn(() => Promise.resolve()), ImpactFeedbackStyle: { Light: "light" } }));

describe("ThumbButton", () => {
  it("is the step of the day with how long it has been, read as one button", async () => {
    const onPress = jest.fn();
    await render(<ThumbButton label="Salir a comer" sub="Lleva 3 h 12 min" onPress={onPress} />);

    await fireEvent.press(screen.getByRole("button", { name: "Salir a comer. Lleva 3 h 12 min" }));

    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Lleva 3 h 12 min")).toBeTruthy();
  });

  it("puts the other steps in «…» beside it", async () => {
    await render(<ThumbButton label="Salir a comer" onPress={jest.fn()} menu={[{ label: "Marcar salida", icon: ICONS.exit, onPress: jest.fn() }]} />);

    expect(screen.getByLabelText("Más marcas")).toBeTruthy();
  });

  it("has no «…» when there is nothing else to do", async () => {
    await render(<ThumbButton label="Marcar entrada" onPress={jest.fn()} />);

    expect(screen.queryByLabelText("Más marcas")).toBeNull();
  });

  it("names its «…» for what it holds", async () => {
    await render(<ThumbButton label="Agregar gasto" moreLabel="Más formas de agregar" onPress={jest.fn()} menu={[{ label: "Elegir de Fotos", icon: ICONS.camera, onPress: jest.fn() }]} />);

    expect(screen.getByLabelText("Más formas de agregar")).toBeTruthy();
    expect(screen.queryByLabelText("Más marcas")).toBeNull();
  });
});
