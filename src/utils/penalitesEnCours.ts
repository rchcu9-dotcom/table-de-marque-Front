import type { MatchPenaliteActive } from "../api/tableDeMarque";

export type PenaliteEnCours = {
  id: number;
  equipeId: number;
  joueurId: number;
  restantSecondes: number;
};

/** Pénalités actives à l'instant `t` (temps de jeu), avec leur temps restant. */
export function penalitesEnCours(penalites: MatchPenaliteActive[], t: number): PenaliteEnCours[] {
  return penalites
    .filter((p) => t >= p.tempsJeuDebut && t - p.tempsJeuDebut < p.dureeSecondes)
    .map((p) => ({
      id: p.id,
      equipeId: p.equipeId,
      joueurId: p.joueurId,
      restantSecondes: p.dureeSecondes - (t - p.tempsJeuDebut),
    }))
    .sort((a, b) => a.restantSecondes - b.restantSecondes);
}

export type Superiorite = { equipeId: number; ecart: number; libelle: string };

/**
 * Supériorité numérique : l'équipe qui a le moins de joueurs pénalisés en cours.
 * `joueursSurGlace` : effectif de jeu (5 en 5v5, 3 en 3v3). Pas de fin anticipée d'une
 * mineure sur but (règle non demandée par la spec).
 */
export function superiorite(
  equipe1Id: number,
  equipe2Id: number,
  enCours: PenaliteEnCours[],
  joueursSurGlace = 5,
): Superiorite | null {
  const n1 = new Set(enCours.filter((p) => p.equipeId === equipe1Id).map((p) => p.joueurId)).size;
  const n2 = new Set(enCours.filter((p) => p.equipeId === equipe2Id).map((p) => p.joueurId)).size;
  if (n1 === n2) return null;
  const favorisee = n1 < n2 ? equipe1Id : equipe2Id;
  const [a, b] = n1 < n2 ? [n1, n2] : [n2, n1];
  return {
    equipeId: favorisee,
    ecart: b - a,
    libelle: `${joueursSurGlace - a} contre ${joueursSurGlace - b}`,
  };
}
