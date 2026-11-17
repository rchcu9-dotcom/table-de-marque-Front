import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthContext';
import {
  fetchEditionCourante,
  fetchProfilInscription,
  fetchMaCandidature,
} from '../api/inscription';
import { ServerError } from '../api/errors';
import type {
  Edition,
  EditionEtape,
  ProfilInscription,
  ProfilRole,
  StatutInscription,
} from '../api/types/inscription.types';

export const EDITION_QUERY_KEY = ['inscription', 'edition-courante'] as const;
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

function memoriserDerniereEtape(etape: EditionEtape | null) {
  try {
    if (etape) localStorage.setItem(DERNIERE_ETAPE_STORAGE_KEY, etape);
    else localStorage.removeItem(DERNIERE_ETAPE_STORAGE_KEY);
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
  useEffect(() => {
    if (editionRecue !== undefined) memoriserDerniereEtape(editionRecue?.etape ?? null);
  }, [editionRecue]);
  const etapeAccueil =
    editionRecue !== undefined ? editionRecue?.etape ?? null : lireDerniereEtape();

  const statutInscription = maCandidatureQuery.data?.statut ?? null;
  const hasDossierAccess = statutInscription
    ? STATUTS_DOSSIER_ACCESSIBLE_FRONT.includes(statutInscription)
    : false;

  return {
    edition: editionQuery.data ?? null,
    etape: editionQuery.data?.etape ?? null,
    etapeAccueil,
    etapeAccueilEnAttente: etapeAccueil === null && editionQuery.isPending,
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
