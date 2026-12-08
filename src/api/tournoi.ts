import { getApiBaseUrl } from "./env";
import { fetchWithRetry } from "./fetchWithRetry";

/**
 * Structure publique du tournoi et créneaux d'activité publics
 * (spec dans-le-planning-on-ne-voit-pas-les-challenges-ni-les-repas-, §2.1-2.2).
 * Miroir des types du back `planning/domain/structure/structure-commun.ts`.
 */

export type TypeCompetition = "5v5" | "3v3";

export type JourStructure = {
  /** « J1 », « J2 »… */
  code: string;
  numero: number;
  /** YYYY-MM-DD */
  date: string;
  /** « Samedi » */
  libelle: string;
  /** HH:mm (Paris) */
  heureDebut: string;
  heureFin: string;
  typeJournee: "5V5" | "3V3" | "MIXTE";
};

export type CompetitionStructure = {
  type: TypeCompetition;
  dureeMatchMin: number;
  dureeMatchFinaleMin: number | null;
  jours: string[];
};

export type ActiviteStructure = {
  id: number;
  label: string;
  dureeParEquipeMin: number;
  jours: string[];
};

/** Nature d'un groupe, déduite du graphe côté back (spec tournoi-5v5-selon-formule-sportive §3.2). */
export type NatureGroupe =
  | "POULE"
  | "POULE_CLASSEMENT"
  | "FINALE"
  | "PETITE_FINALE"
  | "DEMI"
  | "QUART"
  | "HUITIEME"
  | "TOUR_CLASSEMENT"
  | "MATCH_CLASSEMENT";

export type FormuleGroupe = "CHAMPIONNAT" | "RONDE_SUISSE" | "MATCH_UNIQUE";

export type GroupeStructure = {
  id: number;
  nom: string;
  ordre: number;
  code: string | null;
  /** null en legacy (édition 2026). Optionnels : tolère une réponse d'avant la feature. */
  nature?: NatureGroupe | null;
  formule?: FormuleGroupe | null;
  nbPlaces?: number | null;
  placeMin?: number | null;
  placeMax?: number | null;
};

export type LigneClassementGroupe = {
  rang: number;
  equipeId: number | null;
  nom: string;
  logoUrl: string | null;
  joues: number;
  victoires: number;
  nuls: number;
  defaites: number;
  points: number;
  bp: number;
  bc: number;
  diff: number;
  enAttente: boolean;
};

export type ClassementGroupe = {
  groupeId: number;
  complet: boolean;
  equipes: LigneClassementGroupe[];
};

export type PhaseStructure = {
  id: number;
  nom: string;
  ordre: number;
  jours: string[];
  groupes: GroupeStructure[];
};

export type StructureTournoi = {
  editionId: number;
  planningPublie: boolean;
  /** Une activité « challenge » est planifiée (menu Challenge, Arch D6). */
  challenge: boolean;
  jours: JourStructure[];
  competitions: CompetitionStructure[];
  activites: ActiviteStructure[];
  phases: PhaseStructure[];
  /**
   * Matchs joués par équipe, du parcours le plus court au plus long (spec
   * ux-infos-coherence-avec-formule, Arch D1). null : legacy, planning non publié
   * ou ronde suisse non générée. Optionnel : tolère un back d'avant la feature.
   */
  matchsParEquipe?: MatchsParEquipe | null;
};

export type MatchsParEquipe = { min: number; max: number };

export type CreneauActivitePublic = {
  id: number;
  activiteId: number;
  activiteLabel: string;
  /** Code jour (« J1 »). */
  jour: string;
  /** ISO avec décalage de Paris. */
  debut: string;
  fin: string;
  /** ta_equipes.ID si connu, sinon null (placeholder non résolu). */
  equipeId: number | null;
  /** Nom de l'équipe ou libellé placeholder (« 1er Poule A »). */
  equipeNom: string;
  /**
   * Vrai quand un match aux équipes encore inconnues chevauche le créneau de
   * cette équipe (spec planning-repas-j2-conflits-phases-finales, R2).
   */
  horaireIncertain?: boolean;
};

const API_BASE_URL = getApiBaseUrl();

export async function fetchStructureTournoi(): Promise<StructureTournoi> {
  const res = await fetchWithRetry(`${API_BASE_URL}/tournoi/structure`);
  return res.json();
}

/** Classements des groupes de poule du graphe (GET /tournoi/classements-groupes). */
export async function fetchClassementsGroupes(): Promise<ClassementGroupe[]> {
  const res = await fetchWithRetry(`${API_BASE_URL}/tournoi/classements-groupes`);
  return res.json();
}

export async function fetchCreneauxActivitePublics(
  equipeId?: number | null,
): Promise<CreneauActivitePublic[]> {
  const query = equipeId != null ? `?equipeId=${encodeURIComponent(String(equipeId))}` : "";
  const res = await fetchWithRetry(`${API_BASE_URL}/tournoi/creneaux-activite${query}`);
  return res.json();
}
