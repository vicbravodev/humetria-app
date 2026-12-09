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

describe("the upload to App Store Connect", () => {
  // The app Victor created in App Store Connect (2026-12-08). Not a secret: it is the number in the App Store's address.
  it("goes to Humetría's app, signed by Victor's team", () => {
    expect(easConfig.submit.production.ios).toEqual({ ascAppId: "6844749333", appleTeamId: "2U3D87N9YL" });
  });
});

describe("the channels", () => {
  it("send each build's updates to its own channel", () => {
    expect(easConfig.build.development.channel).toBe("development");
    expect(easConfig.build.preview.channel).toBe("preview");
    expect(easConfig.build.production.channel).toBe("production");
  });

  it("give the development build the development client, installed without a store", () => {
    expect(easConfig.build.development).toMatchObject({ developmentClient: true, distribution: "internal" });
  });

  // What Victor tries on his phones never writes real data.
  it("point the test builds at staging", () => {
    expect(easConfig.build.preview.env.EXPO_PUBLIC_API_URL).toBe("https://staging.humetria.com.mx");
  });
});
