import { render, screen } from "@testing-library/react-native";
import { Text } from "react-native";

import { BodyText } from "../../../lib/components/BodyText";
import { Card } from "../../../lib/components/Card";
import { Label } from "../../../lib/components/Label";
import { colors, radius, spacing } from "../../../lib/tokens";

describe("Label", () => {
  it("is 14px medium in the foreground color", async () => {
    await render(<Label>Asistencia</Label>);

    expect(screen.getByText("Asistencia")).toHaveStyle({
      fontSize: 14,
      color: colors.light.foreground,
      fontFamily: "Figtree_500Medium",
    });
  });
});

describe("BodyText", () => {
  it("is 16px regular in the foreground color", async () => {
    await render(<BodyText>Hola</BodyText>);

    expect(screen.getByText("Hola")).toHaveStyle({
      fontSize: 16,
      color: colors.light.foreground,
      fontFamily: "Figtree_400Regular",
    });
  });

  it("can be muted", async () => {
    await render(<BodyText muted>Hola</BodyText>);

    expect(screen.getByText("Hola")).toHaveStyle({
      color: colors.light.mutedForeground,
    });
  });
});

describe("Card", () => {
  it("renders children on a card surface with border, lg radius and md padding", async () => {
    await render(
      <Card testID="card">
        <Text>Contenido</Text>
      </Card>,
    );

    expect(screen.getByText("Contenido")).toBeTruthy();
    expect(screen.getByTestId("card")).toHaveStyle({
      backgroundColor: colors.light.card,
      borderColor: colors.light.border,
      borderWidth: 1,
      borderRadius: radius.lg,
      padding: spacing.md,
    });
  });
});
