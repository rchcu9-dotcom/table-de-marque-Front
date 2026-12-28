import type { DisciplineFinale, TourFinale } from "../../../../api/challengeSaisie";
import { QUALIFIES_PAR_TOUR } from "../../../../utils/challengeSaisie/controlesCourse";

/**
 * Ce qui distingue les finales des joueurs de celles des gardiens
 * (miroir de back/src/domain/challenge/services/finales-vitesse/format.ts).
 */
export type ConfigFinales = {
  discipline: DisciplineFinale;
  titre: string;
  tours: readonly TourFinale[];
  qualifiesParTour: Record<TourFinale, number>;
  libelleCoureur: string;
  /** Colonne de la course du premier tour. */
  libelleCourseInitiale: string;
  equipesIncompletes: (equipes: { nom: string; tempsSaisis: number }[]) => string;
};

export const CONFIG_FINALES: Record<DisciplineFinale, ConfigFinales> = {
  vitesse_joueurs: {
    discipline: "vitesse_joueurs",
    titre: "Finales vitesse · joueurs",
    tours: ["QF", "DF", "F"],
    qualifiesParTour: QUALIFIES_PAR_TOUR,
    libelleCoureur: "Joueur",
    libelleCourseInitiale: "Quart",
    equipesIncompletes: (equipes) =>
      `Moins de 2 temps de vitesse au J1 : ${equipes.map((e) => `${e.nom} (${e.tempsSaisis})`).join(", ")}.`,
  },
  vitesse_gardiens: {
    discipline: "vitesse_gardiens",
    titre: "Finales vitesse · gardiens",
    tours: ["DF", "F"],
    qualifiesParTour: { QF: 0, DF: 1, F: 0 },
    libelleCoureur: "Gardien",
    libelleCourseInitiale: "Demie",
    equipesIncompletes: (equipes) =>
      `Aucun temps de vitesse gardien au J1 : ${equipes.map((e) => e.nom).join(", ")}.`,
  },
};
