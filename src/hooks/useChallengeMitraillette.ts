import { useQuery } from "@tanstack/react-query";
import { fetchChallengeMitraillette, type ChallengeMitrailletteResponse } from "../api/challenge";

export function useChallengeMitraillette() {
  return useQuery<ChallengeMitrailletteResponse>({
    queryKey: ["challenge", "gardien", "mitraillette"],
    queryFn: fetchChallengeMitraillette,
    staleTime: 60_000,
    refetchOnMount: "always",
    refetchOnWindowFocus: false,
  });
}
