import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Clipboard } from "@capacitor/clipboard";
import {
  ArrowLeft,
  Copy,
  Cpu,
  Download,
  Fingerprint,
  Heart,
  Info,
  KeyRound,
  LockKeyhole,
  Mail,
  Pencil,
  Phone,
  QrCode,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Timer,
  Trash2,
  Upload,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { AppHeader } from "@/components/AppHeader";
import { AppShell } from "@/components/AppShell";
import { QRDisplay } from "@/components/QRDisplay";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { useIdentity, notifyIdentityChanged } from "@/hooks/useIdentity";
import { useIdentityVerification } from "@/hooks/useIdentityVerification";
import { changePin, disablePin, enablePin, getSecuritySettings, isValidPin, lockAppSession, SECURITY_CHANGED_EVENT, updateSecuritySettings } from "@/lib/app-security";
import {
  biometricLabel,
  disableBiometricUnlock,
  enableBiometricUnlock,
  getBiometricAvailability,
  syncBiometricCredential,
} from "@/lib/biometrics";
import { exportBackupPayload, flushAutoBackup, getBackupMeta } from "@/lib/backup-service";
import { db, logSecurity, type Association, type SecurityLog } from "@/lib/db";
import { formatDateTime, shortId } from "@/lib/format";
import { clearAllData, updateName } from "@/lib/identity";
import { clearJoinSession, getJoinSession, type JoinSessionState } from "@/lib/join-session";
import {
  DEEP_CONFIRM_WINDOW_MS,
  encodeQr,
  signDeepConfirm,
  type DeepConfirmQr,
  type IdentityQr,
} from "@/lib/qr-payload";
import { cn } from "@/lib/utils";

function SettingsPage({
  title,
  subtitle,
  children,
  action,
}: {
  title: ReactNode;
  subtitle?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <AppShell>
      <AppHeader title={title} subtitle={subtitle} back action={action} />
      <div className="animate-fade-in space-y-3 p-4">{children}</div>
    </AppShell>
  );
}

function SettingsCard({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section className={cn("card-elevated rounded-[1.75rem] border border-border/50 p-4", className)}>
      {children}
    </section>
  );
}

function SettingsRow({
  icon: Icon,
  title,
  description,
  action,
  tone = "default",
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
  tone?: "default" | "success" | "warning" | "danger";
}) {
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-2xl border p-3",
        tone === "success" && "border-success/20 bg-success/5",
        tone === "warning" && "border-warning/30 bg-warning/5",
        tone === "danger" && "border-destructive/20 bg-destructive/5",
        tone === "default" && "border-border/50 bg-secondary/15"
      )}
    >
      <div className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-2xl bg-background/70">
        <Icon className="size-4 text-primary" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold">{title}</p>
        <p className="mt-1 text-xs leading-6 text-muted-foreground">{description}</p>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border/40 bg-secondary/20 p-3 text-center">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="mt-1 text-sm font-black num-en">{value}</p>
    </div>
  );
}

function PinField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-semibold">{label}</label>
      <Input
        type="password"
        inputMode="numeric"
        maxLength={8}
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, "").slice(0, 8))}
        className="h-11 bg-background/70 text-center tracking-[0.24em] num-en"
      />
    </div>
  );
}

function useAssociationsState() {
  const [associations, setAssociations] = useState<Association[]>([]);

  useEffect(() => {
    let mounted = true;

    const load = async () => {
      const rows = await db.associations.orderBy("createdAt").reverse().toArray();
      if (mounted) {
        setAssociations(rows);
      }
    };

    void load();
    window.addEventListener("focus", load);
    return () => {
      mounted = false;
      window.removeEventListener("focus", load);
    };
  }, []);

  return associations;
}

function useJoinSessionState() {
  const [joinSession, setJoinSession] = useState<JoinSessionState | null>(getJoinSession());
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
      setJoinSession(getJoinSession());
    }, 1000);

    return () => window.clearInterval(timer);
  }, []);

  return { joinSession, setJoinSession, now };
}

async function copyText(text: string) {
  await Clipboard.write({ string: text });
}

export function SettingsAccountPage() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const { identity, refresh } = useIdentity();
  const { verified: identityVerified } = useIdentityVerification(identity?.publicId);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(identity?.name ?? "");
  const [deepQr, setDeepQr] = useState<string | null>(null);
  const [deepTs, setDeepTs] = useState(Date.now());
  const { joinSession, setJoinSession, now } = useJoinSessionState();

  useEffect(() => {
    setName(identity?.name ?? "");
  }, [identity]);

  useEffect(() => {
    if (!identity) return;

    let mounted = true;
    const generate = async () => {
      const ts = Date.now();
      const sig = await signDeepConfirm(identity.deepSecret, identity.publicId, identity.deviceUid, ts);
      const payload: DeepConfirmQr = {
        t: "deep-confirm",
        pid: identity.publicId,
        uid: identity.deviceUid,
        name: identity.name,
        ts,
        sig,
      };

      if (!mounted) return;
      setDeepQr(encodeQr(payload));
      setDeepTs(ts);
    };

    void generate();
    const timer = window.setInterval(() => void generate(), DEEP_CONFIRM_WINDOW_MS);

    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, [identity]);

  const remaining = Math.max(0, Math.ceil((DEEP_CONFIRM_WINDOW_MS - (now - deepTs)) / 1000));

  const identityQr = useMemo<IdentityQr | null>(() => {
    if (!identity) return null;
    return {
      t: "identity",
      pid: identity.publicId,
      name: identity.name,
      uid: identity.deviceUid,
      hmac: identity.hmacSecret,
    };
  }, [identity]);

  const saveName = async () => {
    if (!name.trim()) return;
    await updateName(name.trim());
    notifyIdentityChanged();
    await refresh();
    setEditing(false);
    toast({ title: "تم تحديث الاسم" });
  };

  if (!identity || !identityQr) {
    return <SettingsPage title="الحساب والهوية" subtitle="لا توجد هوية محفوظة بعد" />;
  }

  return (
    <SettingsPage title="الحساب والهوية" subtitle="الاسم و QR الشخصي و UID والتأكيدات">
      <SettingsCard className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="flex size-14 shrink-0 items-center justify-center rounded-[1.4rem] bg-gradient-primary shadow-glow">
            <span className="text-lg font-black text-primary-foreground">{identity.name.slice(0, 2)}</span>
          </div>

          <div className="min-w-0 flex-1">
            {editing ? (
              <div className="space-y-2">
                <Input value={name} onChange={(event) => setName(event.target.value)} className="h-10 bg-background/70" />
                <div className="grid grid-cols-2 gap-2">
                  <Button onClick={saveName} className="bg-gradient-primary">
                    حفظ
                  </Button>
                  <Button variant="outline" onClick={() => setEditing(false)}>
                    إلغاء
                  </Button>
                </div>
              </div>
            ) : (
              <button onClick={() => setEditing(true)} className="w-full text-start">
                <div className="flex items-center gap-2">
                  <p className="truncate text-base font-black">{identity.name}</p>
                  <VerifiedBadge verified={identityVerified} size="md" />
                  <Pencil className="size-3.5 text-muted-foreground" />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {identityVerified ? "حساب موثّق داخل جمعية واحدة على الأقل" : "الحساب لم يُوثّق بعد"}
                </p>
              </button>
            )}
          </div>
        </div>

        <SettingsRow
          icon={Cpu}
          title="UID الجهاز"
          description={identity.deviceUid}
          action={
            <Button
              variant="ghost"
              size="icon"
              onClick={async () => {
                await copyText(identity.deviceUid);
                toast({ title: "تم نسخ UID الجهاز" });
              }}
            >
              <Copy className="size-4" />
            </Button>
          }
        />

        <SettingsRow
          icon={ShieldCheck}
          title="المعرّف العام"
          description={shortId(identity.publicId)}
          tone={identityVerified ? "success" : "warning"}
        />
      </SettingsCard>

      <SettingsCard className="space-y-3 border-primary/20 bg-primary/5">
        <div className="flex items-center gap-2 text-sm font-bold">
          <QrCode className="size-4 text-primary" />
          QR الشخصي الثابت
        </div>
        <div className="flex justify-center">
          <QRDisplay value={encodeQr(identityQr)} size={188} />
        </div>
        <p className="text-center text-xs leading-6 text-muted-foreground">
          هذا هو QR الذي يمسحه المدير لبدء إضافتك إلى الجمعية قبل اختيار الدور والتحقق المزدوج.
        </p>
      </SettingsCard>

      <SettingsCard className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold">تأكيد العمليات العميقة</p>
            <p className="text-xs text-muted-foreground">يتجدد دوريًا ويستخدم داخل جلسة الانضمام نفسها.</p>
          </div>
          <div className="flex items-center gap-1 text-xs">
            <Timer className={cn("size-3.5", remaining <= 5 ? "animate-pulse text-destructive" : "text-primary")} />
            <span className="font-bold num-en">{remaining}</span>
            <span className="text-muted-foreground">ث</span>
          </div>
        </div>

        {deepQr ? (
          <div className="flex justify-center">
            <QRDisplay value={deepQr} size={188} />
          </div>
        ) : null}

        <Button onClick={() => navigate("/scan")} variant="outline" className="w-full">
          <ScanLine className="me-2 size-4" />
          التأكيد العكسي
        </Button>

        {joinSession ? (
          <div className="rounded-2xl border border-warning/30 bg-warning/5 p-3">
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-sm font-bold text-warning">
                <RefreshCw className="size-4" />
                جلسة انضمام نشطة
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive hover:bg-destructive/10"
                onClick={() => {
                  clearJoinSession();
                  setJoinSession(null);
                }}
              >
                إلغاء
              </Button>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">بدأت في {formatDateTime(joinSession.startedAt)}</p>
          </div>
        ) : null}
      </SettingsCard>
    </SettingsPage>
  );
}

export function SettingsSecurityPage() {
  const { toast } = useToast();
  const [securitySettings, setSecuritySettings] = useState(getSecuritySettings());
  const [logs, setLogs] = useState<SecurityLog[]>([]);
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [currentPin, setCurrentPin] = useState("");
  const [nextPin, setNextPin] = useState("");
  const [nextPinConfirm, setNextPinConfirm] = useState("");
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricLabelText, setBiometricLabelText] = useState("البصمة");
  const [biometricBusy, setBiometricBusy] = useState(false);

  const loadLogs = async () => {
    const rows = await db.securityLogs.orderBy("createdAt").reverse().limit(50).toArray();
    setLogs(rows);
  };

  const syncSecurity = () => setSecuritySettings(getSecuritySettings());

  useEffect(() => {
    syncSecurity();
    void loadLogs();
    window.addEventListener(SECURITY_CHANGED_EVENT, syncSecurity);
    return () => window.removeEventListener(SECURITY_CHANGED_EVENT, syncSecurity);
  }, []);

  useEffect(() => {
    const loadAvailability = async () => {
      const availability = await getBiometricAvailability();
      setBiometricAvailable(availability.isAvailable);
      setBiometricLabelText(biometricLabel(availability.biometryType));
    };

    void loadAvailability();
  }, []);

  const resetPinForms = () => {
    setNewPin("");
    setConfirmPin("");
    setCurrentPin("");
    setNextPin("");
    setNextPinConfirm("");
  };

  const activatePin = async () => {
    if (!isValidPin(newPin)) {
      toast({ title: "رمز PIN يجب أن يكون من 4 إلى 8 أرقام", variant: "destructive" });
      return;
    }
    if (newPin !== confirmPin) {
      toast({ title: "تأكيد الرمز غير مطابق", variant: "destructive" });
      return;
    }

    await enablePin(newPin);
    if (getSecuritySettings().biometricEnabled) {
      await syncBiometricCredential();
    }
    await logSecurity("pin", "تم تفعيل رمز PIN المحلي");
    syncSecurity();
    await loadLogs();
    resetPinForms();
    toast({ title: "تم تفعيل رمز PIN" });
  };

  const updatePin = async () => {
    if (!currentPin.trim()) {
      toast({ title: "أدخل الرمز الحالي أولًا", variant: "destructive" });
      return;
    }
    if (!isValidPin(nextPin)) {
      toast({ title: "الرمز الجديد يجب أن يكون من 4 إلى 8 أرقام", variant: "destructive" });
      return;
    }
    if (nextPin !== nextPinConfirm) {
      toast({ title: "تأكيد الرمز الجديد غير مطابق", variant: "destructive" });
      return;
    }

    const changed = await changePin(currentPin, nextPin);
    if (!changed) {
      await logSecurity("pin", "فشل تغيير رمز PIN بسبب رمز حالي غير صحيح");
      await loadLogs();
      toast({ title: "الرمز الحالي غير صحيح", variant: "destructive" });
      return;
    }

    await logSecurity("pin", "تم تغيير رمز PIN المحلي");
    if (getSecuritySettings().biometricEnabled) {
      await syncBiometricCredential();
    }
    syncSecurity();
    await loadLogs();
    resetPinForms();
    toast({ title: "تم تغيير رمز PIN" });
  };

  const removePin = async () => {
    if (!currentPin.trim()) {
      toast({ title: "أدخل الرمز الحالي لإيقاف الحماية", variant: "destructive" });
      return;
    }

    const disabled = await disablePin(currentPin);
    if (!disabled) {
      await logSecurity("pin", "فشلت محاولة إيقاف رمز PIN");
      await loadLogs();
      toast({ title: "الرمز الحالي غير صحيح", variant: "destructive" });
      return;
    }

    await logSecurity("pin", "تم إيقاف رمز PIN المحلي");
    await disableBiometricUnlock();
    syncSecurity();
    await loadLogs();
    resetPinForms();
    toast({ title: "تم إيقاف رمز PIN" });
  };

  const toggleLockOnBackground = (checked: boolean) => {
    updateSecuritySettings({ lockOnBackground: checked });
    syncSecurity();
  };

  const lockNow = async () => {
    await logSecurity("pin", "تم قفل التطبيق يدويًا");
    await loadLogs();
    lockAppSession();
  };

  const activateBiometric = async () => {
    setBiometricBusy(true);

    try {
      const availability = await enableBiometricUnlock();
      await logSecurity("biometric", `تم تفعيل ${biometricLabel(availability.biometryType)} لفتح التطبيق`);
      setBiometricAvailable(availability.isAvailable);
      setBiometricLabelText(biometricLabel(availability.biometryType));
      syncSecurity();
      await loadLogs();
      toast({ title: `تم تفعيل ${biometricLabel(availability.biometryType)}` });
    } catch (error) {
      toast({
        title: error instanceof Error ? error.message : "تعذر تفعيل البصمة",
        variant: "destructive",
      });
    } finally {
      setBiometricBusy(false);
    }
  };

  const removeBiometric = async () => {
    setBiometricBusy(true);

    try {
      await disableBiometricUnlock();
      await logSecurity("biometric", "تم إيقاف فتح التطبيق بالبصمة");
      syncSecurity();
      await loadLogs();
      toast({ title: "تم إيقاف البصمة" });
    } finally {
      setBiometricBusy(false);
    }
  };

  const lockOnBackgroundEnabled = securitySettings.pinEnabled && securitySettings.lockOnBackground;

  return (
    <SettingsPage title="الأمان والحماية" subtitle="PIN المحلي والقفل التلقائي وسجل الأمان">
      <SettingsCard className="space-y-3">
        <SettingsRow
          icon={LockKeyhole}
          title="قفل التطبيق برمز PIN"
          description={
            securitySettings.pinEnabled
              ? "القفل المحلي مفعّل. سيُطلب الرمز عند الفتح وبعد المغادرة حسب الإعداد."
              : "رمز PIN غير مفعّل بعد. فعّله لحماية التطبيق محليًا على هذا الجهاز."
          }
          tone={securitySettings.pinEnabled ? "success" : "default"}
        />

        <div className="rounded-2xl border border-border/50 bg-secondary/15 p-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-bold">القفل عند مغادرة التطبيق</p>
              <p className="mt-1 text-xs leading-6 text-muted-foreground">
                عند الرجوع أو تصغير التطبيق سيُطلب رمز PIN مرة أخرى.
              </p>
            </div>
            <Switch
              checked={lockOnBackgroundEnabled}
              disabled={!securitySettings.pinEnabled}
              onCheckedChange={toggleLockOnBackground}
            />
          </div>
          {!securitySettings.pinEnabled ? (
            <p className="mt-2 text-[11px] text-muted-foreground">هذا الخيار يعمل فقط بعد تفعيل رمز PIN.</p>
          ) : null}
        </div>

        <div className="rounded-2xl border border-border/50 bg-secondary/15 p-3">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-2xl bg-background/70">
              <Fingerprint className="size-4 text-primary" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold">الفتح بالبصمة أو الوجه</p>
              <p className="mt-1 text-xs leading-6 text-muted-foreground">
                {securitySettings.biometricEnabled
                  ? `مفعّل حاليًا باستخدام ${biometricLabelText}. إذا لم تتوفر البصمة سيظهر لك رمز PIN كخيار بديل.`
                  : biometricAvailable
                    ? `هذا الجهاز يدعم ${biometricLabelText}. يمكنك تفعيله بعد ضبط رمز PIN.`
                    : "هذا الجهاز لا يوفّر بصمة مدعومة أو لم يتم تسجيلها بعد، وسيظل فتح التطبيق عبر PIN فقط."}
              </p>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant={securitySettings.biometricEnabled ? "outline" : "default"}
              className={securitySettings.biometricEnabled ? "" : "bg-gradient-primary"}
              disabled={!securitySettings.pinEnabled || !biometricAvailable || biometricBusy}
              onClick={() => void activateBiometric()}
            >
              {biometricBusy ? "جارٍ التحقق..." : `تفعيل ${biometricLabelText}`}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!securitySettings.biometricEnabled || biometricBusy}
              onClick={() => void removeBiometric()}
            >
              إيقاف البصمة
            </Button>
          </div>
        </div>

        {!securitySettings.pinEnabled ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <PinField label="رمز PIN جديد" value={newPin} onChange={setNewPin} />
              <PinField label="تأكيد الرمز" value={confirmPin} onChange={setConfirmPin} />
            </div>
            <p className="text-[11px] text-muted-foreground">
              الرمز يجب أن يكون من 4 إلى 8 أرقام، ويُحفظ محليًا لهذا الجهاز فقط.
            </p>
            <Button onClick={activatePin} className="w-full bg-gradient-primary" disabled={!newPin || !confirmPin}>
              <KeyRound className="me-2 size-4" />
              تفعيل رمز PIN
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <PinField label="الرمز الحالي" value={currentPin} onChange={setCurrentPin} />
              <PinField label="الرمز الجديد" value={nextPin} onChange={setNextPin} />
            </div>
            <PinField label="تأكيد الرمز الجديد" value={nextPinConfirm} onChange={setNextPinConfirm} />
            <div className="grid grid-cols-2 gap-2">
              <Button onClick={updatePin} className="bg-gradient-primary" disabled={!currentPin || !nextPin || !nextPinConfirm}>
                تغيير الرمز
              </Button>
              <Button onClick={lockNow} variant="outline">
                قفل الآن
              </Button>
            </div>
            <Button
              onClick={removePin}
              variant="ghost"
              className="w-full text-destructive hover:bg-destructive/10"
              disabled={!currentPin}
            >
              إيقاف رمز PIN
            </Button>
          </div>
        )}
      </SettingsCard>

      <SettingsCard className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold">
          <ShieldCheck className="size-4 text-primary" />
          سجل عمليات الأمان
        </div>

        {logs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border/60 p-5 text-center">
            <p className="text-sm font-bold">لا توجد سجلات بعد</p>
            <p className="mt-1 text-xs text-muted-foreground">ستظهر هنا محاولات القفل والفتح وتغيير PIN.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {logs.map((log) => (
              <div key={log.id} className="rounded-2xl border border-border/40 bg-secondary/15 p-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-bold">{labelForKind(log.kind)}</span>
                  <span className="text-[11px] text-muted-foreground">{formatDateTime(log.createdAt)}</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{log.detail}</p>
              </div>
            ))}
          </div>
        )}
      </SettingsCard>
    </SettingsPage>
  );
}

export function SettingsAssociationsPage() {
  const navigate = useNavigate();
  const associations = useAssociationsState();

  const counts = useMemo(
    () => ({
      all: associations.length,
      manager: associations.filter((association) => association.role === "manager").length,
      member: associations.filter((association) => association.role === "member").length,
    }),
    [associations]
  );

  return (
    <SettingsPage title="الجمعيات" subtitle="ملخص جمعياتك وروابط الفتح السريع">
      <SettingsCard className="space-y-3">
        <div className="grid grid-cols-3 gap-2">
          <StatCard label="الكل" value={String(counts.all)} />
          <StatCard label="مدير" value={String(counts.manager)} />
          <StatCard label="عضو" value={String(counts.member)} />
        </div>

        <Button variant="outline" onClick={() => navigate("/associations")} className="w-full">
          <Users className="me-2 size-4" />
          فتح قائمة الجمعيات
        </Button>
      </SettingsCard>

      {associations.length === 0 ? (
        <SettingsCard className="text-center">
          <p className="text-sm font-bold">لا توجد جمعيات بعد</p>
          <p className="mt-1 text-xs text-muted-foreground">أنشئ جمعية جديدة أو انضم عبر QR لتظهر هنا.</p>
        </SettingsCard>
      ) : (
        <div className="space-y-3">
          {associations.map((association) => (
            <SettingsCard key={association.id} className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-black">{association.name}</p>
                    <span className="rounded-full border border-border/50 bg-background px-2 py-0.5 text-[10px] text-muted-foreground">
                      {association.role === "manager" ? "مدير" : "عضو"}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {association.myTurn ? `الدور ${association.myTurn}` : "بدون دور لي"} · {association.installmentAmount} جنيه
                  </p>
                </div>
                <Button size="sm" variant="ghost" onClick={() => navigate(`/associations/${association.id}`)}>
                  <ArrowLeft className="size-4" />
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" onClick={() => navigate(`/associations/${association.id}`)}>
                  فتح الجمعية
                </Button>
                <Button
                  variant="outline"
                  disabled={association.role !== "manager"}
                  onClick={() => navigate(`/associations/${association.id}/settings`)}
                >
                  إعدادات الجمعية
                </Button>
              </div>
            </SettingsCard>
          ))}
        </div>
      )}
    </SettingsPage>
  );
}

export function SettingsBackupPage() {
  const { toast } = useToast();
  const [backupMeta, setBackupMeta] = useState<{ exportedAt: number; source: string } | null>(null);

  useEffect(() => {
    const loadMeta = async () => {
      setBackupMeta(await getBackupMeta());
    };

    void loadMeta();
  }, []);

  const exportBackup = async () => {
    const data = await exportBackupPayload();

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `moneynote-backup-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    toast({ title: "تم تصدير النسخة الاحتياطية" });
  };

  const importBackup = async (file: File) => {
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!data.version || !data.identity) throw new Error("ملف غير صالح");

      await db.transaction(
        "rw",
        [db.identity, db.associations, db.members, db.transactions, db.pendingOps, db.securityLogs],
        async () => {
        await db.identity.clear();
        await db.associations.clear();
        await db.members.clear();
        await db.transactions.clear();
        await db.pendingOps.clear();
        await db.securityLogs.clear();
        await db.identity.bulkAdd(data.identity);
        await db.associations.bulkAdd(data.associations);
        await db.members.bulkAdd(data.members);
        await db.transactions.bulkAdd(data.transactions);
        if (data.pendingOps) await db.pendingOps.bulkAdd(data.pendingOps);
        if (data.securityLogs) await db.securityLogs.bulkAdd(data.securityLogs);
        }
      );

      await flushAutoBackup("manual-import");
      setBackupMeta(await getBackupMeta());
      notifyIdentityChanged();
      toast({ title: "تم الاستيراد بنجاح" });
      window.location.reload();
    } catch (error) {
      toast({ title: "فشل الاستيراد", description: String(error), variant: "destructive" });
    }
  };

  return (
    <SettingsPage title="النسخ الاحتياطي والاستيراد" subtitle="تصدير البيانات المحلية أو استعادتها من ملف">
      <SettingsCard className="space-y-3">
        <SettingsRow
          icon={ShieldCheck}
          title="تخزين محلي بالكامل"
          description="بيانات الجمعيات محفوظة محليًا على الجهاز، مع مزامنة إعدادات الأمان داخل التخزين الأصلي ونسخة احتياطية تلقائية بعد كل تعديل."
          tone="success"
        />
        <SettingsRow
          icon={RefreshCw}
          title="نسخة احتياطية تلقائية"
          description={
            backupMeta
              ? `آخر نسخة تلقائية: ${formatDateTime(backupMeta.exportedAt)}`
              : "لا توجد نسخة تلقائية محفوظة بعد. سيتم إنشاؤها بعد أول تعديل في البيانات."
          }
        />
        <p className="text-xs leading-6 text-muted-foreground">
          ملف النسخة الاحتياطية يحتوي على الهوية والجمعيات والأعضاء وسجل العمليات والعمليات المعلقة وسجل الأمان.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={exportBackup} variant="outline">
            <Download className="me-2 size-4" />
            تصدير
          </Button>

          <label>
            <input
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(event) => event.target.files?.[0] && void importBackup(event.target.files[0])}
            />
            <Button asChild variant="outline" className="w-full">
              <span>
                <Upload className="me-2 size-4" />
                استيراد
              </span>
            </Button>
          </label>
        </div>
      </SettingsCard>
    </SettingsPage>
  );
}

export function SettingsSupportPage() {
  return (
    <SettingsPage title="التواصل والدعم" subtitle="بيانات المطور وروابط التواصل المباشر">
      <SettingsCard className="space-y-3">
        <div>
          <p className="text-base font-black">ذياد يحيى زكريا أحمد</p>
          <p className="text-xs text-muted-foreground">مطوّر موني نوت</p>
        </div>

        <div className="space-y-2">
          <a href="tel:+201124148723" className="block">
            <SettingsRow icon={Phone} title="الهاتف الأول" description="+20 1124148723" />
          </a>
          <a href="tel:+201096058900" className="block">
            <SettingsRow icon={Phone} title="الهاتف الثاني" description="+20 1096058900" />
          </a>
          <a href="mailto:ziadyahyazakaria@gmail.com" className="block">
            <SettingsRow icon={Mail} title="البريد الإلكتروني" description="ziadyahyazakaria@gmail.com" />
          </a>
        </div>
      </SettingsCard>

      <SettingsCard className="space-y-3 border-accent/30 bg-accent/5">
        <div className="flex items-start gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-primary shadow-glow">
            <Heart className="size-5 text-primary-foreground" />
          </div>
          <div>
            <p className="text-sm font-bold">دعم المطور</p>
            <p className="mt-1 text-xs leading-6 text-muted-foreground">
              إذا أعجبك التطبيق وأفادك، يمكنك دعم المطور ماليًا عبر InstaPay.
            </p>
          </div>
        </div>
        <a href="https://ipn.eg/s/zidpl/instapay/9EMKbX" target="_blank" rel="noopener noreferrer">
          <Button className="w-full bg-gradient-primary shadow-glow">
            <Heart className="me-2 size-4" />
            دعم عبر InstaPay
          </Button>
        </a>
      </SettingsCard>
    </SettingsPage>
  );
}

export function SettingsAboutPage() {
  return (
    <SettingsPage title="عن التطبيق" subtitle="وصف مختصر وهوية التطبيق الحالية">
      <SettingsCard className="space-y-3">
        <SettingsRow
          icon={Info}
          title="موني نوت"
          description="الإصدار 3.0"
        />
        <div className="space-y-2 text-sm leading-7 text-muted-foreground">
          <p>
            موني نوت تطبيق أوفلاين بالكامل لإدارة الجمعيات، مع هوية رقمية ثابتة للجهاز، وعمليات مؤكدة عبر QR والكودات النصية.
          </p>
          <p>
            هويتك في جهازك، وجمعيتك في جيبك، وكل قسط موثّق محليًا بدون الاعتماد على خادم خارجي.
          </p>
        </div>
      </SettingsCard>
    </SettingsPage>
  );
}

export function SettingsDangerPage() {
  const { toast } = useToast();
  const navigate = useNavigate();

  const wipe = async () => {
    await clearAllData();
    notifyIdentityChanged();
    toast({ title: "تم مسح كل البيانات" });
    navigate("/", { replace: true });
  };

  return (
    <SettingsPage title="منطقة الخطر" subtitle="إجراءات نهائية لا يمكن التراجع عنها">
      <SettingsCard className="space-y-4 border-destructive/30 bg-destructive/5">
        <SettingsRow
          icon={Trash2}
          title="مسح كل البيانات"
          description="سيُحذف الحساب والجمعيات والعمليات والهوية المحلية نهائيًا من هذا الجهاز."
          tone="danger"
        />

        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="destructive" className="w-full">
              <Trash2 className="me-2 size-4" />
              مسح كل البيانات
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>هل أنت متأكد؟</AlertDialogTitle>
              <AlertDialogDescription>
                سيتم حذف هويتك وكل جمعياتك وعملياتك من هذا الجهاز نهائيًا. لا يمكن التراجع عن هذه العملية.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>إلغاء</AlertDialogCancel>
              <AlertDialogAction onClick={() => void wipe()} className="bg-destructive">
                نعم، احذف الكل
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </SettingsCard>
    </SettingsPage>
  );
}

function labelForKind(kind: SecurityLog["kind"]): string {
  switch (kind) {
    case "scan":
      return "مسح باركود";
    case "confirm":
      return "تأكيد عملية";
    case "deep-confirm":
      return "تأكيد عميق";
    case "reverse-confirm":
      return "تأكيد عكسي";
    case "transfer":
      return "نقل ملكية";
    case "pin":
      return "قفل التطبيق";
    case "biometric":
      return "البصمة";
  }
}
