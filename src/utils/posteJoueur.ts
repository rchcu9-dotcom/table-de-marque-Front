// 'G' (Gardien) ajouté par la spec cloture-1 (J7), miroir du back.
export const POSTES_JOUEUR = ['D', 'DEF', 'ATT', 'G'] as const;

export type PosteJoueur = (typeof POSTES_JOUEUR)[number];
