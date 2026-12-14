import AsyncStorage from "@react-native-async-storage/async-storage";

import type { KeyValueStore } from "./offline-store";

function parsed(text: string | null): unknown {
  if (text === null) return undefined;
  try {
    const value: unknown = JSON.parse(text);
    return value;
  } catch {
    return undefined;
  }
}

/**
 * The phone's store of offline marks, one per company, over AsyncStorage: the marks are signed already and the tickets are
 * good for one mark of this person only, so neither needs the keychain. The writes of a `transact` go in one call each
 * (set, then remove): a mark is written before the ticket it spent is forgotten, so a cut leaves a ticket, never a lost mark.
 * `root` keeps another queue apart: «Por subir» of Gastos is `humetria-expenses`.
 */
export function asyncStore(slug: string, root = "humetria-offline"): KeyValueStore {
  const prefix = `${root}/${slug}/`;
  return {
    get: async (key) => parsed(await AsyncStorage.getItem(prefix + key)),
    entries: async (start) => {
      const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(prefix + start)).sort();
      const pairs = await AsyncStorage.multiGet(keys);
      return pairs.flatMap(([key, text]): [string, unknown][] => {
        const value = parsed(text);
        return value === undefined ? [] : [[key.slice(prefix.length), value]];
      });
    },
    transact: async (puts, deletes) => {
      if (puts.length > 0) await AsyncStorage.multiSet(puts.map(([key, value]): [string, string] => [prefix + key, JSON.stringify(value)]));
      if (deletes.length > 0) await AsyncStorage.multiRemove(deletes.map((key) => prefix + key));
    },
  };
}
