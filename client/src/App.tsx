export default function App() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <section className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-8 shadow-sm">
        <p className="mb-2 text-sm font-medium text-slate-500">
          Invoice & Billing Management
        </p>

        <h1 className="text-3xl font-semibold tracking-tight text-slate-800">
          Olive Billing
        </h1>

        <p className="mt-3 text-sm leading-6 text-slate-600">
          Frontend Application Foundation
        </p>

        <div className="mt-6 border-t border-slate-200 pt-5">
          <h2 className="text-sm font-semibold text-slate-700">
            Technology Stack
          </h2>

          <ul className="mt-3 space-y-2 text-sm text-slate-600">
            <li>React 19</li>
            <li>TypeScript</li>
            <li>Vite</li>
            <li>Tailwind CSS 4</li>
          </ul>
        </div>

        <p className="mt-6 text-xs text-slate-500">
          P01 - FE-01.01 | Application Initialization
        </p>
      </section>
    </main>
  );
}
