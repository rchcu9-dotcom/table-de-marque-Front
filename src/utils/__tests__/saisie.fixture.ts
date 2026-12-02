import type {
  EffectifsMatch,
  EquipeEffectifs,
  MatchBut,
  MatchLiveDetail,
  MatchPenaliteActive,
  ReglesMatch,
} from "../../api/tableDeMarque";
import type { ContexteControle } from "../controlesSaisie";

/**
 * Données de test de la saisie (feature 3) : match 29, Rennes (10) contre Nantes (20),
 * 27 min réglementaires, mineure U11 = 1 min.
 */

const joueur = (id: number, numero: number, nom: string) => ({ id, numero, nom, prenom: "J", poste: "AVANT" });

export const RENNES: EquipeEffectifs = {
  equipeId: 10,
  nom: "Rennes",
  joueurs: [joueur(109, 9, "Martin"), joueur(112, 12, "Durand"), joueur(104, 4, "Petit"), joueur(117, 17, "Moreau")],
  coachs: [],
};

export const NANTES: EquipeEffectifs = {
  equipeId: 20,
  nom: "Nantes",
  joueurs: [joueur(205, 5, "Leroy"), joueur(207, 7, "Roux"), joueur(211, 11, "Fournier")],
  coachs: [],
};

export const EFFECTIFS: EffectifsMatch = { equipe1: RENNES, equipe2: NANTES };

export const REGLES: ReglesMatch = {
  numMatch: 29,
  tempsReglementaireSecondes: 1620,
  typesPenalite: [
    { code: "mineure", libelle: "Mineure", dureeSecondesDefaut: 60 },
    { code: "majeure", libelle: "Majeure", dureeSecondesDefaut: 300 },
    { code: "meconduite", libelle: "Méconduite", dureeSecondesDefaut: 600 },
  ],
  dureePenaliteMin: 30,
  dureePenaliteMax: 1200,
  dureePenalitePas: 30,
};

export function but(id: number, extra: Partial<MatchBut> = {}): MatchBut {
  return {
    id,
    numMatch: 29,
    equipeId: 10,
    buteurId: 109,
    assist1Id: null,
    assist2Id: null,
    tempsJeuSecondes: 300,
    createdAt: "",
    ...extra,
  };
}

export function penalite(id: number, extra: Partial<MatchPenaliteActive> = {}): MatchPenaliteActive {
  return {
    id,
    numMatch: 29,
    equipeId: 10,
    joueurId: 109,
    typePenaliteCode: "mineure",
    dureeSecondes: 60,
    tempsJeuDebut: 200,
    createdAt: "",
    active: true,
    ...extra,
  };
}

export function ctx(extra: Partial<ContexteControle> = {}): ContexteControle {
  return {
    regles: REGLES,
    effectifs: EFFECTIFS,
    buts: [],
    penalites: [],
    etat: "EN_PAUSE",
    tempsEcouleSecondes: 600,
    ...extra,
  };
}

export function detail(
  etat: MatchLiveDetail["matchLive"]["etat"],
  extra: Partial<Omit<MatchLiveDetail, "matchLive">> = {},
  ml: Partial<MatchLiveDetail["matchLive"]> = {},
): MatchLiveDetail {
  return {
    matchLive: {
      numMatch: 29,
      etat,
      tempsEcouleSecondes: 600,
      chronoEnCours: etat === "EN_COURS",
      chronoDerniereMajAt: null,
      score1Cache: 0,
      score2Cache: 0,
      createdAt: "2027-05-22T08:00:00.000Z",
      updatedAt: "2027-05-22T08:00:00.000Z",
      ...ml,
    },
    buts: [],
    penalites: [],
    ...extra,
  };
}
