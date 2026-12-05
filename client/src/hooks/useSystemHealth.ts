import { useQuery } from "@tanstack/react-query";

import { getHealth, getReadiness } from "../api/system";

export const systemQueryKeys = {
  all: ["system"] as const,
  health: ["system", "health"] as const,
  readiness: ["system", "readiness"] as const,
};

export function useSystemHealth(enabled = true) {
  return useQuery({
    queryKey: systemQueryKeys.health,
    queryFn: ({ signal }) => getHealth(signal),
    enabled,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: "always",
  });
}

export function useSystemReadiness(enabled = true) {
  return useQuery({
    queryKey: systemQueryKeys.readiness,
    queryFn: ({ signal }) => getReadiness(signal),
    enabled,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: "always",
  });
}
