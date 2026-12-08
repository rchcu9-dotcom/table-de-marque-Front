import { describe, expect, it } from "vitest";
import { estClassementVierge, ordonnerClassementVierge } from "../classementVierge";
import { ligne } from "./tournoi5v5.fixture";
import { classementsFormuleLocale } from "./formuleLocale.fixture";

// Spec ux-page-tournoi-5v5-ergonomie — R4, Arch A4.

const zero = { joues: 0, points: 0 };

describe("estClassementVierge", () => {
  it("vrai si aucune équipe réelle n'a joué (classement ou tableau de lignes)", () => {
    const [a] = classementsFormuleLocale();
    expect(estClassementVierge(a)).toBe(true);
    expect(estClassementVierge(a.equipes)).toBe(true);
  });

  it("faux dès qu'une équipe a un match joué", () => {
    const [a] = classementsFormuleLocale({ samediJoue: true });
    expect(estClassementVierge(a)).toBe(false);
    const un = [ligne(1, "A", 3, { joues: 1 }), ligne(1, "B", 0, zero)];
    expect(estClassementVierge(un)).toBe(false);
  });

  it("les places en attente sont ignorées (même avec joues > 0)", () => {
    const lignes = [ligne(1, "A", 0, zero), ligne(2, "1er Poule A", 0, { enAttente: true, equipeId: null, joues: 3 })];
    expect(estClassementVierge(lignes)).toBe(true);
  });

  it("groupe sans équipe réelle (que des places en attente, ou vide) : vierge", () => {
    expect(estClassementVierge([ligne(1, "Vainqueur Demi 1", 0, { enAttente: true, equipeId: null })])).toBe(true);
    expect(estClassementVierge([])).toBe(true);
  });

  it("joues absent/null traité comme 0", () => {
    const l = { ...ligne(1, "A", 0), joues: undefined as unknown as number };
    expect(estClassementVierge([l])).toBe(true);
  });
});

describe("ordonnerClassementVierge", () => {
  it("ordre alphabétique fr (accents, casse), places en attente à la fin dans leur ordre", () => {
    const lignes = [
      ligne(1, "Vannes", 0, zero),
      ligne(1, "2e Poule B", 0, { enAttente: true, equipeId: null }),
      ligne(1, "élan", 0, zero),
      ligne(1, "Brest", 0, zero),
      ligne(1, "1er Poule A", 0, { enAttente: true, equipeId: null }),
      ligne(1, "Equipe 10", 0, zero),
      ligne(1, "Equipe 9", 0, zero),
    ];
    expect(ordonnerClassementVierge(lignes).map((l) => l.nom)).toEqual([
      "Brest",
      "élan",
      "Equipe 9",
      "Equipe 10",
      "Vannes",
      "2e Poule B",
      "1er Poule A",
    ]);
  });

  it("ne modifie pas le tableau reçu", () => {
    const lignes = [ligne(1, "B", 0, zero), ligne(1, "A", 0, zero)];
    ordonnerClassementVierge(lignes);
    expect(lignes.map((l) => l.nom)).toEqual(["B", "A"]);
  });
});
