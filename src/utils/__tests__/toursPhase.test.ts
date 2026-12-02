import { describe, it, expect } from "vitest";
import { libelleJour, nombreTours, resumeToursPhase } from "../toursPhase";
import type { FormatGraphe, FormatGroupe, FormatPhaseJour } from "../../api/formatGraphe";

/** Spec planning-phase-sur-plusieurs-jours, P2, P5 et P11 (même règle que le back). */

function groupe(id: number, phaseId: number, nom: string, ordre: number, nbPlaces: number): FormatGroupe {
  return {
    id,
    phaseId,
    nom,
    ordre,
    places: Array.from({ length: nbPlaces }, (_, i) => ({
      id: id * 100 + i,
      groupeId: id,
      position: i + 1,
      origine: "ALIAS" as const,
      aliasLabel: `P${i + 1}`,
      lienEntrantId: null,
    })),
    liens: [],
  };
}

function graphe(jours: FormatPhaseJour[] | undefined, tailles = [6, 6]): FormatGraphe {
  return {
    editionId: 2,
    phases: [
      {
        id: 5,
        editionId: 2,
        nom: "Brassage",
        ordre: 1,
        joursIds: (jours ?? []).map((j) => j.editionJourId),
        jours,
      },
      { id: 6, editionId: 2, nom: "Finales", ordre: 2, joursIds: [2], jours: [{ editionJourId: 2, nbTours: 3 }] },
    ],
    groupes: [
      // Ordre volontairement inversé : le résumé suit `ordre`.
      ...tailles.map((n, i) => groupe(12 + i, 5, `Poule ${"AB"[i]}`, i + 1, n)).reverse(),
      groupe(20, 6, "Finale", 1, 2),
    ],
    liens: [],
    modifieManuellement: false,
    genereDepuisPreset: null,
  };
}

describe("nombreTours", () => {
  it.each([
    [0, 0],
    [1, 0],
    [2, 1],
    [3, 3],
    [4, 3],
    [5, 5],
    [6, 5],
  ])("%i équipes → %i tours", (n, attendu) => {
    expect(nombreTours(n)).toBe(attendu);
  });
});

describe("resumeToursPhase", () => {
  it("2 poules de 6, J1 = 4 et J2 = 1 : 5 tours, somme 5, cohérent", () => {
    expect(
      resumeToursPhase(
        graphe([
          { editionJourId: 1, nbTours: 4 },
          { editionJourId: 2, nbTours: 1 },
        ]),
        5,
      ),
    ).toEqual({
      poules: [
        { nom: "Poule A", nbEquipes: 6, nbTours: 5 },
        { nom: "Poule B", nbEquipes: 6, nbTours: 5 },
      ],
      totalTours: 5,
      totalSaisi: 5,
      coherent: true,
    });
  });

  it("J1 = 4 et J2 = 2 : somme 6, incohérent", () => {
    const r = resumeToursPhase(
      graphe([
        { editionJourId: 1, nbTours: 4 },
        { editionJourId: 2, nbTours: 2 },
      ]),
      5,
    );
    expect(r.totalSaisi).toBe(6);
    expect(r.coherent).toBe(false);
  });

  it("aucune saisie : totalSaisi null (automatique), cohérent", () => {
    const r = resumeToursPhase(
      graphe([
        { editionJourId: 1, nbTours: null },
        { editionJourId: 2, nbTours: null },
      ]),
      5,
    );
    expect(r.totalSaisi).toBeNull();
    expect(r.coherent).toBe(true);
  });

  it("une seule saisie : le jour vide compte 0 (spec §3)", () => {
    const r = resumeToursPhase(
      graphe([
        { editionJourId: 1, nbTours: 4 },
        { editionJourId: 2, nbTours: null },
      ]),
      5,
    );
    expect(r.totalSaisi).toBe(4);
    expect(r.coherent).toBe(false);
  });

  it("saisie à 0 : comptée comme une saisie explicite", () => {
    const r = resumeToursPhase(
      graphe([
        { editionJourId: 1, nbTours: 5 },
        { editionJourId: 2, nbTours: 0 },
      ]),
      5,
    );
    expect(r.totalSaisi).toBe(5);
    expect(r.coherent).toBe(true);
  });

  it("poules de tailles différentes : total = maximum des tours (P2)", () => {
    const r = resumeToursPhase(graphe([{ editionJourId: 1, nbTours: null }], [6, 5, 4]), 5);
    expect(r.poules.map((p) => p.nbTours)).toEqual([5, 5, 3]);
    expect(r.totalTours).toBe(5);
  });

  it("phase sans poule (groupes à 2 places) : aucune poule, 0 tour, saisie ignorée", () => {
    const r = resumeToursPhase(graphe(undefined), 6);
    expect(r.poules).toEqual([]);
    expect(r.totalTours).toBe(0);
  });

  it("back plus ancien (phase.jours absent) : totalSaisi null", () => {
    const r = resumeToursPhase(graphe(undefined), 5);
    expect(r.totalSaisi).toBeNull();
    expect(r.coherent).toBe(true);
  });

  it("phase inconnue : résumé vide", () => {
    expect(resumeToursPhase(graphe(undefined), 99)).toEqual({
      poules: [],
      totalTours: 0,
      totalSaisi: null,
      coherent: true,
    });
  });
});

describe("libelleJour", () => {
  it("« J1 — sam. 29/05 » à partir d'une date ISO, sans décalage de fuseau", () => {
    expect(libelleJour({ numeroJour: 1, date: "2027-05-29T00:00:00.000Z" })).toBe("J1 — sam. 29/05");
    expect(libelleJour({ numeroJour: 2, date: "2027-05-30" })).toBe("J2 — dim. 30/05");
  });

  it("date illisible : numéro du jour seul", () => {
    expect(libelleJour({ numeroJour: 3, date: "" })).toBe("J3");
  });
});
