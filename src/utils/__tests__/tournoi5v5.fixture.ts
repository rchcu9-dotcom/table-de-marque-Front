import type { Match } from "../../api/match";
import type {
  ClassementGroupe,
  GroupeStructure,
  JourStructure,
  LigneClassementGroupe,
  PhaseStructure,
  StructureTournoi,
} from "../../api/tournoi";

/**
 * Fixtures partagées — spec tournoi-5v5-selon-formule-sportive.
 * - `structure2026Legacy()` : édition 2026, phases legacy (ids négatifs, natures null), aucun rattachement.
 * - `structureGraphe()` : CA1 — 4 poules de 3 → demis → finale + petite finale + match de classement.
 */

export function jour(code: string, numero: number, date: string, libelle: string): JourStructure {
  return { code, numero, date, libelle, heureDebut: "08:00", heureFin: "20:00", typeJournee: "5V5" };
}

export function groupe(partial: Partial<GroupeStructure> & Pick<GroupeStructure, "id" | "nom">): GroupeStructure {
  return {
    ordre: 1,
    code: null,
    nature: null,
    formule: null,
    nbPlaces: null,
    placeMin: null,
    placeMax: null,
    ...partial,
  };
}

export function phase(partial: Partial<PhaseStructure> & Pick<PhaseStructure, "id" | "nom" | "ordre">): PhaseStructure {
  return { jours: [], groupes: [], ...partial };
}

export function structure(partial: Partial<StructureTournoi> = {}): StructureTournoi {
  return {
    editionId: 27,
    planningPublie: true,
    challenge: false,
    jours: [],
    competitions: [],
    activites: [],
    phases: [],
    ...partial,
  };
}

export function structure2026Legacy(): StructureTournoi {
  const jours = [
    jour("J1", 1, "2026-05-23", "Samedi"),
    jour("J2", 2, "2026-05-24", "Dimanche"),
    jour("J3", 3, "2026-05-25", "Lundi"),
  ];
  return structure({
    editionId: 26,
    jours,
    competitions: [{ type: "5v5", dureeMatchMin: 20, dureeMatchFinaleMin: 25, jours: ["J1", "J2", "J3"] }],
    phases: [
      phase({
        id: -1,
        nom: "Brassage",
        ordre: 1,
        jours: ["J1"],
        groupes: ["A", "B", "C", "D"].map((c, i) => groupe({ id: -(10 + i), nom: `Poule ${c}`, ordre: i + 1, code: c })),
      }),
      phase({ id: -2, nom: "Qualification", ordre: 2, jours: ["J2"] }),
      phase({ id: -3, nom: "Finales", ordre: 3, jours: ["J3"] }),
    ],
  });
}

/** Ids de groupes du graphe CA1. */
export const G = {
  POULE_1: 11,
  POULE_2: 12,
  POULE_3: 13,
  POULE_4: 14,
  DEMI_1: 21,
  DEMI_2: 22,
  FINALE: 23,
  PETITE_FINALE: 24,
  MATCH_5: 25,
} as const;

export const PHASE_POULES = 1;
export const PHASE_FINALES = 2;

export function structureGraphe(options: { jours4?: boolean } = {}): StructureTournoi {
  const jours = [jour("J1", 1, "2027-05-15", "Samedi"), jour("J2", 2, "2027-05-16", "Dimanche")];
  if (options.jours4) {
    jours.push(jour("J3", 3, "2027-05-17", "Lundi"), jour("J4", 4, "2027-05-18", "Mardi"));
  }
  const codes = jours.map((j) => j.code);
  return structure({
    jours,
    competitions: [{ type: "5v5", dureeMatchMin: 20, dureeMatchFinaleMin: 25, jours: codes }],
    phases: [
      phase({
        id: PHASE_POULES,
        nom: "Phase de poules",
        ordre: 1,
        jours: ["J1"],
        groupes: [G.POULE_1, G.POULE_2, G.POULE_3, G.POULE_4].map((id, i) =>
          groupe({
            id,
            nom: `Groupe ${i + 1}`,
            ordre: i + 1,
            code: "ABCD"[i],
            nature: "POULE",
            formule: "CHAMPIONNAT",
            nbPlaces: 3,
            placeMin: 1,
            placeMax: 12,
          }),
        ),
      }),
      phase({
        id: PHASE_FINALES,
        nom: "Tableau final",
        ordre: 2,
        jours: ["J2"],
        groupes: [
          groupe({ id: G.FINALE, nom: "Grande finale", ordre: 5, nature: "FINALE", formule: "MATCH_UNIQUE", nbPlaces: 2, placeMin: 1, placeMax: 2 }),
          groupe({ id: G.PETITE_FINALE, nom: "Match pour le bronze", ordre: 4, nature: "PETITE_FINALE", formule: "MATCH_UNIQUE", nbPlaces: 2, placeMin: 3, placeMax: 4 }),
          groupe({ id: G.DEMI_2, nom: "Demi 2", ordre: 2, nature: "DEMI", formule: "MATCH_UNIQUE", nbPlaces: 2, placeMin: 1, placeMax: 4 }),
          groupe({ id: G.DEMI_1, nom: "Demi 1", ordre: 1, nature: "DEMI", formule: "MATCH_UNIQUE", nbPlaces: 2, placeMin: 1, placeMax: 4 }),
          groupe({ id: G.MATCH_5, nom: "Classement 5-6", ordre: 3, nature: "MATCH_CLASSEMENT", formule: "MATCH_UNIQUE", nbPlaces: 2, placeMin: 5, placeMax: 6 }),
        ],
      }),
    ],
  });
}

export function match(partial: Partial<Match> & Pick<Match, "id" | "teamA" | "teamB" | "date">): Match {
  return {
    status: "planned",
    scoreA: null,
    scoreB: null,
    competitionType: "5v5",
    surface: "GG",
    ...partial,
  };
}

const NOMS_GROUPES: Record<number, string> = {
  [G.POULE_1]: "Groupe 1",
  [G.POULE_2]: "Groupe 2",
  [G.POULE_3]: "Groupe 3",
  [G.POULE_4]: "Groupe 4",
  [G.DEMI_1]: "Demi 1",
  [G.DEMI_2]: "Demi 2",
  [G.FINALE]: "Grande finale",
  [G.PETITE_FINALE]: "Match pour le bronze",
  [G.MATCH_5]: "Classement 5-6",
};

function rattache(m: Match, groupeId: number): Match {
  const poule = groupeId < 20;
  return {
    ...m,
    groupeId,
    groupeNom: NOMS_GROUPES[groupeId],
    phaseId: poule ? PHASE_POULES : PHASE_FINALES,
    phaseNom: poule ? "Phase de poules" : "Tableau final",
  };
}

/** Matchs CA1 : J1 poules terminées (Rennes dans le Groupe 1), J2 tableau final avec libellés d'attente. */
export function matchsGraphe(options: { resolus?: boolean; finaleTerminee?: boolean } = {}): Match[] {
  const poules: Match[] = [
    rattache(match({ id: "1", date: "2027-05-15T08:00:00.000Z", teamA: "Rennes", teamB: "Nantes", status: "finished", scoreA: 3, scoreB: 1 }), G.POULE_1),
    rattache(match({ id: "2", date: "2027-05-15T09:00:00.000Z", teamA: "Nantes", teamB: "Brest", status: "finished", scoreA: 2, scoreB: 2 }), G.POULE_1),
    rattache(match({ id: "3", date: "2027-05-15T08:30:00.000Z", teamA: "Paris", teamB: "Lyon", status: "finished", scoreA: 1, scoreB: 0 }), G.POULE_2),
    rattache(match({ id: "4", date: "2027-05-15T10:00:00.000Z", teamA: "Lille", teamB: "Metz", status: "finished", scoreA: 0, scoreB: 4 }), G.POULE_3),
    rattache(match({ id: "5", date: "2027-05-15T11:00:00.000Z", teamA: "Caen", teamB: "Rouen", status: "finished", scoreA: 5, scoreB: 2 }), G.POULE_4),
  ];
  const r = options.resolus;
  const finales: Match[] = [
    rattache(match({ id: "11", date: "2027-05-16T08:00:00.000Z", teamA: r ? "Rennes" : "1er Groupe 1", teamB: r ? "Metz" : "1er Groupe 3" }), G.DEMI_1),
    rattache(match({ id: "12", date: "2027-05-16T09:00:00.000Z", teamA: r ? "Paris" : "1er Groupe 2", teamB: r ? "Caen" : "1er Groupe 4" }), G.DEMI_2),
    rattache(match({ id: "13", date: "2027-05-16T10:00:00.000Z", teamA: "2e Groupe 1", teamB: "2e Groupe 2" }), G.MATCH_5),
    rattache(match({ id: "14", date: "2027-05-16T11:00:00.000Z", teamA: "Perdant Demi 1", teamB: "Perdant Demi 2" }), G.PETITE_FINALE),
    rattache(
      match({
        id: "15",
        date: "2027-05-16T12:00:00.000Z",
        teamA: options.finaleTerminee ? "Rennes" : "Vainqueur Demi 1",
        teamB: options.finaleTerminee ? "Paris" : "Vainqueur Demi 2",
        status: options.finaleTerminee ? "finished" : "planned",
        scoreA: options.finaleTerminee ? 4 : null,
        scoreB: options.finaleTerminee ? 2 : null,
      }),
      G.FINALE,
    ),
  ];
  return [...poules, ...finales];
}

export function ligne(rang: number, nom: string, points: number, partial: Partial<LigneClassementGroupe> = {}): LigneClassementGroupe {
  return {
    rang,
    equipeId: rang,
    nom,
    logoUrl: null,
    joues: 2,
    victoires: Math.floor(points / 3),
    nuls: points % 3,
    defaites: 0,
    points,
    bp: 4,
    bc: 2,
    diff: 2,
    enAttente: false,
    ...partial,
  };
}

export function classementsGraphe(): ClassementGroupe[] {
  return [
    { groupeId: G.POULE_1, complet: true, equipes: [ligne(1, "Rennes", 3), ligne(2, "Nantes", 1), ligne(3, "Brest", 1)] },
    { groupeId: G.POULE_2, complet: false, equipes: [ligne(1, "Paris", 3), ligne(2, "Lyon", 0), ligne(3, "3e Groupe 2", 0, { equipeId: null, enAttente: true })] },
    { groupeId: G.POULE_3, complet: false, equipes: [ligne(1, "Metz", 3), ligne(2, "Lille", 0)] },
    { groupeId: G.POULE_4, complet: false, equipes: [ligne(1, "Caen", 3), ligne(2, "Rouen", 0)] },
  ];
}
