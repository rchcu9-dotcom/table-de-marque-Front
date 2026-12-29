/**
 * Règles et formats de la saisie à la table de marque
 * (docs/specs/tdm-saisie-ergonomique-et-controles.md §2.2 et §2.3, et
 * docs/specs/tdm-saisie-chrono-en-marche-et-couleurs-statut.md §2.1). Aucune dépendance à React.
 */

export const MESSAGE_AVANT_DEMARRAGE = "Saisie possible dès le démarrage du match.";

/**
 * Miroir de `assertSaisieAutorisee` (back : saisie-autorisee.ts) : match démarré, chrono en
 * marche (EN_COURS) ou arrêté (EN_PAUSE), ou match terminé dont le résultat n'est pas acquis
 * (TERMINE non validé : seul VALIDE est acquis, le journal reste modifiable jusque-là).
 */
export function saisieAutorisee(etat: string, acquis: boolean): boolean {
  return etat === "EN_COURS" || etat === "EN_PAUSE" || (etat === "TERMINE" && !acquis);
}

export const MESSAGE_RESULTAT_VALIDE = "Résultat validé : rouvre le match pour corriger.";

/** Message affiché quand la saisie est fermée (null si elle est ouverte). */
export function motifSaisieFermee(etat: string, acquis: boolean): string | null {
  if (saisieAutorisee(etat, acquis)) return null;
  if (etat === "VALIDE" || etat === "TERMINE") return MESSAGE_RESULTAT_VALIDE;
  return MESSAGE_AVANT_DEMARRAGE;
}

/** « 12:05 » → 725 ; « 5:3 », « 12:60 », « abc », vide → null. Minutes sur 1 à 3 chiffres. */
export function parseMmSs(saisie: string): number | null {
  const m = /^\s*(\d{1,3}):([0-5]\d)\s*$/.exec(saisie);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** 725 → « 12:05 » (négatif ramené à 0). */
export function formatMmSs(secondes: number): string {
  const s = Math.max(0, Math.floor(secondes));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/** 60 → « 1 min », 90 → « 1 min 30 », 30 → « 30 s ». */
export function formatDuree(secondes: number): string {
  const min = Math.floor(secondes / 60);
  const s = secondes % 60;
  if (min === 0) return `${s} s`;
  return s === 0 ? `${min} min` : `${min} min ${String(s).padStart(2, "0")}`;
}

/** Raccourcis de durée de pénalité : 1, 2, 5 et 10 min. */
export const RACCOURCIS_DUREE = [60, 120, 300, 600] as const;

export const DUREE_PENALITE_MIN = 30;
export const DUREE_PENALITE_MAX = 1200;
export const DUREE_PENALITE_PAS = 30;

/** 0,5 à 20 min par pas de 0,5 min (miroir de dureePenaliteValide au back). */
export function dureeValide(secondes: number): boolean {
  return (
    Number.isInteger(secondes) &&
    secondes >= DUREE_PENALITE_MIN &&
    secondes <= DUREE_PENALITE_MAX &&
    secondes % DUREE_PENALITE_PAS === 0
  );
}

/** Champ libre en minutes (« 1,5 » ou « 1.5 ») → secondes, null si illisible. */
export function minutesEnSecondes(saisie: string): number | null {
  const n = Number(saisie.trim().replace(",", "."));
  if (saisie.trim() === "" || !Number.isFinite(n)) return null;
  return Math.round(n * 60);
}
