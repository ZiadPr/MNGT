import { useEffect, useState } from "react";
import App from "@/App";
import { StartupSplash } from "@/components/StartupSplash";
import { registerAutoBackupHooks, restoreAutoBackupIfNeeded } from "@/lib/backup-service";
import { bootstrapNativeShell } from "@/lib/capacitor-shell";
import { DEVICE_UID_KEY } from "@/lib/device";
import { APP_SECURITY_SETTINGS_KEY } from "@/lib/app-security";
import { registerReminderHooks } from "@/lib/notifications";

export default function AppBootstrap() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;

    const bootstrap = async () => {
      try {
        await bootstrapNativeShell([APP_SECURITY_SETTINGS_KEY, DEVICE_UID_KEY]);
        await restoreAutoBackupIfNeeded();
      } finally {
        registerAutoBackupHooks();
        registerReminderHooks();
        if (active) {
          setReady(true);
        }
      }
    };

    void bootstrap();

    return () => {
      active = false;
    };
  }, []);

  return (
    <StartupSplash ready={ready}>
      {ready ? <App /> : <div className="min-h-screen bg-background" />}
    </StartupSplash>
  );
}
