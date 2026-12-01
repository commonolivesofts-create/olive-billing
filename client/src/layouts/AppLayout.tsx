import type { ReactNode } from "react";

interface AppLayoutProps {
  header: ReactNode;
  footer: ReactNode;
  children: ReactNode;
}

export default function AppLayout({
  header,
  footer,
  children,
}: AppLayoutProps) {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-surface focus:px-4 focus:py-2 focus:text-ink"
      >
        Skip to main content
      </a>

      {header}

      <main id="main-content" tabIndex={-1} className="ui-page min-w-0 flex-1">
        {children}
      </main>

      {footer}
    </div>
  );
}
