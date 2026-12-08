import type { Match } from "../api/match";
import type { ChallengeAttempt } from "../api/challenge";
import type { Partenaire } from "../api/partenaire";
import type {
  ClassementGroupe,
  CreneauActivitePublic,
  GroupeStructure,
  NatureGroupe,
  PhaseStructure,
  StructureTournoi,
} from "../api/tournoi";
import { fusionnerPlanning, type ElementPlanning } from "./planningItems";
import { jourDeDate, libelleJour } from "./structureTournoi";
import { formatCreneau } from "./formatCreneau";
import { estGroupePoule, libelleNature, libellePlaces } from "./tableau5v5";
import { getNamingPartnerForCode } from "./namingPartners";

/**
 * Fiche équipe pilotée par la formule sportive (spec ux-fiche-equipe-selon-formule, Arch D2-D5).
 * Fonctions pures : la page ne fait qu'afficher.
 */

const normaliser = (v?: string | null) =>
  (v ?? "").trim().toLowerCase().replace(/\s+/g, " ");

const memeEquipe = (a?: string | null, b?: string | null) => {
  const na = normaliser(a);
  return na !== "" && na === normaliser(b);
};

const estMatch5v5 = (m: Match) => m.competitionType !== "3v3" && m.competitionType !== "challenge";

const parDate = (a: Match, b: Match) =>
  new Date(a.date).getTime() - new Date(b.date).getTime() || a.id.localeCompare(b.id, "fr", { numeric: true });

const ordinal = (n: number) => (n === 1 ? "1er" : `${n}e`);

// ─── Types ──────────────────────────────────────────────────────────────────

export type EtapeParcours = {
  rangMin: number;
  rangMax: number;
  /** Rangs menant à cette destination, triés. */
  rangs: number[];
  /** « 1er–2e », « 3e », « 1er, 4e ». */
  libelleRangs: string;
  /** « Demi-finale », « Match pour la 5e place ». */
  destination: string;
  groupeIds: number[];
  /** « Dim. 11:02 » (Paris), triés. */
  horaires: string[];
  /** Le rang actuel de l'équipe mène à cette destination. */
  rangCourant: boolean;
};

export type GroupeEquipe = {
  groupe: GroupeStructure;
  phase: PhaseStructure;
  /** « Brassage · Poule A (Weasport) — samedi et dimanche ». */
  titre: string;
  poule: boolean;
  /** Libellé de nature (« Demi-finale »), vide si inconnue. */
  badge: string;
  libellePlaces: string | null;
  /** Matchs du groupe joués par l'équipe, triés. */
  matchsEquipe: Match[];
  classement: ClassementGroupe | undefined;
  /** Rang actuel de l'équipe dans le classement du groupe, null si inconnu. */
  rangActuel: number | null;
  /** [] si groupe non poule ou suites déjà résolues. */
  parcours: EtapeParcours[];
};

// ─── Graphe ─────────────────────────────────────────────────────────────────

function groupesDuGraphe(s: StructureTournoi): Map<number, { groupe: GroupeStructure; phase: PhaseStructure }> {
  const out = new Map<number, { groupe: GroupeStructure; phase: PhaseStructure }>();
  for (const phase of s.phases ?? []) {
    for (const groupe of phase.groupes) {
      if (groupe.id > 0) out.set(groupe.id, { groupe, phase });
    }
  }
  return out;
}

const sansPrefixeGroupe = (v: string) => normaliser(v).replace(/^groupe\s+/, "");

/**
 * Libellé d'attente « 1er Groupe Poule A » (graphe) ou « 1er Poule A » (legacy) → rang + nom
 * du groupe source. null pour une équipe réelle ou un « Vainqueur/Perdant Groupe … ».
 */
export function parserLibelleRang(libelle: string): { rang: number; groupe: string } | null {
  const m = /^(\d+)\s*(?:er|re|e|ème|eme)\s+(.+)$/i.exec((libelle ?? "").trim());
  if (!m) return null;
  const rang = Number(m[1]);
  const groupe = m[2].trim().replace(/^groupe\s+/i, "").trim();
  if (!Number.isFinite(rang) || rang < 1 || !groupe) return null;
  return { rang, groupe };
}

function joindre(libelles: string[]): string {
  if (libelles.length <= 1) return libelles[0] ?? "";
  return `${libelles.slice(0, -1).join(", ")} et ${libelles[libelles.length - 1]}`;
}

function codesJoursOrdonnes(s: StructureTournoi, codes: Iterable<string>): string[] {
  const ordre = new Map(s.jours.map((j, i) => [j.code, i]));
  return [...new Set(codes)].sort((a, b) => (ordre.get(a) ?? 99) - (ordre.get(b) ?? 99));
}

/** « samedi et dimanche » : jours (structure) des matchs du groupe, en minuscules. */
export function joursDuGroupe(s: StructureTournoi, matchs: Match[]): string {
  const codes: string[] = [];
  for (const m of matchs) {
    const code = jourDeDate(s, m.date);
    if (code) codes.push(code);
  }
  return joindre(codesJoursOrdonnes(s, codes).map((c) => libelleJour(s, c).toLowerCase()));
}

/** « Brassage · Poule A (Weasport) — samedi et dimanche ». */
export function titreGroupe(
  phase: PhaseStructure,
  groupe: GroupeStructure,
  jours: string,
  partenaires: Partenaire[],
): string {
  const partenaire = groupe.code ? getNamingPartnerForCode(groupe.code, partenaires) : null;
  const base = `${phase.nom} · ${groupe.nom}${partenaire ? ` (${partenaire.nom})` : ""}`;
  return jours ? `${base} — ${jours}` : base;
}

const NATURES_TABLEAU: ReadonlySet<NatureGroupe> = new Set<NatureGroupe>([
  "HUITIEME",
  "QUART",
  "DEMI",
  "PETITE_FINALE",
  "FINALE",
]);

function destinationDe(g: GroupeStructure): string {
  if (g.nature && NATURES_TABLEAU.has(g.nature)) return libelleNature(g.nature, g.formule);
  return libellePlaces(g) ?? (libelleNature(g.nature, g.formule) || g.nom);
}

function libelleDesRangs(rangs: number[]): string {
  const morceaux: string[] = [];
  let debut = rangs[0];
  let prec = rangs[0];
  const pousser = () => morceaux.push(debut === prec ? ordinal(debut) : `${ordinal(debut)}–${ordinal(prec)}`);
  for (const r of rangs.slice(1)) {
    if (r === prec + 1) {
      prec = r;
      continue;
    }
    pousser();
    debut = r;
    prec = r;
  }
  pousser();
  return morceaux.join(", ");
}

/**
 * D3 : premier pas du parcours depuis un groupe de poule, déduit des libellés d'attente
 * des matchs des autres groupes. [] dès que ces matchs ont leurs équipes réelles.
 */
export function parcoursDepuisGroupe(
  s: StructureTournoi,
  source: GroupeStructure,
  matches5v5: Match[],
  rangActuel: number | null,
): EtapeParcours[] {
  const graphe = groupesDuGraphe(s);
  const nomSource = sansPrefixeGroupe(source.nom);
  type Acc = { rangs: Set<number>; groupeIds: Set<number>; dates: Set<string> };
  const parDestination = new Map<string, Acc>();

  for (const m of matches5v5) {
    if (!estMatch5v5(m) || m.groupeId == null || m.groupeId === source.id) continue;
    const cible = graphe.get(m.groupeId)?.groupe;
    if (!cible) continue;
    for (const cote of [m.teamA, m.teamB]) {
      const p = parserLibelleRang(cote);
      if (!p || sansPrefixeGroupe(p.groupe) !== nomSource) continue;
      const destination = destinationDe(cible);
      const acc = parDestination.get(destination) ?? { rangs: new Set(), groupeIds: new Set(), dates: new Set() };
      acc.rangs.add(p.rang);
      acc.groupeIds.add(cible.id);
      acc.dates.add(m.date);
      parDestination.set(destination, acc);
    }
  }

  return [...parDestination.entries()]
    .map(([destination, acc]): EtapeParcours => {
      const rangs = [...acc.rangs].sort((a, b) => a - b);
      const dates = [...acc.dates].sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
      return {
        rangMin: rangs[0],
        rangMax: rangs[rangs.length - 1],
        rangs,
        libelleRangs: libelleDesRangs(rangs),
        destination,
        groupeIds: [...acc.groupeIds],
        horaires: [...new Set(dates.map((d) => formatCreneau(d, s, "multi-jours")))],
        rangCourant: rangActuel != null && acc.rangs.has(rangActuel),
      };
    })
    .sort((a, b) => a.rangMin - b.rangMin);
}

/**
 * D2 : groupes du graphe où l'équipe figure (matchs ou classement), avec titre, classement
 * et parcours. Ordre : phases commencées (ordre décroissant), puis phases à venir (ordre croissant).
 */
export function groupesDeLEquipe(
  s: StructureTournoi,
  matches5v5: Match[],
  classements: ClassementGroupe[],
  equipe: string,
  partenaires: Partenaire[],
): GroupeEquipe[] {
  const graphe = groupesDuGraphe(s);
  const matchs = matches5v5.filter(estMatch5v5);
  const matchsParGroupe = new Map<number, Match[]>();
  for (const m of matchs) {
    if (m.groupeId == null || !graphe.has(m.groupeId)) continue;
    const l = matchsParGroupe.get(m.groupeId) ?? [];
    l.push(m);
    matchsParGroupe.set(m.groupeId, l);
  }
  const classementParGroupe = new Map(classements.map((c) => [c.groupeId, c]));

  const phaseCommencee = new Map<number, boolean>();
  for (const { groupe, phase } of graphe.values()) {
    const commence = (matchsParGroupe.get(groupe.id) ?? []).some(
      (m) => m.status === "ongoing" || m.status === "finished",
    );
    phaseCommencee.set(phase.id, (phaseCommencee.get(phase.id) ?? false) || commence);
  }

  const out: GroupeEquipe[] = [];
  for (const { groupe, phase } of graphe.values()) {
    const matchsGroupe = [...(matchsParGroupe.get(groupe.id) ?? [])].sort(parDate);
    const classement = classementParGroupe.get(groupe.id);
    const matchsEquipe = matchsGroupe.filter((m) => memeEquipe(m.teamA, equipe) || memeEquipe(m.teamB, equipe));
    const ligne = classement?.equipes.find((e) => memeEquipe(e.nom, equipe));
    if (matchsEquipe.length === 0 && !ligne) continue;

    const poule = estGroupePoule(groupe);
    const rangActuel = ligne && !ligne.enAttente ? ligne.rang : null;
    const jours = matchsGroupe.length
      ? joursDuGroupe(s, matchsGroupe)
      : joindre(codesJoursOrdonnes(s, phase.jours).map((c) => libelleJour(s, c).toLowerCase()));
    out.push({
      groupe,
      phase,
      titre: titreGroupe(phase, groupe, jours, partenaires),
      poule,
      badge: libelleNature(groupe.nature, groupe.formule),
      libellePlaces: libellePlaces(groupe),
      matchsEquipe,
      classement,
      rangActuel,
      parcours: poule ? parcoursDepuisGroupe(s, groupe, matchs, rangActuel) : [],
    });
  }

  return out.sort((a, b) => {
    const ca = phaseCommencee.get(a.phase.id) ? 0 : 1;
    const cb = phaseCommencee.get(b.phase.id) ? 0 : 1;
    if (ca !== cb) return ca - cb;
    if (a.phase.id !== b.phase.id) {
      return ca === 0 ? b.phase.ordre - a.phase.ordre : a.phase.ordre - b.phase.ordre;
    }
    return a.groupe.ordre - b.groupe.ordre;
  });
}

// ─── Fil « Prochains matchs et activités » (D4) ─────────────────────────────

/**
 * Matchs à venir de l'équipe et créneaux d'activité non terminés, fusionnés et triés
 * (les pseudo-matchs challenge sont écartés par `fusionnerPlanning`).
 */
export function filProchains(
  s: StructureTournoi | null | undefined,
  matchsEquipe: Match[],
  creneauxEquipe: CreneauActivitePublic[],
  maintenant: Date,
  limite = 12,
): ElementPlanning[] {
  const t = maintenant.getTime();
  return fusionnerPlanning(
    s,
    matchsEquipe.filter((m) => m.status === "planned"),
    creneauxEquipe.filter((c) => new Date(c.fin).getTime() > t),
  ).slice(0, limite);
}

// ─── Challenge réel (D5) ────────────────────────────────────────────────────

export type JoueurClasse = {
  name: string;
  numero?: number | null;
  poste?: string | null;
  resultLabel: string;
};

export type MeilleursChallenge = {
  vitesse: JoueurClasse[];
  tir: JoueurClasse[];
  agilite: JoueurClasse[];
  gardienVitesse: JoueurClasse[];
  gardienAtelier: JoueurClasse[];
};

const ATELIER_GARDIEN_VITESSE = "atelier-gardien-vitesse";
const PENALITE_AGILITE_MS = 3000;
const NB_MEILLEURS = 2;

const secondes = (ms: number) => `${(ms / 1000).toFixed(2)} s`;

/** Meilleurs résultats réels de l'équipe sur les ateliers J1 ; aucun résultat calculé ni simulé. */
export function meilleursChallenge(
  jour1: ChallengeAttempt[],
  joueurs: Array<{ id?: string | number | null; numero?: number | null; poste?: string | null }>,
): MeilleursChallenge {
  const fiche = (a: ChallengeAttempt, resultLabel: string): JoueurClasse => {
    const j = joueurs.find((p) => p.id != null && String(p.id) === String(a.joueurId));
    return { name: a.joueurName, numero: j?.numero ?? null, poste: j?.poste ?? null, resultLabel };
  };

  const vitesse = jour1
    .filter((a) => a.atelierId !== ATELIER_GARDIEN_VITESSE && a.metrics.type === "vitesse" && a.metrics.tempsMs > 0)
    .map((a) => ({ a, v: (a.metrics as { tempsMs: number }).tempsMs }))
    .sort((x, y) => x.v - y.v)
    .slice(0, NB_MEILLEURS)
    .map(({ a, v }) => fiche(a, secondes(v)));

  const tir = jour1
    .filter((a) => a.metrics.type === "tir" && a.metrics.tirs.length > 0)
    .map((a) => ({ a, v: (a.metrics as { totalPoints: number }).totalPoints }))
    .sort((x, y) => y.v - x.v)
    .slice(0, NB_MEILLEURS)
    .map(({ a, v }) => fiche(a, `${v} pts`));

  const agilite = jour1
    .filter((a) => a.metrics.type === "glisse_crosse" && a.metrics.tempsMs > 0)
    .map((a) => {
      const m = a.metrics as { tempsMs: number; penalites: number };
      return { a, v: m.tempsMs + m.penalites * PENALITE_AGILITE_MS };
    })
    .sort((x, y) => x.v - y.v)
    .slice(0, NB_MEILLEURS)
    .map(({ a, v }) => fiche(a, secondes(v)));

  // Gardiens : logique antérieure de la fiche, déplacée telle quelle (tous les gardiens, tri par temps).
  const gardienAtelier = jour1
    .filter((a) => a.atelierType === "gardien_arret" && a.metrics.type === "gardien_arret")
    .map((a) => ({ a, v: (a.metrics as { tempsMs: number }).tempsMs }))
    .sort((x, y) => x.v - y.v)
    .map(({ a, v }) => ({ name: a.joueurName, resultLabel: secondes(v) }));

  const gardienVitesse = jour1
    .filter((a) => a.atelierId === ATELIER_GARDIEN_VITESSE && a.metrics.type === "vitesse")
    .map((a) => ({ a, v: (a.metrics as { tempsMs: number }).tempsMs }))
    .sort((x, y) => x.v - y.v)
    .map(({ a, v }) => ({ name: a.joueurName, resultLabel: secondes(v) }));

  return { vitesse, tir, agilite, gardienVitesse, gardienAtelier };
}

export function aDesResultatsChallenge(m: MeilleursChallenge): boolean {
  return Object.values(m).some((l) => l.length > 0);
}
