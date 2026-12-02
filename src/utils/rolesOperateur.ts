import type { ProfilRole } from '../api/types/inscription.types';

/**
 * Rôles autorisés à opérer la table de marque. Miroir de
 * `@Roles('TABLE_DE_MARQUE', 'ORGANISATEUR')` sur les routes back `table-de-marque/*`.
 */
export const OPERATOR_ROLES: ReadonlySet<ProfilRole> = new Set<ProfilRole>([
  'TABLE_DE_MARQUE',
  'ORGANISATEUR',
]);

export function estOperateur(role: ProfilRole | string | null | undefined): boolean {
  return role != null && OPERATOR_ROLES.has(role as ProfilRole);
}
