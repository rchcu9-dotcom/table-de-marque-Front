import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  apercuGrilleCreneaux,
  genererGrilleCreneaux,
  type GenererGrillePayload,
} from '../api/parametresSportifs';
import { creneauxActiviteQueryKey } from './useCreneauxActivite';

/** Aperçu de la grille (lecture seule côté serveur). */
export function useApercuGrille(editionId: number, token: string) {
  return useMutation({
    mutationFn: (payload: GenererGrillePayload) => apercuGrilleCreneaux(editionId, payload, token),
  });
}

/** Génération : les créneaux de l'édition sont relus ensuite. */
export function useGenererGrille(editionId: number, token: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: GenererGrillePayload) => genererGrilleCreneaux(editionId, payload, token),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: creneauxActiviteQueryKey(editionId) });
    },
  });
}
