import Breadcrumb from "./components/common/Breadcrumb";
import PageHeader from "./components/common/PageHeader";

export default function App() {
  return (
    <>
      <Breadcrumb items={[{ label: "Dashboard" }]} />

      <PageHeader
        title="Dashboard"
        description="Frontend Application Foundation"
      />

      <section
        className="ui-panel p-4 sm:p-6"
        aria-labelledby="technology-stack-title"
      >
        <h2 id="technology-stack-title" className="ui-section-title">
          Technology Stack
        </h2>

        <ul className="mt-3 space-y-2 text-label text-ink">
          <li>React 19</li>
          <li>TypeScript</li>
          <li>Vite</li>
          <li>Tailwind CSS 4</li>
        </ul>

        <div className="mt-6 border-t border-border pt-4">
          <p className="text-support text-muted">
            P01 - FE-01.01 | Application Initialization
          </p>
        </div>
      </section>
    </>
  );
}
