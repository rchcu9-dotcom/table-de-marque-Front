import type { Edition } from '../api/types/inscription.types';
import type { CleLigneCloture, LigneCloture } from '../api/cloture';
import { MESSAGE_PLANNING_NON_PUBLIE, MESSAGE_PLANNING_PUBLIE } from './editionRegles';

/**
 * Textes de la check-list « Inscriptions clôturées »
 * (docs/specs/cloture-2-checklist-publication-planning.md §3). Purs : l'état
 * vient du serveur, ces fonctions ne font que le mettre en phrases.
 */
export const TITRES_CLOTURE: Record<CleLigneCloture, string> = {
  EQUIPES_INSCRITES: 'Équipes inscrites',
  FORMULE_POULES: 'Formule sportive et poules',
  SAISON_ARCHIVEE: 'Saison précédente archivée',
  EQUIPES_JOUEURS_SITE: 'Équipes et joueurs du site',
  PLANNING_CONFIRME: 'Planning confirmé',
  PLANNING_PUBLIE: 'Publier le planning',
};

/** « Lancer le tournoi » : grisé en CLOTUREE tant que le planning n'est pas publié. */
export function motifLancement(edition: Pick<Edition, 'etape' | 'affichagePlanningPublic'>): string | null {
  return edition.etape === 'CLOTUREE' && !edition.affichagePlanningPublic
    ? MESSAGE_PLANNING_NON_PUBLIE
    : null;
}

/** « Rouvrir les inscriptions » : grisé une fois le planning publié. */
export function motifReouverture(edition: Pick<Edition, 'etape' | 'affichagePlanningPublic'>): string | null {
  return edition.etape === 'CLOTUREE' && edition.affichagePlanningPublic
    ? MESSAGE_PLANNING_PUBLIE
    : null;
}

/** `YYYY-MM-DD` ou ISO → `JJ/MM/AAAA`, sans passer par le fuseau pour un jour. */
export function dateCourte(valeur: unknown): string | null {
  if (typeof valeur !== 'string' || valeur.length < 10) return null;
  const [a, m, j] = valeur.slice(0, 10).split('-');
  return a && m && j ? `${j}/${m}/${a}` : null;
}

const nombre = (v: unknown): number => (typeof v === 'number' ? v : 0);

/** Phrase d'état de chaque ligne (spec §3). */
export function phraseLigne(ligne: LigneCloture): string {
  const d = ligne.details;
  switch (ligne.cle) {
    case 'EQUIPES_INSCRITES':
      return `Retenues ${nombre(d.retenues)}/${nombre(d.nbPlacesMax)} · dossiers complets ${nombre(
        d.dossiersComplets,
      )}/${nombre(d.retenues)} · paiements en attente ${nombre(d.paiementsAttendus)}`;
    case 'FORMULE_POULES':
      if (!d.parametresSportifsRemplis) return 'Paramètres sportifs à compléter';
      if (nombre(d.fictives) > 0)
        return `Places de phase 1 affectées : ${nombre(d.affectees)}/${nombre(d.places)}`;
      return d.avecGraphe
        ? `Paramètres remplis · ${nombre(d.places)} places de phase 1 affectées`
        : 'Paramètres remplis';
    case 'SAISON_ARCHIVEE':
      return ligne.fait
        ? 'Sauvegardée puis retirée du site'
        : 'Sauvegarde puis retrait du site à faire';
    case 'EQUIPES_JOUEURS_SITE': {
      if (!ligne.fait) return 'Équipes et joueurs à synchroniser';
      const le = dateCourte(d.synchroLe);
      return `${nombre(d.nbEquipes)} équipes, ${nombre(d.nbJoueurs)} joueurs${le ? `, synchronisés le ${le}` : ''}`;
    }
    case 'PLANNING_CONFIRME': {
      if (!ligne.fait) return 'Planning à confirmer depuis le simulateur';
      const le = dateCourte(d.confirmeLe);
      const base = d.nbMatchs != null ? `${nombre(d.nbMatchs)} matchs` : 'Confirmé';
      return `${base}${le ? `, le ${le}` : ''}`;
    }
    case 'PLANNING_PUBLIE':
      return ligne.fait
        ? 'Le site public affiche le planning'
        : 'Le site public n\'affiche pas encore le planning';
  }
}

/** Les 3 phrases de la fenêtre « Publier le planning ? » (spec §3). */
export function phrasesPublication(lignePlanning: LigneCloture | undefined): string[] {
  const d = lignePlanning?.details ?? {};
  const du = dateCourte(d.du);
  const au = dateCourte(d.au);
  const matchs = d.nbMatchs != null ? `${nombre(d.nbMatchs)} matchs` : 'les matchs';
  const plage = du && au ? ` du ${du} au ${au}` : '';
  return [
    `Le site public affichera le planning (${matchs}${plage}), les équipes et les challenges de l'édition.`,
    'La formule sportive et le planning ne seront plus modifiables tant que le planning est publié.',
    "Les joueurs ajoutés dans les dossiers d'ici le lancement seront repris à la prochaine synchronisation, automatique au lancement.",
  ];
}
