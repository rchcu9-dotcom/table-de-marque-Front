import type { Match } from "../api/match";
import type { StructureTournoi } from "../api/tournoi";
import type { CleBadge } from "./structureTournoi";
import type { ElementPlanning } from "./planningItems";

/**
 * Timeline en direct (`/planning/live`) : matchs et créneaux d'activité regroupés par
 * heure de début (spec ux-planning-calendaire-et-timeline R4, Arch synthèse A5).
 */

export type CreneauTimeline = {
  /** ISO du début, clé du créneau. */
  debut: string;
  /** Étiquette de phase, présente seulement au changement de phase (R4). */
  phase: string | null;
  /** Matchs puis activités, chacun dans l'ordre de `fusionnerPlanning`. */
  elements: ElementPlanning[];
};

export type FiltresTimeline = {
  /** Code jour affiché ; null = tous les jours. */
  jour: string | null;
  /** Badges actifs ; null = aucun filtre de type. */
  badges: ReadonlySet<CleBadge> | null;
  /**
   * Équipe suivie : restreint les ACTIVITÉS à cette équipe. Les matchs restent tous
   * affichés (la timeline suit tout le tournoi ; mise en avant des matchs de l'équipe).
   */
  estEquipeSuivie: ((nom: string | null | undefined) => boolean) | null;
};

/** « brassage » → « Brassage » ; null si vide. */
function majusculeInitiale(v: string | null | undefined): string | null {
  const t = (v ?? "").trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : null;
}

/** Nom de phase d'un match : `phaseNom` (structure), sinon `phase` legacy en majuscule initiale. */
export function libellePhaseMatch(m: Match): string | null {
  return majusculeInitiale(m.phaseNom) ?? majusculeInitiale(m.phase);
}

/** Jour d'un élément : celui de la structure, sinon (sans structure) le `jour` du match. */
function jourElement(el: ElementPlanning): string | null {
  if (el.jour != null) return el.jour;
  return el.kind === "match" ? (el.match.jour ?? null) : null;
}

export function construireTimeline(
  _s: StructureTournoi | null | undefined,
  elements: ElementPlanning[],
  f: FiltresTimeline,
): CreneauTimeline[] {
  const parDebut = new Map<string, ElementPlanning[]>();
  for (const el of elements) {
    if (f.jour != null && jourElement(el) !== f.jour) continue;
    if (f.badges && !f.badges.has(el.cle)) continue;
    if (el.kind === "activite" && f.estEquipeSuivie && !f.estEquipeSuivie(el.creneau.equipeNom)) continue;
    // Clé normalisée : « 2027-05-29T07:00:00Z » et « …+00:00 » tombent dans le même créneau.
    const t = new Date(el.debut).getTime();
    if (Number.isNaN(t)) continue;
    const cle = new Date(t).toISOString();
    const liste = parDebut.get(cle) ?? [];
    liste.push(el);
    parDebut.set(cle, liste);
  }

  const out: CreneauTimeline[] = [];
  let dernierePhase: string | null = null;
  for (const [debut, liste] of [...parDebut.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    const ordonnes = [...liste.filter((e) => e.kind === "match"), ...liste.filter((e) => e.kind === "activite")];
    const premierMatch = ordonnes.find((e) => e.kind === "match");
    let phase: string | null = null;
    // Un créneau sans match n'affiche pas de phase et ne réinitialise pas la dernière affichée.
    if (premierMatch?.kind === "match") {
      const p = libellePhaseMatch(premierMatch.match);
      if (p && p !== dernierePhase) {
        phase = p;
        dernierePhase = p;
      }
    }
    out.push({ debut, phase, elements: ordonnes });
  }
  return out;
}
