import type { CreneauActivitePublic, StructureTournoi } from "../../api/tournoi";
import { estActiviteChallenge } from "../../utils/structureTournoi";
import { heureCreneau, libelleJourLong } from "../../utils/formatCreneau";

/**
 * Spec ux-etats-vides-et-microcopie, R1 (Arch D1) : un seul état vide pour la page
 * `/challenge` quand toutes ses sections sont vides, daté depuis la formule.
 */
export type SectionsChallenge = {
  /** Passages du slider « En ce moment ». */
  enCeMoment: number;
  /** Finale vitesse + demi + quarts + top 3 combiné. */
  finalesJoueur: number;
  /** Finale + demi gardien + atelier gardien. */
  finalesGardien: number;
  /** Tentatives J1 vitesse + tir + agilité. */
  evaluationJoueur: number;
  /** Tentatives J1 gardien vitesse + gardien atelier. */
  evaluationGardien: number;
};

export function challengeEntierementVide(s: SectionsChallenge): boolean {
  return Object.values(s).every((n) => n === 0);
}

export function messageChallengeVide(
  structure: StructureTournoi | null | undefined,
  creneaux: CreneauActivitePublic[],
  maintenant: Date,
): string {
  const premier = creneaux
    .filter((c) => estActiviteChallenge(c.activiteLabel))
    .sort((a, b) => new Date(a.debut).getTime() - new Date(b.debut).getTime())[0];
  if (!premier) return "Le programme du challenge sera publié prochainement";
  if (new Date(premier.debut).getTime() <= maintenant.getTime()) {
    return "Les premiers résultats du challenge arrivent bientôt";
  }
  const jour = libelleJourLong(structure, premier.debut).toLowerCase();
  return `Le challenge commence ${jour} à ${heureCreneau(premier.debut)}`;
}
