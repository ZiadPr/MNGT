import { useCallback, useEffect, useRef, useState } from "react";
import { Camera as NativeCamera, CameraResultType, CameraSource } from "@capacitor/camera";
import { Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";
import { Camera, ImageUp, RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isNativeApp } from "@/lib/capacitor-shell";

interface QRScannerProps {
  onResult: (text: string) => void;
  onClose?: () => void;
}

const SCANNER_ID = "mn-qr-scanner";
const SCAN_BOX_SIZE = 240;

export function QRScanner({ onResult, onClose }: QRScannerProps) {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const onResultRef = useRef(onResult);
  const mountedRef = useRef(true);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(true);
  const [capturing, setCapturing] = useState(false);

  useEffect(() => {
    onResultRef.current = onResult;
  }, [onResult]);

  const getScanner = useCallback(() => {
    if (!scannerRef.current) {
      scannerRef.current = new Html5Qrcode(SCANNER_ID, {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        verbose: false,
      });
    }

    return scannerRef.current;
  }, []);

  const stopScanner = useCallback(async () => {
    const scanner = scannerRef.current;
    if (!scanner?.isScanning) return;
    await scanner.stop().catch(() => undefined);
  }, []);

  const destroyScanner = useCallback(async () => {
    const scanner = scannerRef.current;
    if (!scanner) return;

    if (scanner.isScanning) {
      await scanner.stop().catch(() => undefined);
    }

    await scanner.clear().catch(() => undefined);
    scannerRef.current = null;
  }, []);

  const getReadableCameraError = useCallback((reason: unknown) => {
    const message = String(reason ?? "");

    if (/permission|denied|notallowed/i.test(message)) {
      return "تعذر تشغيل الكاميرا لأن إذن التصوير غير مكتمل. افتح الإذن من إعدادات الهاتف ثم أعد المحاولة.";
    }

    if (/notfound|no camera|camera not found|device not found/i.test(message)) {
      return "لم يتم العثور على كاميرا متاحة على هذا الجهاز. جرّب إعادة فتح التطبيق أو استخدم الالتقاط اليدوي.";
    }

    if (/notreadable|track start|could not start|abort/i.test(message)) {
      return "الكاميرا موجودة لكن النظام لم يبدأ البث. أغلق أي تطبيق آخر يستخدم الكاميرا ثم أعد المحاولة.";
    }

    return "تعذر فتح الكاميرا. تحقق من السماح بإذن التصوير ثم أعد المحاولة.";
  }, []);

  const getCameraTargets = useCallback(async () => {
    const targets: Array<string | MediaTrackConstraints> = [];

    try {
      const cameras = await Html5Qrcode.getCameras();
      const rearCamera =
        cameras.find((camera) => /back|rear|environment|world|خلف/i.test(camera.label ?? "")) ?? cameras[0];

      if (rearCamera?.id) {
        targets.push(rearCamera.id);
      }

      if (cameras[0]?.id && cameras[0].id !== rearCamera?.id) {
        targets.push(cameras[0].id);
      }
    } catch {
      // Fall back to facing mode constraints below.
    }

    targets.push({ facingMode: { exact: "environment" } });
    targets.push({ facingMode: "environment" });

    return targets;
  }, []);

  const startScanner = useCallback(async () => {
    const scanner = getScanner();
    const targets = await getCameraTargets();
    let lastError: unknown = null;

    setError(null);
    setStarting(true);

    for (const target of targets) {
      try {
        await stopScanner();
        await scanner.start(
          target,
          {
            fps: 10,
            qrbox: { width: SCAN_BOX_SIZE, height: SCAN_BOX_SIZE },
            aspectRatio: 1,
            disableFlip: true,
          },
          (text) => {
            if (!mountedRef.current) return;
            onResultRef.current(text);
          },
          () => {}
        );

        if (mountedRef.current) {
          setStarting(false);
        }

        return;
      } catch (reason) {
        lastError = reason;
      }
    }

    throw lastError ?? new Error("camera-start-failed");
  }, [getCameraTargets, getScanner, stopScanner]);

  const handleRetry = useCallback(() => {
    void startScanner().catch((reason) => {
      if (!mountedRef.current) return;
      setError(getReadableCameraError(reason));
      setStarting(false);
      console.error(reason);
    });
  }, [getReadableCameraError, startScanner]);

  const captureAndScan = useCallback(async () => {
    const scanner = getScanner();

    setCapturing(true);
    setError(null);

    try {
      await stopScanner();

      const photo = await NativeCamera.getPhoto({
        source: CameraSource.Camera,
        resultType: CameraResultType.DataUrl,
        quality: 90,
        allowEditing: false,
      });

      if (!photo.dataUrl) {
        throw new Error("camera-photo-unavailable");
      }

      const response = await fetch(photo.dataUrl);
      const blob = await response.blob();
      const file = new File([blob], `mn-qr-${Date.now()}.jpg`, {
        type: blob.type || "image/jpeg",
      });

      const decodedText = await scanner.scanFile(file, false);
      onResultRef.current(decodedText);
    } catch (reason) {
      if (!mountedRef.current) return;
      setError(getReadableCameraError(reason));
      console.error(reason);
    } finally {
      if (mountedRef.current) {
        setCapturing(false);
        setStarting(false);
      }
    }
  }, [getReadableCameraError, getScanner, stopScanner]);

  const handleClose = useCallback(async () => {
    await destroyScanner();
    onClose?.();
  }, [destroyScanner, onClose]);

  useEffect(() => {
    mountedRef.current = true;
    handleRetry();

    return () => {
      mountedRef.current = false;
      void destroyScanner();
    };
  }, [destroyScanner, handleRetry]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background">
      <div className="safe-top flex items-center justify-between p-4">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <Camera className="size-5 text-primary" />
          مسح الباركود
        </h2>
        {onClose ? (
          <Button variant="ghost" size="icon" onClick={() => void handleClose()}>
            <X className="size-5" />
          </Button>
        ) : null}
      </div>

      <div className="relative flex-1 overflow-hidden bg-black">
        <div
          id={SCANNER_ID}
          className="h-full w-full [&_video]:h-full [&_video]:w-full [&_video]:object-cover"
        />

        {starting ? (
          <div className="absolute inset-0 flex items-center justify-center text-muted-foreground">
            جاري تشغيل الكاميرا...
          </div>
        ) : null}

        {error ? (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center">
            <div className="w-full max-w-sm space-y-4 rounded-3xl border border-border/60 bg-card/95 p-5 shadow-card">
              <p className="text-sm leading-7 text-destructive">{error}</p>
              <div className="grid gap-2">
                <Button onClick={() => void handleRetry()} disabled={starting || capturing} className="w-full">
                  <RefreshCw className="me-2 size-4" />
                  إعادة تشغيل الكاميرا
                </Button>
                {isNativeApp() ? (
                  <Button
                    onClick={() => void captureAndScan()}
                    disabled={starting || capturing}
                    variant="outline"
                    className="w-full"
                  >
                    <ImageUp className="me-2 size-4" />
                    {capturing ? "جارٍ التقاط الصورة" : "التقاط صورة للباركود"}
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}

        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="h-64 w-64 rounded-2xl border-2 border-primary/80 shadow-glow animate-pulse-glow" />
        </div>
      </div>

      <p className="safe-bottom p-4 text-center text-sm text-muted-foreground">
        وجّه الكاميرا نحو الباركود ليتم مسحه تلقائيًا.
      </p>
    </div>
  );
}
