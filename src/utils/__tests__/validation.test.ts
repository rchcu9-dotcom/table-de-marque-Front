import { describe, expect, it } from "vitest";
import {
  DUREE_IMPACT_SECONDES,
  initialesValides,
  libelleVariation,
  MOTIF_MAX,
  MOTIF_MIN,
  motifValide,
  normaliserInitiales,
  tabRequis,
} from "../validation";

// docs/specs/tdm-validation-resultat-et-impact.md §2.1, §2.3, §2.4 — miroir du back.

describe("validation (règles pures)", () => {
  it.each([
    ["JD", true],
    ["jd", true],
    ["ÉLÈA", true],
    [" ab ", true],
    ["J", false],
    ["ABCDE", false],
    ["J1", false],
    ["J.D", false],
    ["", false],
  ])("initialesValides(%p) → %p", (s, attendu) => {
    expect(initialesValides(s)).toBe(attendu);
  });

  it("normaliserInitiales : trim et majuscules", () => {
    expect(normaliserInitiales("  jé ")).toBe("JÉ");
  });

  it.each([
    [2, 2, true, true],
    [0, 0, true, true],
    [2, 1, true, false],
    [2, 2, false, false],
  ])("tabRequis(%p, %p, élimination=%p) → %p", (s1, s2, elim, attendu) => {
    expect(tabRequis(s1, s2, elim)).toBe(attendu);
  });

  it("motifValide : 5 à 500 caractères après trim", () => {
    expect([MOTIF_MIN, MOTIF_MAX]).toEqual([5, 500]);
    expect(motifValide("abcde")).toBe(true);
    expect(motifValide("   abcd   ")).toBe(false);
    expect(motifValide("x".repeat(500))).toBe(true);
    expect(motifValide("x".repeat(501))).toBe(false);
    expect(motifValide("")).toBe(false);
  });

  it("libelleVariation : flèches de montée et de descente", () => {
    expect(libelleVariation("monte")).toEqual({ symbole: "▲", libelle: "monte" });
    expect(libelleVariation("descend")).toEqual({ symbole: "▼", libelle: "descend" });
    expect(libelleVariation("stable")).toEqual({ symbole: "=", libelle: "inchangé" });
    expect(libelleVariation("nouveau")).toEqual({ symbole: "•", libelle: "nouveau" });
  });

  it("onglet Impact affiché 30 s avant la bascule", () => {
    expect(DUREE_IMPACT_SECONDES).toBe(30);
  });
});
