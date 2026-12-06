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
    | { type: "glisse_crosse"; tempsMs: number; penalites: number }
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

export type VitesseJ3SlotId = string;
export type VitesseJ3Status = "qualified" | "finalist" | "winner";
export type VitesseJ3Player = {
  id: string;
  name: string;
  teamId: string;
  teamName?: string | null;
  status?: VitesseJ3Status;
};
export type ChallengeVitesseJ3Response = {
  slots: Record<string, VitesseJ3Player[]>;
  winnerId?: string | null;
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

export type GardienJ3Status = "qualified" | "finalist" | "winner";
export type GardienJ3Player = {
  id: string;
  name: string;
  teamId: string;
  teamName?: string | null;
  status?: GardienJ3Status;
};
export type ChallengeGardienJ3Response = {
  slots: Record<string, GardienJ3Player[]>;
  winnerId?: string | null;
  phases?: Record<
    "DF" | "F",
    {
      label: string;
      scheduledAt: string | null;
      status: "planned" | "ongoing" | "finished";
      visible: boolean;
      homeVisible: boolean;
    }
  >;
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

export async function fetchChallengeVitesseJ3(): Promise<ChallengeVitesseJ3Response> {
  const res = await fetchWithRetry(`${API_BASE_URL}/challenge/vitesse/j3`);
  return res.json();
}

export async function fetchChallengeGardienJ3(): Promise<ChallengeGardienJ3Response> {
  const res = await fetchWithRetry(`${API_BASE_URL}/challenge/gardien/j3`);
  return res.json();
}

export async function fetchChallengeJ1Momentum(): Promise<ChallengeJ1MomentumEntry[]> {
  const res = await fetchWithRetry(`${API_BASE_URL}/challenge/j1/momentum`);
  return res.json();
}
