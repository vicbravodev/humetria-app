import { useEffect, useState } from "react";

import { readDevice } from "../lib/auth";

/** Where this phone's key lives: in its secure chip (Secure Enclave, Android Keystore), in its storage, or unknown yet. */
export type KeyPlace = "chip" | "phone" | null;

export function useKeyPlace(): KeyPlace {
  const [place, setPlace] = useState<KeyPlace>(null);
  useEffect(() => {
    let live = true;
    void Promise.resolve(readDevice())
      .then((device) => {
        if (live && device != null) setPlace(device.hardware === true ? "chip" : "phone");
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  return place;
}
