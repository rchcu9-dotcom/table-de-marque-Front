import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { getApiBaseUrl } from "../api/env";
import type { Match } from "../api/match";
import type { MatchLiveEtat } from "../api/tableDeMarque";
import { matchLiveQueryKey } from "../hooks/useMatchLive";
import type { MatchPreparation } from "../api/tableDeMarquePreparation";
import type { AgendaGlaceItem } from "../api/tableDeMarqueAgenda";
import { AGENDA_GLACE_QUERY_KEY } from "../hooks/useAgendaGlace";
import { resultatAcquis } from "../utils/modeOperateur";
import { VALIDATION_QUERY_ROOT } from "../hooks/useValidation";
import {
  MATCH_PREPARATION_QUERY_ROOT,
  matchPreparationQueryKey,
} from "../hooks/useMatchPreparation";

type MatchLiveStreamPayload = {
  type: "match-live";
  numMatch: number;
  etat: MatchLiveEtat;
  tempsEcouleSecondes: number;
  chronoEnCours: boolean;
  chronoDerniereMajAt: string | null;
  score1: number;
  score2: number;
  timestamp: number;
};

type StreamPayload =
  | {
      type: "matches";
      matches: Match[];
      diff: { changed: boolean; added: string[]; updated: string[]; removed: string[] };
      timestamp: number;
    }
  | MatchLiveStreamPayload
  | MatchPreparationStreamPayload
  | { type: string };

/** Résultat validé ou rouvert (back : ResultatMatchStreamEvent). Ni initiales ni motif. */
type ResultatMatchStreamPayload = {
  type: "resultat-match";
  numMatch: number;
  action: "VALIDER" | "ROUVRIR";
  pouleCode: string | null;
  matchsModifies: number[];
  timestamp: number;
};

type MatchPreparationStreamPayload = MatchPreparation & {
  type: "match-preparation";
  timestamp: number;
};

type MatchStreamListenerProps = {
  onOpen?: () => void;
  onError?: () => void;
};

export function MatchStreamListener({ onOpen, onError }: MatchStreamListenerProps = {}) {
  const queryClient = useQueryClient();

  useEffect(() => {
    const baseUrl = getApiBaseUrl();
    const streamUrl = `${baseUrl}/matches/stream`;

    let source: EventSource | null = null;
    let reconnectHandle: number | null = null;
    let degradedPollHandle: number | null = null;
    let j3RefetchHandle: number | null = null;
    let lastJ3RefetchAt = 0;

    const maybeRefreshJ3Squares = () => {
      const j3QueryKey = ["classement", "j3", "carres"] as const;

      const triggerRefresh = () => {
        lastJ3RefetchAt = Date.now();
        j3RefetchHandle = null;
        void queryClient.invalidateQueries({
          queryKey: j3QueryKey,
          exact: true,
          refetchType: "active",
        });
      };

      const now = Date.now();
      const remaining = 2000 - (now - lastJ3RefetchAt);
      if (remaining <= 0 && !j3RefetchHandle) {
        triggerRefresh();
        return;
      }

      if (j3RefetchHandle) return;
      j3RefetchHandle = window.setTimeout(triggerRefresh, remaining);
    };

    const connect = () => {
      source?.close();
      source = new EventSource(streamUrl);

      source.onmessage = async (event) => {
        try {
          const parsed: StreamPayload = JSON.parse(event.data);

          if (parsed.type === "match-live" && "numMatch" in parsed) {
            queryClient.setQueryData(matchLiveQueryKey(parsed.numMatch), (prev: unknown) => {
              if (!prev || typeof prev !== "object") return prev;
              const detail = prev as { matchLive: unknown; buts: unknown; penalites: unknown };
              return {
                ...detail,
                matchLive: {
                  ...(typeof detail.matchLive === "object" && detail.matchLive !== null ? detail.matchLive : {}),
                  etat: parsed.etat,
                  tempsEcouleSecondes: parsed.tempsEcouleSecondes,
                  chronoEnCours: parsed.chronoEnCours,
                  chronoDerniereMajAt: parsed.chronoDerniereMajAt,
                  score1Cache: parsed.score1,
                  score2Cache: parsed.score2,
                },
              };
            });
            // Agenda de la glace (écran opérateur) : état et score du match.
            queryClient.setQueryData<AgendaGlaceItem[]>(AGENDA_GLACE_QUERY_KEY, (prev) =>
              prev?.map((item) =>
                item.type === "match" && item.numMatch === parsed.numMatch
                  ? {
                      ...item,
                      etat: parsed.etat,
                      score1: parsed.score1,
                      score2: parsed.score2,
                      resultatAcquis: resultatAcquis(parsed.etat),
                    }
                  : item,
              ),
            );
            return;
          }

          if (parsed.type === "match-preparation" && "numMatch" in parsed) {
            // L'événement porte l'état complet : remplacement direct du cache.
            const event = parsed as MatchPreparationStreamPayload;
            const prep: MatchPreparation = {
              numMatch: event.numMatch,
              equipe1: event.equipe1,
              equipe2: event.equipe2,
              feuillesVerifiees: event.feuillesVerifiees,
              arbitresPresents: event.arbitresPresents,
              complete: event.complete,
              updatedAt: event.updatedAt,
            };
            queryClient.setQueryData<MatchPreparation>(
              matchPreparationQueryKey(prep.numMatch),
              prep,
            );
            return;
          }

          if (parsed.type === "resultat-match") {
            // Résultat validé ou rouvert (feature 4) : classement, places de l'agenda
            // et liste des matchs ont changé, sur tous les postes et le site public.
            for (const queryKey of [["classement"], ["matches"], AGENDA_GLACE_QUERY_KEY, [MATCH_PREPARATION_QUERY_ROOT]]) {
              void queryClient.invalidateQueries({ queryKey: [...queryKey], refetchType: "active" });
            }
            void queryClient.invalidateQueries({
              queryKey: [VALIDATION_QUERY_ROOT, (parsed as ResultatMatchStreamPayload).numMatch],
              refetchType: "active",
            });
            return;
          }

          if (parsed.type !== "matches" || !("matches" in parsed)) return;

          const matches = parsed.matches ?? [];
          await queryClient.cancelQueries({ queryKey: ["matches"], exact: false });
          queryClient.setQueryData<Match[]>(["matches"], matches);

          maybeRefreshJ3Squares();

          // Une place de l'agenda a pu se résoudre : l'équipe devient « connue »
          // et son bouton « Appeler » doit apparaître.
          if (parsed.diff?.changed) {
            void queryClient.invalidateQueries({
              queryKey: [MATCH_PREPARATION_QUERY_ROOT],
              refetchType: "active",
            });
            // Places résolues, scores écrits dans TA_MATCHS : l'agenda est à relire.
            void queryClient.invalidateQueries({
              queryKey: AGENDA_GLACE_QUERY_KEY,
              refetchType: "active",
            });
          }

          queryClient.invalidateQueries({
            predicate: (query) =>
              query.queryKey[0] === "classement" && query.queryKey[1] !== "j3",
            refetchType: "active",
          });
        } catch (err) {
          console.error("Match stream parse error", err);
        }
      };

      const scheduleReconnect = () => {
        source?.close();
        source = null;
        if (reconnectHandle) clearTimeout(reconnectHandle);
        reconnectHandle = window.setTimeout(connect, 5000);
        if (!degradedPollHandle) {
          degradedPollHandle = window.setInterval(() => {
            void queryClient.refetchQueries({ queryKey: ["matches"], exact: true });
            void queryClient.refetchQueries({
              queryKey: [MATCH_PREPARATION_QUERY_ROOT],
              type: "active",
            });
            void queryClient.refetchQueries({
              queryKey: AGENDA_GLACE_QUERY_KEY,
              type: "active",
            });
          }, 30_000);
        }
        window.dispatchEvent(new CustomEvent("match-stream:error"));
        onError?.();
      };

      source.onerror = scheduleReconnect;
      source.onopen = () => {
        if (reconnectHandle) {
          clearTimeout(reconnectHandle);
          reconnectHandle = null;
        }
        if (degradedPollHandle) {
          clearInterval(degradedPollHandle);
          degradedPollHandle = null;
        }
        window.dispatchEvent(new CustomEvent("match-stream:open"));
        onOpen?.();
      };
    };

    connect();

    return () => {
      if (reconnectHandle) clearTimeout(reconnectHandle);
      if (degradedPollHandle) clearInterval(degradedPollHandle);
      if (j3RefetchHandle) clearTimeout(j3RefetchHandle);
      source?.close();
    };
  }, [queryClient, onError, onOpen]);

  return null;
}
