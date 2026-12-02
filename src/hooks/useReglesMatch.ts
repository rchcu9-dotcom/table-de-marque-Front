import { useQuery } from "@tanstack/react-query";
import { fetchReglesMatch } from "../api/tableDeMarque";

export const reglesMatchQueryKey = (numMatch: number) => ["tdm-regles", numMatch] as const;

/** Règles de saisie du match (temps réglementaire, durées de pénalité de l'édition). */
export function useReglesMatch(numMatch: number | undefined, token: string | null | undefined) {
  return useQuery({
    queryKey: reglesMatchQueryKey(numMatch ?? 0),
    queryFn: () => fetchReglesMatch(numMatch!, token!),
    enabled: numMatch !== undefined && !!token,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });
}
