import type { MatchBut, MatchPenaliteActive } from "../../../../api/tableDeMarque";

/** Événement du journal (but ou pénalité). */
export type EvenementJournal =
  | { type: "but"; but: MatchBut }
  | { type: "penalite"; penalite: MatchPenaliteActive };

export const cleEvenement = (e: EvenementJournal) =>
  e.type === "but" ? `but-${e.but.id}` : `penalite-${e.penalite.id}`;

/** Identifiant DOM de la ligne d'un événement (cible des contrôles). */
export const idLigneEvenement = (type: "but" | "penalite", id: number) => `evt-${type}-${id}`;

/** Saisie ouverte : ajout (équipe choisie) ou correction d'un événement du journal. */
export type SaisieOuverte =
  | { type: "but"; equipeId: number; but?: MatchBut }
  | { type: "penalite"; equipeId: number; penalite?: MatchPenaliteActive }
  | null;

/** Id de l'événement corrigé (undefined pour un ajout). */
export function idCorrige(s: SaisieOuverte): number | undefined {
  if (!s) return undefined;
  return s.type === "but" ? s.but?.id : s.penalite?.id;
}
