// Cross-platform Face ID / Touch ID / Android Fingerprint verification
// Ported from Android BiometricHelper.kt
import * as LocalAuthentication from 'expo-local-authentication';

export async function canUseBiometrics(): Promise<boolean> {
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    if (!hasHardware) return false;
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();
    return isEnrolled;
  } catch {
    return false;
  }
}

export async function verifyOwnerBiometric(options: {
  promptMessage: string;
  cancelLabel?: string;
  onSuccess: () => void;
  onFailedAttempt: () => void;
  onError: (message: string) => void;
}): Promise<void> {
  try {
    const available = await canUseBiometrics();
    if (!available) {
      options.onError('Biometric authentication is not enrolled on this device.');
      return;
    }

    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: options.promptMessage,
      cancelLabel: options.cancelLabel ?? 'Use PIN',
      disableDeviceFallback: true,
    });

    if (result.success) {
      options.onSuccess();
      return;
    }

    const err = result.error;
    // User pressed cancel / "Use PIN" / system cancelled — don't treat as theft attempt
    if (err === 'user_cancel' || err === 'app_cancel' || err === 'system_cancel' || err === 'user_fallback') {
      return;
    }

    if (err === 'authentication_failed' || err === 'lockout') {
      options.onFailedAttempt();
      return;
    }

    options.onError(err ? `Biometric check unavailable (${err})` : 'Biometric check failed.');
  } catch (e) {
    options.onError(e instanceof Error ? e.message : 'Unable to launch biometric verification.');
  }
}
