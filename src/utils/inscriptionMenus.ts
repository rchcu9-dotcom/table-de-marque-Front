import type { TabItem } from '../components/navigation/tabsConfig';
import type { EditionEtape, ProfilRole } from '../api/types/inscription.types';
import type { StructureTournoi } from '../api/tournoi';
import { aContenu } from './structureTournoi';
// R6 (spec ux-nav-onglets-debordement-vers-plus) : chaque entrée a une icône, plus de repli « 2 lettres ».
import inscriptionIcon from '../assets/icons/nav/inscription.svg';
import adminIcon from '../assets/icons/nav/admin.svg';
import tableDeMarqueIcon from '../assets/icons/nav/table-de-marque.svg';

const INSCRIPTION_ITEM: TabItem = {
  id: 'inscription',
  label: 'Inscription',
  shortLabel: 'Inscription',
  path: '/inscription',
  iconUrl: inscriptionIcon,
};

const ADMIN_ITEM: TabItem = {
  id: 'admin',
  label: 'Admin',
  shortLabel: 'Admin',
  path: '/admin',
  iconUrl: adminIcon,
};

const TABLE_DE_MARQUE_ITEM: TabItem = {
  id: 'table-de-marque',
  label: 'Table de marque',
  shortLabel: 'Table',
  path: '/table-de-marque',
  iconUrl: tableDeMarqueIcon,
};

/**
 * Le tournoi (matchs, planning) n'est généré qu'à la clôture des
 * inscriptions — inutile d'afficher un planning ou des équipes qui
 * n'existent pas encore tant qu'on est en CREEE/INSCRIPTIONS_OUVERTES.
 */
export function isTournamentBuilt(etape: EditionEtape | null): boolean {
  return etape === 'CLOTUREE' || etape === 'TOURNOI_DEMARRE';
}

/**
 * Le site public bascule à la publication du planning, pas à la clôture
 * (docs/specs/cloture-2-checklist-publication-planning.md §5) : onglets
 * publics et sélecteur d'équipe. `isTournamentBuilt` reste la règle des menus
 * par rôle (Admin, Table de marque).
 */
export function isPlanningPublie(
  etape: EditionEtape | null,
  affichagePlanningPublic: boolean,
): boolean {
  return etape === 'TOURNOI_DEMARRE' || (etape === 'CLOTUREE' && affichagePlanningPublic);
}

/**
 * Filtre les items "tournamentContent" (tabsConfig/menuConfig) selon l'étape
 * et la publication du planning (`isPlanningPublie`).
 * Tant que le planning n'est pas publié, ces items sont masqués — sans exception de rôle.
 *
 * Une exception « planning pour l'ORGANISATEUR » a existé ici (accès rapide aux paramètres
 * sportifs avant que le planning existe) — retirée : elle contredisait la matrice rôle × étape
 * validée (spec `title-connexion-transverse-menu-conditionnel-rle-phase-verro.md` §5 :
 * ORGANISATEUR = « Inscription + Admin » dans les 3 phases, jamais Planning) et le principe déjà
 * tranché dans `erreur-de-spec-il-sagit-dun-accs-depuis-admin-et-pas-plannin.md` : les réglages
 * organisateur passent uniquement par `/admin/*`, jamais par un raccourci depuis Planning. Le
 * chemin vers les paramètres sportifs pour un organisateur reste `/admin` (§7 de la spec
 * ci-dessus), déjà dans `getInscriptionMenuItems`.
 */
export function getTournamentTabItems(
  items: TabItem[],
  role: ProfilRole | null,
  etape: EditionEtape | null,
  affichagePlanningPublic: boolean,
  structure: StructureTournoi | null,
): TabItem[] {
  const publie = isPlanningPublie(etape, affichagePlanningPublic);
  return items.filter(
    (tab) => (!tab.tournamentContent || publie) && contenuPresent(tab, structure),
  );
}

/**
 * Entrées conditionnées par la structure publique du tournoi
 * (spec dans-le-planning-on-ne-voit-pas-les-challenges-ni-les-repas-, §2.5 ; Arch D10) :
 * « Tournoi 5v5 » / « Tournoi 3v3 » seulement si la compétition a des matchs publiés,
 * « Challenge » seulement si `structure.challenge`. Tant que la structure n'est pas
 * chargée (`null`), ces entrées sont masquées (pas d'apparition fugace du 3v3).
 * S'ajoute à la règle `tournamentContent` / `isPlanningPublie`, sans la remplacer.
 */
function contenuPresent(tab: TabItem, structure: StructureTournoi | null): boolean {
  // Même prédicat que la garde de route `SiCompetition` (spec ux-pages-et-liens-selon-formule A1).
  return tab.requiresContent ? aContenu(structure, tab.requiresContent) : true;
}

/**
 * Dérivation pure (rôle × étape × accès dossier) -> items de nav
 * additionnels. Matrice validée (spec §5), révisée : l'item "Mon dossier" a été retiré (il
 * pointait de toute façon vers /inscription, comme "Inscription" — Lionel : "la navigation via
 * Inscription est suffisante", cf. spec de retrait) :
 *
 * | Rôle                              | OUVERTES     | CLOTUREE   | DEMARRE |
 * |-----------------------------------|--------------|------------|---------|
 * | ORGANISATEUR                      | Inscription + Admin | + Table | + Table |
 * | TABLE_DE_MARQUE                   | Inscription  | Table      | Table   |
 * | RESPONSABLE_EQUIPE (sans dossier) | Inscription  | rien       | rien    |
 * | RESPONSABLE_EQUIPE (avec dossier) | Inscription  | Inscription | rien   |
 * | Non connecté (role null)          | Inscription  | Inscription | Inscription |
 *
 * Le rôle n'est connu qu'une fois connecté (profilQuery désactivée sans token,
 * cf. useInscriptionSession) : pour un visiteur non connecté, "Inscription" est le
 * seul point d'entrée de connexion visible dans la nav (Lionel : "seul accueil
 * apparaît aujourd'hui"). Il n'inscrit rien lui-même — InscriptionPage redirige déjà
 * vers /connexion tant que !user (rememberCurrentPath, point d'entrée de connexion
 * unique déjà en place) — donc visible quelle que soit l'étape, contrairement aux
 * autres lignes de la matrice qui, elles, gardent un sens d'inscription réel.
 *
 * ORGANISATEUR + Table : ajouté par `docs/specs/tdm-navigation-acces-operateur.md` (§2.1).
 * L'item est en dernier et n'apparaît qu'une fois le tournoi construit
 * (`isTournamentBuilt`, d'après l'étape de l'édition courante), puisque la
 * table de marque lit les matchs de cette édition.
 *
 * Profil + Déconnexion sont portés par le bouton global (AuthButton), pas ici.
 */
export function getInscriptionMenuItems(
  role: ProfilRole | null,
  etape: EditionEtape | null,
  hasDossierAccess: boolean,
): TabItem[] {
  if (role === 'ORGANISATEUR') {
    return isTournamentBuilt(etape)
      ? [INSCRIPTION_ITEM, ADMIN_ITEM, TABLE_DE_MARQUE_ITEM]
      : [INSCRIPTION_ITEM, ADMIN_ITEM];
  }

  if (role === 'TABLE_DE_MARQUE') {
    if (etape === 'INSCRIPTIONS_OUVERTES') {
      return [INSCRIPTION_ITEM];
    }
    return [TABLE_DE_MARQUE_ITEM];
  }

  if (role === 'RESPONSABLE_EQUIPE') {
    if (etape === 'TOURNOI_DEMARRE') {
      return [];
    }
    if (etape === 'CLOTUREE') {
      return hasDossierAccess ? [INSCRIPTION_ITEM] : [];
    }
    return [INSCRIPTION_ITEM];
  }

  // role === null : non connecté.
  return [INSCRIPTION_ITEM];
}
