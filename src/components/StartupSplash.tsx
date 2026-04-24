import { useEffect, useState } from "react";
import { SplashScreen } from "@capacitor/splash-screen";
import { isNativeApp } from "@/lib/capacitor-shell";

const MIN_SPLASH_MS_WEB = 1400;
const MIN_SPLASH_MS_NATIVE = 900;
const MAX_WAIT_FOR_FONTS_MS = 2500;
const MAX_WAIT_FOR_IMAGE_MS = 1500;
const NATIVE_SPLASH_RELEASE_DELAY_MS = 120;

export function StartupSplash({ children }: { children: React.ReactNode }) {
  const nativeApp = isNativeApp();
  const [minDelayDone, setMinDelayDone] = useState(false);
  const [fontsReady, setFontsReady] = useState(false);
  const [imageReady, setImageReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const minDelayTimer = window.setTimeout(() => {
      setMinDelayDone(true);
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

    const splashImage = new Image();
    splashImage.src = "/startup-splash.png";
    splashImage.onload = () => !cancelled && setImageReady(true);
    splashImage.onerror = () => !cancelled && setImageReady(true);

    readyFonts();

    const fontFallbackTimer = window.setTimeout(() => {
      if (!cancelled) {
        setFontsReady(true);
      }
    }, MAX_WAIT_FOR_FONTS_MS);

    const imageFallbackTimer = window.setTimeout(() => {
      if (!cancelled) {
        setImageReady(true);
      }
    }, MAX_WAIT_FOR_IMAGE_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(minDelayTimer);
      window.clearTimeout(fontFallbackTimer);
      window.clearTimeout(imageFallbackTimer);
    };
  }, [nativeApp]);

  useEffect(() => {
    if (!nativeApp || !imageReady) return;

    const timer = window.setTimeout(() => {
      void SplashScreen.hide();
    }, NATIVE_SPLASH_RELEASE_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [imageReady, nativeApp]);

  const showSplash = !minDelayDone || !fontsReady || !imageReady;

  return (
    <>
      {showSplash && (
        <div className="fixed inset-0 z-[80] overflow-hidden bg-background" aria-hidden="true">
          <img
            src="/startup-splash.png"
            alt=""
            className="h-full w-full object-cover"
            draggable={false}
          />
        </div>
      )}

      <div className={showSplash ? "opacity-0" : "opacity-100 transition-opacity duration-300"}>
        {children}
      </div>
    </>
  );
}
