import { useCallback, useEffect, useState } from "react";
import { App as NativeApp } from "@capacitor/app";
import { Fingerprint, KeyRound, LockKeyhole, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { biometricLabel, getBiometricAvailability, verifyBiometricUnlock } from "@/lib/biometrics";
import { isNativeApp } from "@/lib/capacitor-shell";
import { logSecurity } from "@/lib/db";
import {
  getSecuritySettings,
  isAppLockRequired,
  lockAppSession,
  LOCK_CHANGED_EVENT,
  SECURITY_CHANGED_EVENT,
  unlockAppSession,
  verifyPin,
} from "@/lib/app-security";

export function AppLockGate({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [pinEnabled, setPinEnabled] = useState(false);
  const [locked, setLocked] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [biometricLabelText, setBiometricLabelText] = useState("البصمة");
  const [pin, setPin] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [biometricBusy, setBiometricBusy] = useState(false);
  const [autoBiometricAttempted, setAutoBiometricAttempted] = useState(false);

  const syncState = useCallback(() => {
    const settings = getSecuritySettings();
    setPinEnabled(settings.pinEnabled);
    setBiometricEnabled(settings.biometricEnabled);
    setLocked(isAppLockRequired());
    if (!isAppLockRequired()) {
      setAutoBiometricAttempted(false);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    const loadBiometricLabel = async () => {
      const availability = await getBiometricAvailability();
      if (availability.isAvailable) {
        setBiometricLabelText(biometricLabel(availability.biometryType));
      }
    };

    void loadBiometricLabel();
  }, []);

  useEffect(() => {
    syncState();

    const handleLifecycleLock = (shouldLock: boolean) => {
      const settings = getSecuritySettings();
      if (shouldLock && settings.pinEnabled && settings.lockOnBackground) {
        lockAppSession();
      }
    };

    const onVisibilityChange = () => {
      handleLifecycleLock(document.hidden);
    };

    const onPageHide = () => {
      handleLifecycleLock(true);
    };

    window.addEventListener(SECURITY_CHANGED_EVENT, syncState);
    window.addEventListener(LOCK_CHANGED_EVENT, syncState);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", onPageHide);

    const nativeListeners: Array<{ remove: () => Promise<void> }> = [];
    if (isNativeApp()) {
      void NativeApp.addListener("appStateChange", ({ isActive }) => {
        handleLifecycleLock(!isActive);
        if (isActive) {
          syncState();
        }
      }).then((listener) => nativeListeners.push(listener));

      void NativeApp.addListener("resume", () => {
        syncState();
      }).then((listener) => nativeListeners.push(listener));
    }

    return () => {
      window.removeEventListener(SECURITY_CHANGED_EVENT, syncState);
      window.removeEventListener(LOCK_CHANGED_EVENT, syncState);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", onPageHide);
      nativeListeners.forEach((listener) => void listener.remove());
    };
  }, [syncState]);

  const unlock = async () => {
    setSubmitting(true);
    setError("");

    const ok = await verifyPin(pin.trim());
    if (!ok) {
      setError("رمز PIN غير صحيح");
      await logSecurity("pin", "محاولة فتح فاشلة برمز PIN");
      setSubmitting(false);
      return;
    }

    unlockAppSession();
    await logSecurity("pin", "تم فتح التطبيق برمز PIN");
    setPin("");
    setSubmitting(false);
    syncState();
  };

  const unlockWithBiometric = useCallback(async () => {
    setBiometricBusy(true);
    setError("");

    const ok = await verifyBiometricUnlock();
    if (!ok) {
      await logSecurity("biometric", "فشلت محاولة فتح التطبيق بالبصمة");
      setError(`تعذر التحقق عبر ${biometricLabelText}. استخدم رمز PIN للمتابعة.`);
      setBiometricBusy(false);
      return false;
    }

    unlockAppSession();
    await logSecurity("biometric", "تم فتح التطبيق بالبصمة");
    setError("");
    setPin("");
    setBiometricBusy(false);
    syncState();
    return true;
  }, [biometricLabelText, syncState]);

  useEffect(() => {
    if (!locked || !pinEnabled || !biometricEnabled || biometricBusy || autoBiometricAttempted) return;
    setAutoBiometricAttempted(true);
    void unlockWithBiometric();
  }, [autoBiometricAttempted, biometricBusy, biometricEnabled, locked, pinEnabled, unlockWithBiometric]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="size-12 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
      </div>
    );
  }

  if (!pinEnabled || !locked) {
    return <>{children}</>;
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-background px-5 py-8">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[radial-gradient(circle_at_top,hsl(var(--primary)/0.26),transparent_72%)]" />
      <div className="pointer-events-none absolute inset-x-8 bottom-0 h-56 rounded-full bg-[radial-gradient(circle,hsl(var(--accent)/0.12),transparent_70%)] blur-3xl" />

      <div className="relative flex min-h-[calc(100vh-4rem)] items-center justify-center">
        <Card className="w-full max-w-sm border-primary/20 bg-card/95 p-6 shadow-[0_24px_80px_-28px_hsl(var(--primary)/0.55)] backdrop-blur-xl">
          <div className="space-y-5 text-center">
            <div className="mx-auto flex size-16 items-center justify-center rounded-[1.75rem] bg-gradient-primary shadow-glow">
              <LockKeyhole className="size-8 text-primary-foreground" />
            </div>

            <div className="space-y-1.5">
              <p className="font-ui text-3xl font-black tracking-tight">MoneyNote</p>
              <p className="text-sm text-muted-foreground">
                التطبيق مقفل محليًا. افتحه عبر رمز PIN أو {biometricLabelText} إذا كانت مفعّلة.
              </p>
            </div>

            <div className="rounded-2xl border border-border/50 bg-secondary/20 p-3 text-start">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <ShieldCheck className="size-4 text-primary" />
                حماية محلية على هذا الجهاز
              </div>
              <p className="mt-1 text-xs leading-6 text-muted-foreground">
                عند الرجوع أو تصغير التطبيق سيطلب منك الرمز مرة أخرى إذا كان خيار القفل التلقائي مفعّلًا.
              </p>
            </div>

            <div className="space-y-2 text-start">
              <label className="flex items-center gap-1.5 text-xs font-semibold">
                <KeyRound className="size-3.5 text-primary" />
                رمز PIN
              </label>
              <Input
                type="password"
                inputMode="numeric"
                autoFocus
                maxLength={8}
                value={pin}
                onChange={(event) => {
                  setPin(event.target.value.replace(/\D/g, "").slice(0, 8));
                  if (error) setError("");
                }}
                onKeyDown={(event) => event.key === "Enter" && pin.trim().length >= 4 && unlock()}
                placeholder="أدخل الرمز"
                className="h-12 border-border/60 bg-background/70 text-center text-lg tracking-[0.32em] num-en"
              />
              {error ? <p className="text-xs text-destructive">{error}</p> : null}
            </div>

            {biometricEnabled ? (
              <Button
                onClick={() => void unlockWithBiometric()}
                disabled={biometricBusy || submitting}
                variant="outline"
                className="h-11 w-full border-primary/30 text-primary"
              >
                <Fingerprint className="me-2 size-4" />
                {biometricBusy ? `جارٍ التحقق عبر ${biometricLabelText}` : `استخدام ${biometricLabelText}`}
              </Button>
            ) : null}

            <Button
              onClick={unlock}
              disabled={submitting || biometricBusy || pin.trim().length < 4}
              className="h-12 w-full bg-gradient-primary text-base font-bold shadow-glow"
            >
              {submitting ? "جارٍ التحقق" : "فتح التطبيق"}
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
