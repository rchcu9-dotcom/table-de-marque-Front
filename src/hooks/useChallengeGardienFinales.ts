import { useQuery } from "@tanstack/react-query";
import { fetchChallengeGardienFinales, type ChallengeGardienFinalesResponse } from "../api/challenge";

export function useChallengeGardienFinales() {
  return useQuery<ChallengeGardienFinalesResponse>({
    queryKey: ["challenge", "gardien", "finales"],
    queryFn: fetchChallengeGardienFinales,
    staleTime: 60_000,
    refetchOnMount: "always",
    refetchOnWindowFocus: false,
  });
}
