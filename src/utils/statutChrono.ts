/**
 * Statut du chrono à l'écran opérateur, source unique du bandeau, du bouton, des chiffres et
 * de la carte du match (docs/specs/tdm-saisie-chrono-en-marche-et-couleurs-statut.md §2.3).
 * Le ton dit l'état ACTUEL du chrono, le libellé dit l'ACTION du bouton. Les couleurs sont
 * posées par `data-ton` dans styles/table-de-marque.css. Aucune dépendance à React.
 */

export type TonChrono = "arret" | "marche" | "neutre";
export type ActionChrono = "demarrer" | "pauser";

export type StatutChrono = {
  ton: TonChrono;
  /** Texte du bandeau, ex. « chrono arrêté ». */
  texte: string;
  /** null : aucun bouton de chrono dans cet état. */
  action: { id: ActionChrono; libelle: "Démarrer" | "Pause" | "Reprendre" } | null;
};

/** Se cale sur l'état seul : au back, EN_COURS équivaut toujours à chrono en marche. */
export function statutChrono(etat: string): StatutChrono {
  switch (etat) {
    case "ANNONCE":
      return { ton: "arret", texte: "chrono à 0", action: { id: "demarrer", libelle: "Démarrer" } };
    case "EN_COURS":
      return { ton: "marche", texte: "chrono en marche", action: { id: "pauser", libelle: "Pause" } };
    case "EN_PAUSE":
      return { ton: "arret", texte: "chrono arrêté", action: { id: "demarrer", libelle: "Reprendre" } };
    case "TERMINE":
      return { ton: "neutre", texte: "match terminé · à valider", action: null };
    case "VALIDE":
      return { ton: "neutre", texte: "résultat validé", action: null };
    default:
      return { ton: "neutre", texte: "", action: null };
  }
}
