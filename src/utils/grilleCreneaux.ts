import type {
  ActiviteCatalogue,
  CreneauActivite,
  EditionJour,
} from '../api/parametresSportifs';

/**
 * Utilitaires de la grille de créneaux (spec planning-generation-grille-
 * creneaux-activite). Le calcul de la grille reste côté serveur (architecture
 * G2) : ici, uniquement la composition des heures, le regroupement et la
 * détection du recalage (G9).
 */

/** `YYYY-MM-DD` + `HH:MM` (heure locale) → instant ISO. Même règle pour les jours et les créneaux. */
export function combinerDateHeure(date: string, heure: string): string {
  return new Date(`${date}T${heure}:00`).toISOString();
}

/** Heure locale `HH:MM` d'un instant ISO. */
export function heureLocale(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Jour `YYYY-MM-DD` d'une date de jour renvoyée par l'API (`@db.Date`, minuit UTC). */
export function jourCle(iso: string): string {
  return iso.slice(0, 10);
}

export function creneauxDuJour(
  creneaux: CreneauActivite[],
  activiteId: number,
  jour: EditionJour,
): CreneauActivite[] {
  const cle = jourCle(jour.date);
  return creneaux
    .filter((c) => c.activiteId === activiteId && jourCle(c.date) === cle)
    .sort((a, b) => a.heureDebut.localeCompare(b.heureDebut) || a.id - b.id);
}

export type GrilleObsolete = {
  activite: ActiviteCatalogue;
  jour: EditionJour;
  /** Créneaux LIBRE dont la durée diffère du catalogue. */
  nbObsoletes: number;
  anciennesDurees: number[];
};

/** G9 : couples (activité, jour) dont des créneaux LIBRE n'ont plus la durée du catalogue. */
export function creneauxDureeObsolete(
  activites: ActiviteCatalogue[],
  creneaux: CreneauActivite[],
  jours: EditionJour[],
): GrilleObsolete[] {
  const resultat: GrilleObsolete[] = [];
  for (const activite of activites) {
    for (const jour of jours) {
      const obsoletes = creneauxDuJour(creneaux, activite.id, jour).filter(
        (c) => c.statut === 'LIBRE' && c.dureeMin !== activite.dureeParEquipeMin,
      );
      if (obsoletes.length > 0) {
        resultat.push({
          activite,
          jour,
          nbObsoletes: obsoletes.length,
          anciennesDurees: [...new Set(obsoletes.map((c) => c.dureeMin))].sort((a, b) => a - b),
        });
      }
    }
  }
  return resultat;
}

export type ParametresDeduits = {
  heureDebut: string; // HH:MM
  nbCreneaux: number;
  capacite: number;
  decalageMin: number;
};

/**
 * Paramètres d'une grille existante, pour la régénérer (G9) : premier départ,
 * nombre de créneaux, capacité = nombre de départs du premier groupe (avant le
 * premier écart d'au moins une durée), décalage = écart entre les deux premiers
 * départs de ce groupe. Défauts de l'activité quand rien ne se déduit.
 */
export function deduireParametresGrille(
  creneauxLibresDuJour: CreneauActivite[],
  activite: ActiviteCatalogue,
): ParametresDeduits | null {
  if (creneauxLibresDuJour.length === 0) return null;
  const departs = creneauxLibresDuJour
    .map((c) => new Date(c.heureDebut).getTime())
    .sort((a, b) => a - b);
  const duree = creneauxLibresDuJour[0].dureeMin * 60_000;
  let capacite = 1;
  while (capacite < departs.length && departs[capacite] - departs[0] < duree) capacite++;
  const decalageMin = capacite > 1 ? Math.round((departs[1] - departs[0]) / 60_000) : 0;
  return {
    heureDebut: heureLocale(new Date(departs[0]).toISOString()),
    nbCreneaux: departs.length,
    // Un seul créneau : rien à déduire, on garde la capacité du catalogue.
    capacite: departs.length === 1 ? activite.capaciteParallele : capacite,
    decalageMin,
  };
}
