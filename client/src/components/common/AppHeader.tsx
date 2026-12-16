import type { ReactNode } from "react";

interface AppHeaderProps {
  navigation?: ReactNode;
  mobileNavigation?: ReactNode;
  accountControls?: ReactNode;
}

export default function AppHeader({
  navigation,
  mobileNavigation,
  accountControls,
}: AppHeaderProps) {
  return (
    <header className="shrink-0 border-b border-border bg-surface">
      <div className="bg-navigation text-surface">
        <div className="grid min-h-16 min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-2 md:px-6 lg:flex lg:justify-between">
          <div className="col-start-1 row-start-1 min-w-0">
            <p className="text-section-title font-semibold">Olive Billing</p>

            <p className="text-support">Invoice & Billing Management</p>
          </div>

          {accountControls && (
            <div className="col-span-2 row-start-2 min-w-0 lg:ml-auto">
              {accountControls}
            </div>
          )}

          {mobileNavigation && (
            <div className="col-start-2 row-start-1 justify-self-end lg:hidden">
              {mobileNavigation}
            </div>
          )}
        </div>
      </div>

      {navigation && <div className="hidden lg:block">{navigation}</div>}
    </header>
  );
}
