// The real provider measures the device; tests get fixed insets.
jest.mock("react-native-safe-area-context", () =>
  jest.requireActual<{ default: object }>("react-native-safe-area-context/jest/mock").default,
);
