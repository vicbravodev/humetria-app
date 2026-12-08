// The real provider measures the device; tests get fixed insets.
jest.mock("react-native-safe-area-context", () =>
  jest.requireActual<{ default: object }>("react-native-safe-area-context/jest/mock").default,
);

// Widgets and Live Activities live in an iOS extension: jest has no native module for them.
jest.mock("expo-widgets", () => ({
  createWidget: () => ({ updateSnapshot: jest.fn(), reload: jest.fn() }),
  createLiveActivity: () => ({ start: jest.fn(), getInstances: jest.fn(() => []) }),
}));

// The theme reads the company's saved look; a test that does not care gets the library's own memory store.
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<object>("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
