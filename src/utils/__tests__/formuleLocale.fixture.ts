import type { Match } from "../../api/match";
import type { ClassementGroupe, StructureTournoi } from "../../api/tournoi";
import { groupe, jour, ligne, match, phase, structure } from "./tournoi5v5.fixture";

/**
 * Formule locale (spec ux-liste-matchs-mobile, CA2) : 12 équipes, 2 poules de 6 en
 * championnat (15 matchs chacune, 30 au total : 24 le samedi, 6 le dimanche matin),
 * puis 8 matchs de phase finale le dimanche (2 demis, finale, petite finale,
 * matchs des places 5, 7, 9 et 11). Filtre « Dimanche » → 6 + 8 = 14 matchs.
 */
export const FL = {
  PHASE_POULES: 101,
  PHASE_FINALES: 102,
  POULE_A: 111,
  POULE_B: 112,
  DEMI_1: 121,
  DEMI_2: 122,
  MATCH_5: 123,
  MATCH_7: 124,
  MATCH_9: 125,
  MATCH_11: 126,
  PETITE_FINALE: 127,
  FINALE: 128,
} as const;

export const EQUIPES_A = ["Rennes", "Nantes", "Brest", "Lorient", "Vannes", "Quimper"];
export const EQUIPES_B = ["Paris", "Lyon", "Meudon", "Champigny", "La Roche-sur-Yon", "Les Comètes de Meudon-la-Forêt"];

/** Variante (spec ux-page-tournoi-5v5-ergonomie, CA3) : phase finale scindée en deux phases. */
export const FL_SEPAREES = { PHASE_DEMIS: 103, PHASE_FINALES: 104 } as const;

export function structureFormuleLocale(options: { finalesSeparees?: boolean } = {}): StructureTournoi {
  const base = structureFormuleLocaleUnique();
  if (!options.finalesSeparees) return base;
  const [poules, finale] = base.phases;
  const estFinale = (id: number) => id === FL.FINALE || id === FL.PETITE_FINALE;
  return {
    ...base,
    phases: [
      poules,
      { ...finale, id: FL_SEPAREES.PHASE_DEMIS, nom: "Demi-finales et classement", ordre: 2, groupes: finale.groupes.filter((g) => !estFinale(g.id)) },
      { ...finale, id: FL_SEPAREES.PHASE_FINALES, nom: "Finales", ordre: 3, groupes: finale.groupes.filter((g) => estFinale(g.id)) },
    ],
  };
}

/**
 * Classements des deux poules (spec ux-page-tournoi-5v5-ergonomie R4) : avant tout
 * résultat, le back renvoie rang 1 pour les 6 équipes (0 match joué, ordre du tirage).
 */
export function classementsFormuleLocale(options: { samediJoue?: boolean } = {}): ClassementGroupe[] {
  const poules: [number, string[]][] = [
    [FL.POULE_A, EQUIPES_A],
    [FL.POULE_B, EQUIPES_B],
  ];
  return poules.map(([groupeId, equipes]) => ({
    groupeId,
    complet: false,
    equipes: equipes.map((nom, i) =>
      options.samediJoue
        ? ligne(i + 1, nom, 12 - 2 * i, { equipeId: groupeId * 10 + i, joues: 4 })
        : ligne(1, nom, 0, { equipeId: groupeId * 10 + i, joues: 0, victoires: 0, nuls: 0, bp: 0, bc: 0, diff: 0 }),
    ),
  }));
}

function structureFormuleLocaleUnique(): StructureTournoi {
  return structure({
    jours: [jour("J1", 1, "2027-05-29", "Samedi"), jour("J2", 2, "2027-05-30", "Dimanche")],
    competitions: [{ type: "5v5", dureeMatchMin: 20, dureeMatchFinaleMin: 25, jours: ["J1", "J2"] }],
    phases: [
      phase({
        id: FL.PHASE_POULES,
        nom: "Phase de poules",
        ordre: 1,
        jours: ["J1", "J2"],
        groupes: [
          groupe({ id: FL.POULE_A, nom: "Poule A", ordre: 1, code: "A", nature: "POULE", formule: "CHAMPIONNAT", nbPlaces: 6 }),
          groupe({ id: FL.POULE_B, nom: "Poule B", ordre: 2, code: "B", nature: "POULE", formule: "CHAMPIONNAT", nbPlaces: 6 }),
        ],
      }),
      phase({
        id: FL.PHASE_FINALES,
        nom: "Phase finale",
        ordre: 2,
        jours: ["J2"],
        groupes: [
          groupe({ id: FL.DEMI_1, nom: "Demi 1", ordre: 1, nature: "DEMI", formule: "MATCH_UNIQUE", nbPlaces: 2, placeMin: 1, placeMax: 4 }),
          groupe({ id: FL.DEMI_2, nom: "Demi 2", ordre: 2, nature: "DEMI", formule: "MATCH_UNIQUE", nbPlaces: 2, placeMin: 1, placeMax: 4 }),
          groupe({ id: FL.MATCH_11, nom: "Classement 11-12", ordre: 3, nature: "MATCH_CLASSEMENT", formule: "MATCH_UNIQUE", nbPlaces: 2, placeMin: 11, placeMax: 12 }),
          groupe({ id: FL.MATCH_9, nom: "Classement 9-10", ordre: 4, nature: "MATCH_CLASSEMENT", formule: "MATCH_UNIQUE", nbPlaces: 2, placeMin: 9, placeMax: 10 }),
          groupe({ id: FL.MATCH_7, nom: "Classement 7-8", ordre: 5, nature: "MATCH_CLASSEMENT", formule: "MATCH_UNIQUE", nbPlaces: 2, placeMin: 7, placeMax: 8 }),
          groupe({ id: FL.MATCH_5, nom: "Classement 5-6", ordre: 6, nature: "MATCH_CLASSEMENT", formule: "MATCH_UNIQUE", nbPlaces: 2, placeMin: 5, placeMax: 6 }),
          groupe({ id: FL.PETITE_FINALE, nom: "Petite finale", ordre: 7, nature: "PETITE_FINALE", formule: "MATCH_UNIQUE", nbPlaces: 2, placeMin: 3, placeMax: 4 }),
          groupe({ id: FL.FINALE, nom: "Finale", ordre: 8, nature: "FINALE", formule: "MATCH_UNIQUE", nbPlaces: 2, placeMin: 1, placeMax: 2 }),
        ],
      }),
    ],
  });
}

/** Toutes les paires d'une poule de 6 (15 matchs), dans un ordre stable. */
function paires(equipes: string[]): [string, string][] {
  const out: [string, string][] = [];
  for (let i = 0; i < equipes.length; i++) {
    for (let j = i + 1; j < equipes.length; j++) out.push([equipes[i], equipes[j]]);
  }
  return out;
}

/** Heure UTC sur un jour donné, par pas de 30 min depuis 06:00 UTC (08:00 à Paris). */
const creneau = (date: string, rang: number) => {
  const minutes = 6 * 60 + rang * 30;
  const h = String(Math.floor(minutes / 60)).padStart(2, "0");
  const m = String(minutes % 60).padStart(2, "0");
  return `${date}T${h}:${m}:00.000Z`;
};

/**
 * 38 matchs. Ids : « A1 »…« A15 », « B1 »…« B15 » (poules ; les 3 derniers de chaque poule
 * le dimanche), « F1 »…« F8 » (phase finale, dimanche, libellés d'attente).
 * `samediJoue` : les matchs du samedi sont terminés (tournoi en cours).
 */
export function matchsFormuleLocale(options: { samediJoue?: boolean } = {}): Match[] {
  const out: Match[] = [];
  const poules: [string, number, string[]][] = [
    ["A", FL.POULE_A, EQUIPES_A],
    ["B", FL.POULE_B, EQUIPES_B],
  ];
  let rangSamedi = 0;
  let rangDimanche = 0;
  for (const [code, groupeId, equipes] of poules) {
    paires(equipes).forEach(([a, b], i) => {
      const dimanche = i >= 12;
      const joue = !dimanche && options.samediJoue;
      out.push(
        match({
          id: `${code}${i + 1}`,
          date: dimanche ? creneau("2027-05-30", rangDimanche++) : creneau("2027-05-29", rangSamedi++),
          teamA: a,
          teamB: b,
          status: joue ? "finished" : "planned",
          scoreA: joue ? (i % 4) + 1 : null,
          scoreB: joue ? i % 3 : null,
          pouleName: `Poule ${code}`,
          groupeId,
          groupeNom: `Poule ${code}`,
          phaseId: FL.PHASE_POULES,
          phaseNom: "Phase de poules",
        }),
      );
    });
  }
  const finales: [number, string, string, string][] = [
    [FL.DEMI_1, "Demi 1", "1er Poule A", "2e Poule B"],
    [FL.DEMI_2, "Demi 2", "1er Poule B", "2e Poule A"],
    [FL.MATCH_11, "Classement 11-12", "6e Poule A", "6e Poule B"],
    [FL.MATCH_9, "Classement 9-10", "5e Poule A", "5e Poule B"],
    [FL.MATCH_7, "Classement 7-8", "4e Poule A", "4e Poule B"],
    [FL.MATCH_5, "Classement 5-6", "3e Poule A", "3e Poule B"],
    [FL.PETITE_FINALE, "Petite finale", "Perdant Demi 1", "Perdant Demi 2"],
    [FL.FINALE, "Finale", "Vainqueur Demi 1", "Vainqueur Demi 2"],
  ];
  finales.forEach(([groupeId, nom, a, b], i) => {
    out.push(
      match({
        id: `F${i + 1}`,
        date: creneau("2027-05-30", rangDimanche++),
        teamA: a,
        teamB: b,
        pouleName: nom,
        groupeId,
        groupeNom: nom,
        phaseId: FL.PHASE_FINALES,
        phaseNom: "Phase finale",
      }),
    );
  });
  return out;
}
