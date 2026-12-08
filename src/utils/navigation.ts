import { menuConfig, tabsConfig, type TabItem } from "../components/navigation/tabsConfig";
import type { EditionEtape, ProfilRole } from "../api/types/inscription.types";
import type { StructureTournoi } from "../api/tournoi";
import { getInscriptionMenuItems, getTournamentTabItems } from "./inscriptionMenus";

/**
 * Navigation « priority+ » (spec ux-nav-onglets-debordement-vers-plus, Arch D1, D2, D4, D6, D8).
 * Règles pures, sans React ni DOM : le hook `useOverflowSplit` mesure, ces fonctions décident.
 */

export type OngletsNavigation = {
  /** Candidats à la barre, dans l'ordre de priorité ; se replient dans « Plus » par la fin. */
  principaux: TabItem[];
  /** Toujours dans « Plus », après les débordants (Live, Challenge, Tournoi 3v3). */
  secondaires: TabItem[];
};

/** D1 : les filtres existants (étape, publication, structure, rôle) restent la seule source de vérité. */
export function ongletsNavigation(params: {
  role: ProfilRole | null;
  etape: EditionEtape | null;
  hasDossierAccess: boolean;
  affichagePlanningPublic: boolean;
  structure: StructureTournoi | null;
}): OngletsNavigation {
  const { role, etape, hasDossierAccess, affichagePlanningPublic, structure } = params;
  return {
    principaux: [
      ...getTournamentTabItems(tabsConfig, role, etape, affichagePlanningPublic, structure),
      ...getInscriptionMenuItems(role, etape, hasDossierAccess),
    ],
    secondaires: getTournamentTabItems(menuConfig, role, etape, affichagePlanningPublic, structure),
  };
}

/** Somme des largeurs des `n` premiers onglets, espaces compris. */
function largeurDe(largeurs: number[], n: number, gap: number): number {
  let total = 0;
  for (let i = 0; i < n; i++) total += largeurs[i] + (i > 0 ? gap : 0);
  return total;
}

/** Plus grand `n` tel que les `n` premiers onglets tiennent dans `place`. */
function combienTiennent(largeurs: number[], place: number, gap: number): number {
  let n = 0;
  while (n < largeurs.length && largeurDe(largeurs, n + 1, gap) <= place) n++;
  return n;
}

/**
 * D2 : nombre de principaux visibles dans la barre du haut et présence de « Plus ».
 * Sans secondaire et si tout tient, pas de « Plus » ; sinon sa largeur est réservée.
 */
export function repartirOnglets(params: {
  largeurs: number[];
  disponible: number;
  largeurPlus: number;
  gap: number;
  secondaires: number;
}): { nbVisibles: number; plus: boolean } {
  const { largeurs, disponible, largeurPlus, gap, secondaires } = params;
  const place = Math.max(0, disponible);
  if (secondaires === 0 && largeurDe(largeurs, largeurs.length, gap) <= place) {
    return { nbVisibles: largeurs.length, plus: false };
  }
  // « Plus » est précédé d'un espace dès qu'au moins un onglet est visible.
  const nbVisibles = combienTiennent(largeurs, place - largeurPlus - gap, gap);
  return { nbVisibles, plus: nbVisibles < largeurs.length || secondaires > 0 };
}

/** D4 : barre du bas, onglets de largeur fixe. */
export const LARGEUR_ONGLET_BAS = 64;
export const MAX_ONGLETS_BAS = 5;

export function nbOngletsBas(
  largeur: number,
  nbPrincipaux: number,
  nbSecondaires: number,
): { nbVisibles: number; plus: boolean } {
  const place = Math.max(0, largeur);
  const sansPlus = Math.min(MAX_ONGLETS_BAS, Math.floor(place / LARGEUR_ONGLET_BAS));
  if (nbSecondaires === 0 && nbPrincipaux <= sansPlus) {
    return { nbVisibles: nbPrincipaux, plus: false };
  }
  const avecPlus = Math.min(MAX_ONGLETS_BAS, Math.max(0, Math.floor((place - LARGEUR_ONGLET_BAS) / LARGEUR_ONGLET_BAS)));
  const nbVisibles = Math.min(nbPrincipaux, avecPlus);
  return { nbVisibles, plus: nbVisibles < nbPrincipaux || nbSecondaires > 0 };
}

/** D6 : « / » en égalité stricte ; sinon la page ou l'une de ses sous-pages. */
export function estOngletActif(path: string, pathname: string): boolean {
  if (path === "/") return pathname === "/";
  return pathname === path || pathname.startsWith(`${path}/`);
}

/**
 * D8 (R7) : titre sous 480 px. L'édition n'a pas de `nomCourt` : on retire le préfixe
 * « Tournoi » du nom (« Tournoi RCHC U11 2027 » → « RCHC U11 2027 »).
 */
export function titreCourt(nom: string | null | undefined, annee?: number | null): string {
  const complet = (nom ?? "").trim();
  if (complet) {
    const court = complet.replace(/^tournoi\s+/i, "").trim();
    return court || complet;
  }
  // Spec ux-pages-et-liens-selon-formule R4 : jamais d'année en dur tant que l'édition n'est pas chargée.
  return annee ? `RCHC U11 ${annee}` : "RCHC";
}

/** Titre tant que l'édition n'est pas chargée (spec ux-pages-et-liens-selon-formule R4, Arch A5). */
export const NOM_TOURNOI_PAR_DEFAUT = "Tournoi RCHC";
