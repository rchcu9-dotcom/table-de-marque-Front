import { useQuery } from "@tanstack/react-query";
import { fetchChallengeVitesseFinales, type ChallengeVitesseFinalesResponse } from "../api/challenge";

export function useChallengeVitesseFinales(options: { enabled?: boolean } = {}) {
  return useQuery<ChallengeVitesseFinalesResponse>({
    queryKey: ["challenge", "vitesse", "finales"],
    queryFn: fetchChallengeVitesseFinales,
    staleTime: 60_000,
    refetchOnMount: "always",
    refetchOnWindowFocus: false,
    enabled: options.enabled ?? true,
  });
}
