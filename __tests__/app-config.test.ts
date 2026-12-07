import appConfig from "../app.json";

describe("app.json", () => {
  it("addresses the worker as «usted» in the Face ID permission", () => {
    expect(appConfig.expo.plugins).toContainEqual([
      "expo-local-authentication",
      { faceIDPermission: "Permite que Humetría use Face ID para confirmar su identidad." },
    ]);
  });
});

describe("the invitation's links", () => {
  it("open the app on iOS from the site's domain", () => {
    expect(appConfig.expo.ios.associatedDomains).toEqual(["applinks:humetria.com.mx"]);
  });

  it("open the app on Android for /access and /me/{slug}/link only, verified by the site", () => {
    expect(appConfig.expo.android.intentFilters).toEqual([
      {
        action: "VIEW",
        autoVerify: true,
        data: [
          { scheme: "https", host: "humetria.com.mx", pathPrefix: "/access/" },
          { scheme: "https", host: "humetria.com.mx", pathPattern: "/me/.*/link/.*" },
        ],
        category: ["BROWSABLE", "DEFAULT"],
      },
    ]);
  });
});
