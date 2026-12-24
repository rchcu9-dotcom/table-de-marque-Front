import { getApiBaseUrl } from './env';
import { fetchWithRetry } from './fetchWithRetry';
import { ServerError } from './errors';

/**
 * Garde-fou de saison et assistant « Préparer la nouvelle saison »
 * (docs/specs/planning-confirmation-garde-fou-changement-saison.md) —
 * miroir de back/src/planning/infrastructure/http/saison-ta.controller.ts.
 */

function url(path: string): string {
  return `${getApiBaseUrl()}/planning${path}`;
}

function headers(token: string, hasBody = false): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
    ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
  };
}

export type StatutBascule =
  | 'DUMP_OK'
  | 'PURGEE'
  | 'EQUIPES_SYNCHRONISEES'
  | 'TERMINEE'
  | 'ABANDONNEE';

export type CodeRefusSaison =
  | 'SAISON_TA_SANS_JOURS'
  | 'SAISON_TA_MATCHS_HORS_SAISON'
  | 'SAISON_TA_AUTRE_EDITION'
  | 'BASCULE_EQUIPES_NON_SYNCHRONISEES';

/** Corps d'un 409 du garde-fou ou de l'assistant. */
export type RefusSaison = {
  code: string;
  message: string;
  details: Record<string, unknown>;
  lienAssistant: string;
};

export type VolumesEquipes = {
  creees: number;
  liees: number;
  misesAJour: number;
  supprimees: number;
  equipes: { cle: string; taEquipeId: number; nom: string; action: 'CREEE' | 'LIEE' | 'MISE_A_JOUR' }[];
  /** Joueurs des dossiers (spec cloture-1, J9) ; absent des journaux antérieurs. */
  joueurs?: VolumesJoueurs;
};

export type VolumesJoueurs = {
  crees: number;
  misAJour: number;
  supprimes: number;
  conservesAvecPerformances: number;
  postesInconnus: number;
  total: number;
};

export type BasculeSaison = {
  id: number;
  editionId: number;
  editionSortanteId: number | null;
  statut: StatutBascule;
  auteurEmail: string | null;
  dump: { nomFichier: string; tailleOctets: number; sha256: string } | null;
  volumesPurges: Record<string, number> | null;
  volumesEquipes: VolumesEquipes | null;
  nbSlotsResolus: number | null;
  nbMatchsCrees: number | null;
  confirmationId: number | null;
  dumpAt: string;
  purgeAt: string | null;
  synchroAt: string | null;
  termineeAt: string | null;
  abandonneeAt: string | null;
};

export type EtatSaisonTa = {
  editionId: number;
  plage: { debut: string; finExclue: string } | null;
  editionProprietaireId: number | null;
  statsMatchs: { total: number; horsPlage: number; premiere: string | null; derniere: string | null } | null;
  confirmationAutorisee: boolean;
  refus: { code: CodeRefusSaison; message: string; details: Record<string, unknown> } | null;
  etapeEdition: string;
  editionActiveId: number | null;
  basculeEnCours: BasculeSaison | null;
  basculePossible: boolean;
  basculeImpossibleRaison: string | null;
  compteurs: Record<string, number>;
};

export type SynchroEquipesResult = {
  editionId: number;
  basculeId: number | null;
  volumes: VolumesEquipes;
  nbSlotsResolus: number;
};

/** 4xx au corps structuré `{ code, message, details, lienAssistant }`. */
export class RefusSaisonError extends ServerError {
  constructor(
    status: number,
    public readonly refus: RefusSaison,
  ) {
    super(status, refus.message);
    this.name = 'RefusSaisonError';
  }
}

export function estRefusSaison(erreur: unknown): erreur is RefusSaisonError {
  return erreur instanceof RefusSaisonError;
}

function estCorpsRefus(data: unknown): data is RefusSaison {
  return (
    !!data &&
    typeof data === 'object' &&
    typeof (data as RefusSaison).code === 'string' &&
    typeof (data as RefusSaison).message === 'string'
  );
}

/**
 * Écriture sans rejeu automatique (une purge ne se rejoue pas sur un 5xx) ;
 * un refus structuré devient une RefusSaisonError.
 */
export async function requeteSaison(chemin: string, init: RequestInit): Promise<Response> {
  const res = await fetch(chemin, init);
  if (res.ok) return res;
  let data: unknown = null;
  try {
    data = await res.clone().json();
  } catch {
    /* corps non JSON */
  }
  if (estCorpsRefus(data)) {
    throw new RefusSaisonError(res.status, {
      code: data.code,
      message: data.message,
      details: data.details ?? {},
      lienAssistant: data.lienAssistant ?? '/admin/nouvelle-saison',
    });
  }
  const message =
    data && typeof data === 'object' && 'message' in data
      ? Array.isArray((data as { message: unknown }).message)
        ? ((data as { message: string[] }).message).join(', ')
        : String((data as { message: unknown }).message)
      : res.statusText;
  throw new ServerError(res.status, message);
}

export async function fetchEtatSaison(editionId: number, token: string): Promise<EtatSaisonTa> {
  const res = await fetchWithRetry(url(`/${editionId}/saison/etat`), { headers: headers(token) });
  return res.json() as Promise<EtatSaisonTa>;
}

export async function fetchJournalBascules(editionId: number, token: string): Promise<BasculeSaison[]> {
  const res = await fetchWithRetry(url(`/${editionId}/saison/bascules`), { headers: headers(token) });
  return res.json() as Promise<BasculeSaison[]>;
}

export async function demarrerBascule(editionId: number, token: string): Promise<BasculeSaison> {
  const res = await requeteSaison(url(`/${editionId}/saison/bascules`), {
    method: 'POST',
    headers: headers(token),
  });
  return res.json() as Promise<BasculeSaison>;
}

/** Le fichier **stocké** côté serveur (JSON décompressé), avec son nom. */
export async function telechargerDumpBascule(
  editionId: number,
  basculeId: number,
  token: string,
): Promise<{ blob: Blob; filename: string }> {
  const res = await requeteSaison(url(`/${editionId}/saison/bascules/${basculeId}/dump`), {
    headers: headers(token),
  });
  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition') ?? '';
  const match = /filename="?([^"]+)"?/.exec(disposition);
  return { blob, filename: match?.[1] ?? `dump-bascule-${basculeId}.json` };
}

export async function purgerSaison(
  editionId: number,
  basculeId: number,
  confirmation: string,
  token: string,
): Promise<BasculeSaison> {
  const res = await requeteSaison(url(`/${editionId}/saison/bascules/${basculeId}/purge`), {
    method: 'POST',
    headers: headers(token, true),
    body: JSON.stringify({ confirmation }),
  });
  return res.json() as Promise<BasculeSaison>;
}

export async function synchroniserEquipesBascule(
  editionId: number,
  basculeId: number,
  token: string,
): Promise<BasculeSaison> {
  const res = await requeteSaison(
    url(`/${editionId}/saison/bascules/${basculeId}/synchroniser-equipes`),
    { method: 'POST', headers: headers(token) },
  );
  return res.json() as Promise<BasculeSaison>;
}

export async function abandonnerBascule(
  editionId: number,
  basculeId: number,
  token: string,
): Promise<BasculeSaison> {
  const res = await requeteSaison(url(`/${editionId}/saison/bascules/${basculeId}/abandonner`), {
    method: 'POST',
    headers: headers(token),
  });
  return res.json() as Promise<BasculeSaison>;
}

/** Mode rejouable (B8) : l'édition a déjà la main sur les TA_*. */
export async function synchroniserEquipes(
  editionId: number,
  token: string,
): Promise<SynchroEquipesResult> {
  const res = await requeteSaison(url(`/${editionId}/saison/synchroniser-equipes`), {
    method: 'POST',
    headers: headers(token),
  });
  return res.json() as Promise<SynchroEquipesResult>;
}

/** Libellés des tables vidées par la purge (étape 2). */
export const TABLES_PURGEES: { cle: string; libelle: string }[] = [
  { cle: 'TA_MATCHS', libelle: 'Matchs (TA_MATCHS)' },
  { cle: 'ta_classement', libelle: 'Classement (ta_classement)' },
  { cle: 'ta_joueurs', libelle: 'Joueurs (ta_joueurs)' },
  { cle: 'planning_match_slots', libelle: 'Places de matchs du planning' },
  { cle: 'match_live', libelle: 'Matchs en direct (table de marque)' },
  { cle: 'match_but', libelle: 'Buts' },
  { cle: 'match_penalite', libelle: 'Pénalités' },
  { cle: 'match_preparation', libelle: 'Préparations de match' },
  { cle: 'match_evenements', libelle: 'Événements de match' },
];
