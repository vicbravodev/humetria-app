import CryptoKit
import ExpoModulesCore
import LocalAuthentication
import Security

/// The key of the phone in the Secure Enclave (criterio 5.1): it is created there, never leaves it, and signs only after
/// Face ID, Touch ID or the passcode. A new fingerprint or face does not lose it; removing the passcode does.
public class HardwareKeyModule: Module {
  public func definition() -> ModuleDefinition {
    Name("HardwareKey")

    Function("isSupported") { () -> Bool in
      SecureEnclave.isAvailable
    }

    AsyncFunction("createKey") { (alias: String) throws -> String in
      deleteKey(alias)
      var error: Unmanaged<CFError>?
      guard let access = SecAccessControlCreateWithFlags(
        kCFAllocatorDefault,
        kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly,
        [.privateKeyUsage, .userPresence],
        &error
      ) else {
        throw KeyException("key_unavailable")
      }
      let attributes: [String: Any] = [
        kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom,
        kSecAttrKeySizeInBits as String: 256,
        kSecAttrTokenID as String: kSecAttrTokenIDSecureEnclave,
        kSecPrivateKeyAttrs as String: [
          kSecAttrIsPermanent as String: true,
          kSecAttrApplicationTag as String: tag(alias),
          kSecAttrAccessControl as String: access,
        ] as [String: Any],
      ]
      guard let privateKey = SecKeyCreateRandomKey(attributes as CFDictionary, &error),
            let publicKey = SecKeyCopyPublicKey(privateKey),
            let point = SecKeyCopyExternalRepresentation(publicKey, &error) as Data? else {
        throw KeyException("key_unavailable")
      }
      return point.base64EncodedString()
    }

    AsyncFunction("sign") { (alias: String, message: String, prompt: String) throws -> String in
      guard let data = Data(base64Encoded: message) else {
        throw KeyException("invalid_message")
      }
      let context = LAContext()
      context.localizedReason = prompt
      let query: [String: Any] = [
        kSecClass as String: kSecClassKey,
        kSecAttrApplicationTag as String: tag(alias),
        kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom,
        kSecReturnRef as String: true,
        kSecUseAuthenticationContext as String: context,
      ]
      var item: CFTypeRef?
      guard SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess, let found = item,
            CFGetTypeID(found) == SecKeyGetTypeID() else {
        throw KeyException("key_missing")
      }
      // The type was checked just above: a key reference is all a key query returns.
      let privateKey = unsafeDowncast(found, to: SecKey.self)
      var error: Unmanaged<CFError>?
      guard let signature = SecKeyCreateSignature(privateKey, .ecdsaSignatureMessageX962SHA256, data as CFData, &error) as Data? else {
        let code = error.map { CFErrorGetCode($0.takeRetainedValue()) } ?? 0
        let cancelled = code == LAError.userCancel.rawValue || code == LAError.systemCancel.rawValue || code == LAError.appCancel.rawValue
          || code == Int(errSecUserCanceled)
        throw KeyException(cancelled ? "cancelled" : "sign_failed")
      }
      return signature.base64EncodedString()
    }

    AsyncFunction("deleteKey") { (alias: String) in
      deleteKey(alias)
    }
  }

  private func tag(_ alias: String) -> Data {
    Data("mx.humetria.app.key.\(alias)".utf8)
  }

  private func deleteKey(_ alias: String) {
    let query: [String: Any] = [
      kSecClass as String: kSecClassKey,
      kSecAttrApplicationTag as String: tag(alias),
    ]
    SecItemDelete(query as CFDictionary)
  }
}

/// The reason reaches JavaScript as the error's code: `cancelled`, `key_missing`, `key_unavailable`, `sign_failed`.
final class KeyException: Exception, @unchecked Sendable {
  private let failure: String

  init(_ failure: String) {
    self.failure = failure
    super.init()
  }

  override var code: String {
    failure
  }

  override var reason: String {
    "The key of the phone could not be used: \(failure)"
  }
}
