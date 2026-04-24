import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";
import { StatusBar, Style } from "@capacitor/status-bar";

const PREFERENCES_GROUP = "MoneyNote";
let preferencesReady: Promise<void> | null = null;

export function isNativeApp() {
  return Capacitor.isNativePlatform();
}

export function isAndroidApp() {
  return Capacitor.getPlatform() === "android";
}

async function ensurePreferencesReady() {
  if (!isNativeApp()) return;

  if (!preferencesReady) {
    preferencesReady = Preferences.configure({ group: PREFERENCES_GROUP }).catch(() => undefined);
  }

  await preferencesReady;
}

export async function hydratePersistentValue(key: string) {
  if (!isNativeApp()) {
    return localStorage.getItem(key);
  }

  await ensurePreferencesReady();
  const { value } = await Preferences.get({ key });
  const localValue = localStorage.getItem(key);

  if (value !== null) {
    if (value !== localValue) {
      localStorage.setItem(key, value);
    }
    return value;
  }

  if (localValue !== null) {
    await Preferences.set({ key, value: localValue });
  }

  return localValue;
}

export async function persistPersistentValue(key: string, value: string) {
  localStorage.setItem(key, value);

  if (!isNativeApp()) return;
  await ensurePreferencesReady();
  await Preferences.set({ key, value });
}

export async function removePersistentValue(key: string) {
  localStorage.removeItem(key);

  if (!isNativeApp()) return;
  await ensurePreferencesReady();
  await Preferences.remove({ key });
}

export async function bootstrapNativeShell(keysToHydrate: string[]) {
  try {
    await navigator.storage?.persist?.();
  } catch {
    // Ignore storage persistence failures and continue with the normal boot flow.
  }

  if (!isNativeApp()) return;

  await ensurePreferencesReady();
  await Promise.all(keysToHydrate.map((key) => hydratePersistentValue(key)));

  try {
    await StatusBar.setOverlaysWebView({ overlay: false });
    await StatusBar.setStyle({ style: Style.Dark });
    if (isAndroidApp()) {
      await StatusBar.setBackgroundColor({ color: "#0a0a1a" });
    }
    await StatusBar.show();
  } catch {
    // Status bar control is best-effort; the app should still boot if this fails.
  }
}
