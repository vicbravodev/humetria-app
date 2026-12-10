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

/*
 * Reanimated runs its worklets on the UI thread, which jest does not have, and its own mock (4.7) loads the native
 * initializer. Here every animation lands at once on its end value: tests read the final state.
 */
jest.mock("react-native-worklets", () => jest.requireActual<object>("react-native-worklets/src/mock"));
jest.mock("react-native-reanimated", () => {
  const { View, Text, ScrollView, Image } = jest.requireActual<typeof import("react-native")>("react-native");
  const layout = (): object => new Proxy({}, { get: (_target, key) => (key === "build" ? () => ({}) : layout) });
  const animated = { View, Text, ScrollView, Image, createAnimatedComponent: <T,>(component: T): T => component };
  const identity = <T,>(value: T): T => value;
  const curve = (): ((t: number) => number) => (t: number) => t;
  return {
    __esModule: true,
    default: animated,
    ...animated,
    useSharedValue: <T,>(value: T) => ({ value, get: () => value, set: jest.fn() }),
    useAnimatedStyle: (style: () => object) => style(),
    useAnimatedProps: (props: () => object) => props(),
    useDerivedValue: <T,>(derive: () => T) => ({ value: derive() }),
    useReducedMotion: () => false,
    withTiming: identity,
    withSpring: identity,
    withDelay: <T,>(_delay: number, value: T): T => value,
    withSequence: <T,>(...values: T[]): T | undefined => values.at(-1),
    withRepeat: identity,
    cancelAnimation: jest.fn(),
    runOnJS: identity,
    interpolate: (_value: number, _input: number[], output: number[]) => output.at(-1) ?? 0,
    Easing: { out: identity, in: identity, inOut: identity, cubic: curve(), quad: curve(), linear: curve(), bezier: curve, ease: curve() },
    FadeIn: layout(),
    FadeOut: layout(),
    FadeInDown: layout(),
    FadeInUp: layout(),
    FadeInLeft: layout(),
    FadeInRight: layout(),
    SlideInDown: layout(),
    SlideInLeft: layout(),
    SlideInRight: layout(),
    ZoomIn: layout(),
    Keyframe: function Keyframe() {
      return layout();
    },
    LinearTransition: layout(),
    LayoutAnimationConfig: ({ children }: { children: unknown }) => children,
    ReduceMotion: { System: "system", Always: "always", Never: "never" },
  };
});
