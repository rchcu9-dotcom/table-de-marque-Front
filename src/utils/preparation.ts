import type { MatchPreparation } from "../api/tableDeMarquePreparation";

const HEURE_PARIS = new Intl.DateTimeFormat("fr-FR", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Paris",
});

/** « 10:42 » (heure de Paris) à partir d'un horodatage ISO ; "" si absent ou invalide. */
export function formatHeureAppel(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return HEURE_PARIS.format(date);
}

/** Nombre d'éléments faits sur les 4 de la liste de préparation. */
export function nbElementsFaits(prep: MatchPreparation | undefined): number {
  if (!prep) return 0;
  return [
    prep.equipe1.appeleeAt !== null,
    prep.equipe2.appeleeAt !== null,
    prep.feuillesVerifiees,
    prep.arbitresPresents,
  ].filter(Boolean).length;
}

export const NB_ELEMENTS_PREPARATION = 4;

/** Mention affichée sous « Ouvrir le match » ; null si la préparation est complète. */
export function mentionOuvrirMatch(prep: MatchPreparation | undefined): string | null {
  return prep?.complete ? null : "Préparation incomplète";
}
