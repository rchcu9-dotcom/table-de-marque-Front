import type { MatchLiveState } from "../api/tableDeMarque";

type EtatChrono = Pick<MatchLiveState, "tempsEcouleSecondes" | "chronoEnCours" | "chronoDerniereMajAt">;

/**
 * Temps de jeu courant (s) : temps écoulé, plus le temps passé depuis la dernière mise à jour
 * si le chrono est en marche. Même calcul que ChronoDisplay.
 */
export function tempsDeJeuCourant(ml: EtatChrono | null | undefined, maintenant = Date.now()): number {
  if (!ml) return 0;
  if (!ml.chronoEnCours || !ml.chronoDerniereMajAt) return ml.tempsEcouleSecondes;
  const ecoule = Math.floor((maintenant - new Date(ml.chronoDerniereMajAt).getTime()) / 1000);
  return ml.tempsEcouleSecondes + Math.max(0, ecoule);
}
