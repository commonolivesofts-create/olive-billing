import { Link, Route, Routes } from "react-router";

import App from "../App";
import { ROUTE_PATHS } from "./routePaths";

function NotFoundPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <section className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-8 text-center shadow-sm">
        <p className="text-sm font-semibold text-slate-500">Error 404</p>

        <h1 className="mt-2 text-2xl font-semibold text-slate-800">
          Page not found
        </h1>

        <p className="mt-3 text-sm leading-6 text-slate-600">
          The page you requested does not exist.
        </p>

        <Link
          to={ROUTE_PATHS.HOME}
          className="mt-6 inline-flex min-h-10 items-center justify-center rounded-md bg-[#345B83] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#253B56] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#345B83]"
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
