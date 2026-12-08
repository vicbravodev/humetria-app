import appConfig from "../app.json";

describe("app.json", () => {
  it("addresses the worker as «usted» in the Face ID permission", () => {
    expect(appConfig.expo.plugins).toContainEqual([
      "expo-local-authentication",
      { faceIDPermission: "Permite que Humetría use Face ID para confirmar su identidad." },
    ]);
  });
});

describe("the location", () => {
  it("is asked only while marking, in «usted», and never in the background", () => {
    expect(appConfig.expo.plugins).toContainEqual([
      "expo-location",
      {
        locationWhenInUsePermission:
          "Permite que Humetría tome su ubicación solo en el momento en que usted marca su asistencia.",
        isIosBackgroundLocationEnabled: false,
        isAndroidBackgroundLocationEnabled: false,
      },
    ]);
    expect(appConfig.expo.android.permissions).toEqual(
      expect.arrayContaining(["android.permission.ACCESS_FINE_LOCATION", "android.permission.ACCESS_COARSE_LOCATION"]),
    );
    expect(appConfig.expo.android.permissions).not.toContain("android.permission.ACCESS_BACKGROUND_LOCATION");
  });

  it("asks for no microphone: the camera only reads the center's code", () => {
    expect(appConfig.expo.android.permissions).not.toContain("android.permission.RECORD_AUDIO");
    expect(appConfig.expo.plugins).toContainEqual([
      "expo-camera",
      {
        cameraPermission: "Permite que Humetría acceda a la cámara para leer el código QR del centro de trabajo.",
        microphonePermission: false,
        recordAudioAndroid: false,
      },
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

describe("the typeface", () => {
  it("embeds Figtree in the build, so the first frame already uses it", () => {
    expect(appConfig.expo.plugins).toContainEqual([
      "expo-font",
      { fonts: ["./assets/fonts/Figtree-Regular.ttf", "./assets/fonts/Figtree-Medium.ttf", "./assets/fonts/Figtree-SemiBold.ttf"] },
    ]);
  });
});
