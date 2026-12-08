import { getApiBaseUrl } from './env';
import { fetchWithRetry } from './fetchWithRetry';
import { requeteSaison } from './saisonTa';
import { SIMULATION_TIMEOUT_MS } from '../utils/messageErreurSimulation';

function url(path: string): string {
  return `${getApiBaseUrl()}/planning${path}`;
}

function authHeaders(token: string, hasBody: boolean): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
    ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
  };
}

export type PhaseCompetition = 'BRASSAGE' | 'QUALIFICATION' | 'FINALE';

export type EquipeSimulation = {
  ref: string;
  nom: string;
  fictive: boolean;
  equipeId: number | null;
};

export type MatchGenere = {
  numMatch: number;
  jour: number;
  matchCase: number;
  equipe1Ref: string;
  equipe1Nom: string;
  equipe2Ref: string;
  equipe2Nom: string;
  dateHeure: string;
  dureeMin: number;
  is3v3: boolean;
  poule: string | null;
  phase: PhaseCompetition;
  /** Patinoire (1…n) choisie par l'ordonnanceur ; absente ou null pour l'ancien moteur. */
  patinoire?: number | null;
};

/** Surfaçage de la simulation (spec planning-ordonnancement-patinoire-et-surfacage). */
export type SurfacageGenere = {
  numMatch: number;
  jour: number;
  patinoire: number;
  debut: string;
  dureeMin: number;
  motif: "BLOC" | "ATTENTE" | "AVANT_FINALE";
};

export type ActiviteGeneree = {
  creneauId: number;
  activiteId: number;
  activiteLabel: string;
  equipeRef: string;
  equipeNom: string;
  debut: string;
  fin: string;
};

/** Violations structurées (spec planning-violations-3) : miroir du back, dates en ISO. */
export type ViolationType =
  | "DELAI"
  | "CHEVAUCHEMENT"
  | "HORS_HORAIRES"
  | "PATINOIRE"
  | "DEPENDANCE"
  | "EQUIPES_FICTIVES"
  /** Spec planning-repas-j2-conflits-phases-finales R1 : avertissement selon classement. */
  | "CONFLIT_POSSIBLE";

export type ViolationGravite = "bloquante" | "avertissement";

export type ElementPlanning =
  | { kind: "match"; numMatch: number; debut: string; fin: string; patinoire: number | null }
  | {
      kind: "activite";
      activiteId: number;
      label: string;
      creneauId: number;
      equipeRef: string;
      debut: string;
      fin: string;
    }
  | { kind: "surfacage"; jour: number; patinoire: number; debut: string; fin: string };

export type ViolationPlanning = {
  id: string;
  type: ViolationType;
  gravite: ViolationGravite;
  jour: number | null;
  equipe: { ref: string; nom: string } | null;
  elements: ElementPlanning[];
  exigeMin: number | null;
  constateMin: number | null;
  manqueMin: number | null;
  message: string;
};

/**
 * Élément déplaçable : un match, ou l'activité d'une équipe (feature 4).
 * Type du contrat, partagé par les suggestions (feature 5, K10).
 */
export type CibleAjustement =
  | { kind: "match"; numMatch: number }
  | { kind: "activite"; creneauId: number; equipeRef: string };

/** Suggestion de correction d'une violation (spec planning-violations-5, K5). */
export type SuggestionCorrection = {
  id: string;
  /** « Avancer le Repas de Lyon de 35 min (11:15 → 10:40) » */
  libelle: string;
  cible: CibleAjustement;
  /** Nouveau début (ISO), à passer aux routes d'ajustement de la feature 4. */
  nouvelleHeure: string;
  /** Décalage signé en minutes (négatif = avancer). */
  decalageMin: number;
  delta: { avant: number; apres: number; bloquantesAvant: number; bloquantesApres: number };
};

/** Réponse du replacement des activités d'une équipe (K8). */
export type ResultatReplacement = {
  /** `false` : aucune place n'améliore la situation, simulation inchangée. */
  applique: boolean;
  message: string;
  simulation: SimulationResult;
};

export type SimulationResult = {
  id: string;
  editionId: number;
  generatedAt: string;
  score: { penalty: number; slack: number };
  violations: string[];
  equipes: EquipeSimulation[];
  matches: MatchGenere[];
  activites: ActiviteGeneree[];
  mode: {
    parametresParDefautUtilises: string[];
    effectifComplete: boolean;
    /** Équipes réelles sans fiche saison (ta_equipes), créées à la synchronisation. */
    nbNonSynchronisees?: number;
    /** Nb équipes cible saisi mais sans effet : le format de compétition fixe l'effectif. */
    nbEquipesCibleIgnore?: { demande: number; nbPlacesFormat: number };
  };
  /** Surfaçages ordonnancés (absents d'une simulation produite par un back plus ancien). */
  surfacages?: SurfacageGenere[];
  /**
   * Violations structurées, dans l'ordre de `violations` (absentes d'un back
   * plus ancien : le bandeau retombe alors sur l'affichage texte).
   */
  violationsDetail?: ViolationPlanning[];
};

export type ConfirmerPlanningResult = {
  nbMatchsCrees: number;
  nbActivitesCrees: number;
  /** Lignes SURFACAGE écrites dans TA_MATCHS. */
  nbSurfacagesCrees?: number;
};

export async function simulerPlanning(
  editionId: number,
  nbEquipesCible: number | undefined,
  token: string,
): Promise<SimulationResult> {
  // Sans rejeu : un échec (5xx, délai, back injoignable) remonte tout de suite à
  // l'écran au lieu de laisser « Simulation en cours… » tourner ~45 s en silence.
  const res = await fetchWithRetry(
    url(`/${editionId}/simuler`),
    {
      method: 'POST',
      headers: authHeaders(token, true),
      body: JSON.stringify(nbEquipesCible != null ? { nbEquipesCible } : {}),
    },
    0,
    500,
    SIMULATION_TIMEOUT_MS,
  );
  return res.json() as Promise<SimulationResult>;
}

export async function exporterSimulation(
  editionId: number,
  simulationId: string,
  token: string,
): Promise<string> {
  const res = await fetchWithRetry(
    url(`/${editionId}/simulation/${simulationId}/export`),
    { headers: authHeaders(token, false) },
  );
  return res.text();
}

/**
 * Fichier JSON réimportable de la simulation (spec
 * planning-import-export-simulation-json, §3). Contenu opaque côté front :
 * il est téléchargé tel quel et seul le back le relit.
 */
export async function exporterSimulationJson(
  editionId: number,
  simulationId: string,
  token: string,
): Promise<string> {
  const res = await fetchWithRetry(
    url(`/${editionId}/simulation/${simulationId}/export-json`),
    { headers: authHeaders(token, false) },
  );
  return res.text();
}

/** Import d'un fichier JSON de simulation : devient la simulation courante (§4). */
export async function importerSimulation(
  editionId: number,
  fichier: unknown,
  token: string,
): Promise<SimulationResult> {
  // Sans rejeu : l'import n'est pas idempotent côté cache (nouvelle simulation).
  const res = await fetchWithRetry(
    url(`/${editionId}/simulation/importer`),
    {
      method: 'POST',
      headers: authHeaders(token, true),
      body: JSON.stringify(fichier),
    },
    0,
  );
  return res.json() as Promise<SimulationResult>;
}

export async function ajusterSimulation(
  editionId: number,
  simulationId: string,
  numMatch: number,
  payload: {
    dateHeure?: string;
    equipe1Ref?: string;
    equipe2Ref?: string;
    dureeMin?: number;
  },
  token: string,
): Promise<SimulationResult> {
  // Sans rejeu (spec planning-violations-4, J7) : un ajustement rejoué
  // fausserait l'état annulable d'un pas.
  const res = await fetchWithRetry(
    url(`/${editionId}/simulation/${simulationId}/matchs/${numMatch}`),
    {
      method: 'PATCH',
      headers: authHeaders(token, true),
      body: JSON.stringify(payload),
    },
    0,
  );
  return res.json() as Promise<SimulationResult>;
}

/** Déplace une activité d'une équipe (durée conservée, jour inchangé). */
export async function ajusterActiviteSimulation(
  editionId: number,
  simulationId: string,
  creneauId: number,
  equipeRef: string,
  payload: { debut: string },
  token: string,
): Promise<SimulationResult> {
  const res = await fetchWithRetry(
    url(
      `/${editionId}/simulation/${simulationId}/activites/${creneauId}/${encodeURIComponent(equipeRef)}`,
    ),
    {
      method: 'PATCH',
      headers: authHeaders(token, true),
      body: JSON.stringify(payload),
    },
    0,
  );
  return res.json() as Promise<SimulationResult>;
}

/** Suggestions de correction d'une violation, calculées à la demande (K10). */
export async function fetchSuggestionsCorrection(
  editionId: number,
  simulationId: string,
  violationId: string,
  token: string,
): Promise<SuggestionCorrection[]> {
  // Lecture idempotente : rejeu par défaut.
  const res = await fetchWithRetry(
    url(
      `/${editionId}/simulation/${simulationId}/violations/${encodeURIComponent(violationId)}/suggestions`,
    ),
    { headers: authHeaders(token, false) },
  );
  return res.json() as Promise<SuggestionCorrection[]>;
}

/** Replace les activités d'une équipe un jour donné ; annulable d'un pas (K10). */
export async function replacerActivitesEquipe(
  editionId: number,
  simulationId: string,
  equipeRef: string,
  jour: number,
  token: string,
): Promise<ResultatReplacement> {
  const res = await fetchWithRetry(
    url(
      `/${editionId}/simulation/${simulationId}/equipes/${encodeURIComponent(equipeRef)}/replacer-activites?jour=${jour}`,
    ),
    { method: 'POST', headers: authHeaders(token, false) },
    0,
  );
  return res.json() as Promise<ResultatReplacement>;
}

/** Annule le dernier ajustement (un seul niveau) ; 409 s'il n'y a rien à annuler. */
export async function annulerAjustementSimulation(
  editionId: number,
  simulationId: string,
  token: string,
): Promise<SimulationResult> {
  const res = await fetchWithRetry(
    url(`/${editionId}/simulation/${simulationId}/annuler-ajustement`),
    { method: 'POST', headers: authHeaders(token, false) },
    0,
  );
  return res.json() as Promise<SimulationResult>;
}

export async function confirmerPlanning(
  editionId: number,
  forcerEquipesFictives: boolean,
  token: string,
): Promise<ConfirmerPlanningResult> {
  // Sans rejeu : une confirmation écrit dans TA_MATCHS. Un refus du garde-fou
  // de saison (409 SAISON_TA_*) arrive en RefusSaisonError, avec le lien vers
  // l'assistant « Préparer la nouvelle saison ».
  const res = await requeteSaison(url(`/${editionId}/confirmer`), {
    method: 'POST',
    headers: authHeaders(token, true),
    body: JSON.stringify({ forcerEquipesFictives }),
  });
  return res.json() as Promise<ConfirmerPlanningResult>;
}

export async function fetchVerificationPlanning(
  editionId: number,
  token: string,
): Promise<string[]> {
  const res = await fetchWithRetry(url(`/${editionId}/verification`), {
    headers: authHeaders(token, false),
  });
  return res.json() as Promise<string[]>;
}
