/**
 * Règles pures de la validation du résultat (docs/specs/tdm-validation-resultat-et-impact.md).
 * Miroir de back/src/table-de-marque/validation/domain/resultat-match.ts. Sans React.
 */
import type { VariationRang } from "../api/tableDeMarque";

export const MOTIF_MIN = 5;
export const MOTIF_MAX = 500;
const INITIALES_REGEX = /^[A-Za-zÀ-ÖØ-öø-ÿ]{2,4}$/;

/** Durée d'affichage de l'onglet « Impact » avant la bascule automatique (s). */
export const DUREE_IMPACT_SECONDES = 30;

export function normaliserInitiales(s: string): string {
  return s.trim().toUpperCase();
}

/** Initiales de l'arbitre : 2 à 4 lettres. */
export function initialesValides(s: string): boolean {
  return INITIALES_REGEX.test(s.trim());
}

/** Vainqueur aux tirs au but exigé : match à élimination terminé à égalité. */
export function tabRequis(score1: number, score2: number, aElimination: boolean): boolean {
  return aElimination && score1 === score2;
}

/** Motif de réouverture : 5 caractères au moins après trim. */
export function motifValide(s: string): boolean {
  const t = s.trim();
  return t.length >= MOTIF_MIN && t.length <= MOTIF_MAX;
}

const VARIATIONS: Record<VariationRang, { symbole: "▲" | "▼" | "=" | "•"; libelle: string }> = {
  monte: { symbole: "▲", libelle: "monte" },
  descend: { symbole: "▼", libelle: "descend" },
  stable: { symbole: "=", libelle: "inchangé" },
  nouveau: { symbole: "•", libelle: "nouveau" },
};

export function libelleVariation(v: VariationRang) {
  return VARIATIONS[v];
}
