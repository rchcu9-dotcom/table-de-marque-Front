/**
 * Feuille de match imprimable (spec prvoir-possibilit-dimprimer-chaque-feuille-de-match-avant-ap) :
 * `/table-de-marque/feuille/33?version=avant|apres`.
 */
export type VersionFeuille = "avant" | "apres";

export const PARAM_VERSION = "version";

/** URL de la feuille d'un match ; sans version, la page choisit selon l'état du match. */
export function lienFeuilleMatch(numMatch: number, version?: VersionFeuille): string {
  const base = `/table-de-marque/feuille/${numMatch}`;
  return version ? `${base}?${PARAM_VERSION}=${version}` : base;
}

/** `?version=avant|apres` → la version ; absente ou invalide → null. */
export function lireVersionFeuille(params: URLSearchParams): VersionFeuille | null {
  const brut = params.get(PARAM_VERSION)?.trim().toLowerCase() ?? "";
  return brut === "avant" || brut === "apres" ? brut : null;
}

/** `:numMatch` → entier > 0 ; sinon null (« Match introuvable », sans appel de données). */
export function lireNumMatchFeuille(brut: string | undefined): number | null {
  const s = brut?.trim() ?? "";
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

/** La version « après » a un sens : match TERMINE, VALIDE, ou résultat acquis (hérité). */
export function apresDisponible(etat: string | null | undefined, resultatAcquis: boolean): boolean {
  return etat === "TERMINE" || etat === "VALIDE" || resultatAcquis;
}

/** Version par défaut, sans `?version` valide : « après » dès que possible, sinon « avant ». */
export function versionParDefaut(etat: string | null | undefined, resultatAcquis: boolean): VersionFeuille {
  return apresDisponible(etat, resultatAcquis) ? "apres" : "avant";
}
