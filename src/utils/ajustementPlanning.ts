import type {
  CibleAjustement,
  SimulationResult,
  ViolationPlanning,
  ViolationType,
} from "../api/planning";
import { LIBELLE_TYPE, ORDRE_TYPES } from "./violationsPlanning";

/** Type du contrat, désormais déclaré dans l'API (feature 5, K10). */
export type { CibleAjustement };

/**
 * Ajustement d'un élément du planning depuis l'écran de simulation (spec
 * planning-violations-4, J8 et J9) : fonctions pures ; le panneau, le hook
 * et la page ne font qu'assembler.
 */

/** Même format que `cleElement` (feature 3) : `m:<n>` ou `a:<créneau>:<ref>`. */
export function cleCible(c: CibleAjustement): string {
  return c.kind === "match" ? `m:${c.numMatch}` : `a:${c.creneauId}:${c.equipeRef}`;
}

/** Éléments ajustables d'une violation, dans son ordre (chronologique), sans doublon. */
export function ciblesDeViolation(v: ViolationPlanning): CibleAjustement[] {
  const cibles: CibleAjustement[] = [];
  const vues = new Set<string>();
  for (const e of v.elements) {
    const cible: CibleAjustement | null =
      e.kind === "match"
        ? { kind: "match", numMatch: e.numMatch }
        : e.kind === "activite"
          ? { kind: "activite", creneauId: e.creneauId, equipeRef: e.equipeRef }
          : null;
    if (cible && !vues.has(cleCible(cible))) {
      vues.add(cleCible(cible));
      cibles.push(cible);
    }
  }
  return cibles;
}

/**
 * Élément proposé par « Corriger » (J8, decisions.json) : la première
 * activité s'il y en a une, sinon le dernier match (celui qui dépend de l'autre).
 */
export function cibleParDefaut(cibles: CibleAjustement[]): CibleAjustement | null {
  return cibles.find((c) => c.kind === "activite") ?? cibles[cibles.length - 1] ?? null;
}

export function memeCible(a: CibleAjustement, b: CibleAjustement): boolean {
  return cleCible(a) === cleCible(b);
}

/** Début (ISO) de la cible dans la simulation, `null` si elle n'y est plus. */
export function debutDeCible(s: SimulationResult, c: CibleAjustement): string | null {
  if (c.kind === "match") {
    return s.matches.find((m) => m.numMatch === c.numMatch)?.dateHeure ?? null;
  }
  return (
    s.activites.find((a) => a.creneauId === c.creneauId && a.equipeRef === c.equipeRef)?.debut ??
    null
  );
}

/** « Match n°14 — Lyon / Cergy » ou « Repas — Lyon ». */
export function libelleCible(s: SimulationResult, c: CibleAjustement): string {
  if (c.kind === "match") {
    const m = s.matches.find((x) => x.numMatch === c.numMatch);
    return m ? `Match n°${m.numMatch} — ${m.equipe1Nom} / ${m.equipe2Nom}` : `Match n°${c.numMatch}`;
  }
  const a = s.activites.find((x) => x.creneauId === c.creneauId && x.equipeRef === c.equipeRef);
  return a ? `${a.activiteLabel} — ${a.equipeNom}` : `Activité du créneau ${c.creneauId}`;
}

const deux = (n: number) => String(n).padStart(2, "0");

/** Heure locale « HH:MM » d'un instant ISO (même fuseau que le Gantt). */
export function heureLocale(iso: string): string {
  const d = new Date(iso);
  return `${deux(d.getHours())}:${deux(d.getMinutes())}`;
}

function minutesDe(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

/** Décale « HH:MM » de `minutes`, borné à la journée (00:00 – 23:59). */
export function decalerHeure(hhmm: string, minutes: number): string {
  const total = Math.min(Math.max(minutesDe(hhmm) + minutes, 0), 23 * 60 + 59);
  return `${deux(Math.floor(total / 60))}:${deux(total % 60)}`;
}

/** Nouveau début (ISO) : date locale du début d'origine, nouvelle heure (jour inchangé). */
export function nouveauDebut(debutOrigineIso: string, hhmm: string): string {
  const d = new Date(debutOrigineIso);
  const total = minutesDe(hhmm);
  d.setHours(Math.floor(total / 60), total % 60, 0, 0);
  return d.toISOString();
}

export type EvolutionViolations = {
  avant: number;
  apres: number;
  delta: number;
  /** Types dont le nombre a changé, dans l'ordre d'affichage ; vide sans détail. */
  parType: { type: ViolationType; avant: number; apres: number }[];
};

function compterParType(v: ViolationPlanning[]): Map<ViolationType, number> {
  const n = new Map<ViolationType, number>();
  for (const x of v) n.set(x.type, (n.get(x.type) ?? 0) + 1);
  return n;
}

export function evolutionViolations(
  avant: SimulationResult,
  apres: SimulationResult,
): EvolutionViolations {
  const evolution: EvolutionViolations = {
    avant: avant.violations.length,
    apres: apres.violations.length,
    delta: apres.violations.length - avant.violations.length,
    parType: [],
  };
  if (avant.violationsDetail && apres.violationsDetail) {
    const nAvant = compterParType(avant.violationsDetail);
    const nApres = compterParType(apres.violationsDetail);
    for (const type of ORDRE_TYPES) {
      const a = nAvant.get(type) ?? 0;
      const b = nApres.get(type) ?? 0;
      if (a !== b) evolution.parType.push({ type, avant: a, apres: b });
    }
  }
  return evolution;
}

/** « Violations : 4 → 2 (−2) — Délais insuffisants : 2 → 1, Chevauchements : 0 → 1 » */
export function messageEvolution(e: EvolutionViolations): string {
  const signe = e.delta < 0 ? `−${-e.delta}` : e.delta > 0 ? `+${e.delta}` : "±0";
  const total = `Violations : ${e.avant} → ${e.apres} (${signe})`;
  if (e.parType.length === 0) return total;
  const detail = e.parType
    .map((t) => `${LIBELLE_TYPE[t.type]} : ${t.avant} → ${t.apres}`)
    .join(", ");
  return `${total} — ${detail}`;
}

// ─── Suggestions de correction (spec planning-violations-5, K12) ───────────────

/** Types pour lesquels le back calcule des suggestions (§2 ; les autres : §6). */
export const TYPES_AVEC_SUGGESTIONS: ViolationType[] = ["DELAI", "CHEVAUCHEMENT"];

/** Message de la spec §3 quand aucune correction simple n'existe. */
export const MESSAGE_SANS_SUGGESTION = "Pas de correction simple : ajuster à la main";

/**
 * Équipe dont on peut replacer les activités pour cette violation : celle de
 * la première activité de la violation, si le jour est connu. `null` sinon
 * (bouton « Replacer » masqué).
 */
export function equipeAReplacer(
  v: ViolationPlanning,
  s: SimulationResult,
): { ref: string; nom: string; jour: number } | null {
  if (v.jour == null) return null;
  const activite = v.elements.find((e) => e.kind === "activite");
  if (!activite || activite.kind !== "activite") return null;
  const ref = activite.equipeRef;
  const nom =
    (v.equipe?.ref === ref ? v.equipe.nom : null) ??
    s.equipes.find((e) => e.ref === ref)?.nom ??
    s.activites.find((a) => a.equipeRef === ref)?.equipeNom ??
    ref;
  return { ref, nom, jour: v.jour };
}
