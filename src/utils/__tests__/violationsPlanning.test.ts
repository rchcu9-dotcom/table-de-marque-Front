import { describe, it, expect } from "vitest";
import type { ViolationPlanning } from "../../api/planning";
import {
  LIBELLE_TYPE,
  ORDRE_TYPES,
  cleElement,
  compterParGravite,
  grouperViolations,
  violationsParCle,
} from "../violationsPlanning";

/** Spec planning-violations-3 (S5, S12, S13). */

const DEBUT = "2026-05-23T10:00:00.000Z";
const FIN = "2026-05-23T10:27:00.000Z";

function violation(o: Partial<ViolationPlanning> & Pick<ViolationPlanning, "id" | "type">): ViolationPlanning {
  const bloquante = ["CHEVAUCHEMENT", "PATINOIRE", "DEPENDANCE", "EQUIPES_FICTIVES"].includes(o.type);
  return {
    gravite: bloquante ? "bloquante" : "avertissement",
    jour: 1,
    equipe: null,
    elements: [],
    exigeMin: null,
    constateMin: null,
    manqueMin: null,
    message: o.id,
    ...o,
  };
}

describe("cleElement (S5) — exemple figé identique au back (violations-libelles.spec.ts)", () => {
  it("match, activité, surfaçage", () => {
    expect(cleElement({ kind: "match", numMatch: 14, debut: DEBUT, fin: FIN, patinoire: 1 })).toBe("m:14");
    expect(
      cleElement({
        kind: "activite",
        activiteId: 2,
        label: "Repas",
        creneauId: 31,
        equipeRef: "real:1",
        debut: DEBUT,
        fin: FIN,
      }),
    ).toBe("a:31:real:1");
    expect(cleElement({ kind: "surfacage", jour: 1, patinoire: 2, debut: DEBUT, fin: FIN })).toBe(
      "s:1:2:2026-05-23T10:00:00.000Z",
    );
  });

  it("surfaçage : date ISO normalisée (même clé quelle que soit l'écriture)", () => {
    expect(
      cleElement({ kind: "surfacage", jour: 1, patinoire: 2, debut: "2026-05-23T12:00:00+02:00", fin: FIN }),
    ).toBe("s:1:2:2026-05-23T10:00:00.000Z");
  });
});

describe("ORDRE_TYPES / LIBELLE_TYPE (S12)", () => {
  it("bloquants d'abord, puis avertissements", () => {
    expect(ORDRE_TYPES).toEqual([
      "CHEVAUCHEMENT",
      "PATINOIRE",
      "DEPENDANCE",
      "EQUIPES_FICTIVES",
      "DELAI",
      "HORS_HORAIRES",
      "CONFLIT_POSSIBLE",
    ]);
  });

  it("libellés des groupes", () => {
    expect(LIBELLE_TYPE).toEqual({
      CHEVAUCHEMENT: "Chevauchements",
      PATINOIRE: "Patinoires",
      DEPENDANCE: "Dépendances",
      EQUIPES_FICTIVES: "Équipes fictives",
      DELAI: "Délais insuffisants",
      HORS_HORAIRES: "Hors horaires",
      CONFLIT_POSSIBLE: "Conflits possibles selon classement",
    });
  });
});

describe("CONFLIT_POSSIBLE (passe UX 2026-12-06, lot B)", () => {
  it("groupe d'avertissement placé en dernier, après les autres avertissements", () => {
    const groupes = grouperViolations([
      violation({ id: "cp", type: "CONFLIT_POSSIBLE" }),
      violation({ id: "d1", type: "DELAI" }),
      violation({ id: "c1", type: "CHEVAUCHEMENT" }),
    ]);
    expect(groupes.map((g) => [g.type, g.gravite])).toEqual([
      ["CHEVAUCHEMENT", "bloquante"],
      ["DELAI", "avertissement"],
      ["CONFLIT_POSSIBLE", "avertissement"],
    ]);
  });

  it("compté comme avertissement", () => {
    expect(compterParGravite([violation({ id: "cp", type: "CONFLIT_POSSIBLE" })])).toEqual({
      bloquantes: 0,
      avertissements: 1,
    });
  });
});

describe("grouperViolations", () => {
  it("un groupe par type présent, dans ORDRE_TYPES, ordre du back conservé dans un groupe", () => {
    const groupes = grouperViolations([
      violation({ id: "d1", type: "DELAI" }),
      violation({ id: "c1", type: "CHEVAUCHEMENT" }),
      violation({ id: "h1", type: "HORS_HORAIRES" }),
      violation({ id: "d2", type: "DELAI" }),
      violation({ id: "c2", type: "CHEVAUCHEMENT" }),
    ]);
    expect(groupes.map((g) => [g.type, g.gravite, g.violations.map((v) => v.id)])).toEqual([
      ["CHEVAUCHEMENT", "bloquante", ["c1", "c2"]],
      ["DELAI", "avertissement", ["d1", "d2"]],
      ["HORS_HORAIRES", "avertissement", ["h1"]],
    ]);
  });

  it("aucune violation : aucun groupe", () => {
    expect(grouperViolations([])).toEqual([]);
  });
});

describe("compterParGravite", () => {
  it("compte bloquantes et avertissements", () => {
    expect(
      compterParGravite([
        violation({ id: "a", type: "PATINOIRE" }),
        violation({ id: "b", type: "EQUIPES_FICTIVES" }),
        violation({ id: "c", type: "DELAI" }),
      ]),
    ).toEqual({ bloquantes: 2, avertissements: 1 });
    expect(compterParGravite([])).toEqual({ bloquantes: 0, avertissements: 0 });
  });
});

describe("violationsParCle (marqueurs du Gantt)", () => {
  const match14 = { kind: "match" as const, numMatch: 14, debut: DEBUT, fin: FIN, patinoire: null };
  const repas = {
    kind: "activite" as const,
    activiteId: 1,
    label: "Repas",
    creneauId: 3,
    equipeRef: "real:1",
    debut: DEBUT,
    fin: FIN,
  };

  it("indexe chaque élément vers toutes les violations qui le concernent", () => {
    const delai = violation({ id: "DELAI", type: "DELAI", elements: [repas, match14] });
    const hors = violation({ id: "HORS", type: "HORS_HORAIRES", elements: [match14] });
    const index = violationsParCle([delai, hors]);
    expect(index.get("m:14")?.map((v) => v.id)).toEqual(["DELAI", "HORS"]);
    expect(index.get("a:3:real:1")?.map((v) => v.id)).toEqual(["DELAI"]);
    expect(index.size).toBe(2);
  });

  it("une violation citant deux fois le même élément n'est indexée qu'une fois", () => {
    const v = violation({ id: "x", type: "PATINOIRE", elements: [match14, match14] });
    expect(violationsParCle([v]).get("m:14")).toHaveLength(1);
  });

  it("violation sans élément (équipes fictives) : aucune entrée", () => {
    expect(violationsParCle([violation({ id: "EQUIPES_FICTIVES", type: "EQUIPES_FICTIVES" })]).size).toBe(0);
  });
});
