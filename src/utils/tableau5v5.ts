import type { Match } from "../api/match";
import type {
  ClassementGroupe,
  FormuleGroupe,
  GroupeStructure,
  NatureGroupe,
  PhaseStructure,
  StructureTournoi,
} from "../api/tournoi";
import { jourDeDate, joursCompetition, libelleJour } from "./structureTournoi";
import { contexteListe, formatCreneau } from "./formatCreneau";

/**
 * Page Tournoi 5v5 pilotée par la formule sportive (spec tournoi-5v5-selon-
 * formule-sportive §3.4, Arch A7-A10). Fonctions pures : la page ne fait qu'afficher.
 */

export type CarteGroupe = {
  groupe: GroupeStructure;
  matchs: Match[];
  /** Libellé de nature (« Demi-finale »), vide si inconnue. */
  badge: string;
  libellePlaces: string | null;
  /**
   * Libellé horaire par id de match (spec ux-dates-heures-multi-jours, Arch D5) :
   * « Sam. 09:00 » si les matchs du groupe couvrent deux jours, « 09:00 » sinon.
   */
  horaires?: Record<string, string>;
};

function horairesDuGroupe(s: StructureTournoi, matchs: Match[]): Record<string, string> {
  const contexte = contexteListe(matchs.map((m) => m.date));
  return Object.fromEntries(matchs.map((m) => [m.id, formatCreneau(m.date, s, contexte)]));
}

export type SectionPhase = {
  phaseId: number;
  nom: string;
  ordre: number;
  /** Codes jour (« J2 ») où la phase a des matchs, dans l'ordre des jours. */
  jours: string[];
  titre: string;
  groupes: CarteGroupe[];
};

const NATURES_POULE: ReadonlySet<NatureGroupe> = new Set<NatureGroupe>(["POULE", "POULE_CLASSEMENT"]);

/** A8 : ordre de lecture d'un tableau à élimination. */
const RANG_NATURE: Record<NatureGroupe, number> = {
  POULE: 0,
  POULE_CLASSEMENT: 0,
  HUITIEME: 1,
  QUART: 2,
  TOUR_CLASSEMENT: 3,
  DEMI: 4,
  MATCH_CLASSEMENT: 5,
  PETITE_FINALE: 6,
  FINALE: 7,
};

export function estGroupePoule(g: GroupeStructure): boolean {
  if (g.nature) return NATURES_POULE.has(g.nature);
  return g.nbPlaces == null || g.nbPlaces !== 2;
}

const normaliser = (v?: string | null) => (v ?? "").trim().toLowerCase();

function groupesDuGraphe(s: StructureTournoi | null | undefined): Map<number, { groupe: GroupeStructure; phase: PhaseStructure }> {
  const out = new Map<number, { groupe: GroupeStructure; phase: PhaseStructure }>();
  for (const phase of s?.phases ?? []) {
    for (const groupe of phase.groupes) {
      if (groupe.id > 0) out.set(groupe.id, { groupe, phase });
    }
  }
  return out;
}

/** A7 : mode graphe si au moins un match 5v5 est rattaché à un groupe de la structure. */
export function estModeGraphe(s: StructureTournoi | null | undefined, matches: Match[] | null | undefined): boolean {
  if (!s || !matches?.length) return false;
  const groupes = groupesDuGraphe(s);
  if (groupes.size === 0) return false;
  return matches.some(
    (m) => m.competitionType !== "3v3" && m.competitionType !== "challenge" && m.groupeId != null && groupes.has(m.groupeId),
  );
}

export function libelleNature(nature: NatureGroupe | null | undefined, formule?: FormuleGroupe | null): string {
  switch (nature) {
    case "POULE":
      return formule === "RONDE_SUISSE" ? "Ronde suisse" : "Poule";
    case "POULE_CLASSEMENT":
      return formule === "RONDE_SUISSE" ? "Ronde suisse de classement" : "Poule de classement";
    case "FINALE":
      return "Finale";
    case "PETITE_FINALE":
      return "Petite finale";
    case "DEMI":
      return "Demi-finale";
    case "QUART":
      return "Quart de finale";
    case "HUITIEME":
      return "Huitième de finale";
    case "TOUR_CLASSEMENT":
      return "Tour de classement";
    case "MATCH_CLASSEMENT":
      return "Match de classement";
    default:
      return "";
  }
}

const ordinal = (n: number) => (n === 1 ? "1re" : `${n}e`);

/** « Places 5 à 8 », « Match pour la 5e place », null si inconnues (ou poule de brassage). */
export function libellePlaces(g: GroupeStructure): string | null {
  const min = g.placeMin ?? null;
  const max = g.placeMax ?? null;
  if (min == null || max == null) return null;
  if (g.nature === "POULE") return null;
  if (min === max) return `${ordinal(min)} place`;
  const matchTerminal = g.nature === "FINALE" || g.nature === "PETITE_FINALE" || g.nature === "MATCH_CLASSEMENT";
  if (matchTerminal && max === min + 1) return `Match pour la ${ordinal(min)} place`;
  return `Places ${min} à ${max}`;
}

function comparerGroupes(a: GroupeStructure, b: GroupeStructure): number {
  const pa = estGroupePoule(a) ? 0 : 1;
  const pb = estGroupePoule(b) ? 0 : 1;
  if (pa !== pb) return pa - pb;
  const ra = a.nature ? RANG_NATURE[a.nature] : 0;
  const rb = b.nature ? RANG_NATURE[b.nature] : 0;
  if (ra !== rb) return ra - rb;
  return a.ordre - b.ordre;
}

const parDate = (a: Match, b: Match) =>
  new Date(a.date).getTime() - new Date(b.date).getTime() || a.id.localeCompare(b.id, "fr", { numeric: true });

/**
 * Une section par phase ayant des matchs 5v5 rattachés, dans l'ordre `phase.ordre`
 * croissant = ordre chronologique (spec ux-page-tournoi-5v5-ergonomie R3, Arch A3 ;
 * remplace l'ordre « phase la plus avancée en premier » de l'ancienne A8).
 */
export function construireSections(s: StructureTournoi, matches5v5: Match[]): SectionPhase[] {
  const groupes = groupesDuGraphe(s);
  const matchsParGroupe = new Map<number, Match[]>();
  for (const m of matches5v5) {
    if (m.groupeId == null || !groupes.has(m.groupeId)) continue;
    if (m.competitionType === "3v3" || m.competitionType === "challenge") continue;
    const l = matchsParGroupe.get(m.groupeId) ?? [];
    l.push(m);
    matchsParGroupe.set(m.groupeId, l);
  }

  const ordreJour = new Map(s.jours.map((j, i) => [j.code, i]));
  const sections: SectionPhase[] = [];
  for (const phase of [...s.phases].sort((a, b) => a.ordre - b.ordre)) {
    const cartes: CarteGroupe[] = [...phase.groupes]
      .filter((g) => matchsParGroupe.has(g.id))
      .sort(comparerGroupes)
      .map((g) => {
        const matchs = [...matchsParGroupe.get(g.id)!].sort(parDate);
        return {
          groupe: g,
          matchs,
          badge: libelleNature(g.nature, g.formule),
          libellePlaces: libellePlaces(g),
          horaires: horairesDuGroupe(s, matchs),
        };
      });
    if (cartes.length === 0) continue;

    const jours = new Set<string>();
    for (const c of cartes) {
      for (const m of c.matchs) {
        const code = jourDeDate(s, m.date);
        if (code) jours.add(code);
      }
    }
    if (jours.size === 0) phase.jours.forEach((j) => jours.add(j));
    const joursOrdonnes = [...jours].sort((a, b) => (ordreJour.get(a) ?? 99) - (ordreJour.get(b) ?? 99));
    const libelles = joursOrdonnes.map((c) => libelleJour(s, c));
    sections.push({
      phaseId: phase.id,
      nom: phase.nom,
      ordre: phase.ordre,
      jours: joursOrdonnes,
      titre: libelles.length ? `${phase.nom} — ${libelles.join(" · ")}` : phase.nom,
      groupes: cartes,
    });
  }
  return sections;
}

/** A10 : le groupe contient-il l'équipe (matchs ou classement) ? */
export function groupeContientEquipe(
  carte: CarteGroupe,
  equipe: string,
  classement: ClassementGroupe | undefined,
): boolean {
  const cle = normaliser(equipe);
  if (!cle) return true;
  if (carte.matchs.some((m) => normaliser(m.teamA) === cle || normaliser(m.teamB) === cle)) return true;
  return !!classement?.equipes.some((e) => normaliser(e.nom) === cle);
}

/** A9/A10 : filtre de phase (null = toutes) et équipe suivie ; une section vide disparaît. */
export function filtrerSections(
  sections: SectionPhase[],
  f: { phaseId: number | null; equipe: string | null; classements: ClassementGroupe[] },
): SectionPhase[] {
  const classementParGroupe = new Map(f.classements.map((c) => [c.groupeId, c]));
  return sections
    .filter((s) => f.phaseId == null || s.phaseId === f.phaseId)
    .map((s) => ({
      ...s,
      groupes: f.equipe
        ? s.groupes.filter((c) => groupeContientEquipe(c, f.equipe!, classementParGroupe.get(c.groupe.id)))
        : s.groupes,
    }))
    .filter((s) => s.groupes.length > 0);
}

/** A9 : phase du match focus du momentum, sinon null (« Toutes »). */
export function phaseInitiale(sections: SectionPhase[], focus: Match | null | undefined): number | null {
  if (!focus?.groupeId) return null;
  const section = sections.find((s) => s.groupes.some((c) => c.groupe.id === focus.groupeId));
  return section?.phaseId ?? null;
}

/** A9 : première section affichée (ordre de la page) qui contient ce jour. */
export function sectionDuJour(sections: SectionPhase[], codeJour: string): number | null {
  return sections.find((s) => s.jours.includes(codeJour))?.phaseId ?? null;
}

/**
 * Filtre jour (spec ux-page-tournoi-5v5-ergonomie R2, Arch A2) : ne garde que les
 * matchs du jour dans chaque carte (horaires recalculés), retire cartes et sections
 * vides. Titre « Brassage — Samedi », suivi de « · suite dimanche » si la phase
 * a encore des matchs un jour suivant. `null` = pas de filtre.
 */
export function filtrerParJour(s: StructureTournoi, sections: SectionPhase[], codeJour: string | null): SectionPhase[] {
  if (codeJour == null) return sections;
  const ordreJour = new Map(s.jours.map((j, i) => [j.code, i]));
  const rang = (code: string) => ordreJour.get(code) ?? 99;
  const out: SectionPhase[] = [];
  for (const section of sections) {
    const groupes: CarteGroupe[] = [];
    for (const carte of section.groupes) {
      const matchs = carte.matchs.filter((m) => jourDeDate(s, m.date) === codeJour);
      if (matchs.length === 0) continue;
      groupes.push({ ...carte, matchs, horaires: horairesDuGroupe(s, matchs) });
    }
    if (groupes.length === 0) continue;
    const suivant = section.jours
      .filter((j) => rang(j) > rang(codeJour))
      .sort((a, b) => rang(a) - rang(b))[0];
    const suite = suivant ? ` · suite ${libelleJour(s, suivant).toLowerCase()}` : "";
    out.push({
      ...section,
      jours: [codeJour],
      titre: `${section.nom} — ${libelleJour(s, codeJour)}${suite}`,
      groupes,
    });
  }
  return out;
}

/**
 * Jour sélectionné à l'ouverture (Arch A2) : jour du match focus, sinon aujourd'hui
 * s'il fait partie des jours 5v5, sinon le dernier jour si tous les matchs sont
 * terminés, sinon le premier. null si l'édition n'a aucun jour 5v5.
 * (Nommée `jourInitial5v5` pour ne pas masquer `jourParDefaut` de structureTournoi.)
 */
export function jourInitial5v5(
  s: StructureTournoi,
  sections: SectionPhase[],
  focus: Match | null | undefined,
  maintenant: Date = new Date(),
): string | null {
  const jours = s.jours.map((j) => j.code).filter((c) => joursCompetition(s, "5v5").includes(c));
  if (jours.length === 0) return null;
  const duFocus = jourDuMatch(s, focus);
  if (duFocus && jours.includes(duFocus)) return duFocus;
  const aujourdhui = jourDeDate(s, maintenant.toISOString());
  if (aujourdhui && jours.includes(aujourdhui)) return aujourdhui;
  const matchs = sections.flatMap((sec) => sec.groupes.flatMap((c) => c.matchs));
  if (matchs.length > 0 && matchs.every((m) => m.status === "finished")) return jours[jours.length - 1];
  return jours[0];
}

/** Jour (code) d'un match d'après la structure. */
export function jourDuMatch(s: StructureTournoi | null | undefined, m: Match | null | undefined): string | null {
  if (!s || !m) return null;
  return jourDeDate(s, m.date);
}
