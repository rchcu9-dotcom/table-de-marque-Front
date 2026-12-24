import type {
  EffectifsMatch,
  JoueurInfo,
  MatchBut,
  MatchLiveDetail,
  MatchPenaliteActive,
  ReglesMatch,
  ValidationInfo,
} from "../../api/tableDeMarque";
import type { AgendaMatch } from "../../api/tableDeMarqueAgenda";
import type { FeuilleMatchEntrees } from "../feuilleMatch";
import { match } from "./agenda-2027.fixture";

/**
 * Feuille de match (spec prvoir-possibilit-dimprimer-chaque-feuille-de-match-avant-ap) :
 * N°30 Angers (équipe 301) – Cholet (302), samedi 22 mai 2027 10:35, grande glace.
 * Joueur d'id `equipeId * 100 + numéro`.
 */
export const ANGERS = 301;
export const CHOLET = 302;
export const idJoueur = (equipe: number, numero: number) => equipe * 100 + numero;

export const joueur = (equipe: number, numero: number, nom = `Nom${numero}`, poste = "ATT"): JoueurInfo => ({
  id: idJoueur(equipe, numero),
  nom,
  prenom: `Prenom${numero}`,
  numero,
  poste,
});

export const match30 = (o: Partial<AgendaMatch> = {}): AgendaMatch =>
  match(30, "10:35", {
    equipe1: { nom: "Angers", connue: true },
    equipe2: { nom: "Cholet", connue: true },
    ...o,
  });

export function effectifs30(o: { joueurs1?: JoueurInfo[]; joueurs2?: JoueurInfo[] } = {}): EffectifsMatch {
  return {
    equipe1: {
      equipeId: ANGERS,
      nom: "Angers",
      // Volontairement dans le désordre : la feuille trie par numéro.
      joueurs: o.joueurs1 ?? [joueur(ANGERS, 17), joueur(ANGERS, 4, "Durand", "G"), joueur(ANGERS, 12), joueur(ANGERS, 9)],
      coachs: [{ id: 1, nom: "Leroy", prenom: "Paul" }],
    },
    equipe2: {
      equipeId: CHOLET,
      nom: "Cholet",
      joueurs: o.joueurs2 ?? [joueur(CHOLET, 11), joueur(CHOLET, 5), joueur(CHOLET, 7)],
      coachs: [],
    },
  };
}

export const but = (id: number, equipeId: number, buteurId: number, t: number, assists: [number | null, number | null] = [null, null]): MatchBut => ({
  id,
  numMatch: 30,
  equipeId,
  buteurId,
  assist1Id: assists[0],
  assist2Id: assists[1],
  tempsJeuSecondes: t,
  createdAt: "2027-05-22T08:00:00.000Z",
});

export const penalite = (id: number, equipeId: number, joueurId: number, t: number, code = "mineure", duree = 60): MatchPenaliteActive => ({
  id,
  numMatch: 30,
  equipeId,
  joueurId,
  typePenaliteCode: code,
  dureeSecondes: duree,
  tempsJeuDebut: t,
  createdAt: "2027-05-22T08:00:00.000Z",
  active: false,
});

export function live30(
  etat: MatchLiveDetail["matchLive"]["etat"],
  o: { buts?: MatchBut[]; penalites?: MatchPenaliteActive[]; score?: [number, number] } = {},
): MatchLiveDetail {
  const buts = o.buts ?? [];
  const score = o.score ?? [buts.filter((b) => b.equipeId === ANGERS).length, buts.filter((b) => b.equipeId === CHOLET).length];
  return {
    matchLive: {
      numMatch: 30,
      etat,
      tempsEcouleSecondes: 1620,
      chronoEnCours: false,
      chronoDerniereMajAt: null,
      score1Cache: score[0],
      score2Cache: score[1],
      createdAt: "2027-05-22T08:00:00.000Z",
      updatedAt: "2027-05-22T08:00:00.000Z",
    },
    buts,
    penalites: o.penalites ?? [],
  };
}

export const REGLES30: ReglesMatch = {
  numMatch: 30,
  tempsReglementaireSecondes: 1620,
  typesPenalite: [
    { code: "mineure", libelle: "Mineure", dureeSecondesDefaut: 60 },
    { code: "majeure", libelle: "Majeure", dureeSecondesDefaut: 300 },
  ],
  dureePenaliteMin: 30,
  dureePenaliteMax: 1200,
  dureePenalitePas: 30,
};

export function validation30(
  etat: ValidationInfo["etat"],
  v: { initiales: string; valideAt: string; vainqueurTabEquipeId: number | null } | null = null,
): ValidationInfo {
  return {
    numMatch: 30,
    etat,
    validation: v,
    aElimination: false,
    tabRequis: false,
    equipes: { equipeId1: ANGERS, equipe1Nom: "Angers", equipeId2: CHOLET, equipe2Nom: "Cholet" },
    blocages: [],
    audit: [],
  };
}

/** Journal du N°30 : 2–1 Angers, buts à 5:00, 15:00, 20:00 (fournis dans le désordre). */
export const BUTS30 = [
  but(3, ANGERS, idJoueur(ANGERS, 12), 1200, [idJoueur(ANGERS, 9), idJoueur(ANGERS, 17)]),
  but(1, ANGERS, idJoueur(ANGERS, 9), 300, [idJoueur(ANGERS, 4), null]),
  but(2, CHOLET, idJoueur(CHOLET, 5), 900),
];

export const PENALITES30 = [
  penalite(11, CHOLET, idJoueur(CHOLET, 7), 1000, "majeure", 300),
  penalite(10, ANGERS, idJoueur(ANGERS, 17), 450, "mineure", 90),
];

export const EDITE_LE = new Date("2027-05-22T09:12:00.000Z");

export function entrees(o: Partial<FeuilleMatchEntrees> = {}): FeuilleMatchEntrees {
  return {
    match: match30(),
    effectifs: effectifs30(),
    live: live30("PLANIFIE"),
    regles: REGLES30,
    validation: null,
    editeLe: EDITE_LE,
    ...o,
  };
}
