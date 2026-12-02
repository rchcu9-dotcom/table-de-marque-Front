import { describe, it, expect } from "vitest";
import { equipesDuTournoi, equipesUniques, tailleFormule } from "../teams";
import {
  EQUIPES_14_LIGNES,
  EQUIPES_2026_LIGNES,
  EQUIPES_2027_LIGNES,
  EQUIPES_2027_ORDRE_ATTENDU,
} from "./fixtures/equipes2027.fixture";

const ids = (teams: { id: string }[]) => teams.map((t) => t.id);

describe("fixture /equipes 2027", () => {
  it("compte 20 lignes pour 12 équipes distinctes, poule A puis poule B en tête", () => {
    expect(EQUIPES_2027_LIGNES).toHaveLength(20);
    expect(new Set(ids(EQUIPES_2027_LIGNES)).size).toBe(12);
    expect(EQUIPES_2027_LIGNES.slice(0, 12).map((t) => t.pouleCode)).toEqual([
      ..."AAAAAA",
      ..."BBBBBB",
    ]);
  });
});

describe("equipesUniques (R1)", () => {
  it("garde la première ligne de chaque id, dans l'ordre d'arrivée", () => {
    const res = equipesUniques(EQUIPES_2027_LIGNES);
    expect(ids(res)).toEqual(EQUIPES_2027_ORDRE_ATTENDU);
    // La ligne conservée est celle de la poule J1, pas celle de J2.
    expect(res.find((t) => t.id === "Champigny")?.pouleCode).toBe("A");
    expect(res.find((t) => t.id === "Rennes")?.pouleCode).toBe("B");
  });

  it("ne trie pas : l'ordre reçu est conservé même s'il n'est pas alphabétique", () => {
    const res = equipesUniques([{ id: "z" }, { id: "a" }, { id: "z" }, { id: "m" }]);
    expect(ids(res)).toEqual(["z", "a", "m"]);
  });

  it("renvoie les objets d'origine, sans copie", () => {
    const a = { id: "a" };
    expect(equipesUniques([a, { id: "a" }])[0]).toBe(a);
  });

  it("renvoie un tableau vide pour null, undefined ou []", () => {
    expect(equipesUniques(null)).toEqual([]);
    expect(equipesUniques(undefined)).toEqual([]);
    expect(equipesUniques([])).toEqual([]);
  });

  it("ne modifie pas le tableau reçu", () => {
    const entree = [{ id: "a" }, { id: "a" }];
    equipesUniques(entree);
    expect(entree).toHaveLength(2);
  });
});

describe("tailleFormule (R2)", () => {
  it.each([
    [12, 12],
    [16, 16],
    [1, 1],
  ])("nbPlacesMax = %s → %s", (n, attendu) => {
    expect(tailleFormule({ nbPlacesMax: n })).toBe(attendu);
  });

  it.each([
    ["0", 0],
    ["négatif", -4],
    ["décimal", 12.5],
    ["NaN", Number.NaN],
    ["Infinity", Number.POSITIVE_INFINITY],
    ["null", null],
    ["undefined", undefined],
  ])("nbPlacesMax %s → null (pas de borne)", (_label, n) => {
    expect(tailleFormule({ nbPlacesMax: n as number | null | undefined })).toBeNull();
  });

  it("édition absente → null", () => {
    expect(tailleFormule(null)).toBeNull();
    expect(tailleFormule(undefined)).toBeNull();
    expect(tailleFormule({})).toBeNull();
  });

  it("valeur non numérique venue de l'API → null", () => {
    expect(tailleFormule({ nbPlacesMax: "12" as unknown as number })).toBeNull();
  });
});

describe("equipesDuTournoi (R1 + R2 + R3)", () => {
  it("CA1 — 20 lignes, formule à 12 : 12 équipes distinctes, poule A puis poule B", () => {
    const res = equipesDuTournoi(EQUIPES_2027_LIGNES, { nbPlacesMax: 12 });
    expect(ids(res.equipes)).toEqual(EQUIPES_2027_ORDRE_ATTENDU);
    expect(res).toMatchObject({ nbUniques: 12, taille: 12, nbEcartees: 0 });
  });

  it("CA3 — édition 2026 : 16 équipes distinctes et formule à 16, toutes affichées", () => {
    const res = equipesDuTournoi(EQUIPES_2026_LIGNES, { nbPlacesMax: 16 });
    expect(res.equipes).toHaveLength(16);
    expect(res).toMatchObject({ nbUniques: 16, taille: 16, nbEcartees: 0 });
  });

  it.each([
    ["édition absente", null],
    ["édition pas encore chargée", undefined],
    ["nbPlacesMax invalide", { nbPlacesMax: 0 }],
  ])("CA4 — %s : toutes les équipes dédoublonnées, sans borne", (_label, edition) => {
    const res = equipesDuTournoi(EQUIPES_14_LIGNES, edition);
    expect(res.equipes).toHaveLength(14);
    expect(res).toMatchObject({ nbUniques: 14, taille: null, nbEcartees: 0 });
  });

  it("CA5 — 14 équipes distinctes, formule à 12 : les 12 premières, 2 écartées", () => {
    const res = equipesDuTournoi(EQUIPES_14_LIGNES, { nbPlacesMax: 12 });
    expect(ids(res.equipes)).toEqual(EQUIPES_2027_ORDRE_ATTENDU);
    expect(res).toMatchObject({ nbUniques: 14, taille: 12, nbEcartees: 2 });
  });

  it("formule plus large que la liste : rien n'est écarté", () => {
    const res = equipesDuTournoi(EQUIPES_2027_LIGNES, { nbPlacesMax: 16 });
    expect(res.equipes).toHaveLength(12);
    expect(res.nbEcartees).toBe(0);
  });

  it("liste absente : résultat vide, sans erreur", () => {
    expect(equipesDuTournoi(undefined, { nbPlacesMax: 12 })).toEqual({
      equipes: [],
      nbUniques: 0,
      taille: 12,
      nbEcartees: 0,
    });
  });
});
