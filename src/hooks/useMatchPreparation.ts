import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  fetchMatchPreparation,
  mettreAJourPreparation,
  type MajPreparationPayload,
  type MatchPreparation,
} from '../api/tableDeMarquePreparation';

export const MATCH_PREPARATION_QUERY_ROOT = 'match-preparation';

export function matchPreparationQueryKey(numMatch: number) {
  return [MATCH_PREPARATION_QUERY_ROOT, numMatch] as const;
}

/**
 * État de préparation d'un match. Tenu à jour en temps réel par
 * `MatchStreamListener` (événement SSE `match-preparation`).
 */
export function useMatchPreparation(
  numMatch: number | undefined,
  token: string | null | undefined,
) {
  return useQuery({
    queryKey: matchPreparationQueryKey(numMatch ?? 0),
    queryFn: () => fetchMatchPreparation(numMatch!, token!),
    enabled: numMatch !== undefined && !!token,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
}

export function useMettreAJourPreparation(numMatch: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ payload, token }: { payload: MajPreparationPayload; token: string }) =>
      mettreAJourPreparation(numMatch, payload, token),
    // La réponse porte l'état complet : inutile d'attendre l'événement SSE.
    onSuccess: (prep: MatchPreparation) => {
      queryClient.setQueryData(matchPreparationQueryKey(numMatch), prep);
    },
  });
}
