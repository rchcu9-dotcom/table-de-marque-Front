/** Vues de l'onglet Challenge, portées par l'URL (`&vue=`, absent pour le J1). */
export const VUES = [
  { id: "j1", label: "J1 · ateliers" },
  { id: "finales-vitesse", label: "Joueurs · vitesse" },
  { id: "finales-vitesse-gardiens", label: "Gardiens · vitesse" },
  { id: "mitraillette", label: "Gardiens · mitraillette" },
] as const;

export type VueChallenge = (typeof VUES)[number]["id"];

/** Valeur absente ou inconnue : ateliers du J1. */
export function lireVueChallenge(valeur: string | null): VueChallenge {
  return VUES.find((v) => v.id === valeur)?.id ?? "j1";
}
