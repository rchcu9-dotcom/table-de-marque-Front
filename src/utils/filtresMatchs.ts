import type { Match } from "../api/match";
import type { StructureTournoi } from "../api/tournoi";
import { formatCreneau } from "./formatCreneau";
import {
  estLibellePlaceholder,
  groupeDuMatch,
  libelleEquipe,
  libelleGroupe,
  libelleGroupeDuMatch,
  libelleStatut,
} from "./libelles";
import { preparerRecherche } from "./recherche";
import { jourDeDate } from "./structureTournoi";

/**
 * Filtres de la liste des matchs (spec ux-liste-matchs-mobile, R2/R3, Arch D4-D6).
 * Logique pure : la page lit l'état dans l'URL (`useFiltresMatchs`) et l'applique ici.
 */
export type FiltresMatchs = {
  /** Recherche libre (préparée par `preparerRecherche`). */
  q: string;
  /** Code jour (« J2 ») ou null = tous. */
  jour: string | null;
  /** `groupe:{id}` | `phase:{id}` | `poule:{libellé en minuscules}` (legacy) | null = tous. */
  groupe: string | null;
  /** Nom d'équipe en minuscules ou null = toutes. */
  equipe: string | null;
};

export const FILTRES_VIDES: FiltresMatchs = { q: "", jour: null, groupe: null, equipe: null };

export type OptionFiltre = { valeur: string; libelle: string };
/** `libelle` null = liste plate (legacy, sans `<optgroup>`). */
export type GroupeOptions = { libelle: string | null; options: OptionFiltre[] };

const collator = new Intl.Collator("fr", { sensitivity: "base", numeric: true });

const libellePoule = (m: Pick<Match, "pouleName" | "pouleCode">) =>
  (m.pouleName || m.pouleCode || "").trim();

/** Jours de la structure, dans leur ordre (« Samedi », « Dimanche »). Sans structure : aucun. */
export function optionsJours(s: StructureTournoi | null | undefined): OptionFiltre[] {
  return (s?.jours ?? []).map((j) => ({ valeur: j.code, libelle: j.libelle }));
}

/**
 * Phases et groupes ayant au moins un match, par phase (`<optgroup>`). Une phase à
 * plusieurs groupes propose aussi « Toute la phase {nom} ». Si aucun match n'est
 * rattaché à un groupe de la structure (legacy), liste plate des poules.
 */
export function optionsGroupes(s: StructureTournoi | null | undefined, matches: Match[]): GroupeOptions[] {
  const groupesAvecMatch = new Set<number>();
  for (const m of matches) {
    const g = groupeDuMatch(s, m);
    if (g) groupesAvecMatch.add(g.id);
  }

  if (groupesAvecMatch.size === 0) {
    const poules = new Set<string>();
    for (const m of matches) {
      const label = libellePoule(m);
      if (label) poules.add(label);
    }
    if (poules.size === 0) return [];
    return [
      {
        libelle: null,
        options: Array.from(poules)
          .sort(collator.compare)
          .map((p) => ({ valeur: `poule:${p.toLowerCase()}`, libelle: p })),
      },
    ];
  }

  const out: GroupeOptions[] = [];
  const phases = [...(s?.phases ?? [])].sort((a, b) => a.ordre - b.ordre);
  for (const phase of phases) {
    const groupes = phase.groupes
      .filter((g) => groupesAvecMatch.has(g.id))
      .sort((a, b) => a.ordre - b.ordre);
    if (groupes.length === 0) continue;
    const options: OptionFiltre[] = [];
    if (groupes.length > 1) {
      options.push({ valeur: `phase:${phase.id}`, libelle: `Toute la phase ${phase.nom}` });
    }
    for (const g of groupes) options.push({ valeur: `groupe:${g.id}`, libelle: libelleGroupe(g) });
    out.push({ libelle: phase.nom, options });
  }
  return out;
}

/** Équipes réelles (les « 1er Poule A », « Vainqueur Demi 1 »… n'en sont pas), triées. */
export function optionsEquipes(matches: Match[]): OptionFiltre[] {
  const set = new Set<string>();
  for (const m of matches) {
    if (m.teamA && !estLibellePlaceholder(m.teamA)) set.add(m.teamA);
    if (m.teamB && !estLibellePlaceholder(m.teamB)) set.add(m.teamB);
  }
  return Array.from(set)
    .sort(collator.compare)
    .map((nom) => ({ valeur: nom.toLowerCase(), libelle: nom }));
}

function correspondGroupe(s: StructureTournoi | null | undefined, m: Match, valeur: string): boolean {
  const sep = valeur.indexOf(":");
  const type = sep === -1 ? "" : valeur.slice(0, sep);
  const cle = sep === -1 ? valeur : valeur.slice(sep + 1);
  if (type === "groupe") return m.groupeId != null && String(m.groupeId) === cle;
  if (type === "phase") {
    if (m.phaseId != null && String(m.phaseId) === cle) return true;
    if (m.groupeId == null) return false;
    const phase = s?.phases?.find((p) => String(p.id) === cle);
    return !!phase?.groupes.some((g) => g.id === m.groupeId);
  }
  // `poule:` (legacy) ou valeur nue.
  return libellePoule(m).toLowerCase() === cle;
}

export function filtrerMatchs(
  matches: Match[],
  s: StructureTournoi | null | undefined,
  f: FiltresMatchs,
): Match[] {
  const correspond = preparerRecherche(f.q);
  const equipe = f.equipe?.toLowerCase() ?? null;
  return matches.filter((m) => {
    if (f.jour && jourDeDate(s, m.date) !== f.jour) return false;
    if (f.groupe && !correspondGroupe(s, m, f.groupe)) return false;
    if (equipe && m.teamA.toLowerCase() !== equipe && m.teamB.toLowerCase() !== equipe) return false;
    if (!correspond) return true;
    return correspond([
      m.teamA,
      m.teamB,
      libelleEquipe(m.teamA),
      libelleEquipe(m.teamB),
      `${m.teamA} ${m.teamB}`,
      m.id,
      m.status,
      libelleStatut(m.status),
      libelleGroupeDuMatch(s, m),
      formatCreneau(m.date, s, "entete"),
    ]);
  });
}

export function filtresActifs(f: FiltresMatchs): boolean {
  return f.q.trim() !== "" || !!f.jour || !!f.groupe || !!f.equipe;
}
