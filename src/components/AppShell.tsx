import { ReactNode } from "react";
import { BottomNav } from "./BottomNav";

interface AppShellProps {
  children: ReactNode;
  hideNav?: boolean;
}

export function AppShell({ children, hideNav }: AppShellProps) {
  return (
    <div className="flex h-[100dvh] min-h-[100dvh] min-h-0 flex-col overflow-hidden">
      <main className="app-scroll-area no-scrollbar min-h-0 flex-1 overflow-y-auto max-w-lg mx-auto w-full pb-24">
        {children}
      </main>
      {!hideNav && <BottomNav />}
    </div>
  );
}
