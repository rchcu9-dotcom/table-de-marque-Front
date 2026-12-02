import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  fetchValidation,
  rouvrirResultat,
  validerResultat,
  type MatchLiveDetail,
  type MatchLiveEtat,
  type ValiderResultatPayload,
} from "../api/tableDeMarque";
import type { AgendaGlaceItem } from "../api/tableDeMarqueAgenda";
import { resultatAcquis } from "../utils/modeOperateur";
import { matchLiveQueryKey } from "./useMatchLive";
import { AGENDA_GLACE_QUERY_KEY } from "./useAgendaGlace";

export const VALIDATION_QUERY_ROOT = "tdm-validation";
export const validationQueryKey = (numMatch: number) => [VALIDATION_QUERY_ROOT, numMatch] as const;

/** État de validation d'un match (TERMINE ou VALIDE) : tirs au but requis, blocages, audit. */
export function useValidation(numMatch: number | undefined, token: string | null | undefined, etat: string | undefined) {
  return useQuery({
    queryKey: validationQueryKey(numMatch ?? 0),
    queryFn: () => fetchValidation(numMatch!, token!),
    enabled: numMatch !== undefined && !!token && (etat === "TERMINE" || etat === "VALIDE"),
    staleTime: 10_000,
    refetchOnWindowFocus: false,
  });
}

/**
 * Au succès : l'état live est écrit tout de suite dans les caches (match-live, agenda),
 * sans attendre le SSE ni le rechargement, pour que la bascule de l'écran (ou l'absence
 * de bascule après une réouverture) parte du bon état. Puis tout est rechargé.
 */
function useInvalidationResultat(numMatch: number) {
  const queryClient = useQueryClient();
  return (data: { matchLive: { etat: MatchLiveEtat; score1Cache: number; score2Cache: number } }) => {
    const { etat, score1Cache, score2Cache } = data.matchLive;
    queryClient.setQueryData<MatchLiveDetail>(matchLiveQueryKey(numMatch), (prev) =>
      prev ? { ...prev, matchLive: { ...prev.matchLive, etat, score1Cache, score2Cache } } : prev,
    );
    queryClient.setQueryData<AgendaGlaceItem[]>(AGENDA_GLACE_QUERY_KEY, (prev) =>
      prev?.map((item) =>
        item.type === "match" && item.numMatch === numMatch
          ? { ...item, etat, score1: score1Cache, score2: score2Cache, resultatAcquis: resultatAcquis(etat) }
          : item,
      ),
    );
    for (const queryKey of [
      matchLiveQueryKey(numMatch),
      validationQueryKey(numMatch),
      AGENDA_GLACE_QUERY_KEY,
      ["classement"],
      ["matches"],
    ]) {
      void queryClient.invalidateQueries({ queryKey: [...queryKey] });
    }
  };
}

export function useValiderResultat(numMatch: number) {
  const invalider = useInvalidationResultat(numMatch);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ payload, token }: { payload: ValiderResultatPayload; token: string }) =>
      validerResultat(numMatch, payload, token),
    onSuccess: invalider,
    // Refus (422 blocages, 409 validé depuis un autre poste) : relire l'état de validation
    // et l'état live pour afficher les blocages du back ou l'état réel.
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: [...validationQueryKey(numMatch)] });
      void queryClient.invalidateQueries({ queryKey: [...matchLiveQueryKey(numMatch)] });
    },
  });
}

export function useRouvrirResultat(numMatch: number) {
  const invalider = useInvalidationResultat(numMatch);
  return useMutation({
    mutationFn: ({ motif, token }: { motif: string; token: string }) => rouvrirResultat(numMatch, motif, token),
    onSuccess: invalider,
  });
}
