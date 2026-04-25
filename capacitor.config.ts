import { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.moneynote.dev.egy",
  appName: "MoneyNote",
  webDir: "dist",
  plugins: {
    SplashScreen: {
      launchShowDuration: 0,
      launchFadeOutDuration: 0,
      launchAutoHide: true,
      backgroundColor: "#0a0a1a",
      androidScaleType: "CENTER_CROP",
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: true,
    },
    StatusBar: {
      style: "LIGHT",
      backgroundColor: "#0a0a1a",
      overlaysWebView: false,
    },
    Camera: {
      permissions: ["camera"],
    },
    Clipboard: {},
    LocalNotifications: {
      iconColor: "#5b63ff",
    },
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
    overScrollMode: "never",
    backgroundColor: "#0a0a1a",
    minSdkVersion: 24,
    targetSdkVersion: 34,
  },
  server: {
    cleartext: false,
    androidScheme: "https",
  },
};

export default config;
