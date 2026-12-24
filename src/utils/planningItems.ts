import type { Match } from "../api/match";
import type { CreneauActivitePublic, StructureTournoi } from "../api/tournoi";
import { jourDeDate, type CleBadge } from "./structureTournoi";
import type { ValeurCherchable } from "./recherche";
import { libelleEquipe } from "./libelles";

/**
 * Liste unifiée du planning : matchs et créneaux d'activité, fusionnés et
 * triés par heure (spec dans-le-planning-on-ne-voit-pas-les-challenges-ni-les-repas-, §2.3).
 */

export type ElementPlanningMatch = {
  kind: "match";
  id: string;
  debut: string;
  cle: CleBadge;
  jour: string | null;
  match: Match;
};

export type ElementPlanningActivite = {
  kind: "activite";
  id: string;
  debut: string;
  fin: string;
  cle: CleBadge;
  jour: string;
  creneau: CreneauActivitePublic;
};

export type ElementPlanning = ElementPlanningMatch | ElementPlanningActivite;

/**
 * Mention d'un créneau d'activité dont l'horaire dépend encore du classement
 * (spec planning-repas-j2-conflits-phases-finales, R2).
 */
export const MENTION_HORAIRE_INCERTAIN = "Horaire susceptible de changer selon le classement";

/**
 * D7 : les pseudo-matchs « challenge » de GET /matches sont ignorés, le
 * challenge est une activité comme les autres. Tri par début, puis id.
 */
export function fusionnerPlanning(
  s: StructureTournoi | null | undefined,
  matches: Match[],
  creneaux: CreneauActivitePublic[],
): ElementPlanning[] {
  const out: ElementPlanning[] = [];
  for (const m of matches) {
    if (m.competitionType === "challenge") continue;
    const type = m.competitionType === "3v3" ? "3v3" : "5v5";
    out.push({
      kind: "match",
      id: `match-${m.id}`,
      debut: m.date,
      cle: `match:${type}`,
      jour: jourDeDate(s, m.date),
      match: m,
    });
  }
  for (const c of creneaux) {
    out.push({
      kind: "activite",
      id: `activite-${c.id}`,
      debut: c.debut,
      fin: c.fin,
      cle: `activite:${c.activiteId}`,
      jour: c.jour,
      creneau: c,
    });
  }
  return out.sort((a, b) => {
    const d = new Date(a.debut).getTime() - new Date(b.debut).getTime();
    if (d !== 0) return d;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

export type FiltresPlanning = {
  /** Badges actifs ; un ensemble vide masque tout, `null` = aucun filtre de type. */
  badges: ReadonlySet<CleBadge> | null;
  /** Codes jour actifs ; vide = aucun filtre de jour. */
  jours: Set<string>;
  /** Équipe suivie : vrai si un nom d'équipe est celui de l'équipe suivie ; null = pas d'équipe suivie. */
  estEquipeSuivie: ((nom: string | null | undefined) => boolean) | null;
  /** Recherche texte préparée par `preparerRecherche` ; null = pas de recherche. */
  correspond: ((valeurs: readonly ValeurCherchable[]) => boolean) | null;
};

function valeursCherchables(el: ElementPlanning): ValeurCherchable[] {
  if (el.kind === "activite") {
    const { activiteLabel, equipeNom } = el.creneau;
    // Libellé affiché (placeholder nettoyé, R1) en plus du libellé brut, comme pour /matches.
    return [activiteLabel, equipeNom, libelleEquipe(equipeNom)];
  }
  const m = el.match;
  return [m.teamA, m.teamB, m.pouleName, m.pouleCode, m.competitionType, m.surface];
}

export function filtrerPlanning(el: ElementPlanning[], f: FiltresPlanning): ElementPlanning[] {
  return el.filter((e) => {
    if (f.badges && !f.badges.has(e.cle)) return false;
    if (f.jours.size > 0 && (e.jour == null || !f.jours.has(e.jour))) return false;
    if (f.estEquipeSuivie) {
      const noms = e.kind === "match" ? [e.match.teamA, e.match.teamB] : [e.creneau.equipeNom];
      if (!noms.some((n) => f.estEquipeSuivie!(n))) return false;
    }
    if (f.correspond && !f.correspond(valeursCherchables(e))) return false;
    return true;
  });
}

const HEURE = new Intl.DateTimeFormat("fr-FR", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Paris",
});

/** « 12:00–12:45 » (heure de Paris) d'un créneau d'activité. */
export function plageHoraire(debut: string, fin: string): string {
  return `${HEURE.format(new Date(debut))}–${HEURE.format(new Date(fin))}`;
}
