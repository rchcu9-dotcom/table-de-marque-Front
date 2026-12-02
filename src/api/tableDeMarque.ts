import { getApiBaseUrl } from './env';
import { fetchWithRetry } from './fetchWithRetry';

function tdmUrl(path: string): string {
  return `${getApiBaseUrl()}/table-de-marque/matches${path}`;
}

export type MatchLiveEtat =
  | 'PLANIFIE'
  | 'ANNONCE'
  | 'EN_COURS'
  | 'EN_PAUSE'
  | 'TERMINE'
  // Résultat validé (feature 4, tdm-validation-resultat-et-impact) : seul état « acquis ».
  | 'VALIDE';

export type MatchLiveState = {
  numMatch: number;
  etat: MatchLiveEtat;
  tempsEcouleSecondes: number;
  chronoEnCours: boolean;
  chronoDerniereMajAt: string | null;
  score1Cache: number;
  score2Cache: number;
  createdAt: string;
  updatedAt: string;
};

export type MatchBut = {
  id: number;
  numMatch: number;
  equipeId: number;
  buteurId: number;
  assist1Id: number | null;
  assist2Id: number | null;
  tempsJeuSecondes: number;
  createdAt: string;
};

export type MatchPenaliteActive = {
  id: number;
  numMatch: number;
  equipeId: number;
  joueurId: number;
  typePenaliteCode: string;
  /** Durée exacte, en secondes (0,5 à 20 min par pas de 30 s). */
  dureeSecondes: number;
  tempsJeuDebut: number;
  createdAt: string;
  active: boolean;
};

export type MatchLiveDetail = {
  matchLive: MatchLiveState;
  buts: MatchBut[];
  penalites: MatchPenaliteActive[];
};

export type JoueurInfo = {
  id: number;
  nom: string;
  prenom: string;
  numero: number;
  poste: string;
};

export type CoachInfo = {
  id: number;
  nom: string;
  prenom: string;
};

export type EquipeEffectifs = {
  equipeId: number;
  nom: string;
  joueurs: JoueurInfo[];
  coachs: CoachInfo[];
};

export type EffectifsMatch = {
  equipe1: EquipeEffectifs;
  equipe2: EquipeEffectifs;
};

export type AjouterButPayload = {
  equipeId: number;
  buteurId: number;
  assist1Id?: number | null;
  assist2Id?: number | null;
  tempsJeuSecondes: number;
};

export type AjouterPenalitePayload = {
  equipeId: number;
  joueurId: number;
  typePenaliteCode: string;
  /** Absente : durée par défaut du type pour l'édition (règles du match). */
  dureeSecondes?: number;
  tempsJeuDebut: number;
};

export type TypePenaliteRegle = {
  code: string;
  libelle: string;
  dureeSecondesDefaut: number;
};

/** Règles de saisie d'un match (GET :n/regles, route opérateur). */
export type ReglesMatch = {
  numMatch: number;
  tempsReglementaireSecondes: number;
  typesPenalite: TypePenaliteRegle[];
  dureePenaliteMin: number;
  dureePenaliteMax: number;
  dureePenalitePas: number;
};

export async function fetchMatchLive(numMatch: number): Promise<MatchLiveDetail> {
  const res = await fetchWithRetry(tdmUrl(`/${numMatch}/live`));
  return res.json() as Promise<MatchLiveDetail>;
}

export async function fetchEffectifsMatch(numMatch: number): Promise<EffectifsMatch> {
  const res = await fetchWithRetry(tdmUrl(`/${numMatch}/effectifs`));
  return res.json() as Promise<EffectifsMatch>;
}

async function writeAction(
  url: string,
  method: string,
  token: string,
  body?: unknown,
): Promise<Response> {
  return fetchWithRetry(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

export async function annoncerMatch(numMatch: number, token: string): Promise<MatchLiveState> {
  const res = await writeAction(tdmUrl(`/${numMatch}/annoncer`), 'POST', token);
  return res.json() as Promise<MatchLiveState>;
}

export async function demarrerMatch(numMatch: number, token: string): Promise<MatchLiveState> {
  const res = await writeAction(tdmUrl(`/${numMatch}/demarrer`), 'POST', token);
  return res.json() as Promise<MatchLiveState>;
}

export async function pauserMatch(numMatch: number, token: string): Promise<MatchLiveState> {
  const res = await writeAction(tdmUrl(`/${numMatch}/pauser`), 'POST', token);
  return res.json() as Promise<MatchLiveState>;
}

export async function terminerMatch(numMatch: number, token: string): Promise<MatchLiveState> {
  const res = await writeAction(tdmUrl(`/${numMatch}/terminer`), 'POST', token);
  return res.json() as Promise<MatchLiveState>;
}

export async function editerChrono(
  numMatch: number,
  tempsEcouleSecondes: number,
  token: string,
): Promise<MatchLiveState> {
  const res = await writeAction(tdmUrl(`/${numMatch}/chrono`), 'PATCH', token, {
    tempsEcouleSecondes,
  });
  return res.json() as Promise<MatchLiveState>;
}

export async function ajouterBut(
  numMatch: number,
  payload: AjouterButPayload,
  token: string,
): Promise<MatchLiveState> {
  const res = await writeAction(tdmUrl(`/${numMatch}/buts`), 'POST', token, payload);
  return res.json() as Promise<MatchLiveState>;
}

export async function supprimerBut(
  numMatch: number,
  id: number,
  token: string,
): Promise<MatchLiveState> {
  const res = await writeAction(tdmUrl(`/${numMatch}/buts/${id}`), 'DELETE', token);
  return res.json() as Promise<MatchLiveState>;
}

export async function ajouterPenalite(
  numMatch: number,
  payload: AjouterPenalitePayload,
  token: string,
): Promise<MatchPenaliteActive> {
  const res = await writeAction(tdmUrl(`/${numMatch}/penalites`), 'POST', token, payload);
  return res.json() as Promise<MatchPenaliteActive>;
}

export async function supprimerPenalite(
  numMatch: number,
  id: number,
  token: string,
): Promise<void> {
  await writeAction(tdmUrl(`/${numMatch}/penalites/${id}`), 'DELETE', token);
}

/** Correction d'un but (même id) : score recalculé par le back. */
export async function modifierBut(
  numMatch: number,
  id: number,
  payload: AjouterButPayload,
  token: string,
): Promise<MatchLiveState> {
  const res = await writeAction(tdmUrl(`/${numMatch}/buts/${id}`), 'PUT', token, payload);
  return res.json() as Promise<MatchLiveState>;
}

/** Correction d'une pénalité (même id). */
export async function modifierPenalite(
  numMatch: number,
  id: number,
  payload: AjouterPenalitePayload,
  token: string,
): Promise<MatchPenaliteActive> {
  const res = await writeAction(tdmUrl(`/${numMatch}/penalites/${id}`), 'PUT', token, payload);
  return res.json() as Promise<MatchPenaliteActive>;
}

export async function fetchReglesMatch(numMatch: number, token: string): Promise<ReglesMatch> {
  const res = await fetchWithRetry(tdmUrl(`/${numMatch}/regles`), {
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.json() as Promise<ReglesMatch>;
}

// ===== Validation du résultat (feature 4, tdm-validation-resultat-et-impact) =====

export type VariationRang = 'monte' | 'descend' | 'stable' | 'nouveau';

export type LigneClassementImpact = {
  equipeNom: string;
  rangAvant: number | null;
  rangApres: number;
  joues: number;
  points: number;
  diff: number;
  variation: VariationRang;
};

export type PlaceImpact = {
  slotId: number;
  numMatch: number;
  cote: 1 | 2;
  libellePlaceholder: string;
  /** null : encore en attente. */
  equipeNom: string | null;
  raison?: string;
};

export type ImpactResultat = {
  numMatch: number;
  pouleCode: string | null;
  classement: LigneClassementImpact[];
  placesAttribuees: PlaceImpact[];
  placesEnAttente: PlaceImpact[];
  erreurResolution: string | null;
};

export type ValidationResultat = {
  initiales: string;
  valideAt: string;
  vainqueurTabEquipeId: number | null;
};

export type BlocageJournal = {
  code: string;
  message: string;
  cible: { type: 'but' | 'penalite'; id: number };
};

export type AuditValidationEntree = {
  action: 'VALIDER' | 'ROUVRIR';
  initiales: string | null;
  motif: string | null;
  score1: number;
  score2: number;
  vainqueurTabEquipeId: number | null;
  createdAt: string;
};

/** GET :n/validation (route opérateur). */
export type ValidationInfo = {
  numMatch: number;
  etat: MatchLiveEtat;
  validation: ValidationResultat | null;
  aElimination: boolean;
  tabRequis: boolean;
  equipes: { equipeId1: number | null; equipe1Nom: string; equipeId2: number | null; equipe2Nom: string } | null;
  blocages: BlocageJournal[];
  audit: AuditValidationEntree[];
};

export type ValiderResultatPayload = { initiales: string; vainqueurTabEquipeId?: number | null };

export type ValiderResultatReponse = {
  matchLive: MatchLiveState & { validation: ValidationResultat | null };
  impact: ImpactResultat;
};

export type RouvrirResultatReponse = {
  matchLive: MatchLiveState;
  placesRetirees: PlaceImpact[];
  placesConservees: PlaceImpact[];
};

export type MatchBloquant = { numMatch: number; etat: MatchLiveEtat };

export async function fetchValidation(numMatch: number, token: string): Promise<ValidationInfo> {
  const res = await fetchWithRetry(tdmUrl(`/${numMatch}/validation`), {
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.json() as Promise<ValidationInfo>;
}

/**
 * Écriture sans rejeu : un 400/409/422 doit s'afficher tout de suite, et le back garde
 * déjà la validation contre une double action (409).
 */
async function ecritureSansRejeu(url: string, token: string, body: unknown): Promise<Response> {
  return fetchWithRetry(
    url,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
    0,
  );
}

export async function validerResultat(
  numMatch: number,
  payload: ValiderResultatPayload,
  token: string,
): Promise<ValiderResultatReponse> {
  const res = await ecritureSansRejeu(tdmUrl(`/${numMatch}/valider`), token, payload);
  return res.json() as Promise<ValiderResultatReponse>;
}

export async function rouvrirResultat(
  numMatch: number,
  motif: string,
  token: string,
): Promise<RouvrirResultatReponse> {
  const res = await ecritureSansRejeu(tdmUrl(`/${numMatch}/rouvrir`), token, { motif });
  return res.json() as Promise<RouvrirResultatReponse>;
}
