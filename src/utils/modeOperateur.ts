export type ModeOperateur = "en-direct" | "entre-deux";

/**
 * Miroir de `estResultatAcquis` (back : table-de-marque/application/services/resultat-acquis.ts).
 *
 * Depuis la feature 4 (tdm-validation-resultat-et-impact) : seul VALIDE est acquis.
 * Un match TERMINE reste « En direct » (journal modifiable, résultat à valider).
 * (Les matchs hérités, sans ligne match_live, sont tranchés par le back :
 * champ `resultatAcquis` de l'agenda.)
 */
const ETATS_ACQUIS: ReadonlySet<string> = new Set(["VALIDE"]);

export function resultatAcquis(etat: string | null | undefined): boolean {
  return !!etat && ETATS_ACQUIS.has(etat);
}

/**
 * « En direct » : ANNONCE (match ouvert, chrono à 0), EN_COURS, EN_PAUSE, ou
 * TERMINE (non validé). « Pas de match en cours » : PLANIFIE ou résultat acquis.
 * ANNONCE relève du direct : cf. decisions.json 1795292370607 (feature 5).
 */
export function modeOperateur(etat: string | null | undefined): ModeOperateur {
  if (!etat || etat === "PLANIFIE" || resultatAcquis(etat)) return "entre-deux";
  return "en-direct";
}
