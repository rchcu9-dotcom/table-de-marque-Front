import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { fetchEditionCourante } from "../api/inscription";
import type { Edition } from "../api/types/inscription.types";

/**
 * Clé de cache de l'édition courante. Définie ici (et ré-exportée par
 * `useInscriptionSession`) pour que ce hook ne dépende pas du module
 * d'inscription, souvent simulé en bloc dans les tests.
 */
export const EDITION_QUERY_KEY = ["inscription", "edition-courante"] as const;

/**
 * Édition courante (route publique), sans dépendance à `AuthProvider`.
 * Même clé et mêmes options que `useInscriptionSession` : le cache TanStack
 * est partagé, donc aucune requête en plus quand l'édition est déjà chargée.
 */
export function useEditionCourante(): UseQueryResult<Edition | null> {
  return useQuery<Edition | null>({
    queryKey: EDITION_QUERY_KEY,
    queryFn: fetchEditionCourante,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}
