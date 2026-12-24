import { useQueries, type UseQueryResult } from "@tanstack/react-query";
import {
  fetchEffectifsMatch,
  fetchMatchLive,
  fetchReglesMatch,
  fetchValidation,
  type EffectifsMatch,
  type MatchLiveDetail,
  type ReglesMatch,
  type ValidationInfo,
} from "../api/tableDeMarque";
import { fetchAgendaGlace, type AgendaGlaceItem, type AgendaMatch } from "../api/tableDeMarqueAgenda";
import { etatReference } from "../utils/feuilleMatch";
import { AGENDA_GLACE_QUERY_KEY } from "./useAgendaGlace";
import { matchLiveQueryKey } from "./useMatchLive";
import { reglesMatchQueryKey } from "./useReglesMatch";
import { validationQueryKey } from "./useValidation";

export type FeuilleMatchDonnees = {
  /** Match de l'agenda ; null tant qu'il charge ou s'il est introuvable. */
  match: AgendaMatch | null;
  /** Numéro invalide, absent de l'agenda, ou ligne de surfaçage. */
  introuvable: boolean;
  /** État de référence (live, sinon agenda). */
  etat: string;
  effectifs?: EffectifsMatch;
  live?: MatchLiveDetail;
  regles?: ReglesMatch;
  /** null : non requise (match ni TERMINE ni VALIDE). */
  validation?: ValidationInfo | null;
  /** Toutes les données nécessaires relues depuis l'ouverture de la page, sans erreur. */
  pret: boolean;
  erreur: boolean;
  reessayer: () => void;
  /** Dernière relecture réussie (ms), 0 si aucune. */
  misAJourA: number;
};

/**
 * Données de la feuille de match imprimable (spec prvoir-possibilit-dimprimer-chaque-feuille-de-match-avant-ap).
 *
 * Mêmes clés et fonctions que les hooks de l'écran opérateur (l'invalidation SSE reste valable),
 * mais relues à chaque ouverture : le cache est persisté en localStorage, un nouvel onglet
 * réhydrate donc des données anciennes. `pret` exige une relecture APRÈS le montage.
 *
 * `actif = false` (visiteur, rôle non opérateur) : aucune requête n'est lancée.
 */
export function useFeuilleMatchDonnees(
  numMatch: number | null,
  token: string | null | undefined,
  actif: boolean,
): FeuilleMatchDonnees {
  const n = numMatch ?? 0;
  const base = actif && numMatch !== null;
  const avecToken = base && !!token;
  const options = { staleTime: 0, refetchOnMount: "always" as const, refetchOnWindowFocus: false };

  // 1er passage : agenda, effectifs, live, règles en parallèle.
  const [agendaQ, effectifsQ, liveQ, reglesQ] = useQueries({
    queries: [
      {
        queryKey: AGENDA_GLACE_QUERY_KEY,
        queryFn: () => fetchAgendaGlace(token!),
        enabled: avecToken,
        ...options,
      },
      {
        queryKey: ["effectifs", n],
        queryFn: () => fetchEffectifsMatch(n),
        enabled: base,
        ...options,
      },
      {
        queryKey: matchLiveQueryKey(n),
        queryFn: () => fetchMatchLive(n),
        enabled: base,
        ...options,
      },
      {
        queryKey: reglesMatchQueryKey(n),
        queryFn: () => fetchReglesMatch(n, token!),
        enabled: avecToken,
        ...options,
      },
    ],
  }) as [
    UseQueryResult<AgendaGlaceItem[]>,
    UseQueryResult<EffectifsMatch>,
    UseQueryResult<MatchLiveDetail>,
    UseQueryResult<ReglesMatch>,
  ];

  const agenda = agendaQ.data;
  const match =
    numMatch === null
      ? null
      : (agenda?.find((i): i is AgendaMatch => i.type === "match" && i.numMatch === numMatch) ?? null);
  const introuvable = numMatch === null || (!!agenda && agendaQ.isFetchedAfterMount && !match);
  // Tant que le live n'est pas relu, l'état peut être ancien : la validation attend.
  const etat = etatReference(liveQ.isFetchedAfterMount ? liveQ.data : undefined, match);
  const validationRequise = avecToken && !!match && liveQ.isFetchedAfterMount && (etat === "TERMINE" || etat === "VALIDE");

  const [validationQ] = useQueries({
    queries: [
      {
        queryKey: validationQueryKey(n),
        queryFn: () => fetchValidation(n, token!),
        enabled: validationRequise,
        ...options,
      },
    ],
  }) as [UseQueryResult<ValidationInfo>];

  const necessaires: UseQueryResult<unknown>[] = [agendaQ, effectifsQ, liveQ, reglesQ];
  if (validationRequise) necessaires.push(validationQ);

  const relue = (q: UseQueryResult<unknown>) => q.isFetchedAfterMount && !q.isFetching && !q.isError;
  const erreur = base && necessaires.some((q) => q.isError);
  // L'état n'est connu qu'après la relecture du live : avant, la validation peut manquer.
  const pret = base && !introuvable && !!match && liveQ.isFetchedAfterMount && necessaires.every(relue);

  const reessayer = () => {
    for (const q of necessaires) if (q.isError) void q.refetch();
  };

  return {
    match,
    introuvable,
    etat,
    effectifs: effectifsQ.data,
    live: liveQ.data,
    regles: reglesQ.data,
    validation: validationRequise ? validationQ.data : null,
    pret,
    erreur,
    reessayer,
    misAJourA: Math.max(0, ...necessaires.map((q) => q.dataUpdatedAt)),
  };
}
