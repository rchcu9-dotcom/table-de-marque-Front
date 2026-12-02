import { describe, it, expect } from "vitest";
import type { CibleAjustement as CibleApi, SimulationResult, ViolationPlanning } from "../../api/planning";
import {
  MESSAGE_SANS_SUGGESTION,
  TYPES_AVEC_SUGGESTIONS,
  equipeAReplacer,
  type CibleAjustement,
} from "../ajustementPlanning";

/** Spec planning-violations-5 (K10, K12) : règles d'affichage des suggestions. */

const local = (h: number, m: number) => new Date(2026, 4, 23, h, m).toISOString();

const MATCH = { kind: "match" as const, numMatch: 14, debut: local(12, 0), fin: local(12, 27), patinoire: null };
const REPAS = (equipeRef: string) => ({
  kind: "activite" as const,
  activiteId: 1,
  label: "Repas",
  creneauId: 3,
  equipeRef,
  debut: local(11, 15),
  fin: local(11, 47),
});

const violation = (o: Partial<ViolationPlanning> = {}): ViolationPlanning => ({
  id: "DELAI:ref:11:a:3:ref:11+m:14",
  type: "DELAI",
  gravite: "avertissement",
  jour: 1,
  equipe: { ref: "ref:11", nom: "Lyon" },
  elements: [REPAS("ref:11"), MATCH],
  exigeMin: 45,
  constateMin: 13,
  manqueMin: 32,
  message: "m",
  ...o,
});

const SIMULATION: SimulationResult = {
  id: "sim-1",
  editionId: 1,
  generatedAt: local(8, 0),
  score: { penalty: 0, slack: 0 },
  violations: [],
  equipes: [{ ref: "ref:31", nom: "Cergy", fictive: false, equipeId: null }],
  matches: [],
  activites: [
    { creneauId: 7, activiteId: 1, activiteLabel: "Repas", equipeRef: "ref:40", equipeNom: "Tours", debut: local(9, 0), fin: local(9, 30) },
  ],
  mode: { parametresParDefautUtilises: [], effectifComplete: false },
};

describe("constantes des suggestions", () => {
  it("TYPES_AVEC_SUGGESTIONS : DELAI et CHEVAUCHEMENT seulement (§6)", () => {
    expect(TYPES_AVEC_SUGGESTIONS).toEqual(["DELAI", "CHEVAUCHEMENT"]);
  });

  it("MESSAGE_SANS_SUGGESTION : texte de la spec §3", () => {
    expect(MESSAGE_SANS_SUGGESTION).toBe("Pas de correction simple : ajuster à la main");
  });

  it("CibleAjustement : même type que celui de l'API (ré-export)", () => {
    const c: CibleAjustement = { kind: "activite", creneauId: 3, equipeRef: "ref:11" };
    const api: CibleApi = c;
    expect(api).toBe(c);
  });
});

describe("equipeAReplacer", () => {
  it("équipe de l'activité, nom tiré de violation.equipe, jour de la violation", () => {
    expect(equipeAReplacer(violation(), SIMULATION)).toEqual({ ref: "ref:11", nom: "Lyon", jour: 1 });
  });

  it("activité d'une autre équipe que violation.equipe : nom tiré des équipes de la simulation", () => {
    expect(equipeAReplacer(violation({ elements: [MATCH, REPAS("ref:31")] }), SIMULATION)).toEqual({
      ref: "ref:31",
      nom: "Cergy",
      jour: 1,
    });
  });

  it("sinon, nom tiré des activités de la simulation, puis la ref", () => {
    expect(equipeAReplacer(violation({ equipe: null, elements: [REPAS("ref:40")] }), SIMULATION)?.nom).toBe("Tours");
    expect(equipeAReplacer(violation({ equipe: null, elements: [REPAS("ref:99")] }), SIMULATION)?.nom).toBe("ref:99");
  });

  it("violation sans activité (matchs seuls) : null", () => {
    expect(equipeAReplacer(violation({ elements: [MATCH] }), SIMULATION)).toBeNull();
  });

  it("jour inconnu : null", () => {
    expect(equipeAReplacer(violation({ jour: null }), SIMULATION)).toBeNull();
  });
});
