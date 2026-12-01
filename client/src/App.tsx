export default function App() {
  return (
    <main className="ui-page flex min-h-dvh items-center justify-center bg-canvas">
      <section
        className="ui-panel w-full max-w-lg p-6 sm:p-8"
        aria-labelledby="foundation-title"
      >
        <header>
          <p className="mb-2 text-label font-medium text-muted">
            Invoice & Billing Management
          </p>

          <h1 id="foundation-title" className="ui-page-title">
            Olive Billing
          </h1>

          <p className="mt-3 text-input text-muted">
            Frontend Application Foundation
          </p>
        </header>

        <div className="mt-6 border-t border-border pt-4">
          <h2 className="ui-section-title">Technology Stack</h2>

          <ul className="mt-3 space-y-2 text-label text-ink">
            <li>React 19</li>
            <li>TypeScript</li>
            <li>Vite</li>
            <li>Tailwind CSS 4</li>
          </ul>
        </div>

        <footer className="mt-6 border-t border-border pt-4">
          <p className="text-support text-muted">
            P01 - FE-01.01 | Application Initialization
          </p>
        </footer>
      </section>
    </main>
  );
}
