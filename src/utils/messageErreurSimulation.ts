import { NetworkError, ServerError, TimeoutError } from '../api/errors';

/** Délai max d'une simulation de planning : au-delà, l'écran affiche « délai dépassé ». */
export const SIMULATION_TIMEOUT_MS = 30_000;

export type ErreurSimulation = {
  /** Titre court, avec le code HTTP quand il y en a un. */
  titre: string;
  /** Message renvoyé par le back (peut contenir des retours à la ligne), sinon explication. */
  detail: string;
  /** Piste d'action pour l'organisateur. */
  conseil: string | null;
};

const CONSEIL_PAR_STATUT: Record<number, string> = {
  400: 'La formule ou les paramètres sont incohérents : corrigez-les puis relancez la simulation.',
  401: 'Votre session a expiré : reconnectez-vous puis relancez la simulation.',
  403: "Votre compte n'a pas le rôle ORGANISATEUR requis pour simuler le planning.",
  404: "L'édition ou la route de simulation est introuvable côté serveur.",
};

/**
 * Traduit l'échec de POST /planning/:editionId/simuler en message affichable :
 * code HTTP + message du back, délai dépassé, ou back injoignable. Jamais vide.
 */
export function messageErreurSimulation(erreur: unknown): ErreurSimulation {
  if (erreur instanceof ServerError) {
    const conseil =
      CONSEIL_PAR_STATUT[erreur.status] ??
      (erreur.status >= 500
        ? 'Erreur interne du serveur : réessayez ; si elle persiste, consultez les journaux du back.'
        : null);
    return {
      titre: `Échec de la simulation (HTTP ${erreur.status})`,
      detail: erreur.message || 'Le serveur n’a renvoyé aucun message.',
      conseil,
    };
  }
  if (erreur instanceof TimeoutError) {
    return {
      titre: 'Échec de la simulation : délai dépassé',
      detail: `Le serveur n’a pas répondu en ${SIMULATION_TIMEOUT_MS / 1000} s.`,
      conseil: 'Relancez la simulation ; si le délai persiste, vérifiez que le back répond.',
    };
  }
  if (erreur instanceof NetworkError) {
    return {
      titre: 'Échec de la simulation : serveur injoignable',
      detail: `Le back n’a pas pu être contacté (${erreur.message}).`,
      conseil: 'Vérifiez que le back est démarré et accessible (réseau, CORS), puis relancez.',
    };
  }
  return {
    titre: 'Échec de la simulation',
    detail:
      erreur instanceof Error && erreur.message ? erreur.message : 'Erreur inconnue.',
    conseil: null,
  };
}

/**
 * Valide la saisie « Nb équipes cible » : vide (= défaut) ou entier strictement
 * positif. Retourne le message d'erreur, ou null si la saisie est valide.
 */
export function erreurNbEquipesCible(saisie: string): string | null {
  const valeur = saisie.trim();
  if (valeur === '') return null;
  if (!/^\d+$/.test(valeur) || Number(valeur) <= 0)
    return 'Saisir un nombre entier supérieur à 0, ou laisser vide.';
  return null;
}
