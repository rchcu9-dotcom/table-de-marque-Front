export function formatFraisInscription(frais: number): string {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
  }).format(frais);
}

export type JetonsMessageEdition = {
  fraisInscription: number;
  nbPlacesMax?: number | null;
};

/**
 * Remplace {{frais}} (tarif formaté) et {{nbEquipes}} (nbPlacesMax) à chaque occurrence.
 * {{nbEquipes}} n'est remplacé que si nbPlacesMax est un entier ; tout autre jeton reste tel quel.
 */
export function interpolerMessageEdition(
  message: string,
  { fraisInscription, nbPlacesMax }: JetonsMessageEdition,
): string {
  const avecFrais = message.replace(
    /\{\{frais\}\}/g,
    formatFraisInscription(fraisInscription),
  );
  return Number.isInteger(nbPlacesMax)
    ? avecFrais.replace(/\{\{nbEquipes\}\}/g, String(nbPlacesMax))
    : avecFrais;
}

/** Enveloppe de compatibilité : seul le jeton {{frais}} est connu. */
export function interpolerMsgPaiementAttendu(
  message: string,
  fraisInscription: number,
): string {
  return interpolerMessageEdition(message, { fraisInscription });
}
