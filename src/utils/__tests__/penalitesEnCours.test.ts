import { describe, it, expect } from "vitest";
import type { MatchPenaliteActive } from "../../api/tableDeMarque";
import { penalitesEnCours, superiorite } from "../penalitesEnCours";

// docs/specs/tdm-saisie-ergonomique-et-controles.md §2.5 : comptes à rebours et supériorité numérique.

let id = 0;
const pen = (equipeId: number, joueurId: number, tempsJeuDebut: number, dureeSecondes: number): MatchPenaliteActive => ({
  id: ++id,
  numMatch: 29,
  equipeId,
  joueurId,
  typePenaliteCode: "mineure",
  dureeSecondes,
  tempsJeuDebut,
  createdAt: "",
  active: true,
});

describe("penalitesEnCours", () => {
  const p = pen(10, 1, 100, 60);

  it.each([
    [99, null],
    [100, 60],
    [130, 30],
    [159, 1],
    [160, null],
  ])("à t=%i : restant %s", (t, restant) => {
    const res = penalitesEnCours([p], t);
    if (restant === null) expect(res).toEqual([]);
    else expect(res).toEqual([{ id: p.id, equipeId: 10, joueurId: 1, restantSecondes: restant }]);
  });

  it("durée libre (90 s) prise en compte", () => {
    expect(penalitesEnCours([pen(10, 1, 0, 90)], 75)[0].restantSecondes).toBe(15);
  });

  it("triées par temps restant croissant", () => {
    const a = pen(10, 1, 0, 300);
    const b = pen(20, 2, 50, 60);
    expect(penalitesEnCours([a, b], 60).map((x) => x.id)).toEqual([b.id, a.id]);
  });
});

describe("superiorite", () => {
  const enCours = (...l: Array<[number, number]>) =>
    l.map(([equipeId, joueurId], i) => ({ id: i, equipeId, joueurId, restantSecondes: 30 }));

  it("aucune pénalité ou autant de chaque côté : null", () => {
    expect(superiorite(10, 20, [])).toBeNull();
    expect(superiorite(10, 20, enCours([10, 1], [20, 2]))).toBeNull();
  });

  it("une pénalité contre l'équipe 2 : l'équipe 1 est à 5 contre 4", () => {
    expect(superiorite(10, 20, enCours([20, 2]))).toEqual({ equipeId: 10, ecart: 1, libelle: "5 contre 4" });
  });

  it("deux contre l'équipe 1 : l'équipe 2 est à 5 contre 3", () => {
    expect(superiorite(10, 20, enCours([10, 1], [10, 3]))).toEqual({ equipeId: 20, ecart: 2, libelle: "5 contre 3" });
  });

  it("un joueur pénalisé deux fois en même temps ne compte qu'une fois", () => {
    expect(superiorite(10, 20, enCours([10, 1], [10, 1]))?.libelle).toBe("5 contre 4");
  });

  it("3v3 : « 3 contre 2 »", () => {
    expect(superiorite(10, 20, enCours([20, 2]), 3)?.libelle).toBe("3 contre 2");
  });

  it("pénalités des deux côtés, inégales : écart net", () => {
    expect(superiorite(10, 20, enCours([10, 1], [20, 2], [20, 3]))).toEqual({
      equipeId: 10,
      ecart: 1,
      libelle: "4 contre 3",
    });
  });
});
