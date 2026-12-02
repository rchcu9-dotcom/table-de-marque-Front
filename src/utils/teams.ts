/**
 * Liste des équipes du tournoi, dédoublonnée et bornée par la formule de l'édition
 * (spec docs/specs/accueil-equipes-selon-formule.md, règles R1 à R3).
 *
 * `GET /equipes` renvoie une ligne par équipe et par poule (J1 puis J2) : ces
 * fonctions en tirent une ligne par équipe, sans effet de bord.
 */

export type EquipeIdentifiable = { id: string };

type EditionFormule = { nbPlacesMax?: number | null } | null | undefined;

/**
 * R1 — première occurrence par `id`, ordre d'arrivée conservé (pas de tri :
 * l'ordre poule A puis poule B vient de l'API). `null`/`undefined` → `[]`.
 */
export function equipesUniques<T extends EquipeIdentifiable>(
  teams: readonly T[] | null | undefined,
): T[] {
  if (!teams) return [];
  const vus = new Set<string>();
  const resultat: T[] = [];
  for (const team of teams) {
    if (vus.has(team.id)) continue;
    vus.add(team.id);
    resultat.push(team);
  }
  return resultat;
}

/** R2 — `nbPlacesMax` s'il s'agit d'un entier strictement positif, sinon `null` (pas de borne). */
export function tailleFormule(edition: EditionFormule): number | null {
  const n = edition?.nbPlacesMax;
  return typeof n === "number" && Number.isInteger(n) && n > 0 ? n : null;
}

export type EquipesDuTournoi<T> = {
  /** Équipes dédoublonnées puis bornées. */
  equipes: T[];
  /** Nombre d'équipes distinctes, avant borne. */
  nbUniques: number;
  /** Borne appliquée (`null` = aucune). */
  taille: number | null;
  /** Équipes masquées par la borne : `max(0, nbUniques - taille)` (R3). */
  nbEcartees: number;
};

/** R1 + R2 + R3, sans effet de bord : l'avertissement éventuel est émis par l'appelant. */
export function equipesDuTournoi<T extends EquipeIdentifiable>(
  teams: readonly T[] | null | undefined,
  edition: EditionFormule,
): EquipesDuTournoi<T> {
  const uniques = equipesUniques(teams);
  const taille = tailleFormule(edition);
  const nbUniques = uniques.length;
  if (taille === null || nbUniques <= taille) {
    return { equipes: uniques, nbUniques, taille, nbEcartees: 0 };
  }
  return {
    equipes: uniques.slice(0, taille),
    nbUniques,
    taille,
    nbEcartees: nbUniques - taille,
  };
}
