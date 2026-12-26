import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter, Route, Routes } from "react-router";

import { LocationProbe } from "./LocationProbe";

export function renderPage(options: {
  element: ReactNode;
  path: string;
  initialEntry: string;
}) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[options.initialEntry]}>
        <Routes>
          <Route path={options.path} element={options.element} />
          {/* Keep the location probe mounted after navigation to another app route. */}
          <Route path="*" element={null} />
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
