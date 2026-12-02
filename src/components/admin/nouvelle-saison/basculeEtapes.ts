import type { StatutBascule } from '../../../api/saisonTa';

export const ETAPES_BASCULE = [
  { cle: 'dump', label: 'Sauvegarde (dump)' },
  { cle: 'purge', label: 'Purge de la saison sortante' },
  { cle: 'equipes', label: 'Équipes et joueurs de la nouvelle saison' },
  { cle: 'confirmation', label: 'Récapitulatif et confirmation' },
] as const;

export type CleEtapeBascule = (typeof ETAPES_BASCULE)[number]['cle'];

/**
 * Étape courante déduite du seul statut serveur (l'assistant ne garde pas
 * d'état local d'étape : il se reprend après un rechargement). `null` : pas
 * de bascule en cours. Rend l'index 4 quand la bascule est terminée.
 */
export function indexEtapeCourante(statut: StatutBascule | null): number {
  switch (statut) {
    case 'DUMP_OK':
      return 1;
    case 'PURGEE':
      return 2;
    case 'EQUIPES_SYNCHRONISEES':
      return 3;
    case 'TERMINEE':
      return 4;
    default:
      return 0;
  }
}

export const LIBELLE_STATUT: Record<StatutBascule, string> = {
  DUMP_OK: 'Dump réalisé',
  PURGEE: 'Saison purgée',
  EQUIPES_SYNCHRONISEES: 'Équipes et joueurs synchronisés',
  TERMINEE: 'Terminée',
  ABANDONNEE: 'Abandonnée',
};

export function formaterTaille(octets: number): string {
  if (octets < 1024) return `${octets} o`;
  if (octets < 1024 * 1024) return `${(octets / 1024).toFixed(1)} ko`;
  return `${(octets / 1024 / 1024).toFixed(2)} Mo`;
}
