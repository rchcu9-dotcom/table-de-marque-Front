import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { depublierPlanning, fetchEtatCloture, publierPlanning } from '../api/cloture';
import { EDITION_QUERY_KEY } from './useInscriptionSession';
import { EDITION_EN_PREPARATION_QUERY_KEY } from './useEditionEnPreparation';
import { etatSaisonQueryKey } from './useSaisonTa';

export const clotureQueryKey = (editionId: number) => ['inscription', 'cloture', editionId] as const;

/** État de la check-list : toujours celui du serveur (spec cloture-2 §3). */
export function useEtatCloture(editionId: number, token: string | null, enabled = true) {
  return useQuery({
    queryKey: clotureQueryKey(editionId),
    queryFn: () => fetchEtatCloture(editionId, token as string),
    enabled: enabled && !!token,
    staleTime: 0,
  });
}

/**
 * Après publier / dépublier / resynchroniser : la check-list, l'édition
 * (drapeau affichagePlanningPublic, onglets publics) et l'état de saison sont relus.
 */
export function useInvalidationCloture(editionId: number) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: clotureQueryKey(editionId) }),
      queryClient.invalidateQueries({ queryKey: EDITION_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: EDITION_EN_PREPARATION_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: etatSaisonQueryKey(editionId) }),
    ]);
}

export function usePublierPlanning(editionId: number, token: string) {
  const invalider = useInvalidationCloture(editionId);
  return useMutation({
    mutationFn: () => publierPlanning(editionId, token),
    onSettled: invalider,
  });
}

export function useDepublierPlanning(editionId: number, token: string) {
  const invalider = useInvalidationCloture(editionId);
  return useMutation({
    mutationFn: () => depublierPlanning(editionId, token),
    onSettled: invalider,
  });
}
