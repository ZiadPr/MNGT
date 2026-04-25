import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";
import { StatusBar, Style } from "@capacitor/status-bar";

const PREFERENCES_GROUP = "MoneyNote";
const persistentCache = new Map<string, string>();

let preferencesReady: Promise<void> | null = null;

export const STORAGE_WARNING_EVENT = "mn-storage-warning";

export interface StorageWarningDetail {
  code: "quota" | "write" | "read";
  source: string;
  message: string;
}

export function isNativeApp() {
  return Capacitor.isNativePlatform();
}

export function isAndroidApp() {
  return Capacitor.getPlatform() === "android";
}

export function isQuotaExceededError(error: unknown) {
  if (error instanceof DOMException) {
    return error.name === "QuotaExceededError" || error.name === "NS_ERROR_DOM_QUOTA_REACHED";
  }

  return typeof error === "object" && error !== null && "message" in error
    ? /quota|storage/i.test(String(error.message))
    : false;
}

export function emitStorageWarning(detail: StorageWarningDetail) {
  window.dispatchEvent(new CustomEvent<StorageWarningDetail>(STORAGE_WARNING_EVENT, { detail }));
}

async function ensurePreferencesReady() {
  if (!isNativeApp()) return;

  if (!preferencesReady) {
    preferencesReady = Preferences.configure({ group: PREFERENCES_GROUP }).catch(() => undefined);
  }

  await preferencesReady;
}

export function readPersistentValueSync(key: string) {
  if (!isNativeApp()) {
    return localStorage.getItem(key);
  }

  return persistentCache.get(key) ?? null;
}

export async function readPersistentValue(key: string) {
  if (!isNativeApp()) {
    try {
      return localStorage.getItem(key);
    } catch (error) {
      emitStorageWarning({
        code: isQuotaExceededError(error) ? "quota" : "read",
        source: key,
        message: "تعذر قراءة البيانات المحلية من المتصفح.",
      });
      return null;
    }
  }

  if (persistentCache.has(key)) {
    return persistentCache.get(key) ?? null;
  }

  await ensurePreferencesReady();

  try {
    const { value } = await Preferences.get({ key });
    if (value === null) {
      persistentCache.delete(key);
      return null;
    }

    persistentCache.set(key, value);
    return value;
  } catch (error) {
    emitStorageWarning({
      code: "read",
      source: key,
      message: "تعذر قراءة البيانات المحفوظة على الجهاز.",
    });
    return persistentCache.get(key) ?? null;
  }
}

export async function hydratePersistentValue(key: string) {
  return readPersistentValue(key);
}

export async function persistPersistentValue(key: string, value: string) {
  persistentCache.set(key, value);

  if (!isNativeApp()) {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch (error) {
      emitStorageWarning({
        code: isQuotaExceededError(error) ? "quota" : "write",
        source: key,
        message: "امتلأت مساحة التخزين المحلية. حرر بعض المساحة ثم حاول مرة أخرى.",
      });
      return false;
    }
  }

  await ensurePreferencesReady();

  try {
    await Preferences.set({ key, value });
    return true;
  } catch (error) {
    emitStorageWarning({
      code: isQuotaExceededError(error) ? "quota" : "write",
      source: key,
      message: "تعذر حفظ البيانات على الجهاز. تحقق من مساحة التخزين ثم أعد المحاولة.",
    });
    return false;
  }
}

export async function removePersistentValue(key: string) {
  persistentCache.delete(key);

  if (!isNativeApp()) {
    try {
      localStorage.removeItem(key);
    } catch {
      emitStorageWarning({
        code: "write",
        source: key,
        message: "تعذر إزالة بعض البيانات المحلية من المتصفح.",
      });
    }
    return;
  }

  await ensurePreferencesReady();

  try {
    await Preferences.remove({ key });
  } catch {
    emitStorageWarning({
      code: "write",
      source: key,
      message: "تعذر تحديث التخزين المحلي على الجهاز.",
    });
  }
}

export async function bootstrapNativeShell(keysToHydrate: string[]) {
  try {
    await navigator.storage?.persist?.();
  } catch {
    // Best-effort only.
  }

  if (isNativeApp()) {
    document.documentElement.classList.add("native-shell");
    document.body.classList.add("native-shell");
  }

  await Promise.all(keysToHydrate.map((key) => hydratePersistentValue(key)));

  if (!isNativeApp()) return;

  try {
    await StatusBar.setOverlaysWebView({ overlay: false });
    await StatusBar.setStyle({ style: Style.Dark });
    if (isAndroidApp()) {
      await StatusBar.setBackgroundColor({ color: "#0a0a1a" });
    }
    await StatusBar.show();
  } catch {
    // Best-effort only.
  }
}
