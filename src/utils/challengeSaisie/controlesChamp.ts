import type { AtelierSaisieChamp } from "../../api/challengeSaisie";

/**
 * Contrôles de saisie des ateliers de champ, mêmes bornes et messages que le
 * back (back/src/challenge-saisie/domain/atelier-saisie.ts).
 */
export const BORNES_TEMPS_CHAMP_MS: Record<"vitesse" | "glisse", { min: number; max: number }> = {
  vitesse: { min: 8_000, max: 60_000 },
  glisse: { min: 8_000, max: 90_000 },
};
export const PORTES_MIN = 0;
export const PORTES_MAX = 10;
export const TIR_VALEURS = [0, 1, 2, 3] as const;
export const PENALITE_MIN_S = 0;
export const PENALITE_MAX_S = 30;

export type Controle = { ok: true } | { ok: false; message: string };

export function controlerTempsChamp(atelier: "vitesse" | "glisse", tempsMs: number | null): Controle {
  if (tempsMs === null || !Number.isFinite(tempsMs)) {
    return { ok: false, message: "Temps attendu en secondes, par exemple 14,66." };
  }
  const { min, max } = BORNES_TEMPS_CHAMP_MS[atelier];
  if (tempsMs < min || tempsMs > max) {
    return { ok: false, message: `Vérifie la saisie (entre ${min / 1000} et ${max / 1000} s).` };
  }
  return { ok: true };
}

export function controlerTirs(tirs: (number | null)[]): Controle {
  const ok =
    tirs.length === 3 && tirs.every((t) => t !== null && (TIR_VALEURS as readonly number[]).includes(t));
  return ok ? { ok: true } : { ok: false, message: "Les 3 tirs doivent être notés (0, 1, 2 ou 3)." };
}

export function controlerPortes(portes: number): Controle {
  return Number.isInteger(portes) && portes >= PORTES_MIN && portes <= PORTES_MAX
    ? { ok: true }
    : { ok: false, message: `Portes manquées : de ${PORTES_MIN} à ${PORTES_MAX}.` };
}

export function controlerPenalite(s: number): Controle {
  return Number.isInteger(s) && s >= PENALITE_MIN_S && s <= PENALITE_MAX_S
    ? { ok: true }
    : { ok: false, message: "Pénalité : un nombre entier de secondes, de 0 à 30." };
}

export const LIBELLE_ATELIER_CHAMP: Record<AtelierSaisieChamp, string> = {
  vitesse: "Vitesse",
  tir: "Tir",
  glisse: "Glisse & crosse",
};

export function cleChronoJoueur(taJoueurId: number, atelier: "vitesse" | "glisse"): string {
  return `joueur:${taJoueurId}:${atelier}`;
}

/** « 18,20 + 2 × 5 s = 28,20 » */
export function libelleResultatGlisse(tempsMs: number, portes: number, penalitePorteS: number): string {
  const s = (ms: number) => (ms / 1000).toFixed(2).replace(".", ",");
  const total = tempsMs + Math.max(0, portes) * penalitePorteS * 1000;
  return `${s(tempsMs)} + ${portes} × ${penalitePorteS} s = ${s(total)}`;
}

export function nomJoueur(j: { numero: number; prenom: string; nom: string }): string {
  return `#${j.numero} ${j.prenom} ${j.nom.toUpperCase()}`;
}
