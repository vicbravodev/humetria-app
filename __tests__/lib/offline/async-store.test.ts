import AsyncStorage from "@react-native-async-storage/async-storage";

import { asyncStore } from "../../../lib/offline/async-store";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe("asyncStore", () => {
  it("keeps each company apart and reads back JSON", async () => {
    const alba = asyncStore("alba");
    const otra = asyncStore("otra");

    await alba.transact([["context", { a: 1 }], ["mark/1", { seq: 1 }], ["mark/2", { seq: 2 }]], []);
    await otra.transact([["mark/1", { seq: 9 }]], []);

    expect(await alba.get("context")).toEqual({ a: 1 });
    expect(await alba.get("missing")).toBeUndefined();
    expect(await alba.entries("mark/")).toEqual([["mark/1", { seq: 1 }], ["mark/2", { seq: 2 }]]);
    expect(await otra.entries("mark/")).toEqual([["mark/1", { seq: 9 }]]);
  });

  it("writes and deletes in one call", async () => {
    const store = asyncStore("alba");
    await store.transact([["mark/1", { seq: 1 }], ["tickets", []]], []);

    await store.transact([["seq", 2]], ["mark/1"]);

    expect(await store.entries("mark/")).toEqual([]);
    expect(await store.get("seq")).toBe(2);
  });

  it("reads a damaged value as nothing", async () => {
    await AsyncStorage.setItem("humetria-offline/alba/context", "{not json");

    expect(await asyncStore("alba").get("context")).toBeUndefined();
  });

  it("keeps another root apart: «Por subir» of Gastos lives beside the marks", async () => {
    await asyncStore("alba", "humetria-expenses").transact([["entry/1", { id: 1 }]], []);

    expect(await asyncStore("alba").entries("entry/")).toEqual([]);
    expect(await AsyncStorage.getItem("humetria-expenses/alba/entry/1")).toBe('{"id":1}');
  });
});
