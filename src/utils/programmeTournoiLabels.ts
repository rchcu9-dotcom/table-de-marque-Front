import type { ContentLang } from "./presentationContent";

export type ProgrammeTournoiLabels = {
  titre: string;
  phases: string;
  activites: string;
  matchsParEquipe: string;
  /** « Matchs de 13 min (finales 15 min) » */
  dureeMatchs: (duree: number, dureeFinale: number | null) => string;
  /** « 6 à 7 matchs garantis » / « 6 matchs garantis » */
  matchsGarantis: (min: number, max: number) => string;
  separateurListe: string;
  /** « Brassage : samedi » (espace insécable en français) / « Brassage: Saturday ». */
  deuxPoints: string;
};

/** Libellés du bloc « Programme » de /tournoi/infos et de la présentation (Arch D3). */
export const PROGRAMME_TOURNOI_LABELS: Record<
  ContentLang,
  ProgrammeTournoiLabels
> = {
  fr: {
    titre: "Programme",
    phases: "Phases",
    activites: "Activités",
    matchsParEquipe: "Matchs par équipe",
    dureeMatchs: (duree, finale) =>
      finale != null && finale !== duree
        ? `Matchs de ${duree} min (finales ${finale} min)`
        : `Matchs de ${duree} min`,
    matchsGarantis: (min, max) =>
      min === max
        ? `${min} matchs garantis`
        : `${min} à ${max} matchs garantis`,
    separateurListe: ", ",
    deuxPoints: " : ",
  },
  en: {
    titre: "Schedule",
    phases: "Stages",
    activites: "Activities",
    matchsParEquipe: "Games per team",
    dureeMatchs: (duree, finale) =>
      finale != null && finale !== duree
        ? `${duree}-minute games (finals ${finale} min)`
        : `${duree}-minute games`,
    matchsGarantis: (min, max) =>
      min === max
        ? `${min} guaranteed games`
        : `${min} to ${max} guaranteed games`,
    separateurListe: ", ",
    deuxPoints: ": ",
  },
};
