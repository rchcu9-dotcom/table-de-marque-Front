/**
 * Tours de poule d'une phase (spec planning-phase-sur-plusieurs-jours, P2 et P5),
 * même règle que le back (`domain/services/tours-championnat.ts`). Le front ne
 * calcule pas la répartition automatique entre les jours : elle est faite à la
 * simulation.
 */
import type { FormatGraphe } from '../api/formatGraphe';
import type { EditionJour } from '../api/parametresSportifs';

/** Borne haute du nombre de tours saisi pour un jour (même borne que le DTO du back). */
export const NB_TOURS_MAX = 50;

const JOURS_SEMAINE = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];

/** « J1 — sam. 29/05 » ; la date est lue en jour calendaire (sans fuseau). */
export function libelleJour(jour: Pick<EditionJour, 'numeroJour' | 'date'>): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(jour.date);
  if (!m) return `J${jour.numeroJour}`;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return `J${jour.numeroJour} — ${JOURS_SEMAINE[d.getUTCDay()]} ${m[3]}/${m[2]}`;
}

/** Nombre de tours d'un championnat à n équipes : n−1 (pair), n (impair), 0 si n < 2. */
export function nombreTours(nbEquipes: number): number {
  if (nbEquipes < 2) return 0;
  return nbEquipes % 2 === 0 ? nbEquipes - 1 : nbEquipes;
}

export type ResumePoule = { nom: string; nbEquipes: number; nbTours: number };

export type ResumeToursPhase = {
  /** Poules de la phase : groupes de plus de 2 places (un groupe à 2 places est un match unique). */
  poules: ResumePoule[];
  /** Nombre de tours de la phase : maximum des tours de ses poules (0 sans poule). */
  totalTours: number;
  /** Somme des tours saisis sur les jours associés, null si aucun jour n'a de saisie (automatique). */
  totalSaisi: number | null;
  /** Saisie absente (automatique) ou égale au nombre de tours de la phase. */
  coherent: boolean;
};

export function resumeToursPhase(
  graphe: FormatGraphe,
  phaseId: number,
): ResumeToursPhase {
  const poules = graphe.groupes
    .filter((g) => g.phaseId === phaseId && g.places.length > 2)
    .sort((a, b) => a.ordre - b.ordre)
    .map((g) => ({
      nom: g.nom,
      nbEquipes: g.places.length,
      nbTours: nombreTours(g.places.length),
    }));
  const totalTours = poules.reduce((max, p) => Math.max(max, p.nbTours), 0);

  const phase = graphe.phases.find((p) => p.id === phaseId);
  const saisies = (phase?.jours ?? []).filter((j) => j.nbTours != null);
  const totalSaisi =
    saisies.length > 0
      ? saisies.reduce((s, j) => s + (j.nbTours ?? 0), 0)
      : null;

  return {
    poules,
    totalTours,
    totalSaisi,
    coherent: totalSaisi === null || totalSaisi === totalTours,
  };
}
