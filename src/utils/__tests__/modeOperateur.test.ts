import { describe, expect, it } from "vitest";
import { modeOperateur, resultatAcquis } from "../modeOperateur";

// Feature 4 (tdm-validation-resultat-et-impact) : seul VALIDE est acquis.
describe("resultatAcquis (miroir de estResultatAcquis côté back)", () => {
  it("VALIDE : acquis", () => {
    expect(resultatAcquis("VALIDE")).toBe(true);
  });

  it.each(["PLANIFIE", "ANNONCE", "EN_COURS", "EN_PAUSE", "TERMINE", "", null, undefined])("%p : non acquis", (etat) => {
    expect(resultatAcquis(etat)).toBe(false);
  });
});

describe("modeOperateur", () => {
  it.each(["ANNONCE", "EN_COURS", "EN_PAUSE", "TERMINE"])("%s → en direct (TERMINE : résultat à valider)", (etat) => {
    expect(modeOperateur(etat)).toBe("en-direct");
  });

  it.each(["PLANIFIE", "VALIDE", null, undefined, ""])("%p → pas de match en cours", (etat) => {
    expect(modeOperateur(etat)).toBe("entre-deux");
  });
});
