import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  fetchEquipesCandidates,
  affecterEquipePlace,
  enregistrerAffectations,
  proposerAffectations,
  type AffectationPayload,
  type PropositionAffectationPayload,
} from '../api/formatGraphe';
import { formatGrapheQueryKey } from './useFormatGraphe';
import { planningSimulationQueryKey } from './usePlanningSimulation';

export function equipesCandidatesQueryKey(editionId: number) {
  return ['format-graphe', editionId, 'equipes-candidates'] as const;
}

/**
 * Après toute écriture d'affectation : graphe et candidates rechargés, et la
 * dernière simulation (tenue côté client) effacée — elle ne reflète plus les
 * poules (le back vide aussi son cache de simulation).
 */
function invaliderApresAffectation(queryClient: QueryClient, editionId: number) {
  void queryClient.invalidateQueries({ queryKey: formatGrapheQueryKey(editionId) });
  void queryClient.invalidateQueries({ queryKey: equipesCandidatesQueryKey(editionId) });
  queryClient.setQueryData(planningSimulationQueryKey(editionId), null);
}

export function useEquipesCandidates(editionId: number | undefined, token: string | null) {
  return useQuery({
    queryKey: equipesCandidatesQueryKey(editionId ?? 0),
    queryFn: () => fetchEquipesCandidates(editionId!, token!),
    enabled: editionId !== undefined && !!token,
    staleTime: 30_000,
  });
}

export function useAffecterEquipePlace(editionId: number, token: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      placeId,
      payload,
    }: {
      placeId: number;
      payload: { equipeRefId?: number; equipeLibelle?: string };
    }) => affecterEquipePlace(editionId, placeId, payload, token),
    onSuccess: () => invaliderApresAffectation(queryClient, editionId),
  });
}

export function useEnregistrerAffectations(editionId: number, token: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (affectations: AffectationPayload[]) =>
      enregistrerAffectations(editionId, affectations, token),
    onSuccess: (graphe) => {
      queryClient.setQueryData(formatGrapheQueryKey(editionId), graphe);
      invaliderApresAffectation(queryClient, editionId);
    },
  });
}

/** Proposition d'équilibrage : simple calcul côté back, rien n'est invalidé. */
export function useProposerAffectations(editionId: number, token: string) {
  return useMutation({
    mutationFn: (payload: PropositionAffectationPayload) =>
      proposerAffectations(editionId, payload, token),
  });
}
