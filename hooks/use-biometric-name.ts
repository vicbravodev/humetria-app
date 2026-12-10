import { isEnrolledAsync, supportedAuthenticationTypesAsync } from "expo-local-authentication";
import { useEffect, useState } from "react";
import { Platform } from "react-native";

import { biometricName } from "../lib/evidence-words";

/** «Face ID», «Touch ID», «Huella» or «PIN» (a sensor with nothing enrolled opens the key with the code): how this phone confirms it is the person, to name it on each mark. */
export function useBiometricName(): string {
  const [name, setName] = useState(Platform.OS === "ios" ? "Face ID" : "Huella");
  useEffect(() => {
    let live = true;
    void Promise.all([supportedAuthenticationTypesAsync(), isEnrolledAsync()])
      .then(([types, enrolled]) => {
        if (live) setName(biometricName(Platform.OS, types, enrolled));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  return name;
}
