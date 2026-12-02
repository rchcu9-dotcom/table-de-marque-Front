import type { CleEquipe } from './tirageReducer';

/** Type MIME du glisser-déposer du tirage (clé d'équipe, et place d'origine éventuelle). */
export const MIME_TIRAGE = 'application/x-tirage-equipe';

export type DonneesGlisser = { cle: CleEquipe; placeOrigine: number | null };

export function ecrireDonneesGlisser(dt: DataTransfer, donnees: DonneesGlisser): void {
  const brut = JSON.stringify(donnees);
  dt.setData(MIME_TIRAGE, brut);
  dt.setData('text/plain', brut);
  dt.effectAllowed = 'move';
}

export function lireDonneesGlisser(dt: DataTransfer): DonneesGlisser | null {
  const brut = dt.getData(MIME_TIRAGE) || dt.getData('text/plain');
  if (!brut) return null;
  try {
    const d = JSON.parse(brut) as DonneesGlisser;
    return typeof d?.cle === 'string' ? d : null;
  } catch {
    return null;
  }
}

/** Identifiant de test stable (Playwright) : `equipe-chip-ref-12`, `equipe-chip-libre-Invite`. */
export function testIdEquipe(cle: CleEquipe): string {
  return `equipe-chip-${cle.replace(/[^a-zA-Z0-9]+/g, '-').replace(/-+$/, '')}`;
}
