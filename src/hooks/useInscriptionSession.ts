import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthContext';
import {
  fetchEditionCourante,
  fetchProfilInscription,
  fetchMaCandidature,
} from '../api/inscription';
import { ServerError } from '../api/errors';
import { isPlanningPublie } from '../utils/inscriptionMenus';
import type {
  Edition,
  EditionEtape,
  ProfilInscription,
  ProfilRole,
  StatutInscription,
} from '../api/types/inscription.types';

import { EDITION_QUERY_KEY } from './useEditionCourante';

export { EDITION_QUERY_KEY };
export const PROFIL_QUERY_KEY = (uid: string | null) =>
  ['inscription', 'profil', uid] as const;
export const MA_CANDIDATURE_QUERY_KEY = (uid: string | null) =>
  ['inscription', 'ma-candidature', uid] as const;

/**
 * Miroir de STATUTS_DOSSIER_ACCESSIBLE (back: dossier-access.service.ts:9-13).
 * Dupliqué côté front faute de partage de constantes entre back/front.
 */
export const STATUTS_DOSSIER_ACCESSIBLE_FRONT: StatutInscription[] = [
  'VALIDEE',
  'DOSSIER_EN_COURS',
  'DOSSIER_COMPLET',
];

/**
 * Dernière étape reçue du serveur, sans expiration : l'étape ne change que
 * quelques fois par an, alors que le cache React Query persistant expire au
 * bout de 30 min. Sert uniquement à choisir l'accueil avant la réponse.
 */
export const DERNIERE_ETAPE_STORAGE_KEY = 'edition-derniere-etape';

const ETAPES: readonly EditionEtape[] = [
  'CREEE',
  'CREATION_NOUVEAU_TOURNOI',
  'INSCRIPTIONS_OUVERTES',
  'CLOTUREE',
  'TOURNOI_DEMARRE',
];

function lireDerniereEtape(): EditionEtape | null {
  try {
    const raw = localStorage.getItem(DERNIERE_ETAPE_STORAGE_KEY);
    return ETAPES.find((e) => e === raw) ?? null;
  } catch {
    return null;
  }
}

/**
 * Dernière publication du planning connue (spec cloture-2, C13) : en CLOTUREE,
 * l'accueil montre la présentation tant que le planning n'est pas publié.
 */
export const PLANNING_PUBLIE_STORAGE_KEY = 'edition-planning-publie';

function lirePlanningPublie(): boolean {
  try {
    return localStorage.getItem(PLANNING_PUBLIE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function memoriserDerniereEtape(etape: EditionEtape | null, planningPublie: boolean) {
  try {
    if (etape) localStorage.setItem(DERNIERE_ETAPE_STORAGE_KEY, etape);
    else localStorage.removeItem(DERNIERE_ETAPE_STORAGE_KEY);
    localStorage.setItem(PLANNING_PUBLIE_STORAGE_KEY, String(planningPublie));
  } catch {
    // Stockage indisponible (navigation privée) : l'accueil attendra le serveur.
  }
}

/** 401/403 sur une route protégée : JWT expiré, révoqué ou utilisateur supprimé. */
export function isSessionRefusee(error: unknown): boolean {
  return error instanceof ServerError && (error.status === 401 || error.status === 403);
}

export interface InscriptionSession {
  edition: Edition | null;
  etape: EditionEtape | null;
  /**
   * Étape pour choisir l'accueil : celle du serveur, à défaut la dernière
   * connue de ce navigateur. Ne pas l'utiliser pour autoriser une action.
   */
  etapeAccueil: EditionEtape | null;
  /** Aucune étape connue et l'édition est en cours de chargement. */
  etapeAccueilEnAttente: boolean;
  /**
   * Planning publié (isPlanningPublie) : pilote les onglets publics et le
   * sélecteur d'équipe (spec cloture-2 §5).
   */
  planningPublie: boolean;
  /** Comme `planningPublie`, à défaut la dernière valeur connue (choix de l'accueil). */
  planningPublieAccueil: boolean;
  profil: ProfilInscription | null;
  /**
   * Échec du chargement du profil (/auth/me). À distinguer de « profil sans
   * pseudo » : sans ce champ, un échec ressemblait à un premier passage.
   */
  profilError: unknown;
  role: ProfilRole | null;
  /** Le connecté a une candidature (quel que soit son statut). */
  aUneCandidature: boolean;
  hasDossierAccess: boolean;
  token: string | null;
  isLoading: boolean;
}

/**
 * Source partagée (rôle + étape) pour la coquille de navigation et
 * InscriptionPage — dédup via le cache TanStack Query, pas de nouveau
 * Provider/Context.
 * Le token vient directement de useAuth() (JWT stocké en localStorage),
 * plus de getIdToken() async Firebase.
 */
export function useInscriptionSession(): InscriptionSession {
  const { user, token, loading: authLoading } = useAuth();
  const uid = user?.uid ?? null;

  const editionQuery = useQuery({
    queryKey: EDITION_QUERY_KEY,
    queryFn: fetchEditionCourante,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const profilQuery = useQuery({
    queryKey: PROFIL_QUERY_KEY(uid),
    queryFn: () => fetchProfilInscription(token!),
    enabled: !!token,
    // Session refusée : réessayer ne changera rien, autant le savoir tout de suite.
    retry: (failureCount, error) => !isSessionRefusee(error) && failureCount < 3,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const maCandidatureQuery = useQuery({
    queryKey: MA_CANDIDATURE_QUERY_KEY(uid),
    queryFn: () => fetchMaCandidature(token!),
    enabled: !!token,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  // undefined = pas encore de réponse ; null = aucune édition courante.
  const editionRecue = editionQuery.data;
  const planningPublie = isPlanningPublie(
    editionRecue?.etape ?? null,
    editionRecue?.affichagePlanningPublic === true,
  );
  useEffect(() => {
    if (editionRecue !== undefined) {
      memoriserDerniereEtape(
        editionRecue?.etape ?? null,
        isPlanningPublie(editionRecue?.etape ?? null, editionRecue?.affichagePlanningPublic === true),
      );
    }
  }, [editionRecue]);
  const etapeAccueil =
    editionRecue !== undefined ? editionRecue?.etape ?? null : lireDerniereEtape();
  const planningPublieAccueil =
    editionRecue !== undefined ? planningPublie : lirePlanningPublie();

  const statutInscription = maCandidatureQuery.data?.statut ?? null;
  const hasDossierAccess = statutInscription
    ? STATUTS_DOSSIER_ACCESSIBLE_FRONT.includes(statutInscription)
    : false;

  return {
    edition: editionQuery.data ?? null,
    etape: editionQuery.data?.etape ?? null,
    etapeAccueil,
    etapeAccueilEnAttente: etapeAccueil === null && editionQuery.isPending,
    planningPublie,
    planningPublieAccueil,
    profil: profilQuery.data ?? null,
    profilError: profilQuery.error ?? null,
    role: profilQuery.data?.role ?? null,
    aUneCandidature: !!maCandidatureQuery.data,
    hasDossierAccess,
    token,
    isLoading:
      authLoading ||
      editionQuery.isLoading ||
      (!!user && profilQuery.isLoading),
  };
}
