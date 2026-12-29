import type { MatchBut, MatchPenaliteActive } from "../../../../api/tableDeMarque";

/** Événement du journal (but ou pénalité). */
export type EvenementJournal =
  | { type: "but"; but: MatchBut }
  | { type: "penalite"; penalite: MatchPenaliteActive };

export const cleEvenement = (e: EvenementJournal) =>
  e.type === "but" ? `but-${e.but.id}` : `penalite-${e.penalite.id}`;

/** Identifiant DOM de la ligne d'un événement (cible des contrôles). */
export const idLigneEvenement = (type: "but" | "penalite", id: number) => `evt-${type}-${id}`;

/** Chrono figé au clic qui ouvre un ajout : il ne suit plus le chrono ensuite. */
export type OuvertureSaisie = { tempsSecondes: number; chronoEnMarche: boolean };

/** Saisie ouverte : ajout (équipe choisie, chrono figé) ou correction d'un événement du journal. */
export type SaisieOuverte =
  | { type: "but"; equipeId: number; but?: MatchBut; ouverture?: OuvertureSaisie }
  | { type: "penalite"; equipeId: number; penalite?: MatchPenaliteActive; ouverture?: OuvertureSaisie }
  | null;

/**
 * Temps de départ du champ (spec tdm-saisie-chrono-en-marche-et-couleurs-statut §2.2).
 * Correction : temps de l'événement. Chrono arrêté à l'ouverture : pré-rempli. Chrono en
 * marche : vide (le but est antérieur au clic), avec le temps figé à reprendre en un appui.
 */
export function tempsDepart(s: NonNullable<SaisieOuverte>): { initial: number | null; fige: number | null } {
  const corrige = s.type === "but" ? s.but?.tempsJeuSecondes : s.penalite?.tempsJeuDebut;
  if (corrige !== undefined) return { initial: corrige, fige: null };
  if (!s.ouverture) return { initial: null, fige: null };
  const { tempsSecondes, chronoEnMarche } = s.ouverture;
  return chronoEnMarche ? { initial: null, fige: tempsSecondes } : { initial: tempsSecondes, fige: null };
}

/** Id de l'événement corrigé (undefined pour un ajout). */
export function idCorrige(s: SaisieOuverte): number | undefined {
  if (!s) return undefined;
  return s.type === "but" ? s.but?.id : s.penalite?.id;
}
