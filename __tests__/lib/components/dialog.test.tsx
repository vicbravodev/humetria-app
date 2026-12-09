import { render, screen } from "@testing-library/react-native";

import { Dialog } from "../../../lib/components/Dialog";
import { warningFeel } from "../../../lib/feel";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("../../../lib/feel", () => ({ warningFeel: jest.fn() }));

beforeEach(() => {
  jest.clearAllMocks();
});

describe("Dialog", () => {
  it("warns with a vibration when it asks to erase something (canvas DsMovimiento)", async () => {
    await render(<Dialog title="¿Descartar la corrección?" buttons={[{ label: "Seguir", onPress: jest.fn() }, { label: "Descartar", danger: true, onPress: jest.fn() }]} />);

    expect(screen.getByText("¿Descartar la corrección?")).toBeTruthy();
    expect(warningFeel).toHaveBeenCalledTimes(1);
  });

  it("opens quietly when nothing is erased", async () => {
    await render(<Dialog title="¿Terminar su jornada?" buttons={[{ label: "Cancelar", onPress: jest.fn() }, { label: "Terminar", primary: true, onPress: jest.fn() }]} />);

    expect(warningFeel).not.toHaveBeenCalled();
  });
});
