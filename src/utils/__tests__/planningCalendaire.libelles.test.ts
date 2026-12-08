import { describe, expect, it } from "vitest";
import type { Match } from "../../api/match";
import type { CreneauActivitePublic } from "../../api/tournoi";
import { construireCalendrier, LIGNE_A_DETERMINER } from "../planningCalendaire";
import { groupe, jour, structure } from "./tournoi5v5.fixture";

// Spec ux-libelles-placeholders-groupes-statuts — R3 / CA2 (Arch D7) : les matchs à équipes
// non résolues sont regroupés sur une ligne par groupe (ou « À déterminer »).

const G = { POULE_A: 10, POULE_B: 11, DEMI_1: 20, DEMI_2: 21, MATCH_5: 22, FINALE: 23 } as const;

const S = structure({
  jours: [jour("J1", 1, "2027-05-29", "Samedi"), jour("J2", 2, "2027-05-30", "Dimanche")],
  competitions: [{ type: "5v5", dureeMatchMin: 27, dureeMatchFinaleMin: null, jours: ["J1", "J2"] }],
  activites: [{ id: 1, label: "Repas", dureeParEquipeMin: 45, jours: ["J2"] }],
  phases: [
    {
      id: 1,
      nom: "Brassage",
      ordre: 1,
      jours: ["J1", "J2"],
      groupes: [
        groupe({ id: G.POULE_A, nom: "Poule A", ordre: 1, code: "A", nature: "POULE" }),
        groupe({ id: G.POULE_B, nom: "Poule B", ordre: 2, code: "B", nature: "POULE" }),
      ],
    },
    {
      id: 2,
      nom: "Finales",
      ordre: 2,
      jours: ["J2"],
      // Ordre volontairement mélangé : le tri suit `ordre`, pas l'ordre du tableau.
      groupes: [
        groupe({ id: G.FINALE, nom: "Finale", ordre: 4, nature: "FINALE" }),
        groupe({ id: G.MATCH_5, nom: "Classement 5-6", ordre: 3, nature: "MATCH_CLASSEMENT", placeMin: 5 }),
        groupe({ id: G.DEMI_2, nom: "Demi 2", ordre: 2, nature: "DEMI" }),
        groupe({ id: G.DEMI_1, nom: "Demi 1", ordre: 1, nature: "DEMI" }),
      ],
    },
  ],
});

const EQUIPES_A = ["Champigny", "La Roche", "Dammarie", "Caen", "Neuilly", "Meudon"];
const EQUIPES_B = ["Brest", "Rennes", "Le Mans", "Meyrin", "Les Volants", "Tours"];

let n = 0;
function m(teamA: string, teamB: string, heureUtc: string, groupeId: number | null, extra: Partial<Match> = {}): Match {
  n += 1;
  return {
    id: String(n),
    date: `2027-05-30T${heureUtc}:00.000Z`,
    teamA,
    teamB,
    status: "planned",
    scoreA: null,
    scoreB: null,
    competitionType: "5v5",
    groupeId,
    ...extra,
  };
}

/** Dimanche : 6 matchs de poule (12 équipes), puis la phase finale non résolue. */
function dimanche(): Match[] {
  n = 0;
  const poules: Match[] = [];
  for (let i = 0; i < 6; i += 2) {
    poules.push(m(EQUIPES_A[i], EQUIPES_A[i + 1], `0${6 + i / 2}:00`, G.POULE_A));
    poules.push(m(EQUIPES_B[i], EQUIPES_B[i + 1], `0${6 + i / 2}:30`, G.POULE_B));
  }
  return [
    ...poules,
    // Libellés au format d'avant la spec (« Groupe ») et au nouveau format, mélangés.
    m("1er Groupe Poule A", "2e Groupe Poule B", "10:00", G.DEMI_1),
    m("1er Poule B", "2e Poule A", "10:30", G.DEMI_2),
    m("3e Groupe Poule A", "3e Groupe Poule B", "11:00", G.MATCH_5),
    m("Vainqueur Groupe Demi 1", "Vainqueur Demi 2", "13:00", G.FINALE),
  ];
}

describe("construireCalendrier — équipes à déterminer (R3, CA2)", () => {
  it("CA2 : 12 lignes d'équipes + au plus 1 ligne par groupe de phase finale", () => {
    const cal = construireCalendrier(S, "J2", dimanche(), []);
    const equipes = cal.lignes.filter((l) => l.type === "equipe");
    const groupes = cal.lignes.filter((l) => l.type === "groupe");

    expect(equipes).toHaveLength(12);
    expect(equipes.map((l) => l.libelle).sort()).toEqual([...EQUIPES_A, ...EQUIPES_B].sort());
    expect(groupes.map((l) => l.libelle)).toEqual(["Demi-finale 1", "Demi-finale 2", "Match 5e place", "Finale"]);
    expect(new Set(groupes.map((l) => l.cle)).size).toBe(groupes.length);
  });

  it("aucune ligne au nom d'un libellé d'attente ni contenant « Groupe »", () => {
    const cal = construireCalendrier(S, "J2", dimanche(), []);
    for (const l of cal.lignes) {
      expect(l.libelle).not.toMatch(/^\d+\s*(er|e)\s|^vainqueur|^perdant|groupe/i);
    }
  });

  it("un match à deux équipes inconnues ne produit qu'une barre sur la ligne de son groupe", () => {
    const cal = construireCalendrier(S, "J2", dimanche(), []);
    const demi1 = cal.lignes.find((l) => l.libelle === "Demi-finale 1")!;
    expect(demi1.barres).toHaveLength(1);
    expect(demi1.barres[0].debut).toBe("12:00");
    expect(demi1.barres[0].fin).toBe("12:27");
  });

  it("infobulle de groupe : libellés d'attente nettoyés, des deux côtés", () => {
    const cal = construireCalendrier(S, "J2", dimanche(), []);
    const demi1 = cal.lignes.find((l) => l.libelle === "Demi-finale 1")!;
    expect(demi1.barres[0].infobulle).toContain("1er Poule A vs 2e Poule B");
    expect(demi1.barres[0].infobulle).not.toMatch(/Groupe/);
    const finale = cal.lignes.find((l) => l.libelle === "Finale")!;
    expect(finale.barres[0].infobulle).toContain("Vainqueur Demi 1 vs Vainqueur Demi 2");
  });

  it("ordre : équipes (alphabétique), puis groupes dans l'ordre de la structure", () => {
    const cal = construireCalendrier(S, "J2", dimanche(), []);
    const types = cal.lignes.map((l) => l.type);
    expect(types.indexOf("groupe")).toBe(12);
    expect(types.slice(12).every((t) => t === "groupe")).toBe(true);
    const equipes = cal.lignes.slice(0, 12).map((l) => l.libelle);
    expect(equipes).toEqual([...equipes].sort((a, b) => a.localeCompare(b, "fr-FR")));
  });

  it("résolution partielle : l'équipe connue a sa ligne, le côté inconnu va sur la ligne du groupe", () => {
    n = 100;
    const cal = construireCalendrier(S, "J2", [m("Rennes", "2e Poule A", "10:00", G.DEMI_1)], []);
    expect(cal.lignes.map((l) => [l.type, l.libelle])).toEqual([
      ["equipe", "Rennes"],
      ["groupe", "Demi-finale 1"],
    ]);
    expect(cal.lignes[0].barres[0].infobulle).toContain("vs 2e Poule A");
  });

  it("dès la résolution, le match rejoint les lignes des équipes et la ligne de groupe disparaît", () => {
    n = 200;
    const cal = construireCalendrier(S, "J2", [m("Rennes", "Champigny", "10:00", G.DEMI_1)], []);
    expect(cal.lignes.every((l) => l.type === "equipe")).toBe(true);
    expect(cal.lignes.map((l) => l.libelle)).toEqual(["Champigny", "Rennes"]);
  });

  it("match à équipe inconnue sans groupe : ligne « À déterminer », en dernier", () => {
    n = 300;
    const cal = construireCalendrier(
      S,
      "J2",
      [m("Perdant Demi 1", "Perdant Demi 2", "12:00", null), m("Vainqueur Demi 1", "Vainqueur Demi 2", "13:00", G.FINALE)],
      [],
    );
    expect(cal.lignes.map((l) => l.libelle)).toEqual(["Finale", LIGNE_A_DETERMINER]);
    expect(cal.lignes.at(-1)!.type).toBe("groupe");
  });

  it("legacy (sans groupeId) : le libellé du groupe vient de pouleName", () => {
    n = 400;
    const cal = construireCalendrier(S, "J2", [m("1er Poule A", "1er Poule B", "10:00", null, { pouleName: "Carré Or 1" })], []);
    expect(cal.lignes.map((l) => l.libelle)).toEqual(["Carré Or 1"]);
  });

  it("créneau d'activité d'une équipe à déterminer : ligne « À déterminer »", () => {
    const creneau = (id: number, equipeNom: string, equipeId: number | null): CreneauActivitePublic => ({
      id,
      activiteId: 1,
      activiteLabel: "Repas",
      jour: "J2",
      debut: "2027-05-30T12:00:00+02:00",
      fin: "2027-05-30T12:45:00+02:00",
      equipeId,
      equipeNom,
    });
    const cal = construireCalendrier(S, "J2", [], [creneau(1, "1er Groupe Poule A", null), creneau(2, "Rennes", 7)]);
    expect(cal.lignes.map((l) => [l.type, l.libelle])).toEqual([
      ["equipe", "Rennes"],
      ["groupe", LIGNE_A_DETERMINER],
    ]);
    expect(cal.lignes[1].barres[0].type).toBe("activite");
  });

  it("clé d'une ligne d'équipe inchangée (nom en minuscules)", () => {
    n = 500;
    const cal = construireCalendrier(S, "J2", [m("Les Volants", "Rennes", "10:00", G.POULE_B)], []);
    expect(cal.lignes.map((l) => l.cle)).toEqual(["les volants", "rennes"]);
  });
});
