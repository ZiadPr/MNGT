import { useEffect, useState } from "react";
import { SplashScreen } from "@capacitor/splash-screen";
import { isNativeApp } from "@/lib/capacitor-shell";

const MIN_SPLASH_MS_WEB = 1300;
const MIN_SPLASH_MS_NATIVE = 700;
const MAX_WAIT_FOR_FONTS_MS = 1500;

export function StartupSplash({ children }: { children: React.ReactNode }) {
  const nativeApp = isNativeApp();
  const [minDelayDone, setMinDelayDone] = useState(false);
  const [fontsReady, setFontsReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const minDelayTimer = window.setTimeout(() => {
      if (!cancelled) {
        setMinDelayDone(true);
      }
    }, nativeApp ? MIN_SPLASH_MS_NATIVE : MIN_SPLASH_MS_WEB);

    const readyFonts = async () => {
      try {
        if ("fonts" in document) {
          await Promise.all([
            document.fonts.load('900 48px "Thmanyah Serif Display"'),
            document.fonts.load('700 24px "Thmanyah Sans"'),
            document.fonts.ready,
          ]);
        }
      } finally {
        if (!cancelled) {
          setFontsReady(true);
        }
      }
    };

    void readyFonts();

    const fallbackTimer = window.setTimeout(() => {
      if (!cancelled) {
        setFontsReady(true);
      }
    }, MAX_WAIT_FOR_FONTS_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(minDelayTimer);
      window.clearTimeout(fallbackTimer);
    };
  }, [nativeApp]);

  const appReady = minDelayDone && fontsReady;

  useEffect(() => {
    if (!nativeApp || !appReady) return;
    void SplashScreen.hide({ fadeOutDuration: 220 });
  }, [appReady, nativeApp]);

  const showWebSplash = !nativeApp && !appReady;

  return (
    <>
      {showWebSplash && (
        <div className="fixed inset-0 z-[80] overflow-hidden bg-black" aria-hidden="true">
          <img
            src="/startup-splash.png"
            alt=""
            className="h-full w-full object-cover"
            draggable={false}
          />
        </div>
      )}

      <div className={showWebSplash ? "opacity-0" : "opacity-100 transition-opacity duration-300"}>
        {children}
      </div>
    </>
  );
}
