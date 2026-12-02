import { describe, it, expect } from "vitest";
import type { SimulationResult, ViolationPlanning } from "../../api/planning";
import {
  cibleParDefaut,
  ciblesDeViolation,
  cleCible,
  debutDeCible,
  decalerHeure,
  evolutionViolations,
  heureLocale,
  libelleCible,
  memeCible,
  messageEvolution,
  nouveauDebut,
  type CibleAjustement,
} from "../ajustementPlanning";
import { cleElement } from "../violationsPlanning";

/** Spec planning-violations-4 (J8, J9). Heures construites en local : indépendant du fuseau. */

const local = (h: number, m: number, jour = 23) => new Date(2026, 4, jour, h, m).toISOString();

const MATCH = (numMatch: number) => ({ kind: "match" as const, numMatch, debut: local(12, 0), fin: local(12, 27), patinoire: null });
const REPAS = (creneauId: number, equipeRef: string) => ({
  kind: "activite" as const,
  activiteId: 1,
  label: "Repas",
  creneauId,
  equipeRef,
  debut: local(11, 15),
  fin: local(11, 47),
});
const SURF = { kind: "surfacage" as const, jour: 1, patinoire: 1, debut: local(10, 0), fin: local(10, 20) };

const violation = (o: Partial<ViolationPlanning> & Pick<ViolationPlanning, "type">): ViolationPlanning => ({
  id: "v",
  gravite: "bloquante",
  jour: 1,
  equipe: null,
  elements: [],
  exigeMin: null,
  constateMin: null,
  manqueMin: null,
  message: "m",
  ...o,
});

const SIMULATION: SimulationResult = {
  id: "sim-1",
  editionId: 1,
  generatedAt: local(8, 0),
  score: { penalty: 0, slack: 0 },
  violations: [],
  equipes: [],
  matches: [
    {
      numMatch: 14,
      jour: 1,
      matchCase: 1,
      equipe1Ref: "ref:11",
      equipe1Nom: "Lyon",
      equipe2Ref: "ref:31",
      equipe2Nom: "Cergy",
      dateHeure: local(12, 0),
      dureeMin: 27,
      is3v3: false,
      poule: "A",
      phase: "BRASSAGE",
    },
  ],
  activites: [
    {
      creneauId: 3,
      activiteId: 1,
      activiteLabel: "Repas",
      equipeRef: "ref:11",
      equipeNom: "Lyon",
      debut: local(11, 15),
      fin: local(11, 47),
    },
  ],
  mode: { parametresParDefautUtilises: [], effectifComplete: false },
};

describe("cibles d'ajustement (J8)", () => {
  it("cleCible : même format que cleElement (feature 3)", () => {
    expect(cleCible({ kind: "match", numMatch: 14 })).toBe(cleElement(MATCH(14)));
    expect(cleCible({ kind: "activite", creneauId: 3, equipeRef: "ref:11" })).toBe(cleElement(REPAS(3, "ref:11")));
    expect(cleCible({ kind: "activite", creneauId: 3, equipeRef: "ref:11" })).toBe("a:3:ref:11");
  });

  it("memeCible compare par clé", () => {
    expect(memeCible({ kind: "match", numMatch: 1 }, { kind: "match", numMatch: 1 })).toBe(true);
    expect(memeCible({ kind: "match", numMatch: 1 }, { kind: "match", numMatch: 2 })).toBe(false);
  });

  it("ciblesDeViolation : matchs et activités dans l'ordre, sans surfaçage ni doublon", () => {
    expect(
      ciblesDeViolation(violation({ type: "PATINOIRE", elements: [SURF, MATCH(6), MATCH(6), REPAS(3, "ref:11")] })),
    ).toEqual([
      { kind: "match", numMatch: 6 },
      { kind: "activite", creneauId: 3, equipeRef: "ref:11" },
    ]);
    expect(ciblesDeViolation(violation({ type: "EQUIPES_FICTIVES" }))).toEqual([]);
  });

  it("cibleParDefaut : la première activité, sinon le dernier match, sinon null", () => {
    const repas: CibleAjustement = { kind: "activite", creneauId: 3, equipeRef: "ref:11" };
    const m1: CibleAjustement = { kind: "match", numMatch: 1 };
    const m2: CibleAjustement = { kind: "match", numMatch: 2 };
    expect(cibleParDefaut([repas, m1])).toEqual(repas);
    expect(cibleParDefaut([m1, repas])).toEqual(repas);
    expect(cibleParDefaut([m1, m2])).toEqual(m2);
    expect(cibleParDefaut([m1])).toEqual(m1);
    expect(cibleParDefaut([])).toBeNull();
  });

  it("debutDeCible : début du match ou de l'activité, null si elle n'existe plus", () => {
    expect(debutDeCible(SIMULATION, { kind: "match", numMatch: 14 })).toBe(local(12, 0));
    expect(debutDeCible(SIMULATION, { kind: "activite", creneauId: 3, equipeRef: "ref:11" })).toBe(local(11, 15));
    expect(debutDeCible(SIMULATION, { kind: "match", numMatch: 99 })).toBeNull();
    // Même créneau, autre équipe : introuvable.
    expect(debutDeCible(SIMULATION, { kind: "activite", creneauId: 3, equipeRef: "ref:1" })).toBeNull();
  });

  it("libelleCible : « Match n°14 — Lyon / Cergy », « Repas — Lyon », replis", () => {
    expect(libelleCible(SIMULATION, { kind: "match", numMatch: 14 })).toBe("Match n°14 — Lyon / Cergy");
    expect(libelleCible(SIMULATION, { kind: "activite", creneauId: 3, equipeRef: "ref:11" })).toBe("Repas — Lyon");
    expect(libelleCible(SIMULATION, { kind: "match", numMatch: 99 })).toBe("Match n°99");
    expect(libelleCible(SIMULATION, { kind: "activite", creneauId: 8, equipeRef: "x" })).toBe("Activité du créneau 8");
  });
});

describe("heures (J10)", () => {
  it("heureLocale : HH:MM local, avec zéros", () => {
    expect(heureLocale(local(9, 5))).toBe("09:05");
    expect(heureLocale(local(23, 59))).toBe("23:59");
  });

  it.each([
    ["11:15", -35, "10:40"],
    ["11:15", -15, "11:00"],
    ["11:15", 5, "11:20"],
    ["11:58", 5, "12:03"],
    ["00:10", -15, "00:00"],
    ["23:50", 15, "23:59"],
  ])("decalerHeure(%s, %i) = %s (borné à la journée)", (hhmm, min, attendu) => {
    expect(decalerHeure(hhmm, min)).toBe(attendu);
  });

  it("nouveauDebut : même date locale, nouvelle heure, secondes à zéro", () => {
    const origine = new Date(2026, 4, 23, 11, 15, 30).toISOString();
    expect(nouveauDebut(origine, "10:40")).toBe(local(10, 40));
    expect(nouveauDebut(local(23, 30), "00:05")).toBe(local(0, 5)); // le jour ne change pas
  });
});

describe("évolution des violations (J9)", () => {
  const avecDetail = (types: ViolationPlanning["type"][]): SimulationResult => ({
    ...SIMULATION,
    violations: types.map((t, i) => `${t}-${i}`),
    violationsDetail: types.map((type, i) => violation({ id: `${type}-${i}`, type, message: `${type}-${i}` })),
  });

  it("critère 1 : 4 → 3 (−1), détail du type qui a changé", () => {
    const e = evolutionViolations(
      avecDetail(["CHEVAUCHEMENT", "CHEVAUCHEMENT", "DELAI", "DELAI"]),
      avecDetail(["CHEVAUCHEMENT", "CHEVAUCHEMENT", "DELAI"]),
    );
    expect(e).toEqual({ avant: 4, apres: 3, delta: -1, parType: [{ type: "DELAI", avant: 2, apres: 1 }] });
    expect(messageEvolution(e)).toBe("Violations : 4 → 3 (−1) — Délais insuffisants : 2 → 1");
  });

  it("hausse : signe +, plusieurs types dans l'ordre d'affichage (bloquants d'abord)", () => {
    const e = evolutionViolations(avecDetail(["DELAI", "DELAI"]), avecDetail(["DELAI", "CHEVAUCHEMENT", "HORS_HORAIRES"]));
    expect(messageEvolution(e)).toBe(
      "Violations : 2 → 3 (+1) — Chevauchements : 0 → 1, Délais insuffisants : 2 → 1, Hors horaires : 0 → 1",
    );
  });

  it("total inchangé mais types échangés : ±0 avec détail", () => {
    const e = evolutionViolations(avecDetail(["DELAI"]), avecDetail(["CHEVAUCHEMENT"]));
    expect(messageEvolution(e)).toBe("Violations : 1 → 1 (±0) — Chevauchements : 0 → 1, Délais insuffisants : 1 → 0");
  });

  it("rien n'a changé : ±0 sans détail", () => {
    const e = evolutionViolations(avecDetail(["DELAI"]), avecDetail(["DELAI"]));
    expect(e.parType).toEqual([]);
    expect(messageEvolution(e)).toBe("Violations : 1 → 1 (±0)");
  });

  it("sans violationsDetail d'un côté (back plus ancien) : total seul", () => {
    const e = evolutionViolations({ ...SIMULATION, violations: ["a", "b"] }, avecDetail(["DELAI"]));
    expect(e).toEqual({ avant: 2, apres: 1, delta: -1, parType: [] });
    expect(messageEvolution(e)).toBe("Violations : 2 → 1 (−1)");
  });
});
