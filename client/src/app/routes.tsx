import { Link, Route, Routes } from "react-router";

import App from "../App";
import { ROUTE_PATHS } from "./routePaths";

function NotFoundPage() {
  return (
    <main className="ui-page flex min-h-dvh items-center justify-center bg-canvas">
      <section
        className="ui-panel w-full max-w-md p-6 text-center sm:p-8"
        aria-labelledby="not-found-title"
      >
        <p className="text-label font-medium text-muted">Error 404</p>

        <h1 id="not-found-title" className="ui-page-title mt-2">
          Page not found
        </h1>

        <p className="mt-3 text-input text-muted">
          The page you requested does not exist.
        </p>

        <Link
          to={ROUTE_PATHS.HOME}
          className="ui-button ui-button-primary mt-6"
        >
          Return to home
        </Link>
      </section>
    </main>
  );
}

export default function AppRoutes() {
  return (
    <Routes>
      <Route path={ROUTE_PATHS.HOME} element={<App />} />

      <Route path={ROUTE_PATHS.NOT_FOUND} element={<NotFoundPage />} />
    </Routes>
  );
}
