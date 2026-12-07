import appConfig from "../app.json";

describe("app.json", () => {
  it("addresses the worker as «usted» in the Face ID permission", () => {
    expect(appConfig.expo.plugins).toContainEqual([
      "expo-local-authentication",
      { faceIDPermission: "Permite que Humetría use Face ID para confirmar su identidad." },
    ]);
  });
});
