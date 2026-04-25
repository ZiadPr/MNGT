import { Suspense, lazy, useEffect } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppLockGate } from "@/components/AppLockGate";
import { RuntimeServices } from "@/components/RuntimeServices";
import { runLocalMaintenance } from "./lib/maintenance";

const queryClient = new QueryClient();
const Index = lazy(() => import("./pages/Index.tsx"));
const NotFound = lazy(() => import("./pages/NotFound.tsx"));
const Associations = lazy(() => import("./pages/Associations.tsx"));
const NewAssociation = lazy(() => import("./pages/NewAssociation.tsx"));
const AssociationDetail = lazy(() => import("./pages/AssociationDetail.tsx"));
const AssociationSettings = lazy(() => import("./pages/AssociationSettings.tsx"));
const PayInstallment = lazy(() => import("./pages/PayInstallment.tsx"));
const ScanRouter = lazy(() => import("./pages/ScanRouter.tsx"));
const History = lazy(() => import("./pages/History.tsx"));
const Identity = lazy(() => import("./pages/Identity.tsx"));
const Settings = lazy(() => import("./pages/Settings.tsx"));
const ConfirmCode = lazy(() => import("./pages/ConfirmCode.tsx"));
const EnterCode = lazy(() => import("./pages/EnterCode.tsx"));
const NotificationsPending = lazy(() => import("./pages/NotificationsPending.tsx"));
const SettingsAccountPage = lazy(() =>
  import("./pages/settings/SectionPages").then((module) => ({
    default: module.SettingsAccountPage,
  }))
);
const SettingsSecurityPage = lazy(() =>
  import("./pages/settings/SectionPages").then((module) => ({
    default: module.SettingsSecurityPage,
  }))
);
const SettingsAssociationsPage = lazy(() =>
  import("./pages/settings/SectionPages").then((module) => ({
    default: module.SettingsAssociationsPage,
  }))
);
const SettingsBackupPage = lazy(() =>
  import("./pages/settings/SectionPages").then((module) => ({
    default: module.SettingsBackupPage,
  }))
);
const SettingsSupportPage = lazy(() =>
  import("./pages/settings/SectionPages").then((module) => ({
    default: module.SettingsSupportPage,
  }))
);
const SettingsAboutPage = lazy(() =>
  import("./pages/settings/SectionPages").then((module) => ({
    default: module.SettingsAboutPage,
  }))
);
const SettingsDangerPage = lazy(() =>
  import("./pages/settings/SectionPages").then((module) => ({
    default: module.SettingsDangerPage,
  }))
);

function RouteLoadingScreen() {
  return (
    <div className="min-h-screen bg-background">
      <div className="safe-top safe-bottom mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
        <div className="relative size-12" aria-hidden="true">
          <span className="absolute inset-0 rounded-full border-2 border-primary/20" />
          <span className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-r-primary border-t-primary" />
        </div>
        <div className="space-y-1">
          <p className="font-ui text-base font-semibold text-foreground">جاري تحميل الصفحة</p>
          <p className="text-sm text-muted-foreground">سيتم فتح المحتوى خلال لحظات.</p>
        </div>
      </div>
    </div>
  );
}

function AppContent() {
  useEffect(() => {
    runLocalMaintenance();
    const timer = window.setInterval(() => {
      runLocalMaintenance();
    }, 60 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <BrowserRouter>
      <RuntimeServices />
      <Suspense fallback={<RouteLoadingScreen />}>
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/associations" element={<Associations />} />
          <Route path="/associations/new" element={<NewAssociation />} />
          <Route path="/associations/:id" element={<AssociationDetail />} />
          <Route path="/associations/:id/settings" element={<AssociationSettings />} />
          <Route path="/pay/:id" element={<PayInstallment />} />
          <Route path="/scan" element={<ScanRouter />} />
          <Route path="/confirm-code" element={<ConfirmCode />} />
          <Route path="/enter-code" element={<EnterCode />} />
          <Route path="/notifications" element={<NotificationsPending />} />
          <Route path="/history" element={<History />} />
          <Route path="/identity" element={<Identity />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/settings/account" element={<SettingsAccountPage />} />
          <Route path="/settings/security" element={<SettingsSecurityPage />} />
          <Route path="/settings/associations" element={<SettingsAssociationsPage />} />
          <Route path="/settings/backup" element={<SettingsBackupPage />} />
          <Route path="/settings/support" element={<SettingsSupportPage />} />
          <Route path="/settings/about" element={<SettingsAboutPage />} />
          <Route path="/settings/danger" element={<SettingsDangerPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <AppLockGate>
        <AppContent />
      </AppLockGate>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
