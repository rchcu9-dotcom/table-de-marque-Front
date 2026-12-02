/** Paramètre de lien profond de la table de marque : `/table-de-marque?match=33`. */
export const PARAM_MATCH = 'match';

/** URL de la table de marque ouverte directement sur un match. */
export function lienTableDeMarque(numMatch: number): string {
  return `/table-de-marque?${PARAM_MATCH}=${numMatch}`;
}

/**
 * `?match=33` → 33. Absent, vide, non entier ou ≤ 0 → null : l'écran s'ouvre
 * alors automatiquement sur le bon match.
 */
export function lireMatchDemande(params: URLSearchParams): number | null {
  const brut = params.get(PARAM_MATCH)?.trim() ?? '';
  if (!/^\d+$/.test(brut)) return null;
  const n = Number(brut);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}
