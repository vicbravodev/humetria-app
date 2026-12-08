package mx.humetria.hardwarekey

import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.security.keystore.KeyProperties
import android.security.keystore.StrongBoxUnavailableException
import android.util.Base64
import androidx.biometric.BiometricManager.Authenticators
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.math.BigInteger
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.PrivateKey
import java.security.Signature
import java.security.interfaces.ECPublicKey
import java.security.spec.ECGenParameterSpec

/** The reason reaches JavaScript as the error's code: `cancelled`, `key_missing`, `key_unavailable`, `sign_failed`. */
class KeyException(name: String) : CodedException(name, "The key of the phone could not be used: $name", null)

/**
 * The key of the phone in the Android Keystore (StrongBox when the phone has it), criterio 5.1: created there, never leaves it,
 * and signs only after the fingerprint, the face or the screen lock. A new fingerprint does not lose it.
 */
class HardwareKeyModule : Module() {
  private val keyStore: KeyStore by lazy { KeyStore.getInstance(STORE).apply { load(null) } }

  override fun definition() = ModuleDefinition {
    Name("HardwareKey")

    // A key bound to the biometrics or the screen lock in one prompt needs Android 11.
    Function("isSupported") { Build.VERSION.SDK_INT >= Build.VERSION_CODES.R }

    AsyncFunction("createKey") { alias: String ->
      keyStore.deleteEntry(alias)
      val point = try {
        generate(alias, strongBox = true)
      } catch (_: StrongBoxUnavailableException) {
        generate(alias, strongBox = false)
      }
      Base64.encodeToString(point, Base64.NO_WRAP)
    }

    AsyncFunction("sign") { alias: String, message: String, prompt: String, promise: Promise ->
      val activity = appContext.currentActivity as? FragmentActivity ?: throw KeyException("key_unavailable")
      val key = keyStore.getKey(alias, null) as? PrivateKey ?: throw KeyException("key_missing")
      val signature = Signature.getInstance("SHA256withECDSA")
      try {
        signature.initSign(key)
      } catch (_: KeyPermanentlyInvalidatedException) {
        throw KeyException("key_missing")
      }
      val bytes = Base64.decode(message, Base64.NO_WRAP)
      activity.runOnUiThread { ask(activity, prompt, signature, bytes, promise) }
    }

    AsyncFunction("deleteKey") { alias: String -> keyStore.deleteEntry(alias) }
  }

  private fun generate(alias: String, strongBox: Boolean): ByteArray {
    val spec = KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_SIGN)
      .setAlgorithmParameterSpec(ECGenParameterSpec("secp256r1"))
      .setDigests(KeyProperties.DIGEST_SHA256)
      .setUserAuthenticationRequired(true)
      .setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG or KeyProperties.AUTH_DEVICE_CREDENTIAL)
      .setInvalidatedByBiometricEnrollment(false)
      .setIsStrongBoxBacked(strongBox)
      .build()
    val generator = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, STORE)
    generator.initialize(spec)
    val public = generator.generateKeyPair().public as? ECPublicKey ?: throw KeyException("key_unavailable")
    return byteArrayOf(0x04) + scalar(public.w.affineX) + scalar(public.w.affineY)
  }

  private fun ask(activity: FragmentActivity, prompt: String, signature: Signature, bytes: ByteArray, promise: Promise) {
    val callback = object : BiometricPrompt.AuthenticationCallback() {
      override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
        val unlocked = result.cryptoObject?.signature
        if (unlocked == null) {
          promise.reject(KeyException("sign_failed"))
          return
        }
        unlocked.update(bytes)
        promise.resolve(Base64.encodeToString(unlocked.sign(), Base64.NO_WRAP))
      }

      override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
        val cancelled = errorCode == BiometricPrompt.ERROR_USER_CANCELED || errorCode == BiometricPrompt.ERROR_NEGATIVE_BUTTON ||
          errorCode == BiometricPrompt.ERROR_CANCELED
        promise.reject(KeyException(if (cancelled) "cancelled" else "sign_failed"))
      }
    }
    val info = BiometricPrompt.PromptInfo.Builder()
      .setTitle(prompt)
      .setAllowedAuthenticators(Authenticators.BIOMETRIC_STRONG or Authenticators.DEVICE_CREDENTIAL)
      .build()
    BiometricPrompt(activity, ContextCompat.getMainExecutor(activity), callback)
      .authenticate(info, BiometricPrompt.CryptoObject(signature))
  }

  private companion object {
    const val STORE = "AndroidKeyStore"
    const val SCALAR = 32

    /** A coordinate as exactly 32 bytes: BigInteger drops leading zeros and may add a sign byte. */
    fun scalar(value: BigInteger): ByteArray {
      val bytes = value.toByteArray().dropWhile { it == 0.toByte() }.toByteArray()
      return ByteArray(SCALAR - bytes.size) + bytes
    }
  }
}
