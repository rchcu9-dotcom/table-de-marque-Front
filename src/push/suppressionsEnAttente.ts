/**
 * Adresses d'abonnement dont la suppression a été demandée mais pas encore confirmée par le navigateur
 * et le serveur. Sans cette liste, une demande faite hors ligne serait perdue : une fois l'abonnement
 * retiré du navigateur, le site ne connaît plus son adresse.
 */
const CLE = "push-suppressions";
const MAXIMUM = 10;

/** De la plus ancienne à la plus récente. Vide si le stockage est absent ou illisible. */
export function lireSuppressions(): string[] {
  try {
    const lu: unknown = JSON.parse(localStorage.getItem(CLE) ?? "[]");
    return Array.isArray(lu) ? lu.filter((e): e is string => typeof e === "string") : [];
  } catch {
    return [];
  }
}

function ecrire(endpoints: string[]): void {
  try {
    if (endpoints.length === 0) localStorage.removeItem(CLE);
    else localStorage.setItem(CLE, JSON.stringify(endpoints.slice(-MAXIMUM)));
  } catch {
    // Stockage bloqué ou plein : la suppression en cours continue, seule sa reprise est perdue.
  }
}

export function ajouterSuppression(endpoint: string): void {
  ecrire([...lireSuppressions().filter((e) => e !== endpoint), endpoint]);
}

export function retirerSuppression(endpoint: string): void {
  const actuelles = lireSuppressions();
  if (actuelles.includes(endpoint)) ecrire(actuelles.filter((e) => e !== endpoint));
}
