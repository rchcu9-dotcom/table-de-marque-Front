import { useQuery } from "@tanstack/react-query";
import { fetchSuggestionsCorrection, type ViolationPlanning } from "../api/planning";
import { TYPES_AVEC_SUGGESTIONS } from "../utils/ajustementPlanning";

/**
 * Clé des suggestions (spec planning-violations-5, K11). Le préfixe
 * `['planning-suggestions', editionId]` sert à les retirer toutes après une
 * modification de la simulation (elles en dépendent).
 */
export function suggestionsQueryKey(
  editionId: number,
  simulationId?: string,
  violationId?: string,
) {
  return simulationId == null
    ? (["planning-suggestions", editionId] as const)
    : (["planning-suggestions", editionId, simulationId, violationId] as const);
}

/**
 * Suggestions de correction d'une violation, calculées à la demande par le
 * back. Seulement pour DELAI et CHEVAUCHEMENT (§2, §6).
 */
export function useSuggestionsCorrection(
  editionId: number,
  simulationId: string,
  violation: ViolationPlanning | null,
  token: string,
) {
  const actif = violation != null && TYPES_AVEC_SUGGESTIONS.includes(violation.type);
  return useQuery({
    queryKey: suggestionsQueryKey(editionId, simulationId, violation?.id),
    queryFn: () => fetchSuggestionsCorrection(editionId, simulationId, violation!.id, token),
    enabled: actif,
    staleTime: 0,
    retry: false,
  });
}
