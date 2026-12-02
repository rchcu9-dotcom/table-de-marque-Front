import { getApiBaseUrl } from './env';
import { fetchWithRetry } from './fetchWithRetry';

/** Miroir de `MatchPreparationView` (back). */
export type MatchPreparation = {
  numMatch: number;
  equipe1: { connue: boolean; appeleeAt: string | null };
  equipe2: { connue: boolean; appeleeAt: string | null };
  feuillesVerifiees: boolean;
  arbitresPresents: boolean;
  complete: boolean;
  updatedAt: string | null;
};

/**
 * Mise à jour partielle. equipeNAppelee: true = appeler (heure fixée par le
 * serveur), false = annuler l'appel.
 */
export type MajPreparationPayload = {
  equipe1Appelee?: boolean;
  equipe2Appelee?: boolean;
  feuillesVerifiees?: boolean;
  arbitresPresents?: boolean;
};

function preparationUrl(numMatch: number): string {
  return `${getApiBaseUrl()}/table-de-marque/matches/${numMatch}/preparation`;
}

/** Route privée (opérateurs) : le token est requis, y compris en lecture. */
export async function fetchMatchPreparation(
  numMatch: number,
  token: string,
): Promise<MatchPreparation> {
  const res = await fetchWithRetry(preparationUrl(numMatch), {
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.json() as Promise<MatchPreparation>;
}

export async function mettreAJourPreparation(
  numMatch: number,
  payload: MajPreparationPayload,
  token: string,
): Promise<MatchPreparation> {
  const res = await fetchWithRetry(preparationUrl(numMatch), {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  return res.json() as Promise<MatchPreparation>;
}
