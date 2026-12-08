// Variables Expo inlines at build time (only in the `process.env.NAME` form).
declare namespace NodeJS {
  interface ProcessEnv {
    readonly EXPO_PUBLIC_API_URL?: string;
    readonly EXPO_PUBLIC_IOS_EXTENSIONS?: string;
  }
}
