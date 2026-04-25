import { useEffect, useState } from "react";
import { SplashScreen } from "@capacitor/splash-screen";
import { isNativeApp } from "@/lib/capacitor-shell";

const MIN_SPLASH_MS = 1150;
const EXIT_ANIMATION_MS = 420;

type SplashPhase = "visible" | "closing" | "hidden";

export function StartupSplash({
  children,
  ready = true,
}: {
  children: React.ReactNode;
  ready?: boolean;
}) {
  const nativeApp = isNativeApp();
  const [minDelayDone, setMinDelayDone] = useState(false);
  const [phase, setPhase] = useState<SplashPhase>("visible");

  useEffect(() => {
    const minDelayTimer = window.setTimeout(() => {
      setMinDelayDone(true);
    }, MIN_SPLASH_MS);

    return () => {
      window.clearTimeout(minDelayTimer);
    };
  }, []);

  useEffect(() => {
    if (!nativeApp) return;
    void SplashScreen.hide({ fadeOutDuration: 0 });
  }, [nativeApp]);

  useEffect(() => {
    if (!(ready && minDelayDone) || phase !== "visible") return;

    setPhase("closing");
    const timer = window.setTimeout(() => {
      setPhase("hidden");
    }, EXIT_ANIMATION_MS);

    return () => window.clearTimeout(timer);
  }, [minDelayDone, phase, ready]);

  const showSplash = phase !== "hidden";

  return (
    <>
      {showSplash ? (
        <div
          className={`fixed inset-0 z-[90] overflow-hidden bg-background ${
            phase === "closing" ? "pointer-events-none opacity-0" : "opacity-100"
          } transition-opacity`}
          style={{ transitionDuration: `${EXIT_ANIMATION_MS}ms` }}
          aria-hidden="true"
        >
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,hsl(var(--primary)/0.18),transparent_55%)]" />
          <div className="absolute -top-20 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-primary/10 blur-3xl" />
          <div className="absolute bottom-0 left-1/2 h-64 w-80 -translate-x-1/2 rounded-full bg-accent/10 blur-3xl" />

          <div
            className={`relative flex min-h-screen flex-col items-center justify-center px-8 text-center transition-all ${
              phase === "closing" ? "translate-y-3 scale-95 blur-[2px]" : "translate-y-0 scale-100"
            }`}
            style={{ transitionDuration: `${EXIT_ANIMATION_MS}ms` }}
          >
            <div className="-translate-y-6 sm:-translate-y-8">
              <p className="font-brand-display text-[3rem] font-black tracking-[-0.06em] text-foreground sm:text-[3.35rem]">
                موني نوت
              </p>
            </div>

            <div className="absolute inset-x-0 bottom-20 space-y-1 text-center sm:bottom-24">
              <p className="text-sm font-semibold tracking-[0.08em] text-primary/90">تطوير</p>
              <p className="font-ui text-[1.85rem] font-black tracking-[-0.04em] text-foreground sm:text-[2.15rem]">
                زياد يحيى
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {children}
    </>
  );
}
