import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { fetchCreneauxActivitePublics, type CreneauActivitePublic } from "../api/tournoi";

/**
 * Créneaux d'activité publics (GET /tournoi/creneaux-activite), tous ou ceux
 * d'une équipe (`equipeId` = ta_equipes.ID). Distinct de `useCreneauxActivite`
 * (lecture admin authentifiée de la grille de créneaux).
 */
export function creneauxActivitePublicsQueryKey(equipeId?: number | null) {
  return ["tournoi", "creneaux", equipeId ?? "tous"] as const;
}

export function useCreneauxActivitePublics(
  equipeId?: number | null,
  options: { enabled?: boolean } = {},
): UseQueryResult<CreneauActivitePublic[]> {
  return useQuery<CreneauActivitePublic[]>({
    queryKey: creneauxActivitePublicsQueryKey(equipeId),
    queryFn: () => fetchCreneauxActivitePublics(equipeId),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    enabled: options.enabled ?? true,
  });
}
