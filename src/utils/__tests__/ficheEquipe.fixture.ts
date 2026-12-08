import type { Match } from "../../api/match";
import type { Partenaire } from "../../api/partenaire";
import type {
  ClassementGroupe,
  CreneauActivitePublic,
  GroupeStructure,
  LigneClassementGroupe,
  StructureTournoi,
} from "../../api/tournoi";
import { jour, match, structure } from "./tournoi5v5.fixture";

/**
 * Formule locale de la spec ux-fiche-equipe-selon-formule (CA2-CA3) : samedi 29 / dimanche 30 mai 2027.
 * Brassage (poules A et B de 6) samedi + dimanche matin ; phases finales le dimanche, avec les
 * libellés d'attente au format du back (« 1er Groupe Poule A », « Vainqueur Groupe Demi 1 »).
 * Champigny joue 5 matchs de poule (3 le samedi, 2 le dimanche) et a 3 créneaux d'activité.
 * Heures en UTC (+02:00 à Paris).
 */

export const FE = {
  PHASE_BRASSAGE: 1,
  PHASE_FINALES: 2,
  POULE_A: 31,
  POULE_B: 32,
  DEMI_1: 41,
  DEMI_2: 42,
  MATCH_5: 43,
  MATCH_7: 44,
  PETITE_FINALE: 45,
  FINALE: 46,
} as const;

function g(partial: Partial<GroupeStructure> & Pick<GroupeStructure, "id" | "nom" | "ordre">): GroupeStructure {
  return { code: null, nature: null, formule: null, nbPlaces: null, placeMin: null, placeMax: null, ...partial };
}

export function structureLocale(): StructureTournoi {
  return structure({
    challenge: true,
    planningPublie: true,
    jours: [jour("J1", 1, "2027-05-29", "Samedi"), jour("J2", 2, "2027-05-30", "Dimanche")],
    competitions: [{ type: "5v5", dureeMatchMin: 27, dureeMatchFinaleMin: null, jours: ["J1", "J2"] }],
    activites: [
      { id: 1, label: "Challenge", dureeParEquipeMin: 40, jours: ["J1"] },
      { id: 2, label: "Repas", dureeParEquipeMin: 45, jours: ["J1", "J2"] },
    ],
    phases: [
      {
        id: FE.PHASE_BRASSAGE,
        nom: "Brassage",
        ordre: 1,
        jours: ["J1", "J2"],
        groupes: [
          g({ id: FE.POULE_A, nom: "Poule A", ordre: 1, code: "A", nature: "POULE", formule: "CHAMPIONNAT", nbPlaces: 6, placeMin: 1, placeMax: 12 }),
          g({ id: FE.POULE_B, nom: "Poule B", ordre: 2, code: "B", nature: "POULE", formule: "CHAMPIONNAT", nbPlaces: 6, placeMin: 1, placeMax: 12 }),
        ],
      },
      {
        id: FE.PHASE_FINALES,
        nom: "Phases finales",
        ordre: 2,
        jours: ["J2"],
        groupes: [
          g({ id: FE.DEMI_1, nom: "Demi 1", ordre: 1, nature: "DEMI", formule: "MATCH_UNIQUE", nbPlaces: 2, placeMin: 1, placeMax: 4 }),
          g({ id: FE.DEMI_2, nom: "Demi 2", ordre: 2, nature: "DEMI", formule: "MATCH_UNIQUE", nbPlaces: 2, placeMin: 1, placeMax: 4 }),
          g({ id: FE.MATCH_5, nom: "Match 5e place", ordre: 3, nature: "MATCH_CLASSEMENT", formule: "MATCH_UNIQUE", nbPlaces: 2, placeMin: 5, placeMax: 6 }),
          g({ id: FE.MATCH_7, nom: "Match 7e place", ordre: 4, nature: "MATCH_CLASSEMENT", formule: "MATCH_UNIQUE", nbPlaces: 2, placeMin: 7, placeMax: 8 }),
          g({ id: FE.PETITE_FINALE, nom: "Petite finale", ordre: 5, nature: "PETITE_FINALE", formule: "MATCH_UNIQUE", nbPlaces: 2, placeMin: 3, placeMax: 4 }),
          g({ id: FE.FINALE, nom: "Finale", ordre: 6, nature: "FINALE", formule: "MATCH_UNIQUE", nbPlaces: 2, placeMin: 1, placeMax: 2 }),
        ],
      },
    ],
  });
}

const NOMS: Record<number, string> = {
  [FE.POULE_A]: "Poule A",
  [FE.POULE_B]: "Poule B",
  [FE.DEMI_1]: "Demi 1",
  [FE.DEMI_2]: "Demi 2",
  [FE.MATCH_5]: "Match 5e place",
  [FE.MATCH_7]: "Match 7e place",
  [FE.PETITE_FINALE]: "Petite finale",
  [FE.FINALE]: "Finale",
};

function dans(m: Match, groupeId: number): Match {
  const brassage = groupeId === FE.POULE_A || groupeId === FE.POULE_B;
  return {
    ...m,
    groupeId,
    groupeNom: NOMS[groupeId],
    phaseId: brassage ? FE.PHASE_BRASSAGE : FE.PHASE_FINALES,
    phaseNom: brassage ? "Brassage" : "Phases finales",
    pouleCode: groupeId === FE.POULE_A ? "A" : groupeId === FE.POULE_B ? "B" : null,
    pouleName: NOMS[groupeId],
  };
}

export const EQUIPES_POULE_A = ["Champigny", "Rennes", "Paris", "Brest", "Nantes", "Caen"] as const;

/**
 * Matchs de la formule locale. `brassageCommence` : le 1er match de Champigny est terminé ;
 * `finalesCommencees` : la demi 1 est jouée, équipes résolues (Champigny vainqueur).
 */
export function matchsLocaux(options: { brassageCommence?: boolean; finalesCommencees?: boolean } = {}): Match[] {
  const fini = options.brassageCommence || options.finalesCommencees;
  const fc = options.finalesCommencees;
  return [
    // Poule A — Champigny : samedi 09:00, 11:00, 14:00 ; dimanche 08:00, 09:00 (Paris).
    dans(match({ id: "1", date: "2027-05-29T07:00:00.000Z", teamA: "Champigny", teamB: "Rennes", ...(fini ? { status: "finished", scoreA: 3, scoreB: 1 } : {}) }), FE.POULE_A),
    dans(match({ id: "2", date: "2027-05-29T09:00:00.000Z", teamA: "Paris", teamB: "Champigny", ...(fc ? { status: "finished", scoreA: 0, scoreB: 2 } : {}) }), FE.POULE_A),
    dans(match({ id: "3", date: "2027-05-29T12:00:00.000Z", teamA: "Champigny", teamB: "Brest", ...(fc ? { status: "finished", scoreA: 1, scoreB: 1 } : {}) }), FE.POULE_A),
    dans(match({ id: "4", date: "2027-05-30T06:00:00.000Z", teamA: "Nantes", teamB: "Champigny", ...(fc ? { status: "finished", scoreA: 0, scoreB: 4 } : {}) }), FE.POULE_A),
    dans(match({ id: "5", date: "2027-05-30T07:00:00.000Z", teamA: "Champigny", teamB: "Caen", ...(fc ? { status: "finished", scoreA: 2, scoreB: 0 } : {}) }), FE.POULE_A),
    // Poule A sans Champigny, poule B.
    dans(match({ id: "6", date: "2027-05-29T08:00:00.000Z", teamA: "Rennes", teamB: "Paris" }), FE.POULE_A),
    dans(match({ id: "7", date: "2027-05-29T08:00:00.000Z", teamA: "Lyon", teamB: "Metz" }), FE.POULE_B),
    // Phases finales, dimanche : demi 1 11:02, demi 2 11:35, 5e place 12:28, 7e place 13:00.
    dans(
      match({
        id: "11",
        date: "2027-05-30T09:02:00.000Z",
        teamA: fc ? "Champigny" : "1er Groupe Poule A",
        teamB: fc ? "Metz" : "2e Groupe Poule B",
        ...(fc ? { status: "finished", scoreA: 3, scoreB: 2 } : {}),
      }),
      FE.DEMI_1,
    ),
    dans(match({ id: "12", date: "2027-05-30T09:35:00.000Z", teamA: fc ? "Lyon" : "1er Groupe Poule B", teamB: fc ? "Rennes" : "2e Groupe Poule A" }), FE.DEMI_2),
    dans(match({ id: "13", date: "2027-05-30T10:28:00.000Z", teamA: "3e Groupe Poule A", teamB: "3e Groupe Poule B" }), FE.MATCH_5),
    dans(match({ id: "14", date: "2027-05-30T11:00:00.000Z", teamA: "4e Groupe Poule A", teamB: "4e Groupe Poule B" }), FE.MATCH_7),
    dans(match({ id: "15", date: "2027-05-30T12:00:00.000Z", teamA: "Perdant Groupe Demi 1", teamB: "Perdant Groupe Demi 2" }), FE.PETITE_FINALE),
    dans(match({ id: "16", date: "2027-05-30T13:00:00.000Z", teamA: fc ? "Champigny" : "Vainqueur Groupe Demi 1", teamB: "Vainqueur Groupe Demi 2" }), FE.FINALE),
  ];
}

function ligne(rang: number, nom: string, partial: Partial<LigneClassementGroupe> = {}): LigneClassementGroupe {
  return {
    rang,
    equipeId: rang,
    nom,
    logoUrl: null,
    joues: 0,
    victoires: 0,
    nuls: 0,
    defaites: 0,
    points: 0,
    bp: 0,
    bc: 0,
    diff: 0,
    enAttente: false,
    ...partial,
  };
}

/** Classements : Champigny 3e de la poule A (6 équipes). */
export function classementsLocaux(): ClassementGroupe[] {
  return [
    {
      groupeId: FE.POULE_A,
      complet: true,
      equipes: [
        ligne(1, "Rennes", { points: 3 }),
        ligne(2, "Paris", { points: 3 }),
        ligne(3, "Champigny", { points: 3 }),
        ligne(4, "Brest"),
        ligne(5, "Nantes"),
        ligne(6, "Caen"),
      ],
    },
    { groupeId: FE.POULE_B, complet: true, equipes: [ligne(1, "Lyon", { points: 3 }), ligne(2, "Metz")] },
  ];
}

function creneau(id: number, activiteId: number, label: string, jourCode: string, debut: string, fin: string, equipeNom = "Champigny"): CreneauActivitePublic {
  return { id, activiteId, activiteLabel: label, jour: jourCode, debut, fin, equipeId: 7, equipeNom };
}

/** Challenge samedi 10:10, Repas samedi 12:40, Repas dimanche 11:20 ; un repas d'une autre équipe. */
export function creneauxLocaux(): CreneauActivitePublic[] {
  return [
    creneau(101, 1, "Challenge", "J1", "2027-05-29T08:10:00+00:00", "2027-05-29T08:50:00+00:00"),
    creneau(201, 2, "Repas", "J1", "2027-05-29T10:40:00+00:00", "2027-05-29T11:25:00+00:00"),
    creneau(202, 2, "Repas", "J2", "2027-05-30T09:20:00+00:00", "2027-05-30T10:05:00+00:00"),
    creneau(203, 2, "Repas", "J1", "2027-05-29T10:00:00+00:00", "2027-05-29T10:45:00+00:00", "Rennes"),
  ];
}

export const WEASPORT: Partenaire = {
  id: 9,
  nom: "Weasport",
  logoUrl: null,
  urlSite: null,
  type: "naming",
  namingGroup: "A",
  ordre: 1,
};

/** Avant le tournoi (jeudi 27 mai 2027, 10:00 Paris). */
export const AVANT_TOURNOI = new Date("2027-05-27T08:00:00.000Z");
