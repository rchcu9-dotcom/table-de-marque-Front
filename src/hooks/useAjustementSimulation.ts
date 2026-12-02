import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ajusterActiviteSimulation,
  ajusterSimulation,
  annulerAjustementSimulation,
  replacerActivitesEquipe,
  type SimulationResult,
} from "../api/planning";
import { ServerError } from "../api/errors";
import { planningSimulationQueryKey } from "./usePlanningSimulation";
import { suggestionsQueryKey } from "./useSuggestionsCorrection";
import {
  evolutionViolations,
  messageEvolution,
  type CibleAjustement,
} from "../utils/ajustementPlanning";

/**
 * Ajustement d'un match ou d'une activité depuis l'écran de simulation, et
 * annulation d'un pas (spec planning-violations-4, J11).
 *
 * Tous les états sont posés dans les callbacks des mutations, jamais dans un
 * effet. Le message d'évolution, le droit d'annuler et l'erreur sont rattachés
 * à l'id de la simulation : une nouvelle simulation (nouvel id) les fait
 * disparaître sans effet de bord.
 */

type ParSimulation = { simulationId: string; texte: string };

export const MESSAGE_SIMULATION_REMPLACEE =
  "La simulation a été remplacée ou n'existe plus côté serveur : relancez la simulation.";
export const MESSAGE_RIEN_A_ANNULER = "Aucun ajustement à annuler.";

function messageErreur(erreur: unknown): string {
  if (erreur instanceof ServerError && erreur.status === 404) return MESSAGE_SIMULATION_REMPLACEE;
  if (erreur instanceof ServerError && erreur.status === 409) return MESSAGE_RIEN_A_ANNULER;
  if (erreur instanceof Error && erreur.message) return erreur.message;
  return "L'ajustement a échoué.";
}

export function useAjustementSimulation(editionId: number, token: string) {
  const queryClient = useQueryClient();
  const [annulableId, setAnnulableId] = useState<string | null>(null);
  const [evolution, setEvolution] = useState<ParSimulation | null>(null);
  const [erreur, setErreur] = useState<ParSimulation | null>(null);

  // Toute modification remplace la simulation et périme les suggestions de
  // correction, qui en dépendent (spec planning-violations-5, K11).
  const afficher = (apres: SimulationResult) => {
    queryClient.setQueryData(planningSimulationQueryKey(editionId), apres);
    queryClient.removeQueries({ queryKey: suggestionsQueryKey(editionId) });
  };

  const ajuster = useMutation({
    mutationFn: ({
      simulation,
      cible,
      debutIso,
    }: {
      simulation: SimulationResult;
      cible: CibleAjustement;
      debutIso: string;
    }) =>
      cible.kind === "match"
        ? ajusterSimulation(editionId, simulation.id, cible.numMatch, { dateHeure: debutIso }, token)
        : ajusterActiviteSimulation(
            editionId,
            simulation.id,
            cible.creneauId,
            cible.equipeRef,
            { debut: debutIso },
            token,
          ),
    onSuccess: (apres, { simulation }) => {
      afficher(apres);
      setAnnulableId(apres.id);
      setEvolution({
        simulationId: apres.id,
        texte: messageEvolution(evolutionViolations(simulation, apres)),
      });
      setErreur(null);
    },
    onError: (e, { simulation }) => {
      setErreur({ simulationId: simulation.id, texte: messageErreur(e) });
    },
  });

  const annulation = useMutation({
    mutationFn: (simulation: SimulationResult) =>
      annulerAjustementSimulation(editionId, simulation.id, token),
    onSuccess: (restauree, simulation) => {
      afficher(restauree);
      setAnnulableId(null);
      setEvolution({
        simulationId: restauree.id,
        texte: `Ajustement annulé. ${messageEvolution(evolutionViolations(simulation, restauree))}`,
      });
      setErreur(null);
    },
    onError: (e, simulation) => {
      // 409 : plus rien à annuler côté serveur → bouton masqué.
      if (e instanceof ServerError && (e.status === 409 || e.status === 404)) setAnnulableId(null);
      setErreur({ simulationId: simulation.id, texte: messageErreur(e) });
    },
  });

  // Replacement automatique des activités d'une équipe (spec
  // planning-violations-5, K11) : annulable s'il est appliqué ; sinon simple
  // message, simulation inchangée.
  const replacement = useMutation({
    mutationFn: ({
      simulation,
      equipeRef,
      jour,
    }: {
      simulation: SimulationResult;
      equipeRef: string;
      jour: number;
    }) => replacerActivitesEquipe(editionId, simulation.id, equipeRef, jour, token),
    onSuccess: (resultat, { simulation }) => {
      setErreur(null);
      if (!resultat.applique) {
        setEvolution({ simulationId: simulation.id, texte: resultat.message });
        return;
      }
      afficher(resultat.simulation);
      setAnnulableId(resultat.simulation.id);
      setEvolution({
        simulationId: resultat.simulation.id,
        texte: `${resultat.message}. ${messageEvolution(evolutionViolations(simulation, resultat.simulation))}`,
      });
    },
    onError: (e, { simulation }) => {
      setErreur({ simulationId: simulation.id, texte: messageErreur(e) });
    },
  });

  const pour = (p: ParSimulation | null, simulationId: string | undefined) =>
    p != null && p.simulationId === simulationId ? p.texte : null;

  return {
    appliquer: (simulation: SimulationResult, cible: CibleAjustement, debutIso: string) =>
      ajuster.mutate({ simulation, cible, debutIso }),
    annuler: (simulation: SimulationResult) => annulation.mutate(simulation),
    replacer: (simulation: SimulationResult, equipeRef: string, jour: number) =>
      replacement.mutate({ simulation, equipeRef, jour }),
    enCours: ajuster.isPending || annulation.isPending || replacement.isPending,
    peutAnnuler: (simulationId: string | undefined) =>
      simulationId != null && annulableId === simulationId,
    evolution: (simulationId: string | undefined) => pour(evolution, simulationId),
    erreur: (simulationId: string | undefined) => pour(erreur, simulationId),
  };
}
