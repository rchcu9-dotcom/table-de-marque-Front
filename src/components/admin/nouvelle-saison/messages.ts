import { estRefusSaison } from '../../../api/saisonTa';

/** Message affichable d'une erreur d'étape (refus structuré du back, sinon message générique). */
export function messageErreurSaison(erreur: unknown): string | null {
  if (!erreur) return null;
  if (estRefusSaison(erreur)) return erreur.refus.message;
  return erreur instanceof Error && erreur.message ? erreur.message : "L'opération a échoué. Réessayez.";
}

/** Spec cloture-1 §4 : les joueurs ajoutés après la synchronisation. */
export const AIDE_JOUEURS_ULTERIEURS =
  'Les joueurs ajoutés ensuite dans les dossiers apparaîtront dans les challenges après une nouvelle synchronisation, automatique à la publication et au lancement.';

/** Avertissement B13 : le site public perd les résultats de la saison sortante. */
export const AVERTISSEMENT_PALMARES =
  "Après la purge, le site public n'affichera plus les résultats de la saison sortante (le palmarès reste consultable sur sa page statique).";
