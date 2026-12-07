// react-native-mmkv ships its own in-memory mock under Jest, but it still
// imports the native Nitro bridge at load time. Stub the bridge only.
jest.mock("react-native-nitro-modules", () => ({
  NitroModules: {},
}));
