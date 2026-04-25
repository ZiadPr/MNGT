import { useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  Cpu,
  Download,
  Info,
  LockKeyhole,
  Phone,
  ShieldCheck,
  Trash2,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { AppHeader } from "@/components/AppHeader";
import { AppShell } from "@/components/AppShell";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { useIdentity } from "@/hooks/useIdentity";
import { useIdentityVerification } from "@/hooks/useIdentityVerification";
import { getSecuritySettings, SECURITY_CHANGED_EVENT } from "@/lib/app-security";
import { db } from "@/lib/db";
import { getJoinSession } from "@/lib/join-session";
import { shortId } from "@/lib/format";
import { cn } from "@/lib/utils";

type MenuTone = "default" | "success" | "warning" | "danger";

export default function Settings() {
  const navigate = useNavigate();
  const { identity } = useIdentity();
  const { verified: identityVerified } = useIdentityVerification(identity?.publicId);
  const [securitySettings, setSecuritySettings] = useState(getSecuritySettings());
  const [associationsCount, setAssociationsCount] = useState(0);
  const [joinSessionActive, setJoinSessionActive] = useState(Boolean(getJoinSession()));

  useEffect(() => {
    const syncSecurity = () => setSecuritySettings(getSecuritySettings());
    const syncJoinSession = () => setJoinSessionActive(Boolean(getJoinSession()));
    const loadAssociations = async () => {
      const total = await db.associations.count();
      setAssociationsCount(total);
    };

    void loadAssociations();
    window.addEventListener(SECURITY_CHANGED_EVENT, syncSecurity);
    window.addEventListener("focus", syncJoinSession);

    return () => {
      window.removeEventListener(SECURITY_CHANGED_EVENT, syncSecurity);
      window.removeEventListener("focus", syncJoinSession);
    };
  }, []);

  const sections = useMemo(
    () => [
      {
        to: "/settings/account",
        title: "الحساب والهوية",
        summary: "الاسم و QR الشخصي و UID والتأكيدات",
        icon: Cpu,
        badge: identityVerified ? "موثّق" : "غير موثّق",
        tone: identityVerified ? "success" : "warning",
      },
      {
        to: "/settings/security",
        title: "الأمان والحماية",
        summary: "PIN المحلي والقفل التلقائي وسجل الأمان",
        icon: LockKeyhole,
        badge: securitySettings.biometricEnabled
          ? "PIN + بصمة"
          : securitySettings.pinEnabled
            ? "PIN مفعّل"
            : "بدون PIN",
        tone: securitySettings.pinEnabled ? "success" : "default",
      },
      {
        to: "/settings/associations",
        title: "الجمعيات",
        summary: "ملخص جمعياتك وروابط الفتح السريع",
        icon: Users,
        badge: `${associationsCount} جمعية`,
        tone: "default",
      },
      {
        to: "/settings/backup",
        title: "النسخ الاحتياطي والاستيراد",
        summary: "تصدير بياناتك المحلية أو استعادتها من ملف",
        icon: Download,
        badge: "محلي",
        tone: "default",
      },
      {
        to: "/settings/support",
        title: "التواصل والدعم",
        summary: "بيانات المطور وروابط التواصل المباشر",
        icon: Phone,
        badge: "مباشر",
        tone: "default",
      },
      {
        to: "/settings/about",
        title: "عن التطبيق",
        summary: "الإصدار الحالي ووصف مختصر للتطبيق",
        icon: Info,
        badge: "v3.0",
        tone: "default",
      },
      {
        to: "/settings/danger",
        title: "منطقة الخطر",
        summary: "مسح كل بيانات هذا الجهاز نهائيًا",
        icon: Trash2,
        badge: "نهائي",
        tone: "danger",
      },
    ] as const,
    [associationsCount, identityVerified, securitySettings.biometricEnabled, securitySettings.pinEnabled]
  );

  return (
    <AppShell>
      <AppHeader title="الإعدادات" subtitle="كل قسم في صفحة مستقلة" />

      <div className="animate-fade-in space-y-3 p-4">
        <section className="card-elevated rounded-[1.9rem] border border-primary/20 p-4">
          <div className="flex items-center gap-3">
            <div className="flex size-14 shrink-0 items-center justify-center rounded-[1.4rem] bg-gradient-primary shadow-glow">
              <ShieldCheck className="size-7 text-primary-foreground" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="truncate text-base font-black">{identity?.name ?? "موني نوت"}</p>
                {identity ? <VerifiedBadge verified={identityVerified} size="md" /> : null}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {identity ? shortId(identity.publicId) : "افتح أي قسم لإكمال ضبط التطبيق"}
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            <MiniChip label="الهوية" value={identityVerified ? "موثّقة" : "معلّقة"} tone={identityVerified ? "success" : "warning"} />
            <MiniChip
              label="الأمان"
              value={securitySettings.biometricEnabled ? "PIN + بصمة" : securitySettings.pinEnabled ? "PIN" : "مفتوح"}
              tone={securitySettings.pinEnabled ? "success" : "default"}
            />
            <MiniChip label="الانضمام" value={joinSessionActive ? "نشط" : "جاهز"} tone={joinSessionActive ? "warning" : "default"} />
          </div>
        </section>

        <div className="space-y-3">
          {sections.map((section) => (
            <button
              key={section.to}
              onClick={() => navigate(section.to)}
              className={cn(
                "w-full rounded-[1.65rem] border p-4 text-start transition-all hover:border-primary/40 hover:bg-secondary/10",
                section.tone === "danger" ? "border-destructive/30 bg-destructive/5" : "border-border/50 bg-card/80"
              )}
            >
              <div className="flex items-center gap-3">
                <div
                  className={cn(
                    "flex size-11 shrink-0 items-center justify-center rounded-2xl",
                    section.tone === "danger" ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"
                  )}
                >
                  <section.icon className="size-[18px]" />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-black">{section.title}</p>
                    <Badge tone={section.tone} text={section.badge} />
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{section.summary}</p>
                </div>

                <ChevronLeft className="size-5 shrink-0 text-muted-foreground" />
              </div>
            </button>
          ))}
        </div>
      </div>
    </AppShell>
  );
}

function Badge({ tone, text }: { tone: MenuTone; text: string }) {
  return (
    <span
      className={cn(
        "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
        tone === "success" && "border-success/20 bg-success/10 text-success",
        tone === "warning" && "border-warning/30 bg-warning/10 text-warning",
        tone === "danger" && "border-destructive/20 bg-destructive/10 text-destructive",
        tone === "default" && "border-border/50 bg-secondary/50 text-muted-foreground"
      )}
    >
      {text}
    </span>
  );
}

function MiniChip({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: MenuTone;
}) {
  return (
    <div className="rounded-2xl border border-border/40 bg-secondary/15 p-2.5 text-center">
      <p className="text-[10px] text-muted-foreground">{label}</p>
      <p
        className={cn(
          "mt-1 text-xs font-black",
          tone === "success" && "text-success",
          tone === "warning" && "text-warning",
          tone === "danger" && "text-destructive"
        )}
      >
        {value}
      </p>
    </div>
  );
}
