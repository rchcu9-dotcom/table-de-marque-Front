import { describe, it, expect } from "vitest";
import { lienTableDeMarque, lireMatchDemande, PARAM_MATCH } from "../lienTableDeMarque";
import { estOperateur, OPERATOR_ROLES } from "../rolesOperateur";

// docs/specs/tdm-navigation-acces-operateur.md §2.4 — lien profond /table-de-marque?match=N.

const lire = (qs: string) => lireMatchDemande(new URLSearchParams(qs));

describe("lireMatchDemande", () => {
  it.each([
    ["match=33", 33],
    ["match=1", 1],
    ["match=%2033%20", 33],
    ["x=1&match=120", 120],
  ])("%s → %s", (qs, attendu) => {
    expect(lire(qs)).toBe(attendu);
  });

  it.each(["", "match=", "match=abc", "match=0", "match=00", "match=-1", "match=3.5", "match=1e3", "match=33abc", "match=0x21", "match=99999999999999999999", "autre=33"])(
    "« %s » → null",
    (qs) => {
      expect(lire(qs)).toBeNull();
    },
  );

  it("plusieurs paramètres match : le premier fait foi", () => {
    expect(lire("match=31&match=33")).toBe(31);
  });
});

describe("lienTableDeMarque", () => {
  it("construit /table-de-marque?match=N, relisible par lireMatchDemande", () => {
    expect(PARAM_MATCH).toBe("match");
    expect(lienTableDeMarque(33)).toBe("/table-de-marque?match=33");
    const qs = lienTableDeMarque(120).split("?")[1];
    expect(lire(qs)).toBe(120);
  });
});

describe("estOperateur", () => {
  it.each(["ORGANISATEUR", "TABLE_DE_MARQUE"])("%s est opérateur", (role) => {
    expect(estOperateur(role)).toBe(true);
  });

  it.each([null, undefined, "RESPONSABLE_EQUIPE", "", "organisateur"])("%s n'est pas opérateur", (role) => {
    expect(estOperateur(role)).toBe(false);
  });

  it("exactement les deux rôles du back (@Roles('TABLE_DE_MARQUE','ORGANISATEUR'))", () => {
    expect([...OPERATOR_ROLES].sort()).toEqual(["ORGANISATEUR", "TABLE_DE_MARQUE"]);
  });
});
