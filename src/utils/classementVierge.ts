import type { ClassementGroupe, LigneClassementGroupe } from "../api/tournoi";

/**
 * Classement « vierge » d'un groupe (spec ux-page-tournoi-5v5-ergonomie R4, Arch A4) :
 * tant qu'aucun match du groupe n'est terminé, le back classe toutes les équipes
 * « 1 » ex aequo à 0 point. `joues` ne compte que les matchs terminés.
 */
export function estClassementVierge(c: ClassementGroupe | LigneClassementGroupe[]): boolean {
  const equipes = Array.isArray(c) ? c : c.equipes;
  return equipes.filter((e) => !e.enAttente).every((e) => !e.joues);
}

const collator = new Intl.Collator("fr", { sensitivity: "base", numeric: true });

/** Équipes réelles par ordre alphabétique, puis places en attente dans leur ordre d'origine. */
export function ordonnerClassementVierge(equipes: LigneClassementGroupe[]): LigneClassementGroupe[] {
  const reelles = equipes.filter((e) => !e.enAttente).sort((a, b) => collator.compare(a.nom, b.nom));
  return [...reelles, ...equipes.filter((e) => e.enAttente)];
}
