import easConfig from "../eas.json";

describe("the production build", () => {
  it("is the bundle Google Play takes (AAB), not an APK", () => {
    expect(easConfig.build.production.android.buildType).toBe("app-bundle");
  });

  it("talks to Humetría's production site, never to localhost", () => {
    expect(easConfig.build.production.env.EXPO_PUBLIC_API_URL).toBe("https://humetria.com.mx");
  });

  it("lets EAS count the builds, so every upload to Play carries a new version code", () => {
    expect(easConfig.cli.appVersionSource).toBe("remote");
    expect(easConfig.build.production.autoIncrement).toBe(true);
  });
});

describe("the upload to Google Play", () => {
  // The service account's key lives in EAS's credentials, never in the repository.
  it("goes to the closed test as a draft, which is published from Play Console", () => {
    expect(easConfig.submit.production.android).toEqual({ track: "alpha", releaseStatus: "draft" });
  });
});
