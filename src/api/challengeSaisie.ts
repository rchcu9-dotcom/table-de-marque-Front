import { getApiBaseUrl } from './env';
import { fetchWithRetry } from './fetchWithRetry';

/**
 * Saisie du challenge depuis la table de marque (routes privées
 * `challenge-saisie/*`, rôles TABLE_DE_MARQUE et ORGANISATEUR).
 * Miroir de back/src/challenge-saisie.
 */

export type AtelierSaisieGardien = 'gardien_gammes' | 'gardien_vitesse';
export const ATELIERS_SAISIE_GARDIEN: readonly AtelierSaisieGardien[] = [
  'gardien_gammes',
  'gardien_vitesse',
];

export type SourceTemps = 'CHRONO' | 'MANUEL';

export type StatutAtelier = 'A_PASSER' | 'SAISI' | 'ABSENT';
export type StatutFicheGardien = 'A_PASSER' | 'UN_SUR_DEUX' | 'COMPLET' | 'ABSENT';

export type EtatAtelier = {
  statut: StatutAtelier;
  tempsMs: number | null;
  saisieId: number | null;
};

export type FicheGardien = {
  taJoueurId: number;
  numero: number;
  prenom: string;
  nom: string;
  ateliers: Record<AtelierSaisieGardien, EtatAtelier>;
  absent: boolean;
  statut: StatutFicheGardien;
};

// ===== Feature 1 : ateliers joueurs J1 =====

export type AtelierSaisieChamp = 'vitesse' | 'tir' | 'glisse';
/** Ordre imposé : 1. Vitesse, 2. Tir, 3. Glisse & crosse. */
export const ATELIERS_SAISIE_CHAMP: readonly AtelierSaisieChamp[] = ['vitesse', 'tir', 'glisse'];

export type EtatAtelierChamp = { statut: StatutAtelier; saisieId: number | null };

export type FicheJoueur = {
  taJoueurId: number;
  numero: number;
  prenom: string;
  nom: string;
  vitesse: EtatAtelierChamp & { tempsMs: number | null };
  tir: EtatAtelierChamp & { tirs: [number, number, number] | null; total: number | null };
  glisse: EtatAtelierChamp & {
    tempsMs: number | null;
    portes: number | null;
    resultatMs: number | null;
  };
  passe: boolean;
};

export type FileAtelier = {
  ordre: number[];
  enPiste: number | null;
  suivant: number | null;
  restants: number;
  absents: number[];
};

export type StatutPassageEquipe = 'A_VENIR' | 'APPELEE' | 'EN_COURS' | 'TERMINEE';

export type PassageEquipe = {
  editionId: number;
  saisieOuverte: boolean;
  equipe: { taEquipeId: number; nom: string };
  gardiens: FicheGardien[];
  /** Feature 1 (optionnels pour rester compatibles avec un back de la feature 2). */
  joueurs?: FicheJoueur[];
  files?: Record<AtelierSaisieChamp, FileAtelier>;
  atelierSuggere?: AtelierSaisieChamp | null;
  parametres?: { penalitePorteS: number };
  statut?: StatutPassageEquipe;
  terminable: boolean;
  manquants?: { joueurs: number[]; gardiens: number[] };
};

export type CarteFil = {
  taEquipeId: number;
  nom: string;
  debut: string | null;
  fin: string | null;
  statut: StatutPassageEquipe;
  appeleeA: string | null;
  termineeA: string | null;
};

export type FilChallenge = {
  source: 'CRENEAUX' | 'ORDRE_EQUIPES';
  precedente: CarteFil | null;
  enCours: CarteFil | null;
  suivantes: CarteFil[];
  toutes: CarteFil[];
};

export type ResultatChampPayload =
  | { tempsMs: number; source: SourceTemps }
  | { tirs: [number, number, number] }
  | { tempsMs: number; portes: number; source: SourceTemps };

export type ReponseSaisieChamp = { saisieId: number | null; passage: PassageEquipe };

export type ClassementProvisoireLigne = {
  rang: number;
  taJoueurId: number;
  numero: number | null;
  prenom: string;
  nom: string;
  equipe: string;
  score: number;
};

export type ParametresChallenge = {
  penalitePorteS: number;
  penaliteButS: number;
  /** Faux tant que la migration n'est pas appliquée. */
  modifiable: boolean;
};

export type EquipeChallenge = {
  taEquipeId: number;
  nom: string;
  challengeA: string | null;
  nbGardiens: number;
};

function url(path: string): string {
  return `${getApiBaseUrl()}/challenge-saisie${path}`;
}

function entetes(token: string, json = false): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
    ...(json ? { 'Content-Type': 'application/json' } : {}),
  };
}

export async function fetchEquipesChallenge(token: string): Promise<EquipeChallenge[]> {
  const res = await fetchWithRetry(url('/equipes'), { headers: entetes(token) });
  return res.json() as Promise<EquipeChallenge[]>;
}

export async function fetchPassageEquipe(
  taEquipeId: number,
  token: string,
): Promise<PassageEquipe> {
  const res = await fetchWithRetry(url(`/equipes/${taEquipeId}/passage`), {
    headers: entetes(token),
  });
  return res.json() as Promise<PassageEquipe>;
}

/** Écriture : pas de nouvelle tentative automatique (PUT idempotent, mais erreurs 4xx à afficher). */
export async function enregistrerTempsAtelier(
  taJoueurId: number,
  atelier: AtelierSaisieGardien,
  payload: { tempsMs: number; source: SourceTemps },
  token: string,
): Promise<FicheGardien> {
  const res = await fetchWithRetry(
    url(`/joueurs/${taJoueurId}/ateliers/${atelier}`),
    { method: 'PUT', headers: entetes(token, true), body: JSON.stringify(payload) },
    0,
  );
  return res.json() as Promise<FicheGardien>;
}

export async function marquerPresence(
  taJoueurId: number,
  payload: { absent: boolean; atelier?: AtelierSaisieGardien },
  token: string,
): Promise<FicheGardien> {
  const res = await fetchWithRetry(
    url(`/joueurs/${taJoueurId}/presence`),
    { method: 'PUT', headers: entetes(token, true), body: JSON.stringify(payload) },
    0,
  );
  return res.json() as Promise<FicheGardien>;
}

export async function fetchFil(token: string): Promise<FilChallenge> {
  const res = await fetchWithRetry(url('/fil'), { headers: entetes(token) });
  return res.json() as Promise<FilChallenge>;
}

export async function appelerEquipe(taEquipeId: number, token: string): Promise<FilChallenge> {
  const res = await fetchWithRetry(
    url(`/equipes/${taEquipeId}/appeler`),
    { method: 'POST', headers: entetes(token) },
    0,
  );
  return res.json() as Promise<FilChallenge>;
}

export async function terminerPassage(taEquipeId: number, token: string): Promise<FilChallenge> {
  const res = await fetchWithRetry(
    url(`/equipes/${taEquipeId}/terminer`),
    { method: 'POST', headers: entetes(token) },
    0,
  );
  return res.json() as Promise<FilChallenge>;
}

export async function enregistrerResultatChamp(
  taJoueurId: number,
  atelier: AtelierSaisieChamp,
  payload: ResultatChampPayload,
  token: string,
): Promise<ReponseSaisieChamp> {
  const res = await fetchWithRetry(
    url(`/joueurs/${taJoueurId}/champ/${atelier}`),
    { method: 'PUT', headers: entetes(token, true), body: JSON.stringify(payload) },
    0,
  );
  return res.json() as Promise<ReponseSaisieChamp>;
}

export async function marquerPresenceChamp(
  taJoueurId: number,
  atelier: AtelierSaisieChamp,
  absent: boolean,
  token: string,
): Promise<ReponseSaisieChamp> {
  const res = await fetchWithRetry(
    url(`/joueurs/${taJoueurId}/champ/${atelier}/presence`),
    { method: 'PUT', headers: entetes(token, true), body: JSON.stringify({ absent }) },
    0,
  );
  return res.json() as Promise<ReponseSaisieChamp>;
}

export async function annulerSaisie(
  saisieId: number,
  token: string,
): Promise<{ passage: PassageEquipe }> {
  const res = await fetchWithRetry(
    url(`/saisies/${saisieId}/annuler`),
    { method: 'POST', headers: entetes(token) },
    0,
  );
  return res.json() as Promise<{ passage: PassageEquipe }>;
}

export async function fetchClassementProvisoire(
  atelier: AtelierSaisieChamp,
  token: string,
  limit = 5,
): Promise<ClassementProvisoireLigne[]> {
  const res = await fetchWithRetry(url(`/champ/${atelier}/classement?limit=${limit}`), {
    headers: entetes(token),
  });
  return res.json() as Promise<ClassementProvisoireLigne[]>;
}

export async function fetchParametresChallenge(
  editionId: number,
  token: string,
): Promise<ParametresChallenge> {
  const res = await fetchWithRetry(url(`/editions/${editionId}/parametres`), {
    headers: entetes(token),
  });
  return res.json() as Promise<ParametresChallenge>;
}

export async function updateParametresChallenge(
  editionId: number,
  payload: Partial<Pick<ParametresChallenge, 'penalitePorteS' | 'penaliteButS'>>,
  token: string,
): Promise<ParametresChallenge> {
  const res = await fetchWithRetry(
    url(`/editions/${editionId}/parametres`),
    { method: 'PUT', headers: entetes(token, true), body: JSON.stringify(payload) },
    0,
  );
  return res.json() as Promise<ParametresChallenge>;
}

// ===== Features 3 et 4 : finales vitesse J2 (joueurs, gardiens) =====

export type DisciplineFinale = 'vitesse_joueurs' | 'vitesse_gardiens';

const CHEMIN_FINALES: Record<DisciplineFinale, string> = {
  vitesse_joueurs: '/finales/vitesse',
  vitesse_gardiens: '/finales/vitesse-gardiens',
};

export type TourFinale = 'QF' | 'DF' | 'F';
export const TOURS_FINALE: readonly TourFinale[] = ['QF', 'DF', 'F'];
export type StatutCourse = 'EN_ATTENTE' | 'A_COURIR' | 'VALIDEE';
export type RefCourse = { tour: TourFinale; numero: number };

export type Coureur = {
  taJoueurId: number;
  numero: number;
  prenom: string;
  nom: string;
  taEquipeId: number;
  equipeNom: string;
  rangJ1: number;
  tempsJ1Ms: number;
};

export type ArriveePayload = { taJoueurId: number; place: number | null; abandon: boolean };

export type CourseFinale = RefCourse & {
  statut: StatutCourse;
  /** Dans l'ordre des couloirs ; vide si EN_ATTENTE. */
  partants: Coureur[];
  /** Ordre d'arrivée, abandons à la fin ; null si la course n'est pas validée. */
  arrivees: ArriveePayload[] | null;
  qualifies: number[];
  valideeLe: string | null;
  dependantesValidees: RefCourse[];
};

export type FinalesVitesse = {
  saisieOuverte: boolean;
  fige: boolean;
  figeLe: string | null;
  /** `quart` : course du premier tour (la demie pour un gardien). */
  qualifies: (Coureur & { quart: number })[];
  tours: Record<TourFinale, { courses: CourseFinale[]; validees: number; total: number }>;
  prochaineCourse: RefCourse | null;
  classementFinal: (Coureur & { place: number | null; abandon: boolean })[] | null;
  anomalies: { equipesIncompletes: { taEquipeId: number; nom: string; tempsSaisis: number }[] };
};

export async function fetchFinalesVitesse(
  token: string,
  discipline: DisciplineFinale = 'vitesse_joueurs',
): Promise<FinalesVitesse> {
  const res = await fetchWithRetry(url(CHEMIN_FINALES[discipline]), { headers: entetes(token) });
  return res.json() as Promise<FinalesVitesse>;
}

export async function validerCourseFinale(
  course: RefCourse,
  arrivees: ArriveePayload[],
  token: string,
  discipline: DisciplineFinale = 'vitesse_joueurs',
): Promise<FinalesVitesse> {
  const res = await fetchWithRetry(
    url(`${CHEMIN_FINALES[discipline]}/courses/${course.tour}/${course.numero}`),
    { method: 'PUT', headers: entetes(token, true), body: JSON.stringify({ arrivees }) },
    0,
  );
  return res.json() as Promise<FinalesVitesse>;
}

export async function rouvrirCourseFinale(
  course: RefCourse,
  token: string,
  discipline: DisciplineFinale = 'vitesse_joueurs',
): Promise<FinalesVitesse> {
  const res = await fetchWithRetry(
    url(`${CHEMIN_FINALES[discipline]}/courses/${course.tour}/${course.numero}/rouvrir`),
    { method: 'POST', headers: entetes(token) },
    0,
  );
  return res.json() as Promise<FinalesVitesse>;
}

// ===== Feature 4 : mitraillette des gardiens J2 =====

type IdentiteGardien = {
  taJoueurId: number;
  numero: number;
  prenom: string;
  nom: string;
  taEquipeId: number;
  equipeNom: string;
  /** null : gammes non saisies au J1. */
  tempsGammesMs: number | null;
};

export type GardienMitraillette = IdentiteGardien & { statut: StatutAtelier; buts: number | null };
export type ClasseMitraillette = IdentiteGardien & { rang: number; buts: number; resultatMs: number };

export type Mitraillette = {
  editionId: number;
  saisieOuverte: boolean;
  penaliteButS: number;
  /** Dans l'ordre de passage : du dernier au premier des gammes du J1. */
  gardiens: GardienMitraillette[];
  file: {
    enPiste: number | null;
    suivant: number | null;
    restants: number;
    passes: number;
    total: number;
  };
  classement: ClasseMitraillette[];
};

export async function fetchMitraillette(token: string): Promise<Mitraillette> {
  const res = await fetchWithRetry(url('/mitraillette'), { headers: entetes(token) });
  return res.json() as Promise<Mitraillette>;
}

export async function enregistrerMitraillette(
  taJoueurId: number,
  buts: number,
  token: string,
): Promise<{ saisieId: number; mitraillette: Mitraillette }> {
  const res = await fetchWithRetry(
    url(`/mitraillette/gardiens/${taJoueurId}/resultat`),
    { method: 'PUT', headers: entetes(token, true), body: JSON.stringify({ buts }) },
    0,
  );
  return res.json() as Promise<{ saisieId: number; mitraillette: Mitraillette }>;
}

export async function marquerPresenceMitraillette(
  taJoueurId: number,
  absent: boolean,
  token: string,
): Promise<Mitraillette> {
  const res = await fetchWithRetry(
    url(`/mitraillette/gardiens/${taJoueurId}/presence`),
    { method: 'PUT', headers: entetes(token, true), body: JSON.stringify({ absent }) },
    0,
  );
  return res.json() as Promise<Mitraillette>;
}
