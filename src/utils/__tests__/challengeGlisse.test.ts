import { describe, expect, it } from "vitest";
import { PENALITE_PORTE_DEFAUT_MS, penalitePorteMs, resultatGlisseMs } from "../challengeGlisse";

describe("challengeGlisse : résultat retenu de la glisse (public)", () => {
  it("5 s par porte par défaut (penaliteMs absent)", () => {
    expect(PENALITE_PORTE_DEFAUT_MS).toBe(5_000);
    expect(penalitePorteMs({})).toBe(5_000);
    expect(resultatGlisseMs({ tempsMs: 18_200, penalites: 2 })).toBe(28_200);
  });

  it("pénalité de l'édition : 3 s, ou 0", () => {
    expect(resultatGlisseMs({ tempsMs: 18_200, penalites: 2, penaliteMs: 3_000 })).toBe(24_200);
    expect(resultatGlisseMs({ tempsMs: 18_200, penalites: 2, penaliteMs: 0 })).toBe(18_200);
  });

  it("portes négatives ou absentes : aucune pénalité", () => {
    expect(resultatGlisseMs({ tempsMs: 18_200, penalites: -1 })).toBe(18_200);
    expect(resultatGlisseMs({ tempsMs: 18_200, penalites: undefined as unknown as number })).toBe(18_200);
  });
});
