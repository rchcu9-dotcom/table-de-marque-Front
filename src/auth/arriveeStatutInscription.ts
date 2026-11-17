const STORAGE_KEY = 'arriveeStatutInscription';

/**
 * Un référent qui a une candidature arrive sur son statut d'inscription
 * (/inscription) : après la connexion et à l'ouverture du site sur l'accueil.
 *
 * Une fois par session d'onglet (sessionStorage) : une fois arrivé, il doit
 * pouvoir revenir sur l'accueil sans y être renvoyé à chaque clic.
 */
export function arriveeStatutDejaFaite(): boolean {
  try {
    return sessionStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function marquerArriveeStatut(): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, '1');
  } catch {
    // Stockage indisponible : au pire, renvoyé une fois de plus vers son statut.
  }
}
