import { getApiBaseUrl } from './env';
import { fetchWithRetry } from './fetchWithRetry';
import type { EditionEtape } from './types/inscription.types';

/**
 * Check-list « Inscriptions clôturées » et publication du planning
 * (docs/specs/cloture-2-checklist-publication-planning.md §4). Miroir de
 * back/src/planning/domain/cloture/evaluer-cloture.ts.
 */
export type CleLigneCloture =
  | 'EQUIPES_INSCRITES'
  | 'FORMULE_POULES'
  | 'SAISON_ARCHIVEE'
  | 'EQUIPES_JOUEURS_SITE'
  | 'PLANNING_CONFIRME'
  | 'PLANNING_PUBLIE';

export type LigneCloture = {
  cle: CleLigneCloture;
  fait: boolean;
  avertissement: boolean;
  details: Record<string, number | string | boolean | null>;
  motifBlocage: string | null;
};

export type EtatCloture = {
  editionId: number;
  etape: EditionEtape;
  affichagePlanningPublic: boolean;
  lignes: LigneCloture[];
  publiable: boolean;
  manquantes: CleLigneCloture[];
};

function url(editionId: number, suffixe: string): string {
  return `${getApiBaseUrl()}/inscription/editions/${editionId}/${suffixe}`;
}

export async function fetchEtatCloture(editionId: number, token: string): Promise<EtatCloture> {
  const res = await fetchWithRetry(url(editionId, 'cloture'), {
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.json() as Promise<EtatCloture>;
}

export async function publierPlanning(editionId: number, token: string): Promise<EtatCloture> {
  const res = await fetchWithRetry(url(editionId, 'publier-planning'), {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.json() as Promise<EtatCloture>;
}

export async function depublierPlanning(editionId: number, token: string): Promise<EtatCloture> {
  const res = await fetchWithRetry(url(editionId, 'depublier-planning'), {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.json() as Promise<EtatCloture>;
}
