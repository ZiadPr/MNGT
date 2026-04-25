import { useEffect, useRef } from "react";
import { App as NativeApp } from "@capacitor/app";
import { LocalNotifications } from "@capacitor/local-notifications";
import { useLocation, useNavigate } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import {
  isAndroidApp,
  isNativeApp,
  STORAGE_WARNING_EVENT,
  type StorageWarningDetail,
} from "@/lib/capacitor-shell";
import { syncAssociationReminders } from "@/lib/notifications";

export function RuntimeServices() {
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const pathRef = useRef(location.pathname);

  useEffect(() => {
    pathRef.current = location.pathname;
  }, [location.pathname]);

  useEffect(() => {
    const handleStorageWarning = (event: Event) => {
      const detail = (event as CustomEvent<StorageWarningDetail>).detail;
      if (!detail) return;

      toast({
        title: "تنبيه في التخزين المحلي",
        description: detail.message,
        variant: "destructive",
      });
    };

    window.addEventListener(STORAGE_WARNING_EVENT, handleStorageWarning);
    return () => window.removeEventListener(STORAGE_WARNING_EVENT, handleStorageWarning);
  }, [toast]);

  useEffect(() => {
    if (!isNativeApp()) return;

    void syncAssociationReminders();

    const listeners: Array<{ remove: () => Promise<void> }> = [];

    if (isAndroidApp()) {
      void NativeApp.addListener("backButton", async () => {
        if (pathRef.current !== "/") {
          navigate(-1);
          return;
        }

        await NativeApp.minimizeApp();
      }).then((listener) => listeners.push(listener));
    }

    void LocalNotifications.addListener("localNotificationActionPerformed", ({ notification }) => {
      const associationId = notification.extra?.associationId as string | undefined;
      if (associationId) {
        navigate(`/associations/${associationId}`);
        return;
      }

      navigate("/notifications");
    }).then((listener) => listeners.push(listener));

    return () => {
      listeners.forEach((listener) => void listener.remove());
    };
  }, [navigate]);

  return null;
}
