import { getApiBaseUrl } from "./env";
import { fetchWithRetry } from "./fetchWithRetry";

export type ClassementGlobalEntry = {
  joueurId: string;
  totalRang: number;
  details: { atelierId: string; rang: number }[];
};

export type ChallengeAttempt = {
  joueurId: string;
  joueurName: string;
  equipeId?: string | null;
  equipeName?: string | null;
  equipeLogoUrl?: string | null;
  atelierId: string;
  atelierLabel: string;
  atelierType: "vitesse" | "tir" | "glisse_crosse" | "gardien_arret";
  phase: string;
  attemptDate?: string | null;
  metrics:
    | { type: "vitesse"; tempsMs: number; tempsTotal?: number }
    | { type: "tir"; tirs: number[]; totalPoints: number }
    | {
        type: "glisse_crosse";
        tempsMs: number;
        penalites: number;
        /** Pénalité par porte de l'édition (ms) ; absente = 5 s par défaut. */
        penaliteMs?: number;
      }
    | { type: "gardien_arret"; tempsMs: number; nbButs: number; tempsTotal: number };
};

/** Joueur de l'équipe sans résultat sur un atelier J1 de son poste (affiché « Non saisi », jamais classé). */
export type ChallengeNonSaisi = {
  joueurId: string;
  joueurName: string;
  atelierId: string;
};

export type ChallengeEquipeResponse = {
  equipeId: string;
  equipeName: string | null;
  jour1: ChallengeAttempt[];
  jour3: ChallengeAttempt[];
  autres: ChallengeAttempt[];
  /** Optionnel : absent d'un back antérieur au correctif « non saisi ≠ 0 ». */
  nonSaisis?: ChallengeNonSaisi[];
};

export type ChallengeAllResponse = {
  jour1: ChallengeAttempt[];
  jour3: ChallengeAttempt[];
  autres: ChallengeAttempt[];
};

export type VitesseFinalesSlotId = string;
export type VitesseFinalesStatus = "qualified" | "finalist" | "winner";
export type VitesseFinalesPlayer = {
  id: string;
  name: string;
  teamId: string;
  teamName?: string | null;
  status?: VitesseFinalesStatus;
  /** Course validée (format J2_2027) : place d'arrivée, ou null si abandon. */
  place?: number | null;
  abandon?: boolean;
  rangJ1?: number;
  tempsJ1Ms?: number;
};
export type QualifieVitesse = {
  id: string;
  name: string;
  teamId: string;
  teamName: string | null;
  rangJ1: number;
  tempsJ1Ms: number;
  quart: number;
};
export type ChallengeVitesseFinalesResponse = {
  /** Absent d'un back antérieur aux finales du J2 : format hérité. */
  format?: "J2_2027" | "HERITE";
  slots: Record<string, VitesseFinalesPlayer[]>;
  winnerId?: string | null;
  courses?: Record<string, { statut: "EN_ATTENTE" | "A_COURIR" | "VALIDEE" }>;
  /** Faux : composition des quarts encore provisoire. */
  fige?: boolean;
  qualifies?: QualifieVitesse[];
  phases?: Record<
    "QF" | "DF" | "F",
    {
      label: string;
      scheduledAt: string | null;
      status: "planned" | "ongoing" | "finished";
      visible: boolean;
      homeVisible: boolean;
    }
  >;
};

/** Anciens noms (avant le passage des finales au J2), conservés en alias. */
export type VitesseJ3SlotId = VitesseFinalesSlotId;
export type VitesseJ3Status = VitesseFinalesStatus;
export type VitesseJ3Player = VitesseFinalesPlayer;
export type ChallengeVitesseJ3Response = ChallengeVitesseFinalesResponse;

/** Finale vitesse des gardiens : même forme que les joueurs, sans quarts. */
export type GardienFinalesPlayer = VitesseFinalesPlayer;
export type ChallengeGardienFinalesResponse = Omit<ChallengeVitesseFinalesResponse, "phases"> & {
  phases?: Partial<Pick<NonNullable<ChallengeVitesseFinalesResponse["phases"]>, "DF" | "F">>;
};

/** Anciens noms (avant le passage des finales au J2), conservés en alias. */
export type GardienJ3Player = GardienFinalesPlayer;
export type ChallengeGardienJ3Response = ChallengeGardienFinalesResponse;

export type ClasseMitraillettePublic = {
  rang: number;
  id: string;
  name: string;
  teamId: string;
  teamName: string;
  buts: number;
  /** Buts × pénalité par but. */
  resultatMs: number;
  tempsGammesMs: number | null;
};
export type ChallengeMitrailletteResponse = {
  disponible: boolean;
  penaliteButS: number | null;
  scheduledAt: string | null;
  passes: number;
  total: number;
  classement: ClasseMitraillettePublic[];
};

export type ChallengeJ1MomentumEntry = {
  teamId: string;
  teamName: string;
  teamLogoUrl: string | null;
  slotStart: string;
  slotEnd: string;
  status: "planned" | "ongoing" | "finished";
  startedAt: string | null;
  finishedAt: string | null;
};

const API_BASE_URL = getApiBaseUrl();

export async function fetchClassementGlobalChallenge(): Promise<ClassementGlobalEntry[]> {
  const res = await fetchWithRetry(`${API_BASE_URL}/challenge/classement-global`);
  return res.json();
}

export async function fetchChallengeByEquipe(equipeId: string): Promise<ChallengeEquipeResponse> {
  const res = await fetchWithRetry(`${API_BASE_URL}/challenge/equipes/${encodeURIComponent(equipeId)}`);
  return res.json();
}

export async function fetchChallengeAll(params?: { teamId?: string | null }): Promise<ChallengeAllResponse> {
  const query = params?.teamId ? `?teamId=${encodeURIComponent(params.teamId)}` : "";
  const res = await fetchWithRetry(`${API_BASE_URL}/challenge/all${query}`);
  return res.json();
}

export async function fetchChallengeVitesseFinales(): Promise<ChallengeVitesseFinalesResponse> {
  const res = await fetchWithRetry(`${API_BASE_URL}/challenge/vitesse/j2`);
  return res.json();
}

export async function fetchChallengeGardienFinales(): Promise<ChallengeGardienFinalesResponse> {
  const res = await fetchWithRetry(`${API_BASE_URL}/challenge/gardien/j2`);
  return res.json();
}

export async function fetchChallengeMitraillette(): Promise<ChallengeMitrailletteResponse> {
  const res = await fetchWithRetry(`${API_BASE_URL}/challenge/gardien/mitraillette`);
  return res.json();
}

export async function fetchChallengeJ1Momentum(): Promise<ChallengeJ1MomentumEntry[]> {
  const res = await fetchWithRetry(`${API_BASE_URL}/challenge/j1/momentum`);
  return res.json();
}
