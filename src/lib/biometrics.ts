import { BiometryType, NativeBiometric } from "@capgo/capacitor-native-biometric";
import { getSecuritySettings, updateSecuritySettings } from "./app-security";
import { isNativeApp } from "./capacitor-shell";

const BIOMETRIC_SERVER = "com.moneynote.dev.egy";
const BIOMETRIC_USERNAME = "MoneyNote";

export interface BiometricAvailability {
  isAvailable: boolean;
  biometryType: BiometryType;
}

export function biometricLabel(type: BiometryType) {
  switch (type) {
    case BiometryType.FACE_ID:
    case BiometryType.FACE_AUTHENTICATION:
      return "بصمة الوجه";
    case BiometryType.IRIS_AUTHENTICATION:
      return "بصمة العين";
    case BiometryType.FINGERPRINT:
    case BiometryType.TOUCH_ID:
      return "بصمة الإصبع";
    case BiometryType.MULTIPLE:
      return "البصمة";
    default:
      return "البصمة";
  }
}

export async function getBiometricAvailability(): Promise<BiometricAvailability> {
  if (!isNativeApp()) {
    return { isAvailable: false, biometryType: BiometryType.NONE };
  }

  try {
    const result = await NativeBiometric.isAvailable({ useFallback: true });
    return {
      isAvailable: result.isAvailable,
      biometryType: result.biometryType,
    };
  } catch {
    return { isAvailable: false, biometryType: BiometryType.NONE };
  }
}

export async function syncBiometricCredential() {
  if (!isNativeApp()) return false;

  const settings = getSecuritySettings();
  if (!settings.pinEnabled || !settings.pinHash || !settings.biometricEnabled) {
    return false;
  }

  try {
    await NativeBiometric.setCredentials({
      username: BIOMETRIC_USERNAME,
      password: settings.pinHash,
      server: BIOMETRIC_SERVER,
    });
    return true;
  } catch {
    updateSecuritySettings({ biometricEnabled: false });
    return false;
  }
}

export async function enableBiometricUnlock() {
  const availability = await getBiometricAvailability();
  const settings = getSecuritySettings();

  if (!availability.isAvailable) {
    throw new Error("هذا الجهاز لا يدعم البصمة أو لم يتم تسجيلها بعد.");
  }

  if (!settings.pinEnabled || !settings.pinHash) {
    throw new Error("فعّل رمز PIN أولًا قبل تشغيل البصمة.");
  }

  await NativeBiometric.verifyIdentity({
    reason: "تفعيل البصمة لفتح تطبيق MoneyNote",
    title: "تفعيل البصمة",
    subtitle: "تأكيد هوية صاحب الجهاز",
    description: "استخدم البصمة أو الوجه لتفعيل فتح التطبيق بسرعة.",
    negativeButtonText: "إلغاء",
    maxAttempts: 3,
    useFallback: true,
  });

  await NativeBiometric.setCredentials({
    username: BIOMETRIC_USERNAME,
    password: settings.pinHash,
    server: BIOMETRIC_SERVER,
  });

  updateSecuritySettings({ biometricEnabled: true });
  return availability;
}

export async function disableBiometricUnlock() {
  if (isNativeApp()) {
    try {
      await NativeBiometric.deleteCredentials({ server: BIOMETRIC_SERVER });
    } catch {
      // Ignore best-effort cleanup failures.
    }
  }

  updateSecuritySettings({ biometricEnabled: false });
}

export async function verifyBiometricUnlock() {
  const settings = getSecuritySettings();
  if (!settings.biometricEnabled || !settings.pinHash || !isNativeApp()) {
    return false;
  }

  try {
    await NativeBiometric.verifyIdentity({
      reason: "فتح تطبيق MoneyNote",
      title: "فتح التطبيق",
      subtitle: "تحقق بالبصمة أو الوجه",
      description: "أثبت ملكيتك للجهاز لفتح التطبيق.",
      negativeButtonText: "استخدام PIN",
      maxAttempts: 3,
      useFallback: true,
    });

    const credentials = await NativeBiometric.getCredentials({ server: BIOMETRIC_SERVER });
    return credentials.password === settings.pinHash;
  } catch {
    return false;
  }
}
