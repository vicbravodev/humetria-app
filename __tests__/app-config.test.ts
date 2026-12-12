import appConfig from "../app.json";
import { APP_VERSION } from "../lib/api";

describe("app.json", () => {
  it("addresses the worker as «usted» in the Face ID permission", () => {
    expect(appConfig.expo.plugins).toContainEqual([
      "expo-local-authentication",
      { faceIDPermission: "Permite que Humetría use Face ID para confirmar su identidad." },
    ]);
  });
});

describe("the orientation", () => {
  it("lets the code decide: upright everywhere, sideways only to trace a signature", () => {
    expect(appConfig.expo.orientation).toBe("default");
  });
});

describe("the location", () => {
  // Victor, 2026-12-08: «siempre» only for the reminder on arrival, and only when the person turns it on in Cuenta.
  it("is asked while marking, and always only for the reminder on arrival the person turns on, in «usted»", () => {
    expect(appConfig.expo.plugins).toContainEqual([
      "expo-location",
      {
        locationAlwaysPermission:
          "Solo si usted activa «Recordarme marcar al llegar»: Humetría le avisa al llegar a su centro. Su ubicación no sale del teléfono por esto.",
        locationFullAccuracyPermission: "Humetría necesita su ubicación precisa para saber si usted marca dentro de su centro de trabajo.",
        motionUsagePermission: false,
        locationWhenInUsePermission: "Permite que Humetría tome su ubicación en el momento en que usted marca su asistencia.",
        locationAlwaysAndWhenInUsePermission:
          "Solo si usted activa «Recordarme marcar al llegar»: Humetría le avisa al llegar a su centro. Su ubicación no sale del teléfono por esto.",
        isIosBackgroundLocationEnabled: false,
        isAndroidBackgroundLocationEnabled: true,
        isAndroidForegroundServiceEnabled: false,
      },
    ]);
    expect(appConfig.expo.android.permissions).toEqual(
      expect.arrayContaining(["android.permission.ACCESS_FINE_LOCATION", "android.permission.ACCESS_COARSE_LOCATION"]),
    );
  });

  it("asks for no microphone, and says every use of the camera (App Review 5.1.1(ii))", () => {
    expect(appConfig.expo.android.permissions).not.toContain("android.permission.RECORD_AUDIO");
    expect(appConfig.expo.plugins).toContainEqual([
      "expo-camera",
      {
        cameraPermission: "Humetría usa la cámara para leer el código QR de su invitación y el de su centro de trabajo al marcar, y para fotografiar los documentos de su expediente y los comprobantes de sus gastos.",
        microphonePermission: false,
        recordAudioAndroid: false,
      },
    ]);
  });

  it("never lets the photo picker block the camera: with `false` it strips CAMERA from Android and the text from iOS", () => {
    const picker = appConfig.expo.plugins.find((plugin) => Array.isArray(plugin) && plugin[0] === "expo-image-picker");
    expect(picker).toEqual([
      "expo-image-picker",
      expect.objectContaining({
        cameraPermission: "Humetría usa la cámara para leer el código QR de su invitación y el de su centro de trabajo al marcar, y para fotografiar los documentos de su expediente y los comprobantes de sus gastos.",
        photosPermission: "Permite que Humetría use la foto que usted elija para entregar un documento de su expediente o el comprobante de un gasto.",
      }),
    ]);
  });
});

describe("the iOS signature", () => {
  // Victor's paid Apple Developer team (2026-12-08): the app and its widget extension are signed by it, so the widget and
  // the Live Activity can share the App Group, and the site's apple-app-site-association names `2U3D87N9YL.mx.humetria.app`.
  it("is the team of the paid account, with the definitive bundle id", () => {
    expect(appConfig.expo.ios.appleTeamId).toBe("2U3D87N9YL");
    expect(appConfig.expo.ios.bundleIdentifier).toBe("mx.humetria.app");
  });
});

describe("the App Store submission", () => {
  // Without it, App Store Connect asks about encryption on every build. The app only uses HTTPS and signs with the phone's
  // key (authentication), which is exempt.
  it("declares that the app uses no non-exempt encryption", () => {
    expect(appConfig.expo.ios.infoPlist.ITSAppUsesNonExemptEncryption).toBe(false);
  });

  // App Review reads every purpose text: Expo's defaults are in English («Allow $(PRODUCT_NAME)…»), and the motion one
  // asked for something the app never uses.
  it("leaves no location or motion text in English for the reviewer to find", () => {
    const location = JSON.stringify(appConfig.expo.plugins.find((plugin) => Array.isArray(plugin) && plugin[0] === "expo-location"));
    expect(location).toContain('"locationAlwaysPermission":"Solo si usted activa');
    expect(location).toContain('"locationFullAccuracyPermission":"Humetría necesita su ubicación precisa');
    expect(location).toContain('"motionUsagePermission":false');
  });

  // With only Expo's English region, the App Store listed the app as English and iOS drew the permission buttons in English.
  it("is a Spanish app: its region and its language folder are Spanish", () => {
    expect(appConfig.expo.ios.infoPlist.CFBundleDevelopmentRegion).toBe("es");
    expect(appConfig.expo.locales).toEqual({ es: { ios: { CFBundleDisplayName: "Humetría" } } });
  });

  it("tells Apple the app does not track: no ads, no analytics", () => {
    expect(appConfig.expo.ios.privacyManifests).toEqual(
      expect.objectContaining({ NSPrivacyTracking: false, NSPrivacyTrackingDomains: [] }),
    );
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
  it("embeds Figtree in the build, up to the extrabold of the stamp, so the first frame already uses it", () => {
    expect(appConfig.expo.plugins).toContainEqual([
      "expo-font",
      { fonts: ["./assets/fonts/Figtree-Regular.ttf", "./assets/fonts/Figtree-Medium.ttf", "./assets/fonts/Figtree-SemiBold.ttf", "./assets/fonts/Figtree-Bold.ttf", "./assets/fonts/Figtree-ExtraBold.ttf"] },
    ]);
  });

  it("shows Humetría's own symbol in Android's notifications, in the accent, not the system's generic one", () => {
    expect(appConfig.expo.plugins).toContainEqual(["expo-notifications", { icon: "./assets/android-icon-monochrome.png", color: "#0B7A6F" }]);
  });

  it("draws Android's adaptive icon on the canvas's near-white, behind Humetría's symbol", () => {
    expect(appConfig.expo.android.adaptiveIcon.backgroundColor).toBe("#FBFDFC");
  });
});

describe("the splash screen", () => {
  // Without the plugin the iPhone opened on a blank storyboard: the symbol on the app's own background, light and dark.
  it("shows the Humetría symbol on the app's background, light and dark", () => {
    expect(appConfig.expo.plugins).toContainEqual([
      "expo-splash-screen",
      {
        image: "./assets/splash-icon.png",
        imageWidth: 120,
        resizeMode: "contain",
        backgroundColor: "#F2F6F5",
        dark: { image: "./assets/splash-icon.png", backgroundColor: "#0B1211" },
      },
    ]);
  });
});

describe("the Android permissions Google Play reviews", () => {
  // The reminder on arrival watches circles (geofencing): it needs no foreground service, and Play asks a declaration
  // with a video for every FOREGROUND_SERVICE_* the app holds.
  it("holds no location foreground service: the reminder on arrival only watches circles", () => {
    const location = appConfig.expo.plugins.find((plugin) => Array.isArray(plugin) && plugin[0] === "expo-location");
    expect(location).toEqual(["expo-location", expect.objectContaining({ isAndroidForegroundServiceEnabled: false })]);
    expect(appConfig.expo.android.blockedPermissions).toEqual(
      expect.arrayContaining(["android.permission.FOREGROUND_SERVICE_LOCATION"]),
    );
  });

  it("never draws over other apps: the system's template asks for it and Humetría does not use it", () => {
    expect(appConfig.expo.android.blockedPermissions).toEqual(expect.arrayContaining(["android.permission.SYSTEM_ALERT_WINDOW"]));
  });
});

describe("the updates over the air", () => {
  // An update only reaches builds with the same native fingerprint, so JavaScript never lands on a build without the native
  // code it expects (the hardware key, the widget, a permission).
  it("reach only builds whose native code is the same", () => {
    expect(appConfig.expo.runtimeVersion).toEqual({ policy: "fingerprint" });
  });

  it("come from Humetría's EAS project", () => {
    expect(appConfig.expo.updates.url).toBe(`https://u.expo.dev/${appConfig.expo.extra.eas.projectId}`);
  });

  // Checked at launch and downloaded in the background: opening the app never waits on the network to mark.
  it("never make the app wait at launch", () => {
    expect(appConfig.expo.updates.checkAutomatically).toBe("ON_LOAD");
    expect(appConfig.expo.updates.fallbackToCacheTimeout).toBe(0);
  });
});

describe("the version the app tells the server", () => {
  // The server turns away versions under WORKER_APP_MIN_VERSION (426, «Actualice la app»), so the header has to move with
  // every store release; the release workflow also refuses a tag that is not this version.
  it("is the version in app.json", () => {
    expect(APP_VERSION).toBe(appConfig.expo.version);
  });
});

describe("the store release", () => {
  // Each store release moves these three together; the stores refuse a build number they already have.
  it("is 1.2.1, iOS build 4 and Android versionCode 5", () => {
    expect(appConfig.expo.version).toBe("1.2.1");
    expect(appConfig.expo.ios.buildNumber).toBe("4");
    expect(appConfig.expo.android.versionCode).toBe(5);
  });
});

describe("the Android push", () => {
  // FCM needs the Firebase config inside the build: without it the phone gets no token and no notice reaches it.
  it("builds with the Firebase file of the Humetria project, for this package", () => {
    const { android } = appConfig.expo;
    expect(android).toHaveProperty("googleServicesFile", "./google-services.json");
    const firebase: unknown = jest.requireActual("../google-services.json");
    expect(firebase).toMatchObject({
      project_info: { project_id: "humetria-7f38a" },
      client: [{ client_info: { android_client_info: { package_name: android.package } } }],
    });
  });
});
