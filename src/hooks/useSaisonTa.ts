import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  abandonnerBascule,
  demarrerBascule,
  fetchEtatSaison,
  fetchJournalBascules,
  purgerSaison,
  synchroniserEquipes,
  synchroniserEquipesBascule,
  telechargerDumpBascule,
} from '../api/saisonTa';
import { planningSimulationQueryKey } from './usePlanningSimulation';

export const etatSaisonQueryKey = (editionId: number) => ['planning', 'saison', 'etat', editionId] as const;
export const journalBasculesQueryKey = (editionId: number) =>
  ['planning', 'saison', 'journal', editionId] as const;

/** Diagnostic du garde-fou (B3) et état de l'assistant : source unique de l'étape affichée. */
export function useEtatSaison(editionId: number | undefined, token: string | null) {
  return useQuery({
    queryKey: etatSaisonQueryKey(editionId ?? 0),
    queryFn: () => fetchEtatSaison(editionId as number, token as string),
    enabled: !!editionId && !!token,
    staleTime: 0,
  });
}

export function useJournalBascules(editionId: number | undefined, token: string | null) {
  return useQuery({
    queryKey: journalBasculesQueryKey(editionId ?? 0),
    queryFn: () => fetchJournalBascules(editionId as number, token as string),
    enabled: !!editionId && !!token,
  });
}

/** Après chaque étape : état et journal relus, simulation de l'édition effacée. */
function useInvalidationSaison(editionId: number) {
  const queryClient = useQueryClient();
  return async () => {
    queryClient.setQueryData(planningSimulationQueryKey(editionId), null);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: etatSaisonQueryKey(editionId) }),
      queryClient.invalidateQueries({ queryKey: journalBasculesQueryKey(editionId) }),
    ]);
  };
}

export function useDemarrerBascule(editionId: number, token: string) {
  const invalider = useInvalidationSaison(editionId);
  return useMutation({
    mutationFn: () => demarrerBascule(editionId, token),
    onSettled: invalider,
  });
}

export function useTelechargerDumpBascule(editionId: number, token: string) {
  return useMutation({
    mutationFn: (basculeId: number) => telechargerDumpBascule(editionId, basculeId, token),
  });
}

export function usePurgerSaison(editionId: number, token: string) {
  const invalider = useInvalidationSaison(editionId);
  return useMutation({
    mutationFn: ({ basculeId, confirmation }: { basculeId: number; confirmation: string }) =>
      purgerSaison(editionId, basculeId, confirmation, token),
    onSettled: invalider,
  });
}

export function useSynchroniserEquipesBascule(editionId: number, token: string) {
  const invalider = useInvalidationSaison(editionId);
  return useMutation({
    mutationFn: (basculeId: number) => synchroniserEquipesBascule(editionId, basculeId, token),
    onSettled: invalider,
  });
}

export function useAbandonnerBascule(editionId: number, token: string) {
  const invalider = useInvalidationSaison(editionId);
  return useMutation({
    mutationFn: (basculeId: number) => abandonnerBascule(editionId, basculeId, token),
    onSettled: invalider,
  });
}

export function useSynchroniserEquipes(editionId: number, token: string) {
  const invalider = useInvalidationSaison(editionId);
  return useMutation({
    mutationFn: () => synchroniserEquipes(editionId, token),
    onSettled: invalider,
  });
}

/** Déclenche le téléchargement navigateur d'un blob. */
export function declencherTelechargement(blob: Blob, filename: string): void {
  const lien = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = lien;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(lien);
}
