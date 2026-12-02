import { useEffect, useMemo } from "react";
import type { Team } from "../api/team";
import { equipesDuTournoi } from "../utils/teams";
import { useEditionCourante } from "./useEditionCourante";
import { useTeams } from "./useTeams";

export type EquipesTournoi = {
  /** Une ligne par équipe, bornée par la formule ; toujours un tableau (vide pendant le chargement). */
  data: Team[];
  tailleFormule: number | null;
  /** Suit uniquement `/equipes` : l'édition ne bloque pas l'affichage (R2, CA4). */
  isLoading: boolean;
  isError: boolean;
};

/**
 * Équipes du tournoi pour les grilles et le sélecteur d'équipe
 * (spec accueil-equipes-selon-formule, R1 à R4).
 */
export function useEquipesTournoi(): EquipesTournoi {
  const { data: teams, isLoading, isError } = useTeams();
  const { data: edition } = useEditionCourante();

  const resultat = useMemo(() => equipesDuTournoi(teams, edition), [teams, edition]);
  const { nbUniques, taille, nbEcartees } = resultat;

  useEffect(() => {
    if (import.meta.env.DEV && nbEcartees > 0) {
      console.warn(
        `[équipes] ${nbUniques} équipes distinctes pour une formule de ${taille} : ${nbEcartees} masquée(s)`,
      );
    }
  }, [nbUniques, taille, nbEcartees]);

  return { data: resultat.equipes, tailleFormule: taille, isLoading, isError };
}
