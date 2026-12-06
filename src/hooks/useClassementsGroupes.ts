import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { fetchClassementsGroupes, type ClassementGroupe } from "../api/tournoi";

/**
 * Clé sous le préfixe `["classement"]` : `MatchStreamListener` l'invalide déjà
 * sur mise à jour de match et sur résultat validé (spec tournoi-5v5-selon-formule-sportive, K6).
 */
export const CLASSEMENTS_GROUPES_QUERY_KEY = ["classement", "groupes"] as const;

/** Classements des groupes de poule du graphe (GET /tournoi/classements-groupes). */
export function useClassementsGroupes(
  options: { enabled?: boolean } = {},
): UseQueryResult<ClassementGroupe[]> {
  return useQuery<ClassementGroupe[]>({
    queryKey: CLASSEMENTS_GROUPES_QUERY_KEY,
    queryFn: fetchClassementsGroupes,
    enabled: options.enabled ?? true,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}
