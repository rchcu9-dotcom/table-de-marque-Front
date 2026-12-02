import { getApiBaseUrl } from './env';
import { fetchWithRetry } from './fetchWithRetry';

export type JourTournoi = 'J1' | 'J2' | 'J3';
export type Glace = 'GG' | 'PG';

export type AgendaEquipe = {
  nom: string;
  /** false : libellé de place non encore résolu (« 1er Poule A »…). */
  connue: boolean;
};

/** Miroir de `AgendaMatchView` (back). */
export type AgendaMatch = {
  type: 'match';
  numMatch: number;
  /** ISO avec décalage de Paris (« 2027-05-22T10:08:00+02:00 »). */
  debut: string;
  jour: JourTournoi | null;
  surface: Glace;
  competitionType: '5v5' | '3v3';
  pouleCode: string | null;
  pouleName: string | null;
  phase: 'brassage' | 'qualification' | 'finales' | null;
  equipe1: AgendaEquipe;
  equipe2: AgendaEquipe;
  /** MatchLiveEtat ; « PLANIFIE » sans ligne match_live. */
  etat: string;
  resultatAcquis: boolean;
  score1: number | null;
  score2: number | null;
};

/** Miroir de `AgendaSurfacageView` (back). */
export type AgendaSurfacage = {
  type: 'surfacage';
  /** NUM_MATCH technique de la ligne SURFACAGE : jamais affiché. */
  numLigne: number;
  debut: string;
  jour: JourTournoi | null;
  surface: 'GG';
};

export type AgendaGlaceItem = AgendaMatch | AgendaSurfacage;

/** Route privée (opérateurs) : agenda complet, trié par heure de début. */
export async function fetchAgendaGlace(token: string): Promise<AgendaGlaceItem[]> {
  const res = await fetchWithRetry(`${getApiBaseUrl()}/table-de-marque/agenda`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.json() as Promise<AgendaGlaceItem[]>;
}
