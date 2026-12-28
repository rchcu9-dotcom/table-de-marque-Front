/**
 * Glisse & crosse : résultat retenu = temps + portes manquées × pénalité.
 * La pénalité vient de l'édition (metrics.penaliteMs, absente = 5 s par défaut),
 * miroir de ClassementService côté back.
 */
export const PENALITE_PORTE_DEFAUT_MS = 5_000;

export type MetricsGlisse = { tempsMs: number; penalites: number; penaliteMs?: number };

export function penalitePorteMs(m: Pick<MetricsGlisse, "penaliteMs">): number {
  return m.penaliteMs ?? PENALITE_PORTE_DEFAUT_MS;
}

export function resultatGlisseMs(m: MetricsGlisse): number {
  return m.tempsMs + Math.max(0, m.penalites ?? 0) * penalitePorteMs(m);
}
