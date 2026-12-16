import type { ReactNode } from "react";

interface AuthScreenProps {
  title: string;
  description?: string;
  children: ReactNode;
}

export default function AuthScreen({
  title,
  description,
  children,
}: AuthScreenProps) {
  return (
    <main
      id="main-content"
      className="ui-page flex min-h-dvh flex-col items-center justify-center bg-canvas"
    >
      <div className="w-full max-w-md">
        <header className="mb-6 text-center">
          <p className="text-xl font-semibold text-navigation">Olive Billing</p>

          <p className="mt-1 text-label text-muted">
            Invoice & Billing Management
          </p>
        </header>

        <section
          aria-labelledby="auth-screen-title"
          className="ui-panel p-6 sm:p-8"
        >
          <h1 id="auth-screen-title" className="ui-page-title">
            {title}
          </h1>

          {description && (
            <p className="mt-2 text-input text-muted">{description}</p>
          )}

          <div className="mt-6">{children}</div>
        </section>

        <footer className="mt-6 text-center text-support text-muted">
          Authorized access only
        </footer>
      </div>
    </main>
  );
}
