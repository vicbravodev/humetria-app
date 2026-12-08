import { fireEvent, render, screen } from "@testing-library/react-native";

import { OutlineButton } from "../../../lib/components/OutlineButton";
import { PrimaryButton } from "../../../lib/components/PrimaryButton";
import { colors, MIN_TOUCH_TARGET, radius } from "../../../lib/tokens";

describe("PrimaryButton", () => {
  it("renders its title as an accessible button", async () => {
    await render(<PrimaryButton title="Continuar" onPress={jest.fn()} />);

    expect(screen.getByRole("button", { name: "Continuar" })).toBeEnabled();
  });

  it("calls onPress", async () => {
    const onPress = jest.fn();
    await render(<PrimaryButton title="Continuar" onPress={onPress} />);

    await fireEvent.press(screen.getByText("Continuar"));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("uses the jade primary, 44px height and md radius", async () => {
    await render(<PrimaryButton title="Continuar" onPress={jest.fn()} />);

    expect(screen.getByRole("button", { name: "Continuar" })).toHaveStyle({
      backgroundColor: colors.light.primary,
      minHeight: MIN_TOUCH_TARGET,
      borderRadius: radius.md,
    });
  });

  it("can be disabled", async () => {
    const onPress = jest.fn();
    await render(<PrimaryButton title="Continuar" onPress={onPress} disabled />);

    expect(screen.getByRole("button", { name: "Continuar" })).toBeDisabled();
    await fireEvent.press(screen.getByText("Continuar"));
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe("OutlineButton", () => {
  it("renders its title and calls onPress", async () => {
    const onPress = jest.fn();
    await render(<OutlineButton title="Cancelar" onPress={onPress} />);

    await fireEvent.press(screen.getByRole("button", { name: "Cancelar" }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("uses card background, border color and 44px height", async () => {
    await render(<OutlineButton title="Cancelar" onPress={jest.fn()} />);

    expect(screen.getByRole("button", { name: "Cancelar" })).toHaveStyle({
      backgroundColor: colors.light.card,
      borderColor: colors.light.border,
      borderWidth: 1,
      minHeight: MIN_TOUCH_TARGET,
      borderRadius: radius.md,
    });
  });
});
