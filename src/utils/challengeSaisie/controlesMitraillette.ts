/** Mêmes bornes que le back (back/src/domain/challenge/services/mitraillette.ts). */
export const BUTS_MIN = 0;
export const BUTS_MAX = 50;

export function libelleButs(buts: number): string {
  return `${buts} but${buts > 1 ? "s" : ""}`;
}

/** Buts × pénalité entière en secondes : jamais de décimales. */
export function libelleResultatMs(resultatMs: number): string {
  return `${Math.round(resultatMs / 1000)} s`;
}

/** « 3 buts × 5 s = 15 s » */
export function libelleResultatMitraillette(buts: number, penaliteButS: number): string {
  return `${libelleButs(buts)} × ${penaliteButS} s = ${buts * penaliteButS} s`;
}
