import { getApiBaseUrl } from "./env";
import { fetchWithRetry } from "./fetchWithRetry";

export type Team = {
  id: string;
  name: string;
  logoUrl?: string | null;
  photoUrl?: string | null;
  teaser?: string | null;
  pouleCode?: string | null;
  pouleName?: string | null;
  rang?: number;
  /** @deprecated Colonne legacy 2026 : lire `GET /tournoi/creneaux-activite` (spec planning challenges/repas §2.6). */
  repasSamedi?: string | null;
  /** @deprecated Colonne legacy 2026 : lire `GET /tournoi/creneaux-activite` (spec planning challenges/repas §2.6). */
  repasDimanche?: string | null;
  /** @deprecated Colonne legacy 2026 : lire `GET /tournoi/creneaux-activite` (spec planning challenges/repas §2.6). */
  repasLundi?: string | null;
  /** @deprecated Colonne legacy 2026 : lire `GET /tournoi/creneaux-activite` (spec planning challenges/repas §2.6). */
  challengeSamedi?: string | null;
};

const API_BASE_URL = getApiBaseUrl();

export async function fetchTeams(): Promise<Team[]> {
  const res = await fetchWithRetry(`${API_BASE_URL}/equipes`);
  return res.json();
}

export async function fetchTeamById(id: string): Promise<Team> {
  const res = await fetchWithRetry(`${API_BASE_URL}/equipes/${id}`);
  return res.json();
}
