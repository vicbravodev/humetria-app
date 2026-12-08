import { requireOptionalNativeModule } from "expo";

/** The phone's key in the Secure Enclave or the Android Keystore (`ios/`, `android/`). Base64 in and out, not base64url. */
export interface HardwareKeyModule {
  isSupported: () => boolean;
  /** Creates the key under `alias` (replacing one with that alias) and gives its point `04‖X‖Y`. */
  createKey: (alias: string) => Promise<string>;
  /** Asks for Face ID, Touch ID, the fingerprint or the screen lock with `prompt`, then signs `message`: ECDSA SHA-256, DER. */
  sign: (alias: string, message: string, prompt: string) => Promise<string>;
  deleteKey: (alias: string) => Promise<void>;
}

/** Null in Expo Go, on the web and in tests: the app then keeps its key in software (SecureStore). */
export const HardwareKey = requireOptionalNativeModule<HardwareKeyModule>("HardwareKey");
