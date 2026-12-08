import { describe, it, expect } from "vitest";
import { jourParDefaut } from "../structureTournoi";
import { jourParDefaut as jourParDefautReexporte, minuteMaintenant } from "../planningCalendaire";
import { construireSections } from "../tableau5v5";
import { G, jour, match, matchsGraphe, structure, structureGraphe } from "./tournoi5v5.fixture";

/** Spec ux-dates-heures-multi-jours — règles pures (Arch D2, D5). */

const LOCALE = structure({
  jours: [jour("J1", 1, "2027-05-29", "Samedi"), jour("J2", 2, "2027-05-30", "Dimanche")],
});

describe("jourParDefaut (R4, déplacé dans structureTournoi)", () => {
  it("jour du tournoi courant (date de Paris)", () => {
    expect(jourParDefaut(LOCALE, new Date("2027-05-30T10:00:00Z"))).toBe("J2");
    // 22:30 UTC samedi = dimanche 00:30 à Paris
    expect(jourParDefaut(LOCALE, new Date("2027-05-29T22:30:00Z"))).toBe("J2");
  });

  it("avant le tournoi → premier jour ; après → dernier jour", () => {
    expect(jourParDefaut(LOCALE, new Date("2026-12-06T10:00:00Z"))).toBe("J1");
    expect(jourParDefaut(LOCALE, new Date("2027-06-10T10:00:00Z"))).toBe("J2");
  });

  it("structure absente ou sans jours → null", () => {
    expect(jourParDefaut(undefined, new Date())).toBeNull();
    expect(jourParDefaut(structure(), new Date())).toBeNull();
  });

  it("toujours exporté par planningCalendaire (compatibilité des imports)", () => {
    expect(jourParDefautReexporte).toBe(jourParDefaut);
  });
});

describe("minuteMaintenant (R5, CA5)", () => {
  const axe = { debut: 8 * 60, fin: 22 * 60 };

  it("CA5 — 6 décembre : pas de ligne, quel que soit le jour affiché", () => {
    expect(minuteMaintenant(LOCALE, "J1", new Date("2026-12-06T21:30:00Z"), axe)).toBeNull();
    expect(minuteMaintenant(LOCALE, "J2", new Date("2026-12-06T10:00:00Z"), axe)).toBeNull();
  });

  it("jour affiché = aujourd'hui (Paris) et heure dans l'axe → minutes depuis minuit", () => {
    expect(minuteMaintenant(LOCALE, "J1", new Date("2027-05-29T08:30:00Z"), axe)).toBe(10 * 60 + 30);
  });

  it("aujourd'hui mais un autre jour affiché → null", () => {
    expect(minuteMaintenant(LOCALE, "J2", new Date("2027-05-29T08:30:00Z"), axe)).toBeNull();
  });

  it("heure hors de l'axe → null (plus de ligne collée au bord)", () => {
    expect(minuteMaintenant(LOCALE, "J1", new Date("2027-05-29T04:00:00Z"), axe)).toBeNull();
    expect(minuteMaintenant(LOCALE, "J1", new Date("2027-05-29T21:00:00Z"), axe)).toBeNull();
  });

  it("bornes de l'axe incluses", () => {
    expect(minuteMaintenant(LOCALE, "J1", new Date("2027-05-29T06:00:00Z"), axe)).toBe(8 * 60);
    expect(minuteMaintenant(LOCALE, "J1", new Date("2027-05-29T20:00:00Z"), axe)).toBe(22 * 60);
  });

  it("jour inconnu ou structure absente → null", () => {
    expect(minuteMaintenant(LOCALE, "J9", new Date("2027-05-29T08:30:00Z"), axe)).toBeNull();
    expect(minuteMaintenant(undefined, "J1", new Date("2027-05-29T08:30:00Z"), axe)).toBeNull();
    expect(minuteMaintenant(LOCALE, null, new Date("2027-05-29T08:30:00Z"), axe)).toBeNull();
  });
});

describe("construireSections — horaires des cartes (R2, Arch D5)", () => {
  it("groupe joué sur un seul jour : « 10:00 »", () => {
    const poules = construireSections(structureGraphe(), matchsGraphe()).flatMap((s) => s.groupes);
    const g1 = poules.find((c) => c.groupe.id === G.POULE_1)!;
    expect(g1.horaires).toEqual({ "1": "10:00", "2": "11:00" });
  });

  it("groupe couvrant deux jours (brassage samedi + dimanche) : jour abrégé de la structure", () => {
    const st = structureGraphe();
    const matchs = [
      match({ id: "a", date: "2027-05-15T16:00:00.000Z", teamA: "Rennes", teamB: "Nantes", groupeId: G.POULE_1 }),
      match({ id: "b", date: "2027-05-16T06:00:00.000Z", teamA: "Nantes", teamB: "Brest", groupeId: G.POULE_1 }),
    ];
    const g1 = construireSections(st, matchs).flatMap((s) => s.groupes).find((c) => c.groupe.id === G.POULE_1)!;
    expect(g1.horaires).toEqual({ a: "Sam. 18:00", b: "Dim. 08:00" });
  });
});
