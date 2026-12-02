import { describe, expect, it } from "vitest";
import {
  formatHeureAppel,
  mentionOuvrirMatch,
  nbElementsFaits,
  NB_ELEMENTS_PREPARATION,
} from "../preparation";
import type { MatchPreparation } from "../../api/tableDeMarquePreparation";

const vide: MatchPreparation = {
  numMatch: 29,
  equipe1: { connue: true, appeleeAt: null },
  equipe2: { connue: true, appeleeAt: null },
  feuillesVerifiees: false,
  arbitresPresents: false,
  complete: false,
  updatedAt: null,
};

describe("formatHeureAppel", () => {
  it("affiche l'heure de Paris (UTC+1 en novembre)", () => {
    expect(formatHeureAppel("2026-11-21T09:42:00.000Z")).toBe("10:42");
  });

  it("heure d'été : UTC+2", () => {
    expect(formatHeureAppel("2027-05-22T07:05:00.000Z")).toBe("09:05");
  });

  it.each([null, undefined, "", "pas-une-date"])("renvoie une chaîne vide pour %p", (v) => {
    expect(formatHeureAppel(v)).toBe("");
  });
});

describe("nbElementsFaits", () => {
  it("0 sans préparation chargée", () => {
    expect(nbElementsFaits(undefined)).toBe(0);
  });

  it("compte chaque élément fait", () => {
    expect(nbElementsFaits(vide)).toBe(0);
    expect(
      nbElementsFaits({ ...vide, equipe1: { connue: true, appeleeAt: "2026-11-21T09:00:00Z" } }),
    ).toBe(1);
    expect(
      nbElementsFaits({
        ...vide,
        equipe1: { connue: true, appeleeAt: "2026-11-21T09:00:00Z" },
        equipe2: { connue: true, appeleeAt: "2026-11-21T09:01:00Z" },
        feuillesVerifiees: true,
        arbitresPresents: true,
        complete: true,
      }),
    ).toBe(NB_ELEMENTS_PREPARATION);
  });
});

describe("mentionOuvrirMatch", () => {
  it("« Préparation incomplète » si incomplète ou pas encore chargée", () => {
    expect(mentionOuvrirMatch(vide)).toBe("Préparation incomplète");
    expect(mentionOuvrirMatch(undefined)).toBe("Préparation incomplète");
  });

  it("aucune mention quand la préparation est complète", () => {
    expect(mentionOuvrirMatch({ ...vide, complete: true })).toBeNull();
  });
});
