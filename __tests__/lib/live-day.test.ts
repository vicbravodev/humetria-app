import AsyncStorage from "@react-native-async-storage/async-storage";

import { Alert } from "react-native";

import { askLiveDay, liveDayChoice, setLiveDay } from "../../lib/live-day";

// Victor, 2026-12-08: the Live Activity (and Android's ongoing notification) is the person's choice, not the app's.
describe("live day choice", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it("is unasked until the person answers", async () => {
    expect(await liveDayChoice()).toBeNull();
  });

  it("keeps what the person chose", async () => {
    await setLiveDay(true);
    expect(await liveDayChoice()).toBe("on");
    await setLiveDay(false);
    expect(await liveDayChoice()).toBe("off");
  });
});

describe("askLiveDay", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.restoreAllMocks();
  });

  function spyAlert() {
    return jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  }

  function buttons(alert: ReturnType<typeof spyAlert>) {
    return alert.mock.calls[0]?.[2] ?? [];
  }

  it("asks once, after the first entry, and keeps the answer", async () => {
    const alert = spyAlert();
    const changed = jest.fn();

    await askLiveDay(changed);
    expect(alert).toHaveBeenCalledWith(
      "¿Ver su jornada en la pantalla bloqueada?",
      "Mientras trabaja, su tiempo y su siguiente paso se ven ahí sin abrir la app. Puede cambiarlo en Cuenta.",
      expect.any(Array),
    );
    const yes = buttons(alert).find((button) => button.text === "Mostrarla");
    yes?.onPress?.();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(await liveDayChoice()).toBe("on");
    expect(changed).toHaveBeenCalled();
  });

  it("keeps it off with «Ahora no»", async () => {
    const alert = spyAlert();
    await askLiveDay(jest.fn());
    buttons(alert).find((button) => button.text === "Ahora no")?.onPress?.();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(await liveDayChoice()).toBe("off");
  });

  it("never asks again once answered", async () => {
    const alert = spyAlert();
    await setLiveDay(false);

    await askLiveDay(jest.fn());

    expect(alert).not.toHaveBeenCalled();
  });
});
