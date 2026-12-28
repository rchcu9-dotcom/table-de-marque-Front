import type {
  AtelierSaisieGardien,
  FicheGardien,
  StatutFicheGardien,
} from "../../../../api/challengeSaisie";

/** Libellés publics et opérateur des ateliers gardiens J1. */
export const LIBELLE_ATELIER_GARDIEN: Record<AtelierSaisieGardien, string> = {
  gardien_gammes: "Gammes chronométrées",
  gardien_vitesse: "Vitesse sur la piste",
};

/** Miroir de BORNES_TEMPS_MS (back/src/challenge-saisie/domain/atelier-saisie.ts). */
export const BORNES_TEMPS_MS: Record<AtelierSaisieGardien, { min: number; max: number }> = {
  gardien_gammes: { min: 8_000, max: 90_000 },
  gardien_vitesse: { min: 8_000, max: 60_000 },
};

export const LIBELLE_STATUT_FICHE: Record<StatutFicheGardien, string> = {
  A_PASSER: "à passer",
  UN_SUR_DEUX: "1 atelier sur 2",
  COMPLET: "2 ateliers saisis",
  ABSENT: "absent",
};

export const CLASSE_STATUT_FICHE: Record<StatutFicheGardien, string> = {
  A_PASSER: "bg-slate-500/20 text-[var(--tdm-texte)]",
  UN_SUR_DEUX: "bg-amber-500/20 text-amber-500",
  COMPLET: "bg-emerald-500/20 text-emerald-500",
  ABSENT: "bg-slate-500/30 text-[var(--tdm-attenue)]",
};

export type ControleTemps = { ok: true } | { ok: false; message: string };

/** Mêmes contrôles et messages que le back. */
export function controlerTemps(atelier: AtelierSaisieGardien, tempsMs: number | null): ControleTemps {
  if (tempsMs === null || !Number.isFinite(tempsMs)) {
    return { ok: false, message: "Temps attendu en secondes, par exemple 14,66." };
  }
  const { min, max } = BORNES_TEMPS_MS[atelier];
  if (tempsMs < min || tempsMs > max) {
    return { ok: false, message: `Vérifie la saisie (entre ${min / 1000} et ${max / 1000} s).` };
  }
  return { ok: true };
}

/** Règle « Terminer le passage » côté gardiens (miroir du domaine back). */
export function gardiensPassageComplet(fiches: Pick<FicheGardien, "statut">[]): boolean {
  return fiches.every((f) => f.statut === "COMPLET" || f.statut === "ABSENT");
}

export function cleChronoGardien(taJoueurId: number, atelier: AtelierSaisieGardien): string {
  return `gardien:${taJoueurId}:${atelier}`;
}
