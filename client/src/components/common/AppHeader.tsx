import type { ReactNode } from "react";

interface AppHeaderProps {
  navigation?: ReactNode;
  mobileNavigation?: ReactNode;
}

export default function AppHeader({
  navigation,
  mobileNavigation,
}: AppHeaderProps) {
  return (
    <header className="shrink-0 border-b border-border bg-surface">
      <div className="bg-navigation text-surface">
        <div className="flex min-h-16 min-w-0 items-center justify-between gap-4 px-4 md:px-6">
          <div className="min-w-0">
            <p className="text-section-title font-semibold">Olive Billing</p>

            <p className="text-support">Invoice & Billing Management</p>
          </div>

          {mobileNavigation && (
            <div className="shrink-0 lg:hidden">{mobileNavigation}</div>
          )}
        </div>
      </div>

      {navigation && <div className="hidden lg:block">{navigation}</div>}
    </header>
  );
}
