import type { ArriveePayload, RefCourse, TourFinale } from "../../api/challengeSaisie";

/**
 * Contrôles de la fiche de course, mêmes codes et messages que le back
 * (back/src/domain/challenge/services/finales-vitesse/arrivees.ts).
 */
export type CodeControleArrivee =
  | "COUREUR_INCONNU"
  | "PLACE_MANQUANTE"
  | "PLACE_EN_DOUBLE"
  | "PLACES_NON_CONSECUTIVES"
  | "ARRIVANTS_INSUFFISANTS";

export type ControleArrivees = { ok: true } | { ok: false; code: CodeControleArrivee; message: string };

/** Qualifiés par course (finale : classement 1 à 4, aucun qualifié). */
export const QUALIFIES_PAR_TOUR: Record<TourFinale, number> = { QF: 1, DF: 2, F: 0 };

export const LIBELLE_TOUR: Record<TourFinale, string> = { QF: "Quarts", DF: "Demies", F: "Finale" };

export function libelleCourse({ tour, numero }: RefCourse): string {
  if (tour === "QF") return `Quart ${numero}`;
  if (tour === "DF") return `Demie ${numero}`;
  return "Finale";
}

export function libellePlace(place: number): string {
  return place === 1 ? "1er" : `${place}e`;
}

const refus = (code: CodeControleArrivee, message: string): ControleArrivees => ({ ok: false, code, message });

export function controlerArrivees(
  partants: number[],
  arrivees: ArriveePayload[],
  qualifiesDuTour: number,
): ControleArrivees {
  const vus = new Set(arrivees.map((a) => a.taJoueurId));
  if (
    vus.size !== arrivees.length ||
    vus.size !== partants.length ||
    partants.some((id) => !vus.has(id))
  ) {
    return refus("COUREUR_INCONNU", "La course a changé : recharge la fiche.");
  }
  if (arrivees.some((a) => (a.place !== null) === a.abandon)) {
    return refus("PLACE_MANQUANTE", "Chaque couloir doit avoir une place ou « Ab. ».");
  }
  const places = arrivees.flatMap((a) => (a.place === null ? [] : [a.place]));
  const double = places.find((p, i) => places.indexOf(p) !== i);
  if (double !== undefined) {
    return refus("PLACE_EN_DOUBLE", `La place ${double} est donnée deux fois.`);
  }
  if ([...places].sort((a, b) => a - b).some((p, i) => p !== i + 1)) {
    return refus("PLACES_NON_CONSECUTIVES", "Les places doivent se suivre à partir de 1.");
  }
  const requis = Math.max(1, qualifiesDuTour);
  if (places.length < requis) {
    return refus(
      "ARRIVANTS_INSUFFISANTS",
      `Il faut au moins ${requis} arrivant${requis > 1 ? "s" : ""} pour désigner les qualifiés.`,
    );
  }
  return { ok: true };
}
